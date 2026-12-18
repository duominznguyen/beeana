import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { AmenitiesService } from './amenities.service.js';

@Public()
@Controller('amenities')
export class AmenitiesController {
  constructor(private readonly amenitiesService: AmenitiesService) {}

  /** Danh sách tiện nghi cho wizard và bộ lọc tìm kiếm */
  @Get()
  list() {
    return this.amenitiesService.listGroups();
  }
}
