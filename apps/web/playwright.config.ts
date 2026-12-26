import { defineConfig } from '@playwright/test';

/** Runs against the built app and a real server and database: `pnpm db`, then `pnpm --filter @recreo/web e2e`. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  // The tests share one server and one database
  workers: 1,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    contextOptions: { reducedMotion: 'reduce' },
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'pnpm --filter @recreo/server dev', url: 'http://localhost:8787/healthz', reuseExistingServer: true, cwd: '../..' },
    { command: 'pnpm build && pnpm preview', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
});
