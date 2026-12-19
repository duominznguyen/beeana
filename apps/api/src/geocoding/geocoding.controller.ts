import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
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
 * Tìm địa chỉ cho bước "Vị trí" khi đăng chỗ ở và ô điểm đến khi khách tìm chỗ ở.
 * Gợi ý (Photon) mở cho khách chưa đăng nhập; tra địa chỉ từ tọa độ (Nominatim, tối đa 1 request/giây)
 * chỉ host dùng nên cần đăng nhập. Cả hai có giới hạn theo IP để API của Beeana không thành proxy
 * miễn phí tới các dịch vụ này.
 */
@Can.Anyone()
@Throttle({ default: { limit: 60, ttl: minutes(1) } })
@Controller('geocoding')
export class GeocodingController {
  constructor(private readonly geocodingService: GeocodingService) {}

  @Public()
  @Get('search')
  search(@Query({ schema: geocodingSearchSchema }) query: GeocodingSearchQuery) {
    return this.geocodingService.search(query.q);
  }

  @Get('reverse')
  async reverse(@Query({ schema: geocodingReverseSchema }) query: GeocodingReverseQuery) {
    return { result: await this.geocodingService.reverse(query.lat, query.lng) };
  }
}
