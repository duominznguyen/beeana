import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import {
  FileTemplateEngine,
  type MailModuleOptions,
  SmtpTransport,
} from '@nestjs/mail';
import type { Env } from '../config/env.js';

/**
 * Template nằm ở src/mail/templates (nest build copy sang dist, xem nest-cli.json).
 * File không có hậu tố ngôn ngữ là tiếng Việt; bản dịch khác đặt tên kiểu notice.en.html.
 */
export function createMailOptions(
  config: ConfigService<Env, true>,
): MailModuleOptions {
  return {
    transport: new SmtpTransport({
      url: config.get('SMTP_URL', { infer: true }),
      startTls: config.get('SMTP_STARTTLS', { infer: true }),
    }),
    templates: new FileTemplateEngine({
      dir: join(import.meta.dirname, 'templates'),
      layout: 'layout',
      cache: config.get('NODE_ENV', { infer: true }) === 'production',
    }),
    from: config.get('MAIL_FROM', { infer: true }),
  };
}
