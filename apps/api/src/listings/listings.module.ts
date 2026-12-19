import { Module } from '@nestjs/common';
import { AmenitiesController } from './amenities.controller.js';
import { AmenitiesService } from './amenities.service.js';
import { HostListingsController } from './host-listings.controller.js';
import { HostListingsService } from './host-listings.service.js';
import { ListingCalendarService } from './listing-calendar.service.js';
import { ListingPhotosService } from './listing-photos.service.js';
import { ListingMapper } from './listing.mapper.js';
import { PublicListingMapper } from './public-listing.mapper.js';
import { PublicListingsController } from './public-listings.controller.js';
import { PublicListingsService } from './public-listings.service.js';
import { PricingModule } from '../pricing/pricing.module.js';

@Module({
  imports: [PricingModule],
  controllers: [HostListingsController, AmenitiesController, PublicListingsController],
  providers: [
    AmenitiesService,
    HostListingsService,
    ListingCalendarService,
    ListingMapper,
    ListingPhotosService,
    PublicListingMapper,
    PublicListingsService,
  ],
  exports: [ListingMapper, PublicListingMapper],
})
export class ListingsModule {}
