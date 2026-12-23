import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  ErrorCode,
  REVIEW_CATEGORIES,
  REVIEW_CATEGORY_FIELDS,
  toDay,
  type BookingReviewState,
  type GuestReviewInput,
  type HostReviewInput,
  type ListingReviews,
  type ListingReviewsQuery,
  type Paginated,
  type PendingHostReview,
  type PublicReview,
  type ReviewCategoryScores,
  type UserReviewsQuery,
} from '@beeana/shared';
import { notifiableInclude, type NotifiableBooking } from '../bookings/booking-notifications.js';
import { lockBooking } from '../bookings/booking-records.js';
import { BookingMapper } from '../bookings/booking.mapper.js';
import { nextOffsetCursor, offsetCursor } from '../bookings/pagination.js';
import { AppException } from '../common/errors/app.exception.js';
import type { Notification, Prisma } from '../generated/prisma/client.js';
import { PUBLIC_LISTING_WHERE } from '../listings/public-listing.mapper.js';
import { NotificationsService, type NotificationEvent } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUBLIC_REVIEW_WHERE } from './review-visibility.js';
import {
  bookingReviewState,
  reviewData,
  reviewEvents,
  reviewSelect,
  reviewTypeOf,
  subjectOf,
  type ReviewParty,
} from './review-state.js';

type Tx = Prisma.TransactionClient;

/** Số booking mỗi lượt cron xử lý */
const JOB_BATCH = 100;
/** Nhắc lần cuối khi còn chừng này ngày tới hạn đánh giá */
const FINAL_REMINDER_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const publicReviewInclude = {
  author: { select: { id: true, firstName: true, avatarKey: true } },
  booking: { select: { checkIn: true } },
  listing: { select: { id: true, title: true } },
} satisfies Prisma.ReviewInclude;

type PublicReviewRow = Prisma.ReviewGetPayload<{ include: typeof publicReviewInclude }>;

/** Booking kèm những gì cần để ghi đánh giá và gửi thông báo */
const reviewableInclude = {
  ...notifiableInclude,
  reviews: { select: reviewSelect },
} satisfies Prisma.BookingInclude;

