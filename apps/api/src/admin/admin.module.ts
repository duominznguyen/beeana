import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminAmenitiesController } from './admin-amenities.controller.js';
import { AdminAmenitiesService } from './admin-amenities.service.js';
import { AdminBookingsController } from './admin-bookings.controller.js';
import { AdminBookingsService } from './admin-bookings.service.js';
import { AdminIdentityController } from './admin-identity.controller.js';
import { AdminIdentityService } from './admin-identity.service.js';
import { AdminListingsController } from './admin-listings.controller.js';
import { AdminListingsService } from './admin-listings.service.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminSettingsController } from './admin-settings.controller.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';

@Module({
  imports: [UsersModule, ListingsModule, NotificationsModule],
  controllers: [
    AdminOverviewController,
    AdminUsersController,
    AdminListingsController,
    AdminIdentityController,
    AdminBookingsController,
    AdminSettingsController,
    AdminAmenitiesController,
  ],
  providers: [
    AdminPolicy,
    AdminUsersService,
    AdminListingsService,
    AdminIdentityService,
    AdminBookingsService,
    AdminAmenitiesService,
  ],
})
export class AdminModule {}
