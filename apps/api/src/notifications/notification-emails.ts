import type {
  BookingNotificationData,
  BookingNotificationType,
  IdentityNotificationData,
  ListingNotificationData,
  ListingNotificationType,
  NotificationContent,
  ReviewNotificationData,
  SuperhostNotificationData,
} from '@beeana/shared';
import type { NoticeMailData } from '../mail/notice.mail.js';

/*
 * Nội dung email của từng loại thông báo (tiếng Việt, ngôn ngữ duy nhất hiện tại).
 * Hàm thuần: nhận dữ liệu đã lưu cùng thông báo, không đọc DB. Loại chưa có email trả về null.
 */

export interface EmailRecipient {
  firstName: string;
  /** Link tuyệt đối tới trang mà thông báo dẫn tới */
  url: string;
}

const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const dayFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

const instantFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: VIETNAM_TIME_ZONE,
});

/** "2027-01-04" → "04/01/2027" */
export function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}

/** Mốc thời gian theo giờ Việt Nam, vd "14:30 04/01/2027" */
export function formatInstant(iso: string): string {
  return instantFormat.format(new Date(iso));
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(amount);
}

export function renderNotificationEmail(
  content: NotificationContent,
  recipient: EmailRecipient,
): NoticeMailData | null {
  const greeting = `Chào ${recipient.firstName},`;
  switch (content.type) {
    case 'BOOKING_CONFIRMED':
    case 'BOOKING_REQUEST_RECEIVED':
    case 'BOOKING_REQUEST_ACCEPTED':
    case 'BOOKING_REQUEST_DECLINED':
    case 'BOOKING_REQUEST_EXPIRED':
    case 'BOOKING_CANCELLED': {
      const body = bookingEmail(content.type, content.data);
      return {
        subject: `${body.subject} · ${content.data.listingTitle}`,
        heading: body.heading,
        paragraphs: [greeting, ...body.paragraphs],
        action: { label: body.actionLabel, url: recipient.url },
        footnote: `Mã đặt phòng: ${content.data.code}`,
      };
    }
    case 'IDENTITY_VERIFIED':
    case 'IDENTITY_REJECTED': {
      const body = identityEmail(content.type, content.data);
      return {
        subject: body.subject,
        heading: body.heading,
        paragraphs: [greeting, ...body.paragraphs],
        action: { label: body.actionLabel, url: recipient.url },
      };
    }
    case 'LISTING_APPROVED':
    case 'LISTING_PUBLISHED':
    case 'LISTING_REJECTED':
    case 'LISTING_SUSPENDED': {
      const body = listingEmail(content.type, content.data);
      return {
        subject: `${body.subject} · ${content.data.listingTitle}`,
        heading: body.heading,
        paragraphs: [greeting, ...body.paragraphs],
        action: { label: body.actionLabel, url: recipient.url },
      };
    }
    case 'NEW_MESSAGE': {
      const { senderName, listingTitle, preview, count } = content.data;
      return {
        subject: `Tin nhắn mới từ ${senderName} · ${listingTitle}`,
        heading: count > 1 ? `${senderName} đã gửi ${count} tin nhắn` : `${senderName} đã nhắn tin cho bạn`,
        paragraphs: [greeting, `“${preview}”`],
        action: { label: 'Trả lời', url: recipient.url },
        footnote: 'Mỗi cuộc trò chuyện chỉ gửi một email cho tới khi bạn mở tin nhắn trên Beeana.',
      };
    }
    case 'REVIEW_REMINDER':
    case 'REVIEW_PUBLISHED': {
      const body = reviewEmail(content.type, content.data);
      return {
        subject: `${body.subject} · ${content.data.listingTitle}`,
        heading: body.heading,
        paragraphs: [greeting, ...body.paragraphs],
        action: { label: body.actionLabel, url: recipient.url },
        footnote: `Mã đặt phòng: ${content.data.code}`,
      };
    }
    case 'PAYOUT_PAID': {
      const { amount, currency, bankName, accountLast4, listingTitle, code } = content.data;
      const account = bankName && accountLast4 ? ` vào tài khoản ${bankName} ••••${accountLast4}` : '';
      return {
        subject: `Đã chuyển ${formatMoney(amount, currency)} · ${listingTitle}`,
        heading: `Bạn vừa nhận ${formatMoney(amount, currency)}`,
        paragraphs: [
          greeting,
          `Khoản chi cho đặt phòng ${code} tại ${listingTitle} đã được chuyển${account}.`,
          'Đây là giao dịch giả lập, không có tiền thật được chuyển.',
        ],
        action: { label: 'Xem thu nhập', url: recipient.url },
        footnote: `Mã đặt phòng: ${code}`,
      };
    }
    case 'SUPERHOST_GRANTED':
    case 'SUPERHOST_REVOKED': {
      const { subject, heading, paragraphs, actionLabel } = superhostEmail(content.type, content.data);
      return {
        subject,
        heading,
        paragraphs: [greeting, ...paragraphs],
        action: { label: actionLabel, url: recipient.url },
      };
    }
    default:
      return null;
  }
}

