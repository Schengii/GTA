import { expect, test } from '@playwright/test';
import { logicUrl } from './ciUrl';
import { BLOCK, CELL, FBI_BLOCK } from '../src/world/city';

/** Sonderkommission: Die FBI-Wagen rücken sichtbar vom Vorplatz des Hauptquartiers durch das Tor zum Einsatzort aus. */
test('FBI-Wagen fahren vom Vorplatz durch das Tor zum Einsatzort', async ({ page }) => {
  test.setTimeout(240_000);
  const cx = FBI_BLOCK.i * CELL + BLOCK / 2, cz = FBI_BLOCK.j * CELL + BLOCK / 2;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(logicUrl('/?seed=3&manual'));
  await page.waitForFunction(() => !!(window as any).__game?.bounty);
  await page.evaluate(({ x, z }) => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(false); g.setTime(0.5);
    g.tp(x, z + 45, Math.PI);
    for (let i = 0; i < 40; i++) g.step(0.05);
    g.bounty.taskForce.report(x + 120, z + 31, 0.25, false);
  }, { x: cx, z: cz });
  const run = (sec: number) => page.evaluate((s) => { const g = (window as any).__game; for (let i = 0; i < s / 0.05; i++) g.step(0.05); }, sec);
  const cam = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => page.evaluate((a) => (window as any).__game.look(...a), [x0, y0, z0, x1, y1, z1]);
  type Snap = { phase: string; cars: { x: number; z: number; staged: boolean }[] } | null;
  const state = (): Promise<Snap> => page.evaluate(() => { const c = (window as any).__game.bounty.taskForce.current; return c ? { phase: c.phase, cars: c.cars.map((r: any) => ({ x: +r.v.x.toFixed(1), z: +r.v.z.toFixed(1), staged: r.v.staged })) } : null; });

  await run(10.5); // Wartezeit
  await cam(cx - 9, 5, cz + 16, cx, 1, cz);
  await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/durchlauf/fbi-ausruecken-0-besatzung.png' });
  const parked = await state();
  expect(parked?.phase).toBe('out');
  expect(parked!.cars.length).toBe(2);
  for (const c of parked!.cars as { z: number }[]) expect(Math.abs(c.z - (cz - 12 + 8 + 7 + 3.3))).toBeLessThan(0.6); // stehen auf den Stellplätzen
  await cam(cx + 2, 4, cz + 20, cx, 1, cz + 6);
  await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/durchlauf/fbi-ausruecken-1-stellplatz.png' });

  await run(5); // erster Wagen rollt
  const mid = await state();
  expect(mid!.cars[0].z).toBeGreaterThan(parked!.cars[0].z + 2);
  await cam(cx - 6, 5, cz + 30, cx, 1, cz + 12);
  await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/durchlauf/fbi-ausruecken-2-vorplatz.png' });

  let gateSeen = false, phase = '';
  for (let i = 0; i < 200; i++) {
    await run(0.5);
    const s = await state(); phase = s?.phase ?? '';
    if (s && s.cars.some((c: { x: number; z: number }) => Math.abs(c.x - cx) < 2.5 && Math.abs(c.z - (cz + 22.6)) < 2)) {
      if (!gateSeen) { await cam(cx - 5, 3.5, cz + 36, cx, 1, cz + 22); await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/durchlauf/fbi-ausruecken-3-tor.png' }); }
      gateSeen = true;
    }
    if (phase === 'drive' || phase === 'work') break;
  }
  expect(gateSeen).toBe(true);
  expect(['drive', 'work']).toContain(phase);
  await run(15);
  const far = await state();
  expect(far!.cars.some((c: { x: number }) => c.x > cx + 25)).toBe(true); // Richtung Einsatzort unterwegs

  // Heimfahrt: Einsatz abarbeiten lassen, Spieler bleibt vor dem Tor
  const seen: string[] = [];
  let home: Snap = null;
  for (let i = 0; i < 500; i++) {
    await run(0.5);
    await page.evaluate(() => { const g = (window as any).__game; if (g.wanted.stars) { g.wanted.clear(); g.police.clear(); } }); // eine zufällige Fahndung würde den Spieler festnehmen
    const s = await state();
    if (!s) break;
    if (seen[seen.length - 1] !== s.phase) seen.push(s.phase);
    if (s.phase === 'in' && !home) {
      home = s;
      await cam(cx + 2, 4, cz + 20, cx, 1, cz + 4);
      await page.waitForTimeout(300); await page.screenshot({ path: 'test-results/durchlauf/fbi-ausruecken-4-heimkehr.png' });
    }
  }
  console.log(JSON.stringify(seen), JSON.stringify(home));
  expect(home, seen.join(' > ')).not.toBeNull();
  for (const c of home!.cars) expect(Math.abs(c.z - (cz - 12 + 8 + 7 + 3.3))).toBeLessThan(0.6);
  expect(errors).toEqual([]);
});
