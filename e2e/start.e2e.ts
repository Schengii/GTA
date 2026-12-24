import { test, expect } from '@playwright/test';

/** Echter Startweg ohne `?manual`: Startbildschirm, Menü, erstes Bild (`src/render/firstFrame.ts`). */
test('Start: Menü über dem Startbildschirm, Spiel starten ohne Neuladen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('gta-tutorial-v1', '1'); (window as any).__loads = Number(sessionStorage.getItem('loads') ?? 0) + 1; sessionStorage.setItem('loads', String((window as any).__loads)); });
  await page.goto('/?seed=1', { waitUntil: 'commit' });
  const start = page.getByRole('button', { name: 'Spiel starten' });
  await start.waitFor({ timeout: 60000 });
  await start.click();
  await page.waitForFunction(() => (window as any).__game?.ui.state() === 'playing', null, { timeout: 60000 });
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 10000 });
  await expect(page.locator('body')).not.toHaveClass(/booting|boot-wait|in-menu/);
  const at = await page.evaluate(() => { const g = (window as any).__game, c = g.camera.position, p = g.player.position, r = g.player.rotation.y; return { loads: (window as any).__loads, front: (c.x - p.x) * Math.sin(r) + (c.z - p.z) * Math.cos(r), calls: g.info().calls }; });
  expect(at.loads).toBe(1); // nicht neu geladen
  expect(at.front).toBeLessThan(-1); // Kamera hinter der Figur
  expect(at.calls).toBeGreaterThan(20); // es wird gezeichnet
  expect(errors).toEqual([]);
});
