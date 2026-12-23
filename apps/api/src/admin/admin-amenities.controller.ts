import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  createAmenityGroupSchema,
  createAmenitySchema,
  reorderSchema,
  updateAmenityGroupSchema,
  updateAmenitySchema,
  type AdminAmenityGroup,
  type CreateAmenityGroupInput,
  type CreateAmenityInput,
  type ReorderInput,
  type UpdateAmenityGroupInput,
  type UpdateAmenityInput,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { AdminPolicy } from './admin.policy.js';
import { AdminAmenitiesService } from './admin-amenities.service.js';

const uuid = new ParseUUIDPipe();

/** Mọi thao tác trả lại toàn bộ danh sách để trang quản lý hiện đúng thứ tự mới */
@Can(AdminPolicy, 'manageAmenities')
@Controller('admin')
export class AdminAmenitiesController {
  constructor(private readonly amenities: AdminAmenitiesService) {}

  @Get('amenities')
  list(): Promise<AdminAmenityGroup[]> {
    return this.amenities.list();
  }

  @Post('amenity-groups')
  createGroup(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: createAmenityGroupSchema }) body: CreateAmenityGroupInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.createGroup(admin.id, body);
  }

  @Put('amenity-groups/order')
  reorderGroups(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: reorderSchema }) body: ReorderInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.reorderGroups(admin.id, body.ids);
  }

  @Patch('amenity-groups/:id')
  updateGroup(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: updateAmenityGroupSchema }) body: UpdateAmenityGroupInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.updateGroup(admin.id, id, body);
  }

  @Delete('amenity-groups/:id')
  deleteGroup(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<AdminAmenityGroup[]> {
    return this.amenities.deleteGroup(admin.id, id);
  }

  @Put('amenity-groups/:id/order')
  reorderAmenities(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: reorderSchema }) body: ReorderInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.reorderAmenities(admin.id, id, body.ids);
  }

  @Post('amenities')
  createAmenity(
    @CurrentUser() admin: AuthUser,
    @Body({ schema: createAmenitySchema }) body: CreateAmenityInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.createAmenity(admin.id, body);
  }

  @Patch('amenities/:id')
  updateAmenity(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: updateAmenitySchema }) body: UpdateAmenityInput,
  ): Promise<AdminAmenityGroup[]> {
    return this.amenities.updateAmenity(admin.id, id, body);
  }

  @Delete('amenities/:id')
  deleteAmenity(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<AdminAmenityGroup[]> {
    return this.amenities.deleteAmenity(admin.id, id);
  }
}
