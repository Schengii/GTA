// Fotomodus: Handy > Foto speichern lädt ein PNG herunter, der Filter steckt im Dateinamen und ändert die Pixel
import { test, expect } from '@playwright/test';

test('Fotomodus: Foto als PNG, Filter wechseln, Sepia sieht anders aus als Normal', async ({ page }) => {
  await page.goto('/?seed=1&manual'); // mit Bildern, sonst gibt es nichts zu speichern
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => {
    const q = (window as any).__game; q.ui.start(); q.step(0.05); q.setTime(0.5); for (let i = 0; i < 20; i++) q.step(0.05);
    // Blob des Downloads im Seitenspeicher mitschneiden, damit der Test die Bytes prüfen kann (ohne Node-Typen)
    const orig = URL.createObjectURL.bind(URL);
    (window as any).__blobs = [] as Blob[];
    URL.createObjectURL = (o: Blob | MediaSource) => { (window as any).__blobs.push(o); return orig(o); };
  });

  const shoot = async () => {
    const dl = page.waitForEvent('download', { timeout: 45000 }); // Software-GL der CI braucht für Bild und PNG weit länger als lokal
    await page.evaluate(() => (window as any).__game.phoneEnv.shot());
    await page.evaluate(() => (window as any).__game.step(0.05)); // Bild rendern, dabei wird aufgenommen
    const d = await dl;
    const info = await page.evaluate(async () => {
      const blobs = (window as any).__blobs as Blob[], b = blobs[blobs.length - 1];
      const u = new Uint8Array(await b.arrayBuffer());
      let h = 0; for (let i = 0; i < u.length; i++) h = (h * 31 + u[i]) | 0;
      return { head: Array.from(u.subarray(0, 8)).map((x) => x.toString(16).padStart(2, '0')).join(''), len: u.length, hash: h };
    });
    return { name: d.suggestedFilename(), ...info };
  };

  const normal = await shoot();
  expect(normal.name).toMatch(/^foto-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-normal\.png$/);
  expect(normal.head).toBe('89504e470d0a1a0a'); // PNG-Kopf
  expect(normal.len).toBeGreaterThan(2000);

  expect(await page.evaluate(() => (window as any).__game.phoneEnv.cycleFilter())).toContain('Sepia');
  const sepia = await shoot();
  expect(sepia.name).toContain('-sepia.png');
  expect(sepia.hash).not.toBe(normal.hash);
});
