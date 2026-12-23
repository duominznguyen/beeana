import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'X-Request-Id';
/** Id do proxy (Caddy) hoặc client gửi tới: chỉ nhận chuỗi ngắn, an toàn để ghi log */
const INCOMING_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;
/** Không ghi log cho healthcheck (Docker gọi vài giây một lần) */
const QUIET_PATHS = new Set(['/health']);

const logger = new Logger('HTTP');

/** Id của request đang xử lý, do `requestContext` gắn vào `res.locals` */
export function requestIdOf(response: Response): string | undefined {
  const id: unknown = response.locals?.requestId;
  return typeof id === 'string' ? id : undefined;
}

/** User đã đăng nhập của request (guard của @nestjs/authentication gắn vào `request.user`) */
export function userIdOf(request: Request): string | undefined {
  const user = (request as Request & { user?: { id?: unknown } | null }).user;
  return typeof user?.id === 'string' ? user.id : undefined;
}

/**
 * Gắn id cho mỗi request (nhận `X-Request-Id` từ proxy hoặc tự sinh), trả lại trong header để đối
 * chiếu với log, và ghi một dòng log khi trả lời xong: method, đường dẫn (không kèm query, có thể
 * chứa dữ liệu cá nhân), status, thời gian, user và IP.
 */
export function requestContext({ logRequests }: { logRequests: boolean }) {
  return (request: Request, response: Response, next: NextFunction) => {
    const incoming = request.get(REQUEST_ID_HEADER);
    const requestId = incoming && INCOMING_REQUEST_ID.test(incoming) ? incoming : randomUUID();
    response.locals.requestId = requestId;
    response.setHeader(REQUEST_ID_HEADER, requestId);

    // Lấy ngay: router có thể sửa `request.url` trong lúc xử lý
    const { method, path } = request;
    if (logRequests && !QUIET_PATHS.has(path)) {
      const started = performance.now();
      response.once('finish', () => {
        const status = response.statusCode;
        const durationMs = Math.round(performance.now() - started);
        const userId = userIdOf(request);
        const fields = {
          requestId,
          method,
          path,
          status,
          durationMs,
          ...(userId && { userId }),
          ip: request.ip,
        };
        const message = `${method} ${path} ${status} ${durationMs}ms`;
        if (status >= 500) {
          logger.warn(message, fields);
        } else {
          logger.log(message, fields);
        }
      });
    }
    next();
  };
}
