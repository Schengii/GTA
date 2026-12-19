import { test } from '@playwright/test';
import { measureTraffic } from './verkehrsmessung';

/** Messlauf (kein Test): Spurtreue, Gehwegfahrten, Anstöße und Festfahren des KI-Verkehrs. Start: `npm run measure:traffic` */
for (const seed of [1, 5, 9]) test(`messung verkehr seed ${seed}`, async ({ page }) => {
  test.setTimeout(600_000);
  console.log('VERKEHR', seed, JSON.stringify(await measureTraffic(page, seed)));
});
