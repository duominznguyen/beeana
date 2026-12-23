import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { type ApiErrorBody, ErrorCode } from '@beeana/shared';
import type { Request, Response } from 'express';
import { requestIdOf, userIdOf } from '../http/request-context.js';
import { AppException } from './app.exception.js';

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.BAD_REQUEST,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.PAYLOAD_TOO_LARGE]: ErrorCode.PAYLOAD_TOO_LARGE,
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMITED,
  [HttpStatus.SERVICE_UNAVAILABLE]: ErrorCode.SERVICE_UNAVAILABLE,
};

/**
 * errorCode mà các package của Nest gắn vào HttpException (vd @nestjs/authentication),
 * đổi sang mã của Beeana. Không có trong bảng thì dùng mã theo HTTP status.
 */
const CODE_BY_ERROR_CODE: Partial<Record<string, ErrorCode>> = {
  // Route yêu cầu @Authenticate({ verifiedEmail: true }) mà email chưa xác minh
  email_unverified: ErrorCode.EMAIL_NOT_VERIFIED,
};

/** Chuyển một exception bất kỳ thành status + body theo định dạng ApiErrorBody. */
export function toApiError(exception: unknown): {
  status: number;
  body: ApiErrorBody;
} {
  if (exception instanceof AppException) {
    return {
      status: exception.getStatus(),
      body: {
        error: {
          code: exception.code,
          message: exception.detail,
          ...(exception.issues && { issues: exception.issues }),
        },
      },
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const fallback =
      status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST;
    return {
      status,
      body: {
        error: {
          code:
            (exception.errorCode && CODE_BY_ERROR_CODE[exception.errorCode]) ??
            CODE_BY_STATUS[status] ??
            fallback,
          message: exception.message,
        },
      },
    };
  }

  // Lỗi không lường trước: không lộ chi tiết nội bộ ra ngoài
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: {
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'Internal server error',
      },
    },
  };
}

/** Mọi lỗi trả về client đều có dạng { error: { code, message, issues? } }. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const { status, body } = toApiError(exception);
    const http = host.switchToHttp();
    if (status >= 500) {
      // Kèm request id (cũng có trong header X-Request-Id của response) để tìm lại lỗi từ báo cáo của người dùng
      const request = http.getRequest<Request>();
      this.logger.error(exception, {
        requestId: requestIdOf(http.getResponse<Response>()),
        method: request.method,
        path: request.path,
        userId: userIdOf(request),
      });
    }
    this.adapterHost.httpAdapter.reply(http.getResponse(), body, status);
  }
}
