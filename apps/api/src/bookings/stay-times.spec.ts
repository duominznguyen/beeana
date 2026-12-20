import { generateBookingCode, BOOKING_CODE_PATTERN } from './booking-code.js';
import { stayInstants } from './stay-times.js';

describe('stayInstants', () => {
  it('đổi giờ nhận/trả phòng theo giờ Việt Nam sang thời điểm UTC', () => {
    const { checkInAt, checkOutAt } = stayInstants(
      { timezone: 'Asia/Ho_Chi_Minh', checkInStartTime: '15:00', checkOutTime: '11:00' },
      '2027-01-04',
      '2027-01-06',
    );
    expect(checkInAt.toISOString()).toBe('2027-01-04T08:00:00.000Z');
    expect(checkOutAt.toISOString()).toBe('2027-01-06T04:00:00.000Z');
  });

  it('listing chưa đặt giờ thì dùng 14:00 nhận phòng, 12:00 trả phòng', () => {
    const { checkInAt, checkOutAt } = stayInstants(
      { timezone: 'Asia/Ho_Chi_Minh', checkInStartTime: null, checkOutTime: null },
      '2027-01-04',
      '2027-01-05',
    );
    expect(checkInAt.toISOString()).toBe('2027-01-04T07:00:00.000Z');
    expect(checkOutAt.toISOString()).toBe('2027-01-05T05:00:00.000Z');
  });

  it('nhận phòng sau nửa đêm theo giờ địa phương vẫn đúng ngày', () => {
    const { checkInAt } = stayInstants(
      { timezone: 'Asia/Ho_Chi_Minh', checkInStartTime: '00:30', checkOutTime: '12:00' },
      '2027-01-01',
      '2027-01-02',
    );
    expect(checkInAt.toISOString()).toBe('2026-12-31T17:30:00.000Z');
  });
});

describe('generateBookingCode', () => {
  it('có tiền tố BNA và 7 ký tự base32 Crockford', () => {
    for (let i = 0; i < 50; i++) {
      expect(generateBookingCode()).toMatch(BOOKING_CODE_PATTERN);
    }
  });

  it('ánh xạ từng byte ngẫu nhiên sang một ký tự', () => {
    expect(generateBookingCode(() => Uint8Array.from([0, 1, 10, 18, 31, 32, 255]))).toBe('BNA01AJZ0Z');
  });
});
