import { defineConfig } from '@playwright/test';

/** Browser-Szenarien gegen den Dev-Server (nutzt das installierte Chrome, kein Browser-Download). Start: npm run e2e */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 120_000, // Software-GL in der CI ist rund zehnmal langsamer als lokal
  workers: 1,
  // Die Szenarien nutzen zufälligen Verkehr; in der CI einmal wiederholen, lokal nie (Flakes sollen sichtbar bleiben).
  retries: (globalThis as { process?: { env?: { CI?: string } } }).process?.env?.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:5199', channel: 'chrome', headless: true, viewport: { width: 800, height: 450 } },
  webServer: { command: 'npm run dev -- --port 5199 --strictPort --bypass-lock', url: 'http://localhost:5199', reuseExistingServer: true, timeout: 60_000 },
});
