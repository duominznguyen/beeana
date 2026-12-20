import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Test gọi thẳng các job với thời điểm tự chọn; không để cron chạy chen vào
    env: { CRON_ENABLED: 'false' },
  },
});
