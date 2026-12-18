import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Mailer } from '@nestjs/mail';
import { NoticeMail } from '../src/mail/notice.mail.js';
import { createTestApp } from './helpers.js';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

interface MailpitSummary {
  ID: string;
  Subject: string;
}

/** Chờ email tới Mailpit (SMTP là bất đồng bộ phía server) */
async function waitForMail(to: string): Promise<MailpitSummary> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const res = await fetch(
      `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
    );
    const { messages } = (await res.json()) as { messages: MailpitSummary[] };
    if (messages.length > 0) {
      return messages[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No mail to ${to} arrived in Mailpit`);
}

describe('Mail (e2e, Mailpit)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('gửi email thông báo qua SMTP, có layout và bản text', async () => {
    const to = `e2e-${randomUUID()}@beeana.test`;

    await app.get(Mailer).send(NoticeMail, {
      to,
      data: {
        subject: 'Xác minh email của bạn',
        heading: 'Chào mừng bạn đến với Beeana',
        paragraphs: ['Bấm nút bên dưới để xác minh địa chỉ email.'],
        action: { label: 'Xác minh email', url: 'http://localhost:3100/vi/verify?token=abc' },
        footnote: 'Link hết hạn sau 24 giờ.',
      },
    });

    const summary = await waitForMail(to);
    expect(summary.Subject).toBe('Xác minh email của bạn');

    const message = (await (
      await fetch(`${MAILPIT_URL}/api/v1/message/${summary.ID}`)
    ).json()) as { HTML: string; Text: string };

    // Nội dung template + layout
    expect(message.HTML).toContain('Chào mừng bạn đến với Beeana');
    expect(message.HTML).toContain('href="http://localhost:3100/vi/verify?token=abc"');
    expect(message.HTML).toContain('Email này được gửi tự động từ Beeana');
    // Bản text cho trình đọc email không hiển thị HTML
    expect(message.Text).toContain('Xác minh email: http://localhost:3100/vi/verify?token=abc');
    expect(message.Text).toContain('Link hết hạn sau 24 giờ.');

    await fetch(`${MAILPIT_URL}/api/v1/messages`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ IDs: [summary.ID] }),
    });
  });
});
