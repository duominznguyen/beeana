import { Module } from '@nestjs/common';
import { AmenitiesController } from './amenities.controller.js';
import { AmenitiesService } from './amenities.service.js';
import { HostListingsController } from './host-listings.controller.js';
import { HostListingsService } from './host-listings.service.js';
import { ListingCalendarService } from './listing-calendar.service.js';
import { ListingPhotosService } from './listing-photos.service.js';
import { ListingMapper } from './listing.mapper.js';

@Module({
  controllers: [HostListingsController, AmenitiesController],
  providers: [
    AmenitiesService,
    HostListingsService,
    ListingCalendarService,
    ListingMapper,
    ListingPhotosService,
  ],
  exports: [ListingMapper],
})
export class ListingsModule {}
