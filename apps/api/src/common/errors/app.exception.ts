import { HttpException, HttpStatus } from '@nestjs/common';
import type { ValidationIssue } from '@beeana/shared';

/**
 * Lỗi có mã riêng để frontend dịch (C6).
 *
 * @example
 * throw new AppException('EMAIL_TAKEN', 'Email is already registered', HttpStatus.CONFLICT);
 */
export class AppException extends HttpException {
  constructor(
    readonly code: string,
    readonly detail: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    readonly issues?: ValidationIssue[],
  ) {
    super(detail, status);
  }
}
