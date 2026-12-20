import { SETTING_DEFAULTS } from '../settings/setting-defaults.js';
import { hostEarnings, refundFor, refundSchedule, type RefundInput } from './cancellation.js';

const policies = SETTING_DEFAULTS['cancellation.policies'];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** 14:00 ngày 10/03/2027 giờ Việt Nam */
const checkInAt = new Date('2027-03-10T07:00:00Z');
const before = (ms: number) => new Date(checkInAt.getTime() - ms);

/** 3 đêm, mỗi đêm 1.000.000đ, giảm 10% theo tuần → khách trả 2.700.000đ */
const input = (overrides: Partial<RefundInput> = {}): RefundInput => ({
  total: 2_700_000,
  subtotal: 3_000_000,
  firstNightPrice: 1_000_000,
  checkInAt,
  bookedAt: new Date('2027-01-01T00:00:00Z'),
  ...overrides,
});

describe('refundFor', () => {
  describe('Flexible', () => {
    it('hoàn 100% khi hủy đúng 24 giờ trước giờ nhận phòng', () => {
      expect(refundFor(input(), policies.FLEXIBLE, before(24 * HOUR))).toEqual({
        refundPercent: 100,
        excludesFirstNight: false,
        refundAmount: 2_700_000,
      });
    });

    it('dưới 24 giờ: hoàn tất cả trừ đêm đầu, phần đêm đầu đã tính mức giảm', () => {
      // Đêm đầu sau giảm 10% = 900.000đ
      expect(refundFor(input(), policies.FLEXIBLE, before(24 * HOUR - 1))).toEqual({
        refundPercent: 100,
        excludesFirstNight: true,
        refundAmount: 1_800_000,
      });
    });

    it('kỳ ở một đêm hủy sát ngày thì không được hoàn', () => {
      const oneNight = input({ total: 1_000_000, subtotal: 1_000_000, firstNightPrice: 1_000_000 });
      expect(refundFor(oneNight, policies.FLEXIBLE, before(HOUR))?.refundAmount).toBe(0);
    });

    it('từ giờ nhận phòng trở đi thì không hủy được', () => {
      expect(refundFor(input(), policies.FLEXIBLE, checkInAt)).toBeNull();
      expect(refundFor(input(), policies.FLEXIBLE, new Date(checkInAt.getTime() + HOUR))).toBeNull();
    });
  });

  describe('Moderate', () => {
    it('hoàn 100% khi còn đủ 5 ngày, 50% khi còn ít hơn', () => {
      expect(refundFor(input(), policies.MODERATE, before(5 * DAY))?.refundAmount).toBe(2_700_000);
      expect(refundFor(input(), policies.MODERATE, before(5 * DAY - 1))).toEqual({
        refundPercent: 50,
        excludesFirstNight: false,
        refundAmount: 1_350_000,
      });
    });

    it('làm tròn tới đồng', () => {
      expect(refundFor(input({ total: 1_000_001 }), policies.MODERATE, before(HOUR))?.refundAmount).toBe(500_001);
    });
  });

  describe('Firm', () => {
    it('100% khi còn đủ 30 ngày, 50% từ 7 tới 30 ngày, không hoàn khi dưới 7 ngày', () => {
      expect(refundFor(input(), policies.FIRM, before(30 * DAY))?.refundPercent).toBe(100);
      expect(refundFor(input(), policies.FIRM, before(30 * DAY - 1))?.refundPercent).toBe(50);
      expect(refundFor(input(), policies.FIRM, before(7 * DAY))?.refundPercent).toBe(50);
      expect(refundFor(input(), policies.FIRM, before(7 * DAY - 1))).toEqual({
        refundPercent: 0,
        excludesFirstNight: false,
        refundAmount: 0,
      });
    });
  });

  describe('Strict', () => {
    it('hoàn 100% khi hủy trong 48 giờ sau khi đặt và còn ít nhất 14 ngày', () => {
      const bookedAt = before(20 * DAY);
      const at = new Date(bookedAt.getTime() + 48 * HOUR);
      expect(refundFor(input({ bookedAt }), policies.STRICT, at)?.refundPercent).toBe(100);
    });

    it('quá 48 giờ sau khi đặt thì theo mức thường: 50% khi còn từ 7 ngày', () => {
      const bookedAt = before(20 * DAY);
      const at = new Date(bookedAt.getTime() + 48 * HOUR + 1);
      expect(refundFor(input({ bookedAt }), policies.STRICT, at)?.refundPercent).toBe(50);
    });

    it('đặt khi còn dưới 14 ngày thì không có 48 giờ hủy miễn phí', () => {
      const bookedAt = before(10 * DAY);
      const at = new Date(bookedAt.getTime() + HOUR);
      expect(refundFor(input({ bookedAt }), policies.STRICT, at)?.refundPercent).toBe(50);
    });

    it('dưới 7 ngày thì không hoàn', () => {
      expect(refundFor(input(), policies.STRICT, before(6 * DAY))?.refundAmount).toBe(0);
    });
  });
});

