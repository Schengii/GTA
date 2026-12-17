import { expect, test } from '@playwright/test';
import { RAIL_I0, RAIL_I1, RAIL_SPAN, RAIL_Z, gapX } from '../src/world/rail';

/**
 * Bahnübergänge der Hauptbahn: Schranke ist geschlossen, solange ein Zug über der Kreuzung steht oder naht,
 * öffnet danach wieder, und kein Auto der KI steht je im Wagenkasten eines Zuges.
 * Der Spieler steht im Hauptbahnhof (Verkehr ringsum), Zufall fest über ?seed.
 */
test('Bahnübergänge: Schranken schließen beim Zug, öffnen wieder, kein Auto im Zug', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=5&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const gaps: number[] = [];
  for (let k = RAIL_I0; k < RAIL_I1; k++) gaps.push(gapX(k));
  const r = await page.evaluate(async ({ gaps, i0, z0, z1 }) => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.police.clear(); g.wanted.clear(); g.setTime(0.45);
    for (let i = 0; i < 100 && !g.regionTrains?.length; i++) { await new Promise((res) => setTimeout(res, 100)); g.step(0.05); }
    g.tp(-38, 250, 0);
    for (let i = 0; i < 40; i++) g.step(0.05);
    const bodies = () => [...g.trains.cars, ...g.trains2.cars, ...g.regionTrains[0].cars].map((c: any) => ({ x: c.x, z: c.z, hl: (c.spec?.length ?? 24) / 2 }));
    const closedOf = (): Set<number> => g.railState.closed;
    let trainPasses = 0, lateClose = 0, carsInTrain = 0, maxClosedRun = 0, runs: Record<number, number> = {}, carsWaiting = 0, samples = 0;
    for (let i = 0; i < 18000; i++) { // 15 Minuten
      g.step(0.05);
      if (i % 4) continue;
      samples++;
      const cars = bodies(), closed = closedOf();
      // je Übergang: wie lange am Stück geschlossen (bei drei Gleisen ist irgendeiner immer zu, also nicht zusammenfassen)
      for (const k of closed) { runs[k] = (runs[k] ?? 0) + 0.2; maxClosedRun = Math.max(maxClosedRun, runs[k]); }
      for (const k of Object.keys(runs)) if (!closed.has(+k)) runs[+k] = 0;
      for (const c of cars) {
        for (const [n, gx] of gaps.entries()) {
          const k = i0 + n;
          if (Math.abs(gx - c.x) < c.hl + 4 && c.z > z0 - 2 && c.z < z1 + 2) { // Zug über oder unmittelbar an der Kreuzung
            if (!closed.has(k)) lateClose++;
          }
        }
        for (const v of g.vehicles) {
          if (v === g.player || !v.aiControlled) continue;
          if (Math.abs(v.x - c.x) < c.hl - 1 && Math.abs(v.z - c.z) < 1.6) carsInTrain++;
        }
      }
      if (cars.some((c) => c.z > z0 - 2 && c.z < z1 + 2)) trainPasses++;
      carsWaiting += g.vehicles.filter((v: any) => v.aiControlled && v.speed < 0.2 && Math.abs(v.z - z0) < 14).length > 0 ? 1 : 0;
    }
    return { samples, trainPasses, lateClose, carsInTrain, maxClosedRun: Math.round(maxClosedRun), carsWaiting };
  }, { gaps, i0: RAIL_I0, z0: RAIL_Z, z1: RAIL_Z + RAIL_SPAN });
  console.log('UEBERGANG', JSON.stringify(r));
  expect(r.trainPasses).toBeGreaterThan(0);
  expect(r.lateClose).toBe(0); // Schranke zu, sobald ein Zug über einer Kreuzung steht
  expect(r.carsInTrain).toBe(0);
  expect(r.maxClosedRun).toBeLessThan(90); // öffnet wieder (Halt im Bahnhof neben dem Übergang dauert bis ~60 s)
  expect(errors).toEqual([]);
});
