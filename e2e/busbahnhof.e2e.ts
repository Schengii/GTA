import { test, expect } from '@playwright/test';
/**
 * Busbahnhof in Betrieb: Linienbusse fahren am Anfang und Ende ihres Kurses in eine Bucht, Fahrgäste steigen dort ein und aus,
 * danach fährt der Bus nach Fahrplan wieder aus und weiter auf seinem Kurs.
 */
test('Busse beginnen und beenden ihre Tour am Busbahnhof, Fahrgäste steigen dort ein', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.goto('/?seed=23&manual');
  await page.waitForFunction(() => !!(window as any).__game?.busPassengers);
  const res = await page.evaluate(async () => {
    const g = (window as any).__game, zp = await import('/src/world/busStation.ts' as string);
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear();
    const bays = zp.ZOB_BAYS as { x: number; z: number }[], c = zp.ZOB_CENTER;
    g.tp(c.x + 6, c.z + 30, Math.PI); // am Südrand des Blocks, Sicht zur Einfahrt
    const seen = { stand: new Set<number>(), in: 0, out: 0, resumed: 0, standMax: 0, passengers: 0, shots: 0 };
    const phases = new Map<any, string>();
    for (let i = 0; i < 6000; i++) {
      g.step(0.05);
      for (const r of g.traffic.zob.runs) {
        if (phases.get(r) !== r.phase) { if (r.phase === 'in') seen.in++; if (r.phase === 'out') seen.out++; phases.set(r, r.phase); }
        if (r.phase === 'stand') { seen.stand.add(r.bay); const b = bays[r.bay]; if (Math.hypot(r.vehicle.x - b.x, r.vehicle.z - b.z) > 1) throw new Error('Bus steht nicht in der Bucht ' + r.bay); }
      }
      for (const [r, ph] of [...phases]) if (ph === 'out' && !g.traffic.zob.runs.includes(r)) { seen.resumed++; phases.delete(r); }
      seen.passengers = Math.max(seen.passengers, g.busPassengers.count);
      if (i === 1200) (window as any).__ready = true;
    }
    return { stand: [...seen.stand], in: seen.in, out: seen.out, resumed: seen.resumed, passengers: seen.passengers, lines: [...g.traffic.busService.lines.values()].filter((l: any) => l.terminal !== undefined).map((l: any) => l.no) };
  });
  console.log(JSON.stringify(res));
  expect(res.lines.length).toBeGreaterThan(0);
  expect(res.in).toBeGreaterThan(0);
  expect(res.out).toBeGreaterThan(0);
  expect(res.resumed).toBeGreaterThan(0);
  expect(res.stand.length).toBeGreaterThan(0);
  expect(res.passengers).toBeGreaterThan(0);
  void info;
});
