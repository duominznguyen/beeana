import { notificationPath, type BookingNotificationData, type NotificationContent } from '@beeana/shared';
import { describe, expect, it } from 'vitest';
import { formatDay, formatInstant, formatMoney, renderNotificationEmail } from './notification-emails.js';

const recipient = { firstName: 'Lan', url: 'https://beeana.test/vi/trips/b1' };

const booking: BookingNotificationData = {
  audience: 'guest',
  bookingId: 'b1',
  code: 'BNA0000001',
  listingTitle: 'Nhà gỗ Đà Lạt',
  checkIn: '2027-01-04',
  checkOut: '2027-01-06',
  counterpartName: 'Minh',
  currency: 'VND',
};

function render(content: NotificationContent) {
  const mail = renderNotificationEmail(content, recipient);
  expect(mail).not.toBeNull();
  return { ...mail!, body: mail!.paragraphs.join('\n') };
}

const superhost = {
  periodEnd: '2026-12-31',
  ratingAvg: 4.9,
  completedStays: 12,
  cancellationRate: 0,
  responseRate: 0.95,
};

const payout = {
  payoutId: 'p1',
  bookingId: 'b1',
  code: 'BNA0000001',
  listingTitle: 'Nhà',
  amount: 850000,
  currency: 'VND',
  bankName: 'Vietcombank',
  accountLast4: '6789',
};

describe('formatting', () => {
  it('formats days, instants in Vietnam time and money', () => {
    expect(formatDay('2027-01-04')).toBe('04/01/2027');
    // 07:30 UTC là 14:30 giờ Việt Nam
    expect(formatInstant('2027-01-04T07:30:00.000Z')).toMatch(/14:30.*04\/01\/2027/);
    expect(formatMoney(1_250_000, 'VND').replace(/\s/g, ' ')).toBe('1.250.000 ₫');
  });
});

