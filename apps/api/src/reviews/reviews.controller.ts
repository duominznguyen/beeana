import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  guestReviewSchema,
  hostReviewSchema,
  listingReviewsQuerySchema,
  reviewResponseSchema,
  userReviewsQuerySchema,
  type GuestReviewInput,
  type HostReviewInput,
  type ListingReviewsQuery,
  type ReviewResponseInput,
  type UserReviewsQuery,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { ReviewsService } from './reviews.service.js';

const uuid = new ParseUUIDPipe();

/** Viết, sửa đánh giá của mình và trả lời đánh giá (G8) */
@Can.Anyone()
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** Khách đánh giá chỗ ở và host sau chuyến đi; gọi lại để sửa cho tới khi công bố */
  @Put('trips/:id/review')
  writeAsGuest(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: guestReviewSchema }) input: GuestReviewInput,
  ) {
    return this.reviews.upsert('guest', user.id, id, input);
  }

  /** Host đánh giá khách sau chuyến đi; gọi lại để sửa cho tới khi công bố */
  @Put('host/reservations/:id/review')
  writeAsHost(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: hostReviewSchema }) input: HostReviewInput,
  ) {
    return this.reviews.upsert('host', user.id, id, input);
  }

  /** Host trả lời công khai dưới đánh giá của khách (một lần) */
  @Post('host/reviews/:id/response')
  @HttpCode(200)
  respond(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: reviewResponseSchema }) input: ReviewResponseInput,
  ) {
    return this.reviews.respond(user.id, id, input.response);
  }
}

/** Đánh giá đã công bố, ai cũng xem được */
@Public()
@Controller()
export class PublicReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('listings/:id/reviews')
  listing(
    @Param('id', uuid) id: string,
    @Query({ schema: listingReviewsQuerySchema }) query: ListingReviewsQuery,
  ) {
    return this.reviews.listingReviews(id, query);
  }

  @Get('users/:id/reviews')
  user(@Param('id', uuid) id: string, @Query({ schema: userReviewsQuerySchema }) query: UserReviewsQuery) {
    return this.reviews.userReviews(id, query);
  }
}
