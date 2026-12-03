import { expect, test } from '@playwright/test';

/** Fahndung nur mit Zeugen: Kamera meldet nach der Auswertung, Passant nach seinem Anruf, ohne Zeugen keine Sterne. */
test.describe('Zeugen und Überwachungskameras', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?seed=5&manual&norender');
    await page.waitForFunction(() => !!(window as any).__game);
    await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  });

  test('ohne Zeugen keine Fahndung', async ({ page }) => {
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      g.tp(-900, 55, 0); for (let i = 0; i < 20; i++) g.step(0.05); // Umland: keine Passanten, keine Kameras
      g.police.clear(); g.wanted.clear();
      const who = g.wanted.offense(6, { x: -900, z: 55, min: 15 });
      for (let i = 0; i < 200; i++) g.step(0.05);
      return { who, stars: g.wanted.stars };
    });
    expect(r).toEqual({ who: null, stars: 0 });
  });

  test('Kamera: Meldung nach der Auswertung, Polizei sucht am Tatort', async ({ page }) => {
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      // Kreuzungskamera suchen und einen Punkt in ihrem Bild nehmen
      let cam: any = null;
      for (const [x, z] of [[300, 300], [-300, 200], [200, -300], [500, 100]]) {
        g.tp(x, z, 0); for (let i = 0; i < 10; i++) g.step(0.05);
        cam = g.camsAt(x, z, 200).find((c: any) => c.pole);
        if (cam) break;
      }
      if (!cam) return { cam: false };
      const tx = cam.x + Math.sin(cam.yaw) * 12, tz = cam.z + Math.cos(cam.yaw) * 12;
      g.tp(tx, tz, 0); for (let i = 0; i < 10; i++) g.step(0.05);
      g.police.clear(); g.wanted.clear();
      const who = g.wanted.offense(2, { x: tx, z: tz, min: 8 });
      g.step(0.05);
      const early = g.wanted.stars;
      g.tp(tx + 260, tz, 0); // Spieler ist weg, bevor die Aufnahme ausgewertet ist
      for (let i = 0; i < 80; i++) g.step(0.05);
      const ls = g.police.lastSeen;
      return { cam: true, who, early, stars: g.wanted.stars, searching: g.police.searching, nearCrime: ls ? Math.hypot(ls.x - tx, ls.z - tz) < 5 : false };
    });
    expect(r).toEqual({ cam: true, who: 'camera', early: 0, stars: 2, searching: true, nearCrime: true });
  });

  test('Passant ruft an: Fahndung erst nach dem Anruf', async ({ page }) => {
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      g.tp(30, 62, 0);
      for (let i = 0; i < 60; i++) g.step(0.05);
      g.police.clear(); g.wanted.clear();
      // Tatort: neben einem Passanten, ohne Kamera und ohne Beamte
      let spot: any = null;
      for (const p of g.pedestrians.peds) {
        if (p.state !== 'walk') continue;
        for (let a = 0; a < 8 && !spot; a++) {
          const x = p.x + Math.sin(a) * 15, z = p.z + Math.cos(a) * 15;
          if (g.city.pushOutCircle(x, z, 0.5)) continue;
          if (g.camsAt(x, z, 45).some((c: any) => Math.hypot(c.x - x, c.z - z) < c.range)) continue;
          spot = { x, z };
        }
        if (spot) break;
      }
      if (!spot) return { spot: false };
      g.tp(spot.x, spot.z, 0); g.step(0.05);
      const who = g.wanted.offense(1, { x: spot.x, z: spot.z, min: 8, r: 35 });
      const caller = g.pedestrians.peds.some((p: any) => p.help?.mode === 'report');
      for (let i = 0; i < 40; i++) g.step(0.05); // 2 s: Zeuge telefoniert noch
      const during = g.wanted.stars;
      for (let i = 0; i < 120; i++) g.step(0.05);
      return { spot: true, who, caller, during, stars: g.wanted.stars };
    });
    expect(r).toEqual({ spot: true, who: 'witness', caller: true, during: 0, stars: 2 });
  });
});
