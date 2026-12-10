// KI-Unfall: zwei KI-Wagen verunglücken in Sichtnähe, der Wrack-Einsatz (Rettung, Feuerwehr, Streife) greift
import { test, expect, type Page } from '@playwright/test';

const steps = (page: Page, s: number) => page.evaluate((n) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(0.05); }, Math.ceil(s / 0.05));

test('KI-Unfall: Wrack entsteht und löst einen Einsatz aus', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); });
  await steps(page, 20); // Verkehr füllt sich

  // Spieler 90 m neben einen KI-Wagen stellen, dann den Unfall auslösen
  const found = await page.evaluate(() => {
    const q = (window as any), g = q.__game;
    const a = (g.traffic.aiVehicles as any[]).find((v) => !v.wrecked && !['police', 'ambulance', 'fire', 'armored', 'hearse'].includes(v.spec.style ?? '') && v.spec.kind !== 'bus' && v.spec.kind !== 'bike');
    if (!a) return false;
    q.__a = a;
    g.player.position.set(a.x + 90, 0, a.z);
    return true;
  });
  expect(found).toBe(true);
  await steps(page, 0.5);
  // der Unfall läuft im Spielbild, unmittelbar vor dem Schadenssystem (wie im echten Spiel); liegt gerade kein Wagen im Bereich, neuer Versuch
  let incidents = 0;
  for (let attempt = 0; attempt < 5 && incidents === 0; attempt++) {
    await page.evaluate(() => (window as any).__game.ambientCrash.force());
    await steps(page, 6); // Schadenssystem verbraucht den Aufprall, das Wrack wird vom Rettungsdienst aufgenommen (Scan jede Sekunde)
    incidents = await page.evaluate(() => (window as any).__game.rescue.incidents.length as number);
  }
  expect(incidents).toBeGreaterThan(0);
});
