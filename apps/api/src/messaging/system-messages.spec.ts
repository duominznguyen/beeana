import { SYSTEM_MESSAGE_EVENTS } from '@beeana/shared';
import { systemMessageBody, systemMessageData, type SystemMessageBooking } from './system-messages.js';

const booking: SystemMessageBooking = {
  id: 'b1',
  code: 'BNA0000001',
  checkIn: new Date('2027-01-04T00:00:00Z'),
  checkOut: new Date('2027-01-06T00:00:00Z'),
  guestCount: 2,
  listingId: 'l1',
  guestId: 'g1',
  hostId: 'h1',
  guestMessage: null,
};

describe('systemMessageData', () => {
  it('snapshots the booking and only the details the event has', () => {
    expect(systemMessageData(booking, 'BOOKING_CONFIRMED')).toEqual({
      event: 'BOOKING_CONFIRMED',
      bookingId: 'b1',
      code: 'BNA0000001',
      checkIn: '2027-01-04',
      checkOut: '2027-01-06',
      guestCount: 2,
    });
    expect(
      systemMessageData(booking, 'CANCELLED_BY_GUEST', {
        currency: 'VND',
        refundAmount: 500_000,
        reason: null,
      }),
    ).toMatchObject({ currency: 'VND', refundAmount: 500_000 });
    expect(systemMessageData(booking, 'REQUEST_DECLINED', { reason: null })).not.toHaveProperty('reason');
  });
});

describe('systemMessageBody', () => {
  it('words every event in neutral Vietnamese', () => {
    for (const event of SYSTEM_MESSAGE_EVENTS) {
      expect(systemMessageBody(systemMessageData(booking, event))).toContain('BNA0000001');
    }
  });

  it('includes the response deadline, the refund and the reason', () => {
    expect(
      systemMessageBody(
        systemMessageData(booking, 'BOOKING_REQUESTED', { expiresAt: '2027-01-01T03:00:00Z' }),
      ),
    ).toContain('trước 10:00 01/01/2027');
    const cancelled = systemMessageBody(
      systemMessageData(booking, 'CANCELLED_BY_HOST', {
        currency: 'VND',
        refundAmount: 2_000_000,
        reason: 'Mất điện',
      }),
    );
    expect(cancelled).toContain('2.000.000');
    expect(cancelled).toContain('Lý do: Mất điện');
  });
});
