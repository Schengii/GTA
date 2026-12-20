// Messlauf: Linienbusse, die lange ohne Haltegrund stehen (Stau-Suche, E5). Kein harter Test, solange nichts gefunden wird.
import { test, expect } from '@playwright/test';

const POINTS: [number, number][] = [[0, 0], [-250, 200], [200, -250]];
for (const seed of [1, 5, 9, 13]) test(`Linienbusse stehen nie über 30 s ohne Grund (seed ${seed})`, async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(`/?seed=${seed}&manual&norender`);
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(({ points }) => {
    const g = (window as any).__game, DT = 0.1, SECONDS = 240;
    g.ui.start(); g.step(0.05);
    const still = new Map<any, number>(), seen = new Set<any>(), bad: string[] = [];
    let busSec = 0;
    for (const [px, pz] of points) {
      g.tp(px, pz, 0);
      for (let i = 0; i < SECONDS / DT; i++) {
        g.step(DT);
        for (const a of g.traffic.ais) {
          if (!a.run) continue;
          seen.add(a);
          busSec += DT;
          const idle = Math.abs(a.vehicle.speed) < 0.3 && !a.holdNow && a.dwell <= 0;
          const t = idle ? (still.get(a) ?? 0) + DT : 0; still.set(a, t);
          if (t > 30 && !bad.some((b) => b.startsWith(`${a.run.key}@`))) bad.push(`${a.run.key}@${Math.round(a.vehicle.x)},${Math.round(a.vehicle.z)} why=${a.why} stopAhead=${a.stopAhead}`);
        }
      }
    }
    return { buses: seen.size, busSec: Math.round(busSec), bad };
  }, { points: POINTS });
  console.log('BUSSTAU', seed, JSON.stringify(r));
  expect(r.buses).toBeGreaterThan(0);
  expect(r.bad).toEqual([]);
});
