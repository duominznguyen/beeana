import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { Throttle, minutes } from '@nestjs/throttler';
import {
  geocodingReverseSchema,
  geocodingSearchSchema,
  type GeocodingReverseQuery,
  type GeocodingSearchQuery,
} from '@beeana/shared';
import { GeocodingService } from './geocoding.service.js';

/**
 * Tìm địa chỉ cho bước "Vị trí" khi đăng chỗ ở. Cần đăng nhập, để không ai dùng API của Beeana
 * làm proxy miễn phí tới Photon/Nominatim (làm IP của Beeana bị chặn).
 */
@Can.Anyone()
@Throttle({ default: { limit: 60, ttl: minutes(1) } })
@Controller('geocoding')
export class GeocodingController {
  constructor(private readonly geocodingService: GeocodingService) {}

  @Get('search')
  search(@Query({ schema: geocodingSearchSchema }) query: GeocodingSearchQuery) {
    return this.geocodingService.search(query.q);
  }

  @Get('reverse')
  async reverse(@Query({ schema: geocodingReverseSchema }) query: GeocodingReverseQuery) {
    return { result: await this.geocodingService.reverse(query.lat, query.lng) };
  }
}