describe('renderNotificationEmail', () => {
  it('greets the recipient and links to the notification page', () => {
    const mail = render({ type: 'BOOKING_CONFIRMED', data: booking });
    expect(mail.subject).toBe('Đặt phòng đã được xác nhận · Nhà gỗ Đà Lạt');
    expect(mail.paragraphs[0]).toBe('Chào Lan,');
    expect(mail.body).toContain('từ 04/01/2027 đến 06/01/2027');
    expect(mail.action).toEqual({ label: 'Xem chuyến đi', url: recipient.url });
    expect(mail.footnote).toBe('Mã đặt phòng: BNA0000001');
  });

  it('words each booking event for the guest and the host', () => {
    const forHost = {
      ...booking,
      audience: 'host' as const,
      counterpartName: 'Lan',
    };
    expect(render({ type: 'BOOKING_CONFIRMED', data: forHost }).body).toContain('Lan đã đặt Nhà gỗ Đà Lạt');
    const request = render({
      type: 'BOOKING_REQUEST_RECEIVED',
      data: { ...forHost, expiresAt: '2027-01-01T03:00:00.000Z' },
    });
    expect(request.body).toMatch(/trước 10:00.*01\/01\/2027 \(giờ Việt Nam\)/);
    expect(request.action?.label).toBe('Trả lời yêu cầu');

    const declined = render({
      type: 'BOOKING_REQUEST_DECLINED',
      data: { ...booking, reason: 'Nhà đang sửa' },
    });
    expect(declined.body).toContain('hoàn lại toàn bộ');
    expect(declined.body).toContain('“Nhà đang sửa”');
    expect(render({ type: 'BOOKING_REQUEST_EXPIRED', data: forHost }).body).toContain('mở lại trên lịch');
  });

  it('states the refund of a cancellation', () => {
    const byGuest = { ...booking, cancelledBy: 'guest' as const };
    expect(
      render({
        type: 'BOOKING_CANCELLED',
        data: { ...byGuest, refundAmount: 500_000 },
      }).body,
    ).toMatch(/hoàn theo chính sách hủy: 500\.000\s₫/);
    expect(
      render({
        type: 'BOOKING_CANCELLED',
        data: { ...byGuest, refundAmount: 0 },
      }).body,
    ).toContain('không được hoàn tiền');
    expect(
      render({
        type: 'BOOKING_CANCELLED',
        data: { ...byGuest, withdrawn: true },
      }).heading,
    ).toBe('Bạn đã rút yêu cầu đặt phòng');
    const byHost = render({
      type: 'BOOKING_CANCELLED',
      data: { ...booking, cancelledBy: 'host', refundAmount: 2_000_000 },
    });
    expect(byHost.body).toMatch(/hoàn toàn bộ 2\.000\.000\s₫/);
  });

  it('offers to resume the booking after identity approval', () => {
    const resume = {
      listingId: 'l1',
      checkIn: '2027-01-04',
      checkOut: '2027-01-06',
      guests: 2,
      listingTitle: 'Nhà gỗ',
    };
    const verified = render({
      type: 'IDENTITY_VERIFIED',
      data: { resume, publishedListings: 0 },
    });
    expect(verified.action?.label).toBe('Tiếp tục đặt phòng');
    expect(verified.body).toContain('tiếp tục đặt Nhà gỗ từ 04/01/2027');
    expect(render({ type: 'IDENTITY_VERIFIED', data: { publishedListings: 2 } }).body).toContain(
      '2 chỗ ở đã duyệt',
    );
    const rejected = render({
      type: 'IDENTITY_REJECTED',
      data: { reason: 'Ảnh mờ' },
    });
    expect(rejected.body).toContain('Lý do: Ảnh mờ');
  });

  it('words listing moderation results', () => {
    const data = { listingId: 'l1', listingTitle: 'Nhà gỗ', reason: 'Ảnh mờ' };
    expect(render({ type: 'LISTING_APPROVED', data }).action?.label).toBe('Xác minh danh tính');
    expect(render({ type: 'LISTING_PUBLISHED', data }).subject).toBe('Chỗ ở đã được công khai · Nhà gỗ');
    expect(render({ type: 'LISTING_REJECTED', data }).body).toContain('Lý do: Ảnh mờ');
    expect(render({ type: 'LISTING_SUSPENDED', data }).body).toContain('tạm ẩn');
  });

  it('quotes the latest message and counts the unread ones', () => {
    const data = {
      audience: 'host' as const,
      conversationId: 'c1',
      listingTitle: 'Nhà gỗ',
      senderName: 'Khoa',
      preview: 'Nhà còn trống cuối tuần này không?',
      count: 1,
    };
    const single = renderNotificationEmail({ type: 'NEW_MESSAGE', data }, recipient)!;
    expect(single.subject).toBe('Tin nhắn mới từ Khoa · Nhà gỗ');
    expect(single.heading).toBe('Khoa đã nhắn tin cho bạn');
    expect(single.paragraphs).toContain('“Nhà còn trống cuối tuần này không?”');
    expect(single.action).toEqual({ label: 'Trả lời', url: recipient.url });
    expect(
      renderNotificationEmail({ type: 'NEW_MESSAGE', data: { ...data, count: 3 } }, recipient)!.heading,
    ).toBe('Khoa đã gửi 3 tin nhắn');
  });

  it('asks each side to review, tells the deadline and when reviews go public', () => {
    const review = {
      audience: 'guest' as const,
      bookingId: 'b1',
      code: 'BNA0000001',
      listingTitle: 'Nhà gỗ',
      checkIn: '2027-01-04',
      checkOut: '2027-01-06',
      counterpartName: 'Lan',
      deadline: '2027-01-20T05:00:00.000Z',
    };
    const completed = render({ type: 'REVIEW_REMINDER', data: { ...review, reason: 'COMPLETED' } });
    expect(completed.subject).toBe('Chuyến đi của bạn thế nào? · Nhà gỗ');
    expect(completed.body).toContain('12:00 20/01/2027');
    expect(completed.action).toEqual({ label: 'Viết đánh giá', url: recipient.url });
    expect(
      render({ type: 'REVIEW_REMINDER', data: { ...review, audience: 'host', reason: 'COMPLETED' } }).heading,
    ).toBe('Lan là vị khách thế nào?');
    expect(render({ type: 'REVIEW_REMINDER', data: { ...review, reason: 'FINAL' } }).subject).toBe(
      'Sắp hết hạn đánh giá · Nhà gỗ',
    );
    expect(render({ type: 'REVIEW_REMINDER', data: { ...review, reason: 'COUNTERPART' } }).body).toContain(
      'hai đánh giá sẽ cùng hiện ra khi bạn gửi',
    );
    const published = render({ type: 'REVIEW_PUBLISHED', data: { ...review, audience: 'host' } });
    expect(published.heading).toBe('Lan đã đánh giá chỗ ở của bạn');
    expect(published.body).toContain('trả lời công khai');
  });

  it('tells the host how much was paid and to which account', () => {
    const mail = render({ type: 'PAYOUT_PAID', data: payout });
    expect(mail.subject).toMatch(/^Đã chuyển 850\.000\s₫ · Nhà$/);
    expect(mail.body).toContain('vào tài khoản Vietcombank ••••6789');
    expect(mail.body).toContain('giả lập');
    expect(mail.action).toEqual({ label: 'Xem thu nhập', url: recipient.url });
  });

  it('congratulates a new superhost with the period figures', () => {
    const mail = render({ type: 'SUPERHOST_GRANTED', data: superhost });
    expect(mail.subject).toBe('Chúc mừng, bạn đã là Chủ nhà siêu cấp');
    expect(mail.body).toContain(
      'Trong 12 tháng tính đến 31/12/2026, bạn đã đạt mọi tiêu chí Chủ nhà siêu cấp.',
    );
    expect(mail.body).toMatch(
      /Điểm đánh giá 4,9 · 12 chuyến hoàn tất · Tỷ lệ hủy 0\s?% · Tỷ lệ phản hồi 95\s?%/,
    );
    expect(mail.action).toEqual({ label: 'Xem tiến độ', url: recipient.url });
  });

  it('explains a revoked badge, including hosts without reviews or messages', () => {
    const mail = render({
      type: 'SUPERHOST_REVOKED',
      data: { ...superhost, ratingAvg: null, completedStays: 2, cancellationRate: 0.125, responseRate: null },
    });
    expect(mail.subject).toBe('Bạn chưa giữ được danh hiệu Chủ nhà siêu cấp');
    expect(mail.body).toContain('bạn chưa đạt đủ tiêu chí Chủ nhà siêu cấp');
    expect(mail.body).toMatch(
      /Chưa có đánh giá · 2 chuyến hoàn tất · Tỷ lệ hủy 12,5\s?% · Không có tin cần trả lời/,
    );
  });
});

