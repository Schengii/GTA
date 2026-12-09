// Fotomodus: Handy > Foto speichern lädt ein PNG herunter, der Filter steckt im Dateinamen und ändert die Pixel
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test('Fotomodus: Foto als PNG, Filter wechseln, Sepia sieht anders aus als Normal', async ({ page }) => {
  await page.goto('/?seed=1&manual'); // mit Bildern, sonst gibt es nichts zu speichern
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const q = (window as any).__game; q.ui.start(); q.step(0.05); q.setTime(0.5); for (let i = 0; i < 20; i++) q.step(0.05); });

  const shoot = async () => {
    const dl = page.waitForEvent('download', { timeout: 15000 });
    await page.evaluate(() => (window as any).__game.phoneEnv.shot());
    // Bild rendern, dabei wird aufgenommen
    await page.evaluate(() => (window as any).__game.step(0.05));
    const d = await dl;
    const path = await d.path();
    return { name: d.suggestedFilename(), bytes: fs.readFileSync(path!) };
  };

  const normal = await shoot();
  expect(normal.name).toMatch(/^foto-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-normal\.png$/);
  expect(normal.bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a'); // PNG-Kopf
  expect(normal.bytes.length).toBeGreaterThan(2000);

  expect(await page.evaluate(() => (window as any).__game.phoneEnv.cycleFilter())).toContain('Sepia');
  const sepia = await shoot();
  expect(sepia.name).toContain('-sepia.png');
  expect(Buffer.compare(normal.bytes, sepia.bytes)).not.toBe(0);
});
