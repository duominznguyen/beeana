import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  calendarQuerySchema,
  calendarUpdateSchema,
  listingAmenitiesSchema,
  listingBookingSchema,
  listingCapacitySchema,
  listingDescriptionSchema,
  listingLocationSchema,
  listingPhotoConfirmSchema,
  listingPhotoOrderSchema,
  listingPhotoUploadSchema,
  listingPricingSchema,
  listingRulesSchema,
  listingTypeSchema,
  type CalendarQuery,
  type CalendarUpdateInput,
  type ImageUploadRequest,
  type ListingPhotoConfirmInput,
  type ListingPhotoOrderInput,
} from '@beeana/shared';
import type { z } from 'zod';
import type { AuthUser } from '../auth/auth-user.js';
import { HostListingsService } from './host-listings.service.js';
import { ListingCalendarService } from './listing-calendar.service.js';
import { ListingPhotosService } from './listing-photos.service.js';

const uuid = new ParseUUIDPipe();

/**
 * Khu vực host (H1, H2, H3). Ai đăng nhập cũng làm host được; mỗi người chỉ thấy và sửa
 * listing của chính mình (listing của người khác trả 404).
 */
@Can.Anyone()
@Controller('host')
export class HostListingsController {
  constructor(
    private readonly listings: HostListingsService,
    private readonly photos: ListingPhotosService,
    private readonly calendar: ListingCalendarService,
  ) {}

  /** Trang "Hôm nay": danh sách listing, trạng thái xác minh, cấu hình khuyến mãi */
  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.listings.overview(user);
  }

  /** Tạo listing nháp mới, rồi đi qua từng bước của wizard */
  @Post('listings')
  create(@CurrentUser() user: AuthUser) {
    return this.listings.create(user.id);
  }

  @Get('listings/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.listings.get(user.id, id);
  }

  @Delete('listings/:id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.listings.remove(user.id, id);
  }

  // Các bước của wizard: mỗi bước lưu nháp riêng

  @Patch('listings/:id/type')
  updateType(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingTypeSchema }) body: z.output<typeof listingTypeSchema>,
  ) {
    return this.listings.updateType(user.id, id, body);
  }

  @Patch('listings/:id/location')
  updateLocation(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingLocationSchema }) body: z.output<typeof listingLocationSchema>,
  ) {
    return this.listings.updateLocation(user.id, id, body);
  }

  @Patch('listings/:id/capacity')
  updateCapacity(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingCapacitySchema }) body: z.output<typeof listingCapacitySchema>,
  ) {
    return this.listings.updateCapacity(user.id, id, body);
  }

  @Patch('listings/:id/amenities')
  updateAmenities(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingAmenitiesSchema }) body: z.output<typeof listingAmenitiesSchema>,
  ) {
    return this.listings.updateAmenities(user.id, id, body);
  }

  @Patch('listings/:id/description')
  updateDescription(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingDescriptionSchema }) body: z.output<typeof listingDescriptionSchema>,
  ) {
    return this.listings.updateDescription(user.id, id, body);
  }

  @Patch('listings/:id/pricing')
  updatePricing(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingPricingSchema }) body: z.output<typeof listingPricingSchema>,
  ) {
    return this.listings.updatePricing(user.id, id, body);
  }

  @Patch('listings/:id/booking')
  updateBooking(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingBookingSchema }) body: z.output<typeof listingBookingSchema>,
  ) {
    return this.listings.updateBooking(user.id, id, body);
  }

  @Patch('listings/:id/rules')
  updateRules(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingRulesSchema }) body: z.output<typeof listingRulesSchema>,
  ) {
    return this.listings.updateRules(user.id, id, body);
  }

  // Ảnh

  /** Bước 1: xin URL ký sẵn để upload một ảnh */
  @Post('listings/:id/photos/uploads')
  createPhotoUpload(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingPhotoUploadSchema }) body: ImageUploadRequest,
  ) {
    return this.photos.createUpload(user.id, id, body);
  }

  /** Bước 2: PUT ảnh lên xong thì báo key để gắn vào listing */
  @Post('listings/:id/photos')
  confirmPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingPhotoConfirmSchema }) body: ListingPhotoConfirmInput,
  ) {
    return this.photos.confirm(user.id, id, body);
  }

  @Put('listings/:id/photos/order')
  reorderPhotos(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: listingPhotoOrderSchema }) body: ListingPhotoOrderInput,
  ) {
    return this.photos.reorder(user.id, id, body.photoIds);
  }

  @Delete('listings/:id/photos/:photoId')
  removePhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('photoId', uuid) photoId: string,
  ) {
    return this.photos.remove(user.id, id, photoId);
  }

  // Vòng đời

  @Post('listings/:id/submit')
  @HttpCode(200)
  submit(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.listings.submit(user, id);
  }

  @Post('listings/:id/unlist')
  @HttpCode(200)
  unlist(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.listings.unlist(user.id, id);
  }

  @Post('listings/:id/relist')
  @HttpCode(200)
  relist(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.listings.relist(user.id, id);
  }

  // Lịch & giá

  @Get('listings/:id/calendar')
  getCalendar(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Query({ schema: calendarQuerySchema }) query: CalendarQuery,
  ) {
    return this.calendar.get(user.id, id, query);
  }

  @Put('listings/:id/calendar')
  updateCalendar(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: calendarUpdateSchema }) body: CalendarUpdateInput,
  ) {
    return this.calendar.update(user.id, id, body);
  }
}
