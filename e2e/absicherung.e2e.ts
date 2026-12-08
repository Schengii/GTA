// Absicherung (src/faultGuard.ts): Absturz in der Spielschleife, verlorener Grafikkontext, Tab im Hintergrund
import { test, expect } from '@playwright/test';
test('Absturz, Grafikverlust und Tabwechsel pausieren sicher', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => (window as any).__game.ui.start());
  await page.waitForTimeout(500);
  const fault = page.locator('#fault');
  // 1) Absturz in der Schleife
  await page.evaluate(() => { const o = performance.now.bind(performance); (window as any).__boom = true;
    performance.now = () => { if ((window as any).__boom) { (window as any).__boom = false; throw new Error('Testabsturz'); } return o(); }; });
  await expect(fault).toBeVisible();
  await page.getByText('Weiterspielen versuchen').click();
  await expect(fault).toBeHidden();
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('playing');
  // 2) Grafikkontext verloren und zurück
  await page.evaluate(() => { const gl = document.querySelector('canvas')!.getContext('webgl2')!; const x = gl.getExtension('WEBGL_lose_context')!; (window as any).__lc = x; x.loseContext(); });
  await expect(fault).toContainText('GRAFIK UNTERBROCHEN');
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('paused');
  await page.evaluate(() => (window as any).__lc.restoreContext());
  await expect(fault).toBeHidden();
  // 3) Tab verborgen
  await page.evaluate(() => (window as any).__game.ui.setState('resume'));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('paused');
});
