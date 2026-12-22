import { defineConfig } from '@playwright/test';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

/** Browser-Szenarien gegen den Dev-Server (nutzt das installierte Chrome, kein Browser-Download). Start: npm run e2e */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  // Messläufe (kein Test) nur über npm run measure:dispatch, measure:traffic und measure:vehicles, sonst ausgeschlossen.
  testIgnore: env?.npm_lifecycle_event?.startsWith('measure:') ? [] : ['**/messung-*.e2e.ts'],
  timeout: 120_000, // Software-GL in der CI ist rund zehnmal langsamer als lokal
  workers: 1,
  // Die Szenarien nutzen zufälligen Verkehr; in der CI einmal wiederholen, lokal nie (Flakes sollen sichtbar bleiben).
  retries: env?.CI ? 1 : 0,
  // results.json: die CI liest daraus die Zahl der wackeligen Tests (bestanden erst im zweiten Versuch).
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]],
  use: { baseURL: 'http://localhost:5199', channel: 'chrome', headless: true, viewport: { width: 800, height: 450 } },
  webServer: {
    command: 'npm run dev -- --port 5199 --strictPort --bypass-lock',
    url: 'http://localhost:5199',
    // Einen schon laufenden Server nur auf Wunsch nutzen (E2E_REUSE=1): sonst testet man still gegen einen alten Stand.
    reuseExistingServer: env?.E2E_REUSE === '1',
    timeout: 60_000,
  },
});
