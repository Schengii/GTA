import { test } from '@playwright/test';

/** Kein Test mit Budget: misst, wie viele Draw-Calls und Dreiecke Fahrzeuge in der Stadt ausmachen (Entscheidung über eine Fernstufe). */
test('Messung: Anteil der Fahrzeuge an Draw-Calls', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  const res: any = {};
  for (const [name, x, z] of [['stadt', 12, 62], ['stadt-rand', 700, 300]] as const) {
    await page.evaluate(([x, z]) => { const g = (window as any).__game; g.tp(x, z); for (let i = 0; i < 400; i++) g.step(0.05); }, [x, z]);
    res[name] = await page.evaluate(async () => {
      const g = (window as any).__game;
      const med = async (n: number) => { const c: number[] = [], t: number[] = []; for (let i = 0; i < n; i++) { await new Promise((r) => requestAnimationFrame(() => r(0))); const f = g.info(); c.push(f.calls); t.push(f.tris); } const m = (a: number[]) => a.slice().sort((p, q) => p - q)[a.length >> 1]; return { calls: m(c), tris: m(t) }; };
      await new Promise((r) => setTimeout(r, 1500));
      const withV = await med(30), list = g.vehicles as any[];
      const near = list.filter((v) => Math.hypot(v.x - g.player.position.x, v.z - g.player.position.z) < 150).length;
      list.forEach((v) => { v.group.visible = false; });
      const without = await med(30);
      list.forEach((v) => { v.group.visible = true; });
      return { withV, without, vehicles: list.length, near };
    });
  }
  console.log('FAHRZEUGE', JSON.stringify(res));
});
