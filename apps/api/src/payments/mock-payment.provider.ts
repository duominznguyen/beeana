import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PaymentProvider } from './payment-provider.js';

/**
 * Cổng thanh toán giả lập: không chuyển tiền thật, chỉ sinh mã tham chiếu.
 * Khách chọn thành công hay thất bại trên trang cổng giả lập; kết quả đó do MockGatewayController
 * nhận, giống callback của một cổng thật.
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';

  async authorize(input: { amount: bigint; currency: string; reference: string }): Promise<{ providerRef: string }> {
    if (input.amount <= 0n) {
      throw new RangeError('Payment amount must be positive');
    }
    return { providerRef: `mock_auth_${randomUUID()}` };
  }

  async capture(providerRef: string, amount: bigint): Promise<void> {
    this.assertRef(providerRef);
    if (amount <= 0n) {
      throw new RangeError('Capture amount must be positive');
    }
  }

  async void(providerRef: string): Promise<void> {
    this.assertRef(providerRef);
  }

  async refund(providerRef: string, amount: bigint): Promise<{ providerRef: string }> {
    this.assertRef(providerRef);
    if (amount <= 0n) {
      throw new RangeError('Refund amount must be positive');
    }
    return { providerRef: `mock_refund_${randomUUID()}` };
  }

  private assertRef(providerRef: string): void {
    if (!providerRef.startsWith('mock_auth_')) {
      throw new Error(`Unknown mock payment reference: ${providerRef}`);
    }
  }
}