interface EmailBody {
  subject: string;
  heading: string;
  paragraphs: string[];
  actionLabel: string;
}

function hostNote(reason: string | null | undefined, who: string): string[] {
  return reason ? [`Lời nhắn của ${who}: “${reason}”`] : [];
}

function bookingEmail(type: BookingNotificationType, data: BookingNotificationData): EmailBody {
  const stay = `${data.listingTitle} từ ${formatDay(data.checkIn)} đến ${formatDay(data.checkOut)}`;
  const forGuest = data.audience === 'guest';
  const viewLabel = forGuest ? 'Xem chuyến đi' : 'Xem đặt phòng';
  const money = (amount: number | undefined) => formatMoney(amount ?? 0, data.currency ?? 'VND');

  switch (type) {
    case 'BOOKING_CONFIRMED':
      return forGuest
        ? {
            subject: 'Đặt phòng đã được xác nhận',
            heading: 'Chuyến đi của bạn đã được xác nhận',
            paragraphs: [
              `Đặt phòng ${stay} đã được xác nhận.`,
              'Địa chỉ chính xác, giờ nhận phòng và hướng dẫn nhận phòng có trong trang Chuyến đi.',
            ],
            actionLabel: viewLabel,
          }
        : {
            subject: 'Đặt phòng mới',
            heading: 'Bạn có đặt phòng mới',
            paragraphs: [`${data.counterpartName} đã đặt ${stay}.`],
            actionLabel: viewLabel,
          };
    case 'BOOKING_REQUEST_RECEIVED':
      return {
        subject: 'Yêu cầu đặt phòng mới',
        heading: 'Bạn có yêu cầu đặt phòng mới',
        paragraphs: [
          `${data.counterpartName} muốn đặt ${stay}.`,
          data.expiresAt
            ? `Hãy trả lời trước ${formatInstant(data.expiresAt)} (giờ Việt Nam). Quá hạn, yêu cầu tự hết hạn và khoản tiền giữ được hoàn lại cho khách.`
            : 'Hãy trả lời sớm: quá hạn, yêu cầu tự hết hạn và khoản tiền giữ được hoàn lại cho khách.',
        ],
        actionLabel: 'Trả lời yêu cầu',
      };
    case 'BOOKING_REQUEST_ACCEPTED':
      return {
        subject: 'Yêu cầu đặt phòng đã được chấp nhận',
        heading: 'Host đã chấp nhận yêu cầu của bạn',
        paragraphs: [
          `${data.counterpartName} đã chấp nhận yêu cầu đặt ${stay}. Đặt phòng đã được xác nhận và khoản tiền giữ đã được thu.`,
          'Địa chỉ chính xác và hướng dẫn nhận phòng có trong trang Chuyến đi.',
        ],
        actionLabel: viewLabel,
      };
    case 'BOOKING_REQUEST_DECLINED':
      return {
        subject: 'Yêu cầu đặt phòng không được chấp nhận',
        heading: 'Host không thể nhận yêu cầu của bạn',
        paragraphs: [
          `${data.counterpartName} không thể nhận yêu cầu đặt ${stay}. Khoản tiền giữ đã được hoàn lại toàn bộ.`,
          ...hostNote(data.reason, 'host'),
        ],
        actionLabel: 'Xem chi tiết',
      };
    case 'BOOKING_REQUEST_EXPIRED':
      return forGuest
        ? {
            subject: 'Yêu cầu đặt phòng đã hết hạn',
            heading: 'Yêu cầu của bạn đã hết hạn',
            paragraphs: [
              `${data.counterpartName} chưa trả lời yêu cầu đặt ${stay} trong thời hạn. Khoản tiền giữ đã được hoàn lại toàn bộ.`,
            ],
            actionLabel: 'Xem chi tiết',
          }
        : {
            subject: 'Yêu cầu đặt phòng đã hết hạn',
            heading: 'Một yêu cầu đặt phòng đã hết hạn',
            paragraphs: [
              `Yêu cầu của ${data.counterpartName} đặt ${stay} đã hết hạn vì chưa được trả lời. Các ngày này đã được mở lại trên lịch.`,
            ],
            actionLabel: viewLabel,
          };
    case 'BOOKING_CANCELLED':
      return cancelledEmail(data, stay, viewLabel, money);
  }
}

