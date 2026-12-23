import { expect, test } from '@playwright/test';
import { logicUrl } from './ciUrl';

/** Nagelband-Auslöser: ab 4 Sternen schickt die Polizei einen Streifenwagen voraus, der anhält, das Band holt und wirft. */
test('Streifenwagen rückt von vorn an und legt ein Nagelband aus', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(logicUrl('/?seed=1&manual'));
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => {
    const q = (window as any).__game;
    q.ui.start(); q.ui.setTestMode(false); q.setTime(0.5); q.step(0.05);
    q.tp(55, 20, 0);
    for (let i = 0; i < 40; i++) q.step(0.05);
    const v = q.vehicles.filter((c: any) => !c.aiControlled && !c.wrecked).sort((a: any, b: any) => Math.hypot(a.x - 55, a.z - 20) - Math.hypot(b.x - 55, b.z - 20))[0];
    q.testCar = v;
    v.x = 55; v.z = 25; v.heading = 0; v.speed = 0;
    q.tp(55, 22, 0);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    q.step(0.05);
  });
  const entered = await page.evaluate(() => (window as any).__game.info());
  console.log('info', JSON.stringify(entered).slice(0, 300));
  await page.evaluate(() => {
    const q = (window as any).__game;
    q.wanted.atLeast(60); q.wanted.markLethal();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  });
  const until = (phase: string) => page.evaluate((ph) => {
    const q = (window as any).__game;
    for (let i = 0; i < 1500; i++) {
      q.step(0.05);
      // Der Testwagen fährt ungelenkt geradeaus: Spur vor ihm freihalten, sonst steckt er je nach Zufallsstrom im Verkehr und der Beamte gibt (richtig) auf
      const own = q.testCar, cops = new Set(q.police.cops.map((c: any) => c.vehicle));
      for (const o of q.vehicles) if (o !== own && !cops.has(o) && Math.abs(o.x - own.x) < 5 && o.z > own.z && o.z - own.z < 45) o.x += 400;
      own.x = 55; own.heading = 0;
      const sp = q.police.cops.find((c: any) => c.spike);
      if (sp) { const c = q.testCar, k = 9 / Math.max(9, c.speed); c.vx *= k; c.vz *= k; } // mit Vollgas (19 m/s) ist der Spieler vorbei, bevor das Band fliegt
      if (ph === 'strip' ? q.police.spikes.strips.length : sp?.spike.phase === ph) {
        const p = q.player.position;
        if (ph === 'strip') { const st = q.police.spikes.strips[0]; q.look(p.x + 3, p.y + 3, p.z - 6, st.x, 0.3, st.z); }
        else { const v = sp.vehicle; q.look(v.x + 5, v.group.position.y + 2.2, v.z - 6, v.x, v.group.position.y + 0.9, v.z - 1); }
        return { phase: ph, t: +(i * 0.05).toFixed(1), ahead: sp ? Math.round(sp.vehicle.z - p.z) : null };
      }
    }
    return null;
  }, phase);
  const seen: unknown[] = [];
  for (const ph of ['walk', 'open', 'take', 'strip']) {
    const r = await until(ph);
    seen.push(r);
    expect(r, ph).not.toBeNull();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/durchlauf/nagelband-ausloeser-${ph}.png` });
  }
  console.log(JSON.stringify(seen));
  expect(errors).toEqual([]);
});
