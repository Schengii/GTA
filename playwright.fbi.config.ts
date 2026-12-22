import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', testMatch: '**/fbi-interior.inspect.e2e.ts', timeout: 90_000, workers: 1, reporter: [['list']],
  use: { baseURL: 'http://localhost:5218', channel: 'chrome', headless: true, viewport: { width: 1100, height: 700 } },
  webServer: { command: 'npm run dev -- --port 5218 --strictPort --bypass-lock', url: 'http://localhost:5218', reuseExistingServer: false, timeout: 60_000 },
});