function cancelledEmail(
  data: BookingNotificationData,
  stay: string,
  viewLabel: string,
  money: (amount: number | undefined) => string,
): EmailBody {
  const forGuest = data.audience === 'guest';
  if (data.withdrawn) {
    return forGuest
      ? {
          subject: 'Đã rút yêu cầu đặt phòng',
          heading: 'Bạn đã rút yêu cầu đặt phòng',
          paragraphs: [`Bạn đã rút yêu cầu đặt ${stay}. Khoản tiền giữ đã được hoàn lại toàn bộ.`],
          actionLabel: viewLabel,
        }
      : {
          subject: 'Khách đã rút yêu cầu đặt phòng',
          heading: 'Khách đã rút yêu cầu',
          paragraphs: [`${data.counterpartName} đã rút yêu cầu đặt ${stay}. Bạn không cần làm gì thêm.`],
          actionLabel: viewLabel,
        };
  }
  if (data.cancelledBy === 'host') {
    return forGuest
      ? {
          subject: 'Host đã hủy đặt phòng',
          heading: 'Rất tiếc, host đã hủy đặt phòng của bạn',
          paragraphs: [
            `${data.counterpartName} đã hủy đặt phòng ${stay}. Bạn được hoàn toàn bộ ${money(data.refundAmount)}.`,
            ...hostNote(data.reason, 'host'),
          ],
          actionLabel: 'Xem chi tiết',
        }
      : {
          subject: 'Bạn đã hủy đặt phòng',
          heading: 'Đặt phòng đã được hủy',
          paragraphs: [
            `Bạn đã hủy đặt phòng của ${data.counterpartName} tại ${stay}. Khách được hoàn toàn bộ ${money(data.refundAmount)}.`,
          ],
          actionLabel: viewLabel,
        };
  }
  const refunded = (data.refundAmount ?? 0) > 0;
  return forGuest
    ? {
        subject: 'Bạn đã hủy đặt phòng',
        heading: 'Đặt phòng đã được hủy',
        paragraphs: [
          `Bạn đã hủy đặt phòng ${stay}.`,
          refunded
            ? `Số tiền được hoàn theo chính sách hủy: ${money(data.refundAmount)}.`
            : 'Theo chính sách hủy của chỗ ở, đặt phòng này không được hoàn tiền.',
        ],
        actionLabel: viewLabel,
      }
    : {
        subject: 'Khách đã hủy đặt phòng',
        heading: 'Khách đã hủy đặt phòng',
        paragraphs: [
          `${data.counterpartName} đã hủy đặt phòng ${stay}. Các ngày này đã được mở lại trên lịch.`,
          ...hostNote(data.reason, 'khách'),
        ],
        actionLabel: viewLabel,
      };
}

