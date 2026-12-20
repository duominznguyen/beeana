import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { mockPaymentOutcomeSchema, type MockPaymentOutcomeInput } from '@beeana/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { BookingCheckoutService } from './booking-checkout.service.js';

const uuid = new ParseUUIDPipe();

/**
 * Cổng thanh toán giả lập: không có số thẻ, khách tự chọn kết quả. Chỉ khách của booking mở được.
 * Thay bằng cổng thật thì "complete" trở thành callback/webhook của cổng.
 */
@Can.Anyone()
@Controller('payments/mock')
export class MockGatewayController {
  constructor(private readonly checkout: BookingCheckoutService) {}

  @Get(':paymentId')
  session(@CurrentUser() user: AuthUser, @Param('paymentId', uuid) paymentId: string) {
    return this.checkout.session(user.id, paymentId);
  }

  @Post(':paymentId/complete')
  @HttpCode(200)
  complete(
    @CurrentUser() user: AuthUser,
    @Param('paymentId', uuid) paymentId: string,
    @Body({ schema: mockPaymentOutcomeSchema }) body: MockPaymentOutcomeInput,
  ) {
    return this.checkout.completePayment(user.id, paymentId, body.outcome);
  }

  @Post(':paymentId/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param('paymentId', uuid) paymentId: string) {
    return this.checkout.cancelPayment(user.id, paymentId);
  }
}
