import {
  BadRequestException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ErrorCode } from '@beeana/shared';
import { toApiError } from './api-exception.filter.js';
import { AppException } from './app.exception.js';

describe('toApiError', () => {
  it('giữ nguyên mã nghiệp vụ và danh sách lỗi của AppException', () => {
    const issues = [{ path: 'email', message: 'Invalid email address' }];
    expect(
      toApiError(
        new AppException('EMAIL_TAKEN', 'Email is already registered', HttpStatus.CONFLICT, issues),
      ),
    ).toEqual({
      status: 409,
      body: {
        error: {
          code: 'EMAIL_TAKEN',
          message: 'Email is already registered',
          issues,
        },
      },
    });
  });

  it('không thêm trường issues khi AppException không có', () => {
    const { body } = toApiError(new AppException('X', 'y'));
    expect(body.error).not.toHaveProperty('issues');
  });

  it('suy ra mã từ HTTP status của exception chuẩn của Nest', () => {
    expect(toApiError(new NotFoundException('Listing not found'))).toEqual({
      status: 404,
      body: { error: { code: ErrorCode.NOT_FOUND, message: 'Listing not found' } },
    });
    expect(toApiError(new BadRequestException()).body.error.code).toBe(
      ErrorCode.BAD_REQUEST,
    );
    expect(toApiError(new ServiceUnavailableException()).body.error.code).toBe(
      ErrorCode.SERVICE_UNAVAILABLE,
    );
  });

  it('trả 500 và che chi tiết với lỗi không lường trước', () => {
    expect(toApiError(new Error('password=hunter2 leaked'))).toEqual({
      status: 500,
      body: {
        error: { code: ErrorCode.INTERNAL_ERROR, message: 'Internal server error' },
      },
    });
  });
});
