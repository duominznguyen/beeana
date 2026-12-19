import { bestDiscount, newListingPromoPercent, quoteStay, type PricedListing, type PricingRules } from './quote-stay.js';

const rules: PricingRules = {
  weeklyMinNights: 7,
  monthlyMinNights: 28,
  newListingPromo: { percent: 20, bookings: 3 },
};

const listing = (overrides: Partial<PricedListing> = {}): PricedListing => ({
  currency: 'VND',
  basePrice: 1_000_000,
  weeklyDiscountPercent: null,
  monthlyDiscountPercent: null,
  newListingPromoEnabled: false,
  confirmedBookings: 0,
  ...overrides,
});

describe('quoteStay', () => {
  it('cộng giá từng đêm, dùng giá riêng của ngày nếu có, ngày trả phòng không tính', () => {
    const quote = quoteStay(
      listing(),
      rules,
      '2027-03-05',
      '2027-03-08',
      new Map([
        ['2027-03-06', 1_500_000],
        ['2027-03-08', 9_000_000],
      ]),
    );
    expect(quote.nights).toBe(3);
    expect(quote.nightlyRates).toEqual([
      { date: '2027-03-05', price: 1_000_000 },
      { date: '2027-03-06', price: 1_500_000 },
      { date: '2027-03-07', price: 1_000_000 },
    ]);
    expect(quote.subtotal).toBe(3_500_000);
    expect(quote.discount).toBeNull();
    expect(quote.total).toBe(3_500_000);
    expect(quote.currency).toBe('VND');
  });

  it('giảm giá theo tuần từ đúng 7 đêm', () => {
    const weekly = listing({ weeklyDiscountPercent: 10 });
    expect(quoteStay(weekly, rules, '2027-03-01', '2027-03-07').discount).toBeNull();
    const quote = quoteStay(weekly, rules, '2027-03-01', '2027-03-08');
    expect(quote.discount).toEqual({ type: 'WEEKLY', percent: 10, amount: 700_000 });
    expect(quote.total).toBe(6_300_000);
  });

  it('từ 28 đêm chỉ áp dụng mức cao nhất giữa tuần và tháng, không cộng dồn', () => {
    const both = listing({ weeklyDiscountPercent: 10, monthlyDiscountPercent: 25 });
    expect(quoteStay(both, rules, '2027-03-01', '2027-03-28').discount?.type).toBe('WEEKLY');
    const quote = quoteStay(both, rules, '2027-03-01', '2027-03-29');
    expect(quote.discount).toEqual({ type: 'MONTHLY', percent: 25, amount: 7_000_000 });
    expect(quote.total).toBe(21_000_000);

    // Giảm theo tuần cao hơn theo tháng thì vẫn lấy theo tuần
    const weeklyHigher = listing({ weeklyDiscountPercent: 30, monthlyDiscountPercent: 20 });
    expect(quoteStay(weeklyHigher, rules, '2027-03-01', '2027-03-31').discount?.type).toBe('WEEKLY');
  });

  it('khuyến mãi khai trương cho 3 booking đầu, so với các mức khác lấy mức cao nhất', () => {
    const promo = listing({ newListingPromoEnabled: true, weeklyDiscountPercent: 15 });
    expect(quoteStay(promo, rules, '2027-03-01', '2027-03-03').discount).toEqual({
      type: 'NEW_LISTING',
      percent: 20,
      amount: 400_000,
    });
    expect(quoteStay(promo, rules, '2027-03-01', '2027-03-08').discount?.type).toBe('NEW_LISTING');
    expect(
      quoteStay({ ...promo, confirmedBookings: 2 }, rules, '2027-03-01', '2027-03-03').discount?.type,
    ).toBe('NEW_LISTING');
    // Đã đủ 3 booking: hết suất, quay về giảm theo tuần
    const used = { ...promo, confirmedBookings: 3 };
    expect(quoteStay(used, rules, '2027-03-01', '2027-03-03').discount).toBeNull();
    expect(quoteStay(used, rules, '2027-03-01', '2027-03-08').discount?.type).toBe('WEEKLY');
  });

  it('hai mức bằng nhau thì ưu tiên tháng, rồi tuần, rồi khai trương', () => {
    const tie = listing({ weeklyDiscountPercent: 20, monthlyDiscountPercent: 20, newListingPromoEnabled: true });
    expect(bestDiscount(tie, rules, 30)?.type).toBe('MONTHLY');
    expect(bestDiscount(tie, rules, 10)?.type).toBe('WEEKLY');
    expect(bestDiscount(tie, rules, 2)?.type).toBe('NEW_LISTING');
  });

  it('làm tròn tiền giảm tới đồng', () => {
    const quote = quoteStay(listing({ basePrice: 333_333, weeklyDiscountPercent: 7 }), rules, '2027-03-01', '2027-03-08');
    // 2 333 331 × 7% = 163 333,17
    expect(quote.subtotal).toBe(2_333_331);
    expect(quote.discount?.amount).toBe(163_333);
    expect(quote.total).toBe(2_169_998);
  });

  it('theo đúng số đêm tối thiểu trong cấu hình', () => {
    const custom = { ...rules, weeklyMinNights: 5 };
    expect(quoteStay(listing({ weeklyDiscountPercent: 10 }), custom, '2027-03-01', '2027-03-06').discount?.type).toBe(
      'WEEKLY',
    );
  });

  it('báo lỗi khi ngày trả phòng không sau ngày nhận phòng', () => {
    expect(() => quoteStay(listing(), rules, '2027-03-05', '2027-03-05')).toThrow(RangeError);
  });
});

describe('newListingPromoPercent', () => {
  it('null khi host không bật hoặc khuyến mãi bị tắt trong cấu hình', () => {
    expect(newListingPromoPercent(listing(), rules)).toBeNull();
    expect(
      newListingPromoPercent(listing({ newListingPromoEnabled: true }), {
        ...rules,
        newListingPromo: { percent: 0, bookings: 3 },
      }),
    ).toBeNull();
    expect(newListingPromoPercent(listing({ newListingPromoEnabled: true }), rules)).toBe(20);
  });
});
