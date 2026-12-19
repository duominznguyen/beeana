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
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  createWishlistSchema,
  renameWishlistSchema,
  wishlistsQuerySchema,
  type CreateWishlistInput,
  type RenameWishlistInput,
  type WishlistsQuery,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { WishlistsService } from './wishlists.service.js';

const uuid = new ParseUUIDPipe();

/** Danh sách yêu thích của người đang đăng nhập (G6) */
@Can.Anyone()
@Controller('wishlists')
export class WishlistsController {
  constructor(private readonly wishlists: WishlistsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query({ schema: wishlistsQuerySchema }) query: WishlistsQuery) {
    return this.wishlists.list(user.id, query.listingId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createWishlistSchema }) body: CreateWishlistInput) {
    return this.wishlists.create(user.id, body);
  }

  // Các route "saved" khai báo trước ":id" để không bị hiểu là một id
  @Get('saved')
  saved(@CurrentUser() user: AuthUser) {
    return this.wishlists.savedListingIds(user.id);
  }

  @Delete('saved/:listingId')
  @HttpCode(204)
  unsave(@CurrentUser() user: AuthUser, @Param('listingId', uuid) listingId: string) {
    return this.wishlists.unsave(user.id, listingId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.wishlists.get(user.id, id);
  }

  @Patch(':id')
  rename(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body({ schema: renameWishlistSchema }) body: RenameWishlistInput,
  ) {
    return this.wishlists.rename(user.id, id, body.name);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.wishlists.remove(user.id, id);
  }

  @Put(':id/items/:listingId')
  @HttpCode(204)
  addItem(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('listingId', uuid) listingId: string,
  ) {
    return this.wishlists.addItem(user.id, id, listingId);
  }

  @Delete(':id/items/:listingId')
  @HttpCode(204)
  removeItem(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('listingId', uuid) listingId: string,
  ) {
    return this.wishlists.removeItem(user.id, id, listingId);
  }

  @Post(':id/share')
  @HttpCode(200)
  share(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.wishlists.share(user.id, id);
  }

  @Delete(':id/share')
  @HttpCode(204)
  unshare(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.wishlists.unshare(user.id, id);
  }
}

/** Xem danh sách qua link chia sẻ, không cần đăng nhập */
@Public()
@Controller('shared-wishlists')
export class SharedWishlistsController {
  constructor(private readonly wishlists: WishlistsService) {}

  @Get(':token')
  get(@Param('token') token: string) {
    return this.wishlists.shared(token);
  }
}