function identityEmail(
  type: 'IDENTITY_VERIFIED' | 'IDENTITY_REJECTED',
  data: IdentityNotificationData,
): EmailBody {
  if (type === 'IDENTITY_REJECTED') {
    return {
      subject: 'Hồ sơ xác minh danh tính chưa được duyệt',
      heading: 'Hồ sơ xác minh chưa được duyệt',
      paragraphs: [
        'Hồ sơ xác minh danh tính của bạn chưa được duyệt.',
        ...(data.reason ? [`Lý do: ${data.reason}`] : []),
        'Bạn có thể gửi lại hồ sơ với ảnh giấy tờ và ảnh chân dung rõ nét hơn.',
      ],
      actionLabel: 'Gửi lại hồ sơ',
    };
  }
  const base = {
    subject: 'Danh tính của bạn đã được xác minh',
    heading: 'Danh tính đã được xác minh',
  };
  if (data.resume) {
    const { listingTitle, checkIn, checkOut } = data.resume;
    return {
      ...base,
      paragraphs: [
        'Hồ sơ xác minh danh tính của bạn đã được duyệt.',
        `Bạn có thể tiếp tục đặt ${listingTitle} từ ${formatDay(checkIn)} đến ${formatDay(checkOut)}. Các ngày này chưa được giữ chỗ, hãy hoàn tất sớm.`,
      ],
      actionLabel: 'Tiếp tục đặt phòng',
    };
  }
  if (data.publishedListings) {
    return {
      ...base,
      paragraphs: [
        'Hồ sơ xác minh danh tính của bạn đã được duyệt.',
        `${data.publishedListings} chỗ ở đã duyệt của bạn vừa được công khai, khách đã có thể tìm thấy và đặt.`,
      ],
      actionLabel: 'Xem chỗ ở của tôi',
    };
  }
  return {
    ...base,
    paragraphs: ['Hồ sơ xác minh danh tính của bạn đã được duyệt. Giờ bạn có thể đặt phòng trên Beeana.'],
    actionLabel: 'Xem tài khoản',
  };
}

function listingEmail(type: ListingNotificationType, data: ListingNotificationData): EmailBody {
  const title = data.listingTitle;
  switch (type) {
    case 'LISTING_APPROVED':
      return {
        subject: 'Chỗ ở đã được duyệt',
        heading: 'Chỗ ở của bạn đã được duyệt',
        paragraphs: [`${title} đã được duyệt nhưng chỉ được công khai sau khi bạn xác minh danh tính.`],
        actionLabel: 'Xác minh danh tính',
      };
    case 'LISTING_PUBLISHED':
      return {
        subject: 'Chỗ ở đã được công khai',
        heading: 'Chỗ ở của bạn đã được công khai',
        paragraphs: [`${title} đã được công khai. Khách đã có thể tìm thấy và đặt chỗ ở của bạn.`],
        actionLabel: 'Xem trang chỗ ở',
      };
    case 'LISTING_REJECTED':
      return {
        subject: 'Chỗ ở chưa được duyệt',
        heading: 'Chỗ ở của bạn chưa được duyệt',
        paragraphs: [
          `${title} chưa được duyệt.`,
          ...(data.reason ? [`Lý do: ${data.reason}`] : []),
          'Hãy chỉnh sửa theo góp ý rồi gửi duyệt lại.',
        ],
        actionLabel: 'Chỉnh sửa chỗ ở',
      };
    case 'LISTING_SUSPENDED':
      return {
        subject: 'Chỗ ở đã bị tạm ẩn',
        heading: 'Chỗ ở của bạn đã bị tạm ẩn',
        paragraphs: [
          `${title} đã bị tạm ẩn, khách không còn thấy chỗ ở này.`,
          ...(data.reason ? [`Lý do: ${data.reason}`] : []),
          'Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ bộ phận hỗ trợ của Beeana.',
        ],
        actionLabel: 'Xem chỗ ở của tôi',
      };
  }
}

