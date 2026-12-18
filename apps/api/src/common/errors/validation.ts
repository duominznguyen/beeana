import { HttpStatus, StandardSchemaValidationPipe } from '@nestjs/common';
import { ErrorCode, type ValidationIssue } from '@beeana/shared';
import { AppException } from './app.exception.js';

type PathSegment = PropertyKey | { readonly key: PropertyKey };

interface SchemaIssue {
  readonly message: string;
  readonly path?: ReadonlyArray<PathSegment> | undefined;
}

export function toValidationIssues(
  issues: ReadonlyArray<SchemaIssue>,
): ValidationIssue[] {
  return issues.map((issue) => ({
    path: (issue.path ?? [])
      .map((segment) =>
        String(typeof segment === 'object' ? segment.key : segment),
      )
      .join('.'),
    message: issue.message,
  }));
}

/**
 * Pipe validation toàn cục: kiểm tra mọi tham số khai báo schema,
 * vd @Body({ schema: createListingSchema }). Lỗi trả về code VALIDATION_FAILED kèm từng trường.
 */
export function createValidationPipe() {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new AppException(
        ErrorCode.VALIDATION_FAILED,
        'Validation failed',
        HttpStatus.BAD_REQUEST,
        toValidationIssues(issues),
      ),
  });
}
