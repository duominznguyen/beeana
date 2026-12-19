import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module.js';
import { SharedWishlistsController, WishlistsController } from './wishlists.controller.js';
import { WishlistsService } from './wishlists.service.js';

@Module({
  imports: [ListingsModule],
  controllers: [WishlistsController, SharedWishlistsController],
  providers: [WishlistsService],
})
export class WishlistsModule {}
