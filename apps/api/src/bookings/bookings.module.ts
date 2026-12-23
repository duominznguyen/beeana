import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { BookingCheckoutService } from './booking-checkout.service.js';
import { BookingEvents } from './booking-events.js';
import { BookingTransitionsService } from './booking-transitions.service.js';
import { BookingMapper } from './booking.mapper.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsJobs } from './bookings.jobs.js';
import { HostReservationsController } from './host-reservations.controller.js';
import { HostReservationsService } from './host-reservations.service.js';
import { MockGatewayController } from './mock-gateway.controller.js';
import { TripsController } from './trips.controller.js';
import { TripsService } from './trips.service.js';

@Module({
  imports: [
    ListingsModule,
    PricingModule,
    PaymentsModule,
    NotificationsModule,
    MessagingModule,
    ReviewsModule,
  ],
  controllers: [BookingsController, MockGatewayController, TripsController, HostReservationsController],
  providers: [
    BookingMapper,
    BookingEvents,
    BookingCheckoutService,
    BookingTransitionsService,
    TripsService,
    HostReservationsService,
    BookingsJobs,
  ],
  exports: [BookingMapper],
})
export class BookingsModule {}