function reviewEmail(type: 'REVIEW_REMINDER' | 'REVIEW_PUBLISHED', data: ReviewNotificationData): EmailBody {
  const forGuest = data.audience === 'guest';
  const stay = `${data.listingTitle} từ ${formatDay(data.checkIn)} đến ${formatDay(data.checkOut)}`;
  const deadline = data.deadline ? formatInstant(data.deadline) : null;
  const rule =
    'Đánh giá của hai bên chỉ hiện ra khi cả hai đã viết, hoặc khi hết hạn. Bạn sửa được bài của mình cho tới lúc đó.';
  if (type === 'REVIEW_PUBLISHED') {
    return {
      subject: `${data.counterpartName} đã đánh giá bạn`,
      heading: forGuest
        ? `Chủ nhà ${data.counterpartName} đã đánh giá bạn`
        : `${data.counterpartName} đã đánh giá chỗ ở của bạn`,
      paragraphs: [
        `Đánh giá về chuyến đi ${stay} giờ đã hiện công khai.`,
        ...(forGuest ? [] : ['Bạn có thể trả lời công khai ngay dưới đánh giá.']),
      ],
      actionLabel: 'Xem đánh giá',
    };
  }
  switch (data.reason) {
    case 'COUNTERPART':
      return {
        subject: `${data.counterpartName} đã viết đánh giá`,
        heading: `${data.counterpartName} đã đánh giá ${forGuest ? 'bạn' : 'chuyến ở của mình'}`,
        paragraphs: [
          `Hãy viết đánh giá của bạn về ${stay} để xem: hai đánh giá sẽ cùng hiện ra khi bạn gửi${
            deadline ? `, hoặc khi hết hạn lúc ${deadline} (giờ Việt Nam)` : ''
          }.`,
        ],
        actionLabel: 'Viết đánh giá',
      };
    case 'FINAL':
      return {
        subject: 'Sắp hết hạn đánh giá',
        heading: forGuest
          ? 'Còn ít ngày để đánh giá chuyến đi'
          : `Còn ít ngày để đánh giá ${data.counterpartName}`,
        paragraphs: [
          `Bạn chưa đánh giá ${forGuest ? 'chuyến đi' : 'khách của chuyến'} ${stay}.${
            deadline ? ` Hạn cuối là ${deadline} (giờ Việt Nam).` : ''
          }`,
          rule,
        ],
        actionLabel: 'Viết đánh giá',
      };
    default:
      return {
        subject: forGuest ? 'Chuyến đi của bạn thế nào?' : `Hãy đánh giá ${data.counterpartName}`,
        heading: forGuest
          ? `Chuyến đi tới ${data.listingTitle} thế nào?`
          : `${data.counterpartName} là vị khách thế nào?`,
        paragraphs: [
          `Chuyến đi ${stay} đã kết thúc.${deadline ? ` Bạn có tới ${deadline} (giờ Việt Nam) để viết đánh giá.` : ''}`,
          rule,
        ],
        actionLabel: 'Viết đánh giá',
      };
  }
}

const ratingFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

/** Số liệu 12 tháng trong email Chủ nhà siêu cấp, vd "Điểm đánh giá 4,9 · 12 chuyến hoàn tất · ..." */
function superhostStatsLine(data: SuperhostNotificationData): string {
  return [
    data.ratingAvg === null ? 'Chưa có đánh giá' : `Điểm đánh giá ${ratingFormat.format(data.ratingAvg)}`,
    `${data.completedStays} chuyến hoàn tất`,
    `Tỷ lệ hủy ${percentFormat.format(data.cancellationRate)}`,
    data.responseRate === null
      ? 'Không có tin cần trả lời'
      : `Tỷ lệ phản hồi ${percentFormat.format(data.responseRate)}`,
  ].join(' · ');
}

function superhostEmail(
  type: 'SUPERHOST_GRANTED' | 'SUPERHOST_REVOKED',
  data: SuperhostNotificationData,
): EmailBody {
  const period = `Trong 12 tháng tính đến ${formatDay(data.periodEnd)}`;
  if (type === 'SUPERHOST_GRANTED') {
    return {
      subject: 'Chúc mừng, bạn đã là Chủ nhà siêu cấp',
      heading: 'Bạn đã là Chủ nhà siêu cấp',
      paragraphs: [
        `${period}, bạn đã đạt mọi tiêu chí Chủ nhà siêu cấp.`,
        superhostStatsLine(data),
        'Huy hiệu Chủ nhà siêu cấp giờ hiện trên hồ sơ và các chỗ ở của bạn.',
      ],
      actionLabel: 'Xem tiến độ',
    };
  }
  return {
    subject: 'Bạn chưa giữ được danh hiệu Chủ nhà siêu cấp',
    heading: 'Huy hiệu Chủ nhà siêu cấp đã được gỡ',
    paragraphs: [
      `${period}, bạn chưa đạt đủ tiêu chí Chủ nhà siêu cấp nên huy hiệu tạm thời được gỡ.`,
      superhostStatsLine(data),
      'Đợt xét tiếp theo diễn ra vào đầu quý sau. Đạt đủ tiêu chí là bạn có lại huy hiệu.',
    ],
    actionLabel: 'Xem tiêu chí',
  };
}
