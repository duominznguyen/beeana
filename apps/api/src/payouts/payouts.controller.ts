import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  earningsQuerySchema,
  payoutMethodSchema,
  payoutsQuerySchema,
  type EarningsQuery,
  type PayoutMethodInput,
  type PayoutsQuery,
} from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { PayoutMethodsService } from './payout-methods.service.js';
import { PayoutsService } from './payouts.service.js';

const uuid = new ParseUUIDPipe();

/** Thu nhập, lịch sử chi và phương thức nhận tiền của host (H7) */
@Can.Anyone()
@Controller('host')
export class PayoutsController {
  constructor(
    private readonly payouts: PayoutsService,
    private readonly methods: PayoutMethodsService,
  ) {}

  @Get('earnings')
  earnings(@CurrentUser() user: AuthUser, @Query({ schema: earningsQuerySchema }) query: EarningsQuery) {
    return this.payouts.earnings(user.id, query.year);
  }

  @Get('payouts')
  history(@CurrentUser() user: AuthUser, @Query({ schema: payoutsQuerySchema }) query: PayoutsQuery) {
    return this.payouts.history(user.id, query);
  }

  @Get('payout-methods')
  listMethods(@CurrentUser() user: AuthUser) {
    return this.methods.list(user.id);
  }

  @Post('payout-methods')
  createMethod(
    @CurrentUser() user: AuthUser,
    @Body({ schema: payoutMethodSchema }) input: PayoutMethodInput,
  ) {
    return this.methods.create(user.id, input);
  }

  @Post('payout-methods/:id/default')
  @HttpCode(200)
  setDefault(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.methods.setDefault(user.id, id);
  }

  @Delete('payout-methods/:id')
  removeMethod(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string) {
    return this.methods.remove(user.id, id);
  }
}