describe('notificationPath', () => {
  it('links booking events to the trip or the reservation', () => {
    expect(notificationPath({ type: 'BOOKING_CONFIRMED', data: booking })).toBe('/trips/b1');
    expect(
      notificationPath({
        type: 'BOOKING_REQUEST_RECEIVED',
        data: { ...booking, audience: 'host' },
      }),
    ).toBe('/host/reservations/b1');
  });

  it('links identity results back to the stay being booked', () => {
    const resume = {
      listingId: 'l1',
      checkIn: '2027-01-04',
      checkOut: '2027-01-06',
      guests: 2,
      listingTitle: 'Nhà',
    };
    expect(notificationPath({ type: 'IDENTITY_VERIFIED', data: { resume } })).toBe(
      '/book/l1?checkIn=2027-01-04&checkOut=2027-01-06&guests=2',
    );
    expect(
      notificationPath({
        type: 'IDENTITY_VERIFIED',
        data: { publishedListings: 1 },
      }),
    ).toBe('/host/listings');
    expect(notificationPath({ type: 'IDENTITY_VERIFIED', data: {} })).toBe('/account/identity-verification');
    expect(notificationPath({ type: 'IDENTITY_REJECTED', data: { resume } })).toBe(
      '/account/identity-verification?listingId=l1&checkIn=2027-01-04&checkOut=2027-01-06&guests=2',
    );
  });

  it('links new messages to the inbox of the recipient', () => {
    const data = { conversationId: 'c1', listingTitle: 'Nhà', senderName: 'Khoa', preview: 'Chào', count: 1 };
    expect(notificationPath({ type: 'NEW_MESSAGE', data: { ...data, audience: 'host' } })).toBe(
      '/host/inbox/c1',
    );
    expect(notificationPath({ type: 'NEW_MESSAGE', data: { ...data, audience: 'guest' } })).toBe(
      '/messages/c1',
    );
  });

  it('links listing results to the place to act', () => {
    const data = { listingId: 'l1', listingTitle: 'Nhà' };
    expect(notificationPath({ type: 'LISTING_PUBLISHED', data })).toBe('/rooms/l1');
    expect(notificationPath({ type: 'LISTING_REJECTED', data })).toBe('/host/listings/l1/edit/review');
    expect(notificationPath({ type: 'LISTING_SUSPENDED', data })).toBe('/host/listings');
  });

  it('links reviews to the review form or the stay, payouts to earnings and superhost to Today', () => {
    const review = {
      audience: 'guest' as const,
      bookingId: 'b1',
      code: 'BNA0000001',
      listingTitle: 'Nhà',
      checkIn: '2027-01-04',
      checkOut: '2027-01-06',
      counterpartName: 'Lan',
    };
    expect(notificationPath({ type: 'REVIEW_REMINDER', data: review })).toBe('/trips/b1/review');
    expect(notificationPath({ type: 'REVIEW_REMINDER', data: { ...review, audience: 'host' } })).toBe(
      '/host/reservations/b1/review',
    );
    expect(notificationPath({ type: 'REVIEW_PUBLISHED', data: review })).toBe('/trips/b1');
    expect(notificationPath({ type: 'PAYOUT_PAID', data: payout })).toBe('/host/earnings');
    expect(
      notificationPath({
        type: 'SUPERHOST_GRANTED',
        data: {
          periodEnd: '2027-01-01',
          ratingAvg: 4.9,
          completedStays: 12,
          cancellationRate: 0,
          responseRate: 1,
        },
      }),
    ).toBe('/host');
  });
});
