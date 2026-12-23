import { expect, test } from '@playwright/test';

/** Sichtbare Fahrzeugschäden im laufenden Spiel: Schüsse, Unfall, Schrammen an der Wand, Radverlust, Explosion, Werkstatt. */
test('Fahrzeugschäden: Einschüsse, abgefahrener Spiegel, verlorenes Rad, Trümmer, Reparatur', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=1&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, S = g.SPECS;
    g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); g.setTime(0.5);
    g.tp(1500, -300, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    const X = g.player.position.x + 14, Z = g.player.position.z;
    const mk = (n: string, x: number, z: number, h = 0) => { const v = new g.VehicleCls(S[n], x, z, h); g.vehicles.push(v); g.scene.add(v.group); g.step(0.02); return v; };
    const away = (v: any) => { g.scene.remove(v.group); g.vehicles.splice(g.vehicles.indexOf(v), 1); };
    const run = (s: number) => { for (let i = 0; i < s * 20; i++) g.step(0.05); };
    const out: Record<string, unknown> = {};
    // Schüsse über die echten Geschosse
    const a = mk('sedan', X, Z), y = a.group.position.y;
    const fire = (px: number, py: number, pz: number, dx: number, dz: number) => { g.bullets.fire(px, py, pz, dx, 0, dz, 90, 10, 'player'); run(0.2); };
    for (let i = 0; i < 4; i++) fire(X + 5, y + 0.72, Z - 0.6 + i * 0.3, -1, 0);
    out.holes = a.damageLook?.holes.length; out.shown = g.carDetail.counts.holes;
    const lamp = a.body.parts.get('headL'); fire(X + lamp.x, y + lamp.y, Z + 6, 0, -1); out.lamp = a.lacks('headL');
    const w = a.wheelWorld(0); fire(w.x + Math.sign(w.x - X) * 4, y + 0.36, w.z + 0.28, -Math.sign(w.x - X), 0); out.wheel = a.wheelLook(0);
    away(a);
    // Schweifender Kontakt: Wagen schrammt mit Tempo an einem Lastwagen entlang
    const b = mk('sedan', X - 0.35, Z - 9, 0.13), t = mk('truck', X + 2.4, Z); t.anchored = true;
    b.vz = 14; b.vx = 1.83; const slide: string[] = []; for (let i = 0; i < 30; i++) { g.step(0.05); slide.push(`${(b.x - X).toFixed(2)}/${(b.z - Z).toFixed(1)}/${b.speed.toFixed(1)}`); }
    out.slide = slide.filter((_, i) => i % 4 === 0).join(' ');
    out.scraped = [b.lacks('mirrorL'), b.lacks('mirrorR')];
    away(b); away(t);
    // Unfall und Radverlust
    const c = mk('sedan', X, Z), d = mk('suv', X, Z + 8); c.vz = 24; run(1.5);
    out.crash = [...c.body.gone]; out.dents = c.body.dents.length;
    c.loseWheel(1); run(1); out.loose = g.looseParts.list.map((l: any) => l.part);
    out.meshOwn = c.shellMeshes.some((m: any) => m.userData.ownGeo);
    const calls = c.shellMeshes.length; c.repair(); out.repaired = !c.scarred && c.shellMeshes.length === calls && !c.shellMeshes.some((m: any) => m.userData.ownGeo);
    away(d);
    // Explosion
    g.wanted.clear(); c.damage(1000); g.explode(c); run(0.5); out.blown = [...c.body.gone]; const old = [...g.looseParts.list]; out.after = old.length;
    run(50); out.gone = g.looseParts.list.filter((l: any) => old.includes(l)).length; // andere Unfälle im Verkehr dürfen neue Teile bringen
    return out;
  });
  console.log(JSON.stringify(r));
  expect(errors).toEqual([]);
  expect(r.holes).toBe(4); expect(r.lamp).toBe(true); expect(r.wheel).toBe('flat');
  expect(r.scraped).toEqual([true, false]);
  expect(r.crash).toContain('bumperF'); expect(r.dents).toBeGreaterThan(0);
  expect(r.loose).toContain('bumperF'); expect(r.loose).toContain('wheel');
  expect(r.meshOwn).toBe(true); expect(r.repaired).toBe(true);
  expect(r.blown).toContain('hood'); expect(r.after).toBeGreaterThan(2); expect(r.gone).toBe(0);
});
