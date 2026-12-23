import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  calendarQuerySchema,
  searchListingsQuerySchema,
  stayQuoteQuerySchema,
  type CalendarQuery,
  type SearchListingsQuery,
  type StayQuoteQuery,
} from '@beeana/shared';
import { PublicListingsService } from './public-listings.service.js';

const uuid = new ParseUUIDPipe();

/**
 * Khách tìm và xem listing (G1, G2, G3), không cần đăng nhập. Kéo bản đồ là một lần tìm,
 * nên giới hạn cao hơn mức mặc định.
 */
@Public()
@Throttle({ default: { limit: 120, ttl: minutes(1) } })
@Controller('listings')
export class PublicListingsController {
  constructor(private readonly listings: PublicListingsService) {}

  // Khai báo trước ":id" để "search", "sitemap" không bị hiểu là một id
  @Get('search')
  search(@Query({ schema: searchListingsQuerySchema }) query: SearchListingsQuery) {
    return this.listings.search(query);
  }

  /** Chỗ ở đang hiển thị cho sitemap.xml của web */
  @Get('sitemap')
  sitemap() {
    return this.listings.sitemap();
  }

  @Get(':id')
  detail(@Param('id', uuid) id: string) {
    return this.listings.detail(id);
  }

  @Get(':id/availability')
  availability(@Param('id', uuid) id: string, @Query({ schema: calendarQuerySchema }) query: CalendarQuery) {
    return this.listings.availability(id, query);
  }

  @Get(':id/quote')
  quote(@Param('id', uuid) id: string, @Query({ schema: stayQuoteQuerySchema }) query: StayQuoteQuery) {
    return this.listings.quote(id, query);
  }
}