/**
 * Đánh giá hai chiều (G8). Mỗi bên viết và sửa bài của mình cho tới khi công bố. Hai bài được công bố
 * cùng lúc khi cả hai đã viết; hết hạn thì cron công bố bài nào có. Mọi thao tác ghi khóa dòng Booking
 * trước, nên hai bên gửi cùng lúc hay cron chạy cùng lúc với người viết đều không lệch.
 */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly mapper: BookingMapper,
  ) {}

  /** Viết hoặc sửa bài của `party` cho booking `bookingId` */
  async upsert(
    party: ReviewParty,
    userId: string,
    bookingId: string,
    input: GuestReviewInput | HostReviewInput,
    now = new Date(),
  ): Promise<BookingReviewState> {
    const created = await this.prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId, party === 'guest' ? { guestId: userId } : { hostId: userId });
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId },
        include: reviewableInclude,
      });
      if (booking.status !== 'COMPLETED' || booking.reviewDeadlineAt === null) {
        throw new AppException(
          ErrorCode.REVIEW_NOT_OPEN,
          'The stay has not finished yet',
          HttpStatus.CONFLICT,
        );
      }
      if (now >= booking.reviewDeadlineAt) {
        throw new AppException(
          ErrorCode.REVIEW_WINDOW_CLOSED,
          'The time to review this stay has passed',
          HttpStatus.CONFLICT,
        );
      }
      const type = reviewTypeOf(party);
      const mine = booking.reviews.find((review) => review.type === type);
      if (mine?.publishedAt) {
        throw new AppException(
          ErrorCode.REVIEW_ALREADY_PUBLISHED,
          'Published reviews can no longer be changed',
          HttpStatus.CONFLICT,
        );
      }
      const data = reviewData(party, input);
      const events: NotificationEvent[] = [];
      if (mine) {
        await tx.review.update({ where: { id: mine.id }, data });
      } else {
        await tx.review.create({
          data: {
            ...data,
            bookingId,
            type,
            authorId: userId,
            subjectId: party === 'guest' ? booking.hostId : booking.guestId,
            listingId: booking.listingId,
          },
        });
        // Bên kia chưa viết: báo rằng mình đã được đánh giá, viết để cả hai cùng hiện
        if (!booking.reviews.some((review) => review.type !== type)) {
          events.push(
            ...reviewEvents(booking, 'REVIEW_REMINDER', [party === 'guest' ? 'host' : 'guest'], {
              reason: 'COUNTERPART',
              deadline: booking.reviewDeadlineAt.toISOString(),
            }),
          );
        }
      }
      const rows = await this.notifications.create(tx, events);
      const written = await tx.review.count({ where: { bookingId } });
      return written === 2 ? [...rows, ...(await this.publish(tx, booking, now))] : rows;
    });
    await this.notifications.dispatch(created);
    return this.stateFor(party, userId, bookingId, now);
  }

  /** Trạng thái đánh giá của một booking cho người trong cuộc */
  async stateFor(party: ReviewParty, userId: string, bookingId: string, now = new Date()) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, ...(party === 'guest' ? { guestId: userId } : { hostId: userId }) },
      select: { status: true, reviewDeadlineAt: true, reviews: { select: reviewSelect } },
    });
    if (!booking) {
      throw new NotFoundException();
    }
    return bookingReviewState(booking, party, now);
  }

  /** Host trả lời công khai dưới bài khách viết về mình (đã công bố, một lần) */
  async respond(hostId: string, reviewId: string, response: string, now = new Date()): Promise<PublicReview> {
    const visible = {
      id: reviewId,
      type: 'GUEST_TO_HOST',
      subjectId: hostId,
      ...PUBLIC_REVIEW_WHERE,
    } as const;
    const { count } = await this.prisma.review.updateMany({
      where: { ...visible, response: null },
      data: { response, respondedAt: now },
    });
    if (count === 0) {
      const exists = await this.prisma.review.count({ where: visible });
      if (!exists) {
        throw new NotFoundException();
      }
      throw new AppException(
        ErrorCode.REVIEW_RESPONSE_EXISTS,
        'This review already has a reply',
        HttpStatus.CONFLICT,
      );
    }
    const row = await this.prisma.review.findUniqueOrThrow({
      where: { id: reviewId },
      include: publicReviewInclude,
    });
    return this.publicReview(row);
  }

  /** Đánh giá đã công bố của một listing công khai, kèm điểm tổng hợp */
  async listingReviews(listingId: string, query: ListingReviewsQuery): Promise<ListingReviews> {
    const listing = await this.prisma.listing.findFirst({
      where: { id: listingId, ...PUBLIC_LISTING_WHERE },
      select: { ratingAvg: true, reviewCount: true },
    });
    if (!listing) {
      throw new NotFoundException();
    }
    const where = { listingId, type: 'GUEST_TO_HOST', ...PUBLIC_REVIEW_WHERE } as const;
    const [page, categories] = await Promise.all([this.page(where, query), this.categoryAverages(where)]);
    return { ratingAvg: listing.ratingAvg, reviewCount: listing.reviewCount, categories, ...page };
  }

  /** Đánh giá về một người: khi làm host (khách viết) hoặc khi làm khách (host viết) */
  async userReviews(userId: string, query: UserReviewsQuery): Promise<Paginated<PublicReview>> {
    const user = await this.prisma.user.count({ where: { id: userId, status: 'ACTIVE' } });
    if (!user) {
      throw new NotFoundException();
    }
    return this.page(
      {
        subjectId: userId,
        type: query.about === 'host' ? 'GUEST_TO_HOST' : 'HOST_TO_GUEST',
        ...PUBLIC_REVIEW_WHERE,
      },
      query,
    );
  }

  /** Khách mà host chưa đánh giá, còn trong hạn (trang Hôm nay); hạn gần nhất trước */
  async pendingForHost(
    hostId: string,
    limit: number,
    now = new Date(),
  ): Promise<{ items: PendingHostReview[]; count: number }> {
    const where = {
      hostId,
      status: 'COMPLETED',
      reviewDeadlineAt: { gt: now },
      reviews: { none: { type: 'HOST_TO_GUEST' } },
    } satisfies Prisma.BookingWhereInput;
    const [rows, count] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: [{ reviewDeadlineAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: {
          id: true,
          code: true,
          checkIn: true,
          checkOut: true,
          reviewDeadlineAt: true,
          guest: { select: { id: true, firstName: true, avatarKey: true } },
          listing: { select: { id: true, title: true } },
        },
      }),
      this.prisma.booking.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        reservationId: row.id,
        code: row.code,
        guest: {
          id: row.guest.id,
          firstName: row.guest.firstName,
          avatarUrl: this.mapper.url(row.guest.avatarKey),
        },
        listing: { id: row.listing.id, title: row.listing.title ?? '' },
        checkIn: toDay(row.checkIn),
        checkOut: toDay(row.checkOut),
        deadline: row.reviewDeadlineAt!.toISOString(),
      })),
      count,
    };
  }

  /** Cron: công bố bài còn lại của các chuyến đã hết hạn đánh giá */
  async publishDue(now = new Date()): Promise<number> {
    let count = 0;
    const created = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT b."id" FROM "Booking" b
        WHERE b."status" = 'COMPLETED' AND b."reviewDeadlineAt" <= ${now}
          AND EXISTS (SELECT 1 FROM "Review" r WHERE r."bookingId" = b."id" AND r."publishedAt" IS NULL)
        ORDER BY b."reviewDeadlineAt" LIMIT ${JOB_BATCH}
        FOR UPDATE OF b SKIP LOCKED`;
      const notifications: Notification[] = [];
      for (const row of rows) {
        const booking = await tx.booking.findUniqueOrThrow({
          where: { id: row.id },
          include: notifiableInclude,
        });
        notifications.push(...(await this.publish(tx, booking, now)));
      }
      count = rows.length;
      return notifications;
    });
    await this.notifications.dispatch(created);
    return count;
  }

  /** Cron: nhắc lần cuối bên chưa viết khi còn vài ngày tới hạn (mỗi chuyến một lần) */
  async sendFinalReminders(now = new Date()): Promise<number> {
    const before = new Date(now.getTime() + FINAL_REMINDER_DAYS * DAY_MS);
    let count = 0;
    const created = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Booking"
        WHERE "status" = 'COMPLETED' AND "reviewReminderSentAt" IS NULL
          AND "reviewDeadlineAt" > ${now} AND "reviewDeadlineAt" <= ${before}
        ORDER BY "reviewDeadlineAt" LIMIT ${JOB_BATCH}
        FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) {
        return [];
      }
      const ids = rows.map((row) => row.id);
      const bookings = await tx.booking.findMany({ where: { id: { in: ids } }, include: reviewableInclude });
      const events = bookings.flatMap((booking) => {
        const missing = (['guest', 'host'] as const).filter(
          (party) => !booking.reviews.some((review) => review.type === reviewTypeOf(party)),
        );
        return reviewEvents(booking, 'REVIEW_REMINDER', missing, {
          reason: 'FINAL',
          deadline: booking.reviewDeadlineAt!.toISOString(),
        });
      });
      await tx.booking.updateMany({ where: { id: { in: ids } }, data: { reviewReminderSentAt: now } });
      count = rows.length;
      return this.notifications.create(tx, events);
    });
    await this.notifications.dispatch(created);
    return count;
  }

  /**
   * Nhắc hai bên viết đánh giá khi chuyến vừa hoàn tất. Gọi trong transaction đã đặt `reviewDeadlineAt`;
   * thông báo được gửi đi sau commit.
   */
  remindCompleted(tx: Tx, bookings: NotifiableBooking[], deadline: Date): Promise<Notification[]> {
    return this.notifications.create(
      tx,
      bookings.flatMap((booking) =>
        reviewEvents(booking, 'REVIEW_REMINDER', ['guest', 'host'], {
          reason: 'COMPLETED',
          deadline: deadline.toISOString(),
        }),
      ),
    );
  }

  // Nội bộ

  /**
   * Công bố mọi bài chưa công bố của booking (đã khóa), tính lại điểm listing nếu có bài của khách,
   * và báo cho người được đánh giá.
   */
  private async publish(tx: Tx, booking: NotifiableBooking & { listingId: string }, now: Date) {
    const pending = await tx.review.findMany({
      where: { bookingId: booking.id, publishedAt: null },
      select: { id: true, type: true },
    });
    if (pending.length === 0) {
      return [];
    }
    await tx.review.updateMany({
      where: { id: { in: pending.map((review) => review.id) } },
      data: { publishedAt: now },
    });
    if (pending.some((review) => review.type === 'GUEST_TO_HOST')) {
      await this.refreshListingRating(tx, booking.listingId);
    }
    return this.notifications.create(
      tx,
      reviewEvents(
        booking,
        'REVIEW_PUBLISHED',
        pending.map((review) => subjectOf(review.type)),
      ),
    );
  }

  /**
   * Khóa listing rồi tính lại điểm từ các bài khách đã công bố và không bị ẩn (PUBLIC_REVIEW_WHERE),
   * để nhiều booking công bố song song không lệch. Admin ẩn hoặc hiện lại một bài cũng gọi hàm này.
   */
  async refreshListingRating(tx: Tx, listingId: string): Promise<void> {
    await tx.$queryRaw`SELECT 1 FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;
    await tx.$executeRaw`
      UPDATE "Listing" l
      SET "ratingAvg" = s."avg", "reviewCount" = s."count"
      FROM (
        SELECT round(avg("overallRating")::numeric, 2)::float8 AS "avg", count(*)::int AS "count"
        FROM "Review"
        WHERE "listingId" = ${listingId}::uuid AND "type" = 'GUEST_TO_HOST'
          AND "publishedAt" IS NOT NULL AND "hiddenAt" IS NULL
      ) s
      WHERE l."id" = ${listingId}::uuid`;
  }

  private async page(
    where: Prisma.ReviewWhereInput,
    query: ListingReviewsQuery,
  ): Promise<Paginated<PublicReview>> {
    const offset = offsetCursor(query.cursor);
    const rows = await this.prisma.review.findMany({
      where,
      orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: query.limit + 1,
      include: publicReviewInclude,
    });
    return {
      items: rows.slice(0, query.limit).map((row) => this.publicReview(row)),
      nextCursor: nextOffsetCursor(offset, query.limit, rows.length),
    };
  }

  private async categoryAverages(where: Prisma.ReviewWhereInput): Promise<ReviewCategoryScores | null> {
    const fields = Object.fromEntries(
      REVIEW_CATEGORIES.map((category) => [REVIEW_CATEGORY_FIELDS[category], true]),
    ) as Record<(typeof REVIEW_CATEGORY_FIELDS)[keyof typeof REVIEW_CATEGORY_FIELDS], true>;
    const result = await this.prisma.review.aggregate({ where, _avg: fields, _count: true });
    if (result._count === 0) {
      return null;
    }
    const scores = {} as ReviewCategoryScores;
    for (const category of REVIEW_CATEGORIES) {
      const average = result._avg[REVIEW_CATEGORY_FIELDS[category]] ?? 0;
      scores[category] = Math.round(average * 100) / 100;
    }
    return scores;
  }

  private publicReview(row: PublicReviewRow): PublicReview {
    return {
      id: row.id,
      type: row.type,
      author: {
        id: row.author.id,
        firstName: row.author.firstName,
        avatarUrl: this.mapper.url(row.author.avatarKey),
      },
      overallRating: row.overallRating,
      comment: row.comment,
      publishedAt: row.publishedAt!.toISOString(),
      stayMonth: toDay(row.booking.checkIn).slice(0, 7),
      listing: { id: row.listing.id, title: row.listing.title ?? '' },
      response:
        row.response && row.respondedAt
          ? { body: row.response, respondedAt: row.respondedAt.toISOString() }
          : null,
    };
  }
}
