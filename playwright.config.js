import { defineConfig } from '@playwright/test';

/** Serve the staged Pages tree under /thf-eclipse-web/ (same files as deploy). */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4173/thf-eclipse-web/',
    headless: true,
  },
  webServer: {
    command: 'bash scripts/serve-staged.sh',
    cwd: '.',
    url: 'http://127.0.0.1:4173/thf-eclipse-web/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
