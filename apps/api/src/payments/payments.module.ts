import { Module } from '@nestjs/common';
import { MockPaymentProvider } from './mock-payment.provider.js';
import { PAYMENT_PROVIDER } from './payment-provider.js';
import { PaymentsService } from './payments.service.js';

@Module({
  providers: [{ provide: PAYMENT_PROVIDER, useClass: MockPaymentProvider }, PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
