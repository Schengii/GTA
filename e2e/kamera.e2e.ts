import { test, expect, type Page } from '@playwright/test';

/** Kamera und Maus: Kamera bleibt vor Hauswänden, Linksklick schießt, Rechtsklick zielt. */
const g = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(${fn})(window.__game)`) as Promise<T>;

test('Kamera bleibt vor der Hauswand (zu Fuß; im Auto dieselbe Prüfung)', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await g<{ found: boolean; foot: number | null; reach: number }>(page, `(q) => {
    q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear();
    // Hauswand suchen: vom Start (Kreuzung) schräg bis zum ersten Gebäude
    let spot = null;
    for (const [dx, dz] of [[0.6, 0.8], [-0.6, 0.8], [0.6, -0.8], [-0.6, -0.8], [0.8, 0.6], [-0.8, -0.6]]) {
      const h = q.city.rayHit({ ox: 55, oy: 1.6, oz: 55, dx, dy: 0, dz }, 40, 'building');
      if (h && h.t > 4) { spot = { x: 55 + dx * (h.t - 2), z: 55 + dz * (h.t - 2), dx, dz }; break; }
    }
    if (!spot) return { found: false, foot: null, reach: 0 };
    // Blick von der Wand weg: die Kamera steht dann hinter dem Spieler, also in der Wand
    const heading = Math.atan2(-spot.dx, -spot.dz);
    q.tp(spot.x, spot.z, heading, undefined, 0.35);
    for (let i = 0; i < 10; i++) q.step(0.05);
    const p = q.player.position, c = q.camera.position;
    const blocked = () => {
      const dx = c.x - p.x, dy = c.y - (p.y + 1.5), dz = c.z - p.z, d = Math.hypot(dx, dy, dz);
      return q.city.rayHit({ ox: p.x, oy: p.y + 1.5, oz: p.z, dx: dx / d, dy: dy / d, dz: dz / d }, d, 'building')?.t ?? null;
    };
    return { found: true, foot: blocked(), reach: Math.hypot(c.x - p.x, c.z - p.z) };
  }`);
  expect(r.found).toBe(true);
  expect(r.foot).toBeNull(); // keine Wand zwischen Kopf und Kamera
  expect(r.reach).toBeLessThan(2.2); // vor die Wand gezogen (Spieler 2 m davor)
  expect(r.reach).toBeGreaterThan(0.5);
});

test('Linksklick schießt, Rechtsklick zielt (mit Zeigersperre)', async ({ page }) => {
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, `(q) => { q.ui.start(); q.step(0.05); q.police.clear(); q.wanted.clear(); q.tp(55, 40, 0); q.step(0.05); }`);
  // Zeigersperre im Test nachstellen: pointerLockElement auf die Spielfläche zeigen lassen
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => canvas });
  });
  const shots0 = await g<number>(page, '(q) => q.progress.shots');
  const fire = async (button: number, down: boolean) => page.evaluate(([b, d]) => {
    document.querySelector('canvas')!.dispatchEvent(new MouseEvent(d ? 'mousedown' : 'mouseup', { button: b as number, bubbles: true }));
  }, [button, down] as const);
  await fire(2, true);
  const aim = await g<{ aim: boolean; shots: number }>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return { aim: q.aiming(), shots: q.progress.shots }; }');
  expect(aim.aim).toBe(true);
  expect(aim.shots).toBe(shots0);
  await fire(2, false);
  await fire(0, true);
  const shot = await g<number>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return q.progress.shots; }');
  await fire(0, false);
  expect(shot).toBeGreaterThan(shots0);
  const after = await g<{ aim: boolean }>(page, '(q) => { for (let i = 0; i < 4; i++) q.step(0.05); return { aim: q.aiming() }; }');
  expect(after.aim).toBe(false);
});
