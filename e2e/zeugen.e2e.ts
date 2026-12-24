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
      g.tp(2845, 613, 0); for (let i = 0; i < 20; i++) g.step(0.05); // Wüste abseits der Landstraßen: keine Passanten, keine Kameras
      g.police.clear(); g.wanted.clear();
      const who = g.wanted.offense(6, { x: 2845, z: 613, min: 15 });
      for (let i = 0; i < 200; i++) g.step(0.05);
      return { who, stars: g.wanted.stars };
    });
    expect(r).toEqual({ who: null, stars: 0 });
  });

  test('Kamera: Meldung nach der Auswertung, Polizei sucht am Tatort', async ({ page }) => {
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      // Kreuzungskamera suchen und einen Punkt in ihrem Bild nehmen
      let cam: any = null, who = '', tx = 0, tz = 0;
      for (const [x, z] of [[300, 300], [-300, 200], [200, -300], [500, 100]]) {
        g.tp(x, z, 0); for (let i = 0; i < 10; i++) g.step(0.05);
        cam = g.camsAt(x, z, 200).find((c: any) => c.pole);
        if (!cam) continue;
        tx = cam.x + Math.sin(cam.yaw) * 12; tz = cam.z + Math.cos(cam.yaw) * 12;
        g.tp(tx, tz, 0); for (let i = 0; i < 10; i++) g.step(0.05);
        g.police.clear(); g.wanted.clear();
        who = g.wanted.offense(2, { x: tx, z: tz, min: 8 });
        if (who !== 'police') break; // zufällig ein Beamter in Sicht: nächste Kreuzung
        g.wanted.clear();
      }
      if (!cam) return { cam: false };
      g.step(0.05);
      const early = g.wanted.stars;
      g.tp(tx + 260, tz, 0); // Spieler ist weg, bevor die Aufnahme ausgewertet ist
      // bis die Suche beginnt; danach darf eine neue Streife den Spieler jederzeit zufällig entdecken
      for (let i = 0; i < 80 && !g.police.searching; i++) g.step(0.05);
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
          if (g.police.spots(x, z, 50)) continue; // sonst meldet die Streife selbst (Prüfer wanted.gate)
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

  test('Kamera zerschießen: fällt aus, meldet nichts mehr, wird nach 3 Minuten ersetzt', async ({ page }) => {
    test.setTimeout(180_000);
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      let cam: any = null;
      for (const [x, z] of [[300, 300], [-300, 200], [200, -300]]) {
        g.tp(x, z, 0); for (let i = 0; i < 12; i++) g.step(0.05);
        cam = g.camsAt(x, z, 200).find((c: any) => c.pole);
        if (cam) break;
      }
      if (!cam) return { cam: false };
      const tx = cam.x + Math.sin(cam.yaw) * 12, tz = cam.z + Math.cos(cam.yaw) * 12;
      g.tp(tx, tz, 0); for (let i = 0; i < 12; i++) g.step(0.05);
      g.police.clear(); g.wanted.clear();
      const head = g.camHeads().find((h: any) => h.id === cam.id);
      if (!head) return { cam: true, head: false };
      const ox = tx, oy = g.player.position.y + 1.5, oz = tz, d = Math.hypot(head.x - ox, head.y - oy, head.z - oz);
      g.bullets.fire(ox, oy, oz, (head.x - ox) / d, (head.y - oy) / d, (head.z - oz) / d, 200, 20, 'player');
      for (let i = 0; i < 6; i++) g.step(0.05);
      const broken = g.camOff.has(cam.id);
      const gone = !g.camHeads().some((h: any) => h.id === cam.id);
      g.wanted.clear(); g.wanted.pending.length = 0;
      const who = g.wanted.offense(1, { x: tx, z: tz, min: 8 });
      g.wanted.clear(); g.wanted.pending.length = 0;
      for (let i = 0; i < 3700; i++) g.step(0.05); // Ersatz nach 180 s
      return { cam: true, head: true, broken, gone, notCamera: who !== 'camera', repaired: !g.camOff.has(cam.id) };
    });
    expect(r).toEqual({ cam: true, head: true, broken: true, gone: true, notCamera: true, repaired: true });
  });

  test('nach dem Tod keine Sterne, auch kein verspäteter Zeugenanruf', async ({ page }) => {
    const r = await page.evaluate(() => {
      const g = (window as any).__game;
      g.ui.setTestMode(false);
      g.tp(30, 62, 0); for (let i = 0; i < 60; i++) g.step(0.05);
      g.wanted.atLeast(45);
      const p = g.player.position;
      let caller = false; // ein Zeuge telefoniert gerade (je nach Zufallsstrom kommt erst nach einer Weile einer vorbei)
      for (let i = 0; i < 40 && !(caller = g.pedestrians.witnessCrime(p.x, p.z, 40, true)); i++) { for (let k = 0; k < 20; k++) g.step(0.05); g.wanted.atLeast(45); }
      g.wanted.offense(2, { x: p.x + 5, z: p.z });
      for (let i = 0; i < 20; i++) g.step(0.05);
      g.stats.damage(5000);
      for (let i = 0; i < 200 && g.ui.state() !== 'dead'; i++) g.step(0.05);
      const dead = g.ui.state();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
      let maxHeat = 0;
      for (let i = 0; i < 400; i++) { g.step(0.05); maxHeat = Math.max(maxHeat, g.wanted.heat); }
      return { caller, dead, state: g.ui.state(), maxHeat, stars: g.wanted.stars };
    });
    expect(r).toEqual({ caller: true, dead: 'dead', state: 'playing', maxHeat: 0, stars: 0 });
  });
});
