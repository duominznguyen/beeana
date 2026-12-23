import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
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
import { AdminAuditController } from './admin-audit.controller.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminSettingsController } from './admin-settings.controller.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';

@Module({
  imports: [UsersModule, ListingsModule, NotificationsModule, ReviewsModule, MessagingModule],
  controllers: [
    AdminDashboardController,
    AdminUsersController,
    AdminListingsController,
    AdminIdentityController,
    AdminBookingsController,
    AdminSettingsController,
    AdminAmenitiesController,
    AdminReportsController,
    AdminAuditController,
  ],
  providers: [
    AdminPolicy,
    AdminUsersService,
    AdminListingsService,
    AdminIdentityService,
    AdminBookingsService,
    AdminAmenitiesService,
    AdminReportsService,
    AdminDashboardService,
    AdminAuditService,
  ],
})
export class AdminModule {}
