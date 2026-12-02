import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}

/** Höchste erlaubte Anfahrtszeit der Feuerwehr (Spielsekunden vom Notruf bis „serve“). Gemessen: 13 bis 55 s. */
const MAX_ARRIVAL = 60;

const SPOTS: [string, number, number][] = [['Mitte', 55, 55], ['West', -300, -250], ['Ost', 300, 200], ['Nord-West', -150, 350], ['Süd-Ost', 450, -120]];

test('F2: Feuerwehr erreicht ein brennendes Wrack an fünf Orten in unter 60 s', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  const results: { name: string; started: boolean; arrival: number | null; phases: string[] }[] = [];
  for (const [name, x, z] of SPOTS) {
    const r = await page.evaluate(([x, z]) => {
      const g = (window as any).__game;
      g.police.clear(); g.wanted.clear(); g.tp(x, z, 0);
      for (let i = 0; i < 30; i++) g.step(0.05);
      // brennendes Wrack in 12 m Entfernung
      const car = new g.VehicleCls(g.SPECS.sedan, x + 12, z + 12, 0); g.scene.add(car.group); g.vehicles.push(car);
      car.damage(9999); g.explode(car);
      for (let i = 0; i < 20; i++) g.step(0.05);
      const msg: string = g.phoneEnv.emergency('fire');
      const call = g.dispatch.calls[0];
      if (!call) return { started: false, arrival: null, phases: [] as string[], msg };
      let t = 0, arrival: number | null = null, last = '';
      const phases: string[] = [];
      for (let i = 0; i < 2400 && g.dispatch.calls.length; i++) { // höchstens 120 s
        g.step(0.05); t += 0.05;
        const c = g.dispatch.calls[0]; if (!c) break;
        if (c.phase !== last) { last = c.phase; phases.push(`${c.phase}@${t.toFixed(0)}`); }
        if (c.phase === 'serve') { arrival = t; break; }
      }
      // Rest abarbeiten, damit der nächste Ort sauber startet
      for (let i = 0; i < 4000 && g.dispatch.calls.length; i++) { g.step(0.05); const c = g.dispatch.calls[0]; if (c && c.phase === 'serve') g.tp(c.r.v.x + 8, c.r.v.z, 0); }
      return { started: true, arrival, phases, msg };
    }, [x, z] as [number, number]);
    results.push({ name, started: r.started, arrival: r.arrival, phases: r.phases });
  }
  console.log('FEUERWEHR', JSON.stringify(results));
  for (const r of results) {
    expect(r.started, `${r.name}: Notruf wurde angenommen`).toBe(true);
    expect(r.arrival, `${r.name}: Feuerwehr kommt an`).not.toBeNull();
    expect(r.arrival!, `${r.name}: Anfahrt in Sekunden`).toBeLessThan(MAX_ARRIVAL);
  }
});