describe('refundSchedule', () => {
  const summary = (periods: ReturnType<typeof refundSchedule>) =>
    periods.map((period) => ({
      until: period.until.toISOString(),
      percent: period.refundPercent,
      excludesFirstNight: period.excludesFirstNight,
      amount: period.refundAmount,
    }));

  it('Firm đặt khi còn 40 ngày: ba khoảng 100%, 50%, 0%', () => {
    const now = before(40 * DAY);
    expect(summary(refundSchedule(input({ bookedAt: now }), policies.FIRM, now))).toEqual([
      { until: before(30 * DAY).toISOString(), percent: 100, excludesFirstNight: false, amount: 2_700_000 },
      { until: before(7 * DAY).toISOString(), percent: 50, excludesFirstNight: false, amount: 1_350_000 },
      { until: checkInAt.toISOString(), percent: 0, excludesFirstNight: false, amount: 0 },
    ]);
  });

  it('Flexible còn 3 ngày: hoàn đủ tới 24 giờ trước, sau đó trừ đêm đầu', () => {
    const now = before(3 * DAY);
    expect(summary(refundSchedule(input({ bookedAt: now }), policies.FLEXIBLE, now))).toEqual([
      { until: before(DAY).toISOString(), percent: 100, excludesFirstNight: false, amount: 2_700_000 },
      { until: checkInAt.toISOString(), percent: 100, excludesFirstNight: true, amount: 1_800_000 },
    ]);
  });

  it('Strict đặt khi còn 20 ngày: 48 giờ hoàn đủ, rồi 50% tới 7 ngày trước', () => {
    const now = before(20 * DAY);
    expect(summary(refundSchedule(input({ bookedAt: now }), policies.STRICT, now))).toEqual([
      { until: new Date(now.getTime() + 48 * HOUR).toISOString(), percent: 100, excludesFirstNight: false, amount: 2_700_000 },
      { until: before(7 * DAY).toISOString(), percent: 50, excludesFirstNight: false, amount: 1_350_000 },
      { until: checkInAt.toISOString(), percent: 0, excludesFirstNight: false, amount: 0 },
    ]);
  });

  it('Strict đặt khi còn 15 ngày: hoàn đủ chỉ tới mốc 14 ngày trước', () => {
    const now = before(15 * DAY);
    expect(summary(refundSchedule(input({ bookedAt: now }), policies.STRICT, now))[0]).toEqual({
      until: before(14 * DAY).toISOString(),
      percent: 100,
      excludesFirstNight: false,
      amount: 2_700_000,
    });
  });

  it('Moderate còn 2 ngày: chỉ còn một khoảng 50%', () => {
    const now = before(2 * DAY);
    expect(summary(refundSchedule(input(), policies.MODERATE, now))).toEqual([
      { until: checkInAt.toISOString(), percent: 50, excludesFirstNight: false, amount: 1_350_000 },
    ]);
  });

  it('đã tới giờ nhận phòng thì không còn khoảng nào', () => {
    expect(refundSchedule(input(), policies.FLEXIBLE, checkInAt)).toEqual([]);
  });
});

describe('hostEarnings', () => {
  it('phí host 15% trên số khách trả khi không hoàn tiền', () => {
    expect(hostEarnings(2_700_000, 0, 1500)).toEqual({ hostFeeAmount: 405_000, hostPayout: 2_295_000 });
  });

  it('hoàn một phần thì phí tính trên phần khách thực trả', () => {
    expect(hostEarnings(2_700_000, 1_350_000, 1500)).toEqual({ hostFeeAmount: 202_500, hostPayout: 1_147_500 });
  });

  it('hoàn 100% thì phí bằng 0 và host không nhận gì', () => {
    expect(hostEarnings(2_700_000, 2_700_000, 1500)).toEqual({ hostFeeAmount: 0, hostPayout: 0 });
  });

  it('làm tròn phí tới đồng, phần còn lại thuộc về host', () => {
    expect(hostEarnings(1_000_001, 0, 1500)).toEqual({ hostFeeAmount: 150_000, hostPayout: 850_001 });
  });
});
