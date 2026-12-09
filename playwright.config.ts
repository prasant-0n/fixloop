import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 180_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command:
        'AUTH_RATE_LIMIT_MAX=1000 WEB_ORIGIN=http://127.0.0.1:3000 pnpm --filter @fixloop/api dev',
      url: 'http://127.0.0.1:4000/api/v1/health/live',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'API_INTERNAL_URL=http://127.0.0.1:4000 pnpm --filter @fixloop/web dev',
      url: 'http://127.0.0.1:3000/',
      reuseExistingServer: false,
      timeout: 90_000,
    },
  ],
});
