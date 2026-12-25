import { test, expect, type Page } from '@playwright/test';

/** Überfälle, Polizeiwache, Marktstand, Bautrupp: Szenarien für die Funktionen vom 01.12.26. */
async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.ui.setTestMode(true); g.setTime(0.4); g.step(0.05); });
}

test('Transporter-Überfall: Besatzung, Heck aufbrechen, Beute, Säcke', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number, fn?: () => void) => { for (let i = 0; i < n; i++) { fn?.(); g.step(0.05); } };
    const sx = 55, sz = 40;
    g.tp(sx, sz, 0); step(5);
    const van = new g.VehicleCls(g.BANKVAN_SPEC, sx, sz + 9, Math.PI); g.scene.add(van.group); g.vehicles.push(van);
    g.tp(sx + 0.5, sz + 5.5, 0); kd('KeyG', true); step(3);
    const m0 = g.stats.money;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false);
    const start = g.heist().van;
    const rear = { x: van.x - Math.sin(van.heading) * 3.8, z: van.z - Math.cos(van.heading) * 3.8 };
    step(110, () => { g.player.position.x = rear.x; g.player.position.z = rear.z; });
    // Kamera darf nicht in der Karosserie liegen (Figur steht am Heck)
    const cp = g.camera.position, ddx = cp.x - van.x, ddz = cp.z - van.z, sn = Math.sin(van.heading), cs = Math.cos(van.heading);
    // Dachhöhe aus den Meshes (Kamera über dem Dach liegt nicht in der Karosserie)
    van.group.updateMatrixWorld(true);
    let roof = -1e9; van.group.traverse((o: any) => { if (o.isMesh) { o.geometry.computeBoundingBox(); roof = Math.max(roof, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).max.y); } });
    const camInside = Math.abs(ddx * cs - ddz * sn) < van.spec.width / 2 && Math.abs(ddx * sn + ddz * cs) < van.spec.length / 2 && cp.y < roof + 0.2;
    const paid = g.stats.money - m0, bags = g.heist().bags;
    step(30); // Säcke müssen erst liegen (Aufheben ab 1,2 s)
    const bagObjs = g.scene.children.filter((c: any) => c.isMesh && c.name === 'beutesack');
    for (let pass = 0; pass < 1; pass++) for (const b of bagObjs) { if (!b.parent) continue; g.player.position.set(b.position.x, b.position.y, b.position.z); step(2); }
    return { camInside, start, paid, bags, total: g.stats.money - m0, left: g.heist().bags, after: g.heist().van };
  });
  expect(r.camInside).toBe(false);
  expect(r.start).toBe('surrender');
  expect(r.bags).toBe(7);
  expect(r.paid).toBeGreaterThan(500);
  expect(r.total).toBeGreaterThanOrEqual(1500); // sofortige Beute plus alle sieben Säcke
  expect(r.left).toBe(0);
  expect(r.after).toBeNull();
  expect(errors).toEqual([]);
});

test('Marktstand: Menü heilt, Überfall bringt Beute', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number, fn?: () => void) => { for (let i = 0; i < n; i++) { fn?.(); g.step(0.05); } };
    let st: any = null;
    for (let x = -700; x <= 700 && !st; x += 140) for (let z = -700; z <= 700 && !st; z += 140) { g.tp(x, z, 0); step(2); const a = g.city.stallsNear(x, z, 160); if (a.length) st = a[0]; }
    if (!st) return { found: false };
    const spot = { x: st.x, z: st.z - st.back * 2.0 };
    g.tp(spot.x, spot.z, 0); step(10);
    g.stats.health = 100;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(2);
    const menu = g.shop.state().menu;
    const m0 = g.stats.money, h0 = g.stats.health;
    kd('Digit2', true); g.step(0.05); kd('Digit2', false); step(2);
    const healed = g.stats.health - h0, cost = m0 - g.stats.money;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(2); // Menü schließen
    kd('KeyG', true); step(3);
    const m1 = g.stats.money;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false);
    step(100, () => { g.player.position.x = spot.x; g.player.position.z = spot.z; });
    return { found: true, menu, healed, cost, loot: g.stats.money - m1, stars: g.wanted.stars };
  });
  expect(r.found).toBe(true);
  expect(r.menu).toBe('market');
  expect(r.healed).toBeGreaterThan(40);
  expect(r.cost).toBeGreaterThan(0);
  expect(r.loot).toBeGreaterThanOrEqual(40);
  expect(r.stars).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Polizeiwache: stellen beendet die Fahndung, ab 4 Sternen gesperrt, Waffe löst Alarm aus', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number, fn?: () => void) => { for (let i = 0; i < n; i++) { fn?.(); g.step(0.05); } };
    const pol = g.city.shopsNear(0, 0, 1500).find((s: any) => s.kind === 'police');
    const out: any = {};
    g.stats.earn(2000);
    // 4 Sterne: Tür gesperrt
    g.tp(pol.x, pol.z + 1.2, Math.PI); step(10); g.wanted.atLeast(25); step(2);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(30);
    out.locked = !g.shop.state().interior;
    // 2 Sterne: hinein, stellen
    g.wanted.clear?.(); g.wanted.atLeast(8); step(2);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(30);
    out.inside = g.shop.state().interior;
    const P = g.player.position, x0 = P.x, y0 = P.y, z0 = P.z;
    P.set(x0, y0, z0 - 5.5); step(3);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(2);
    out.menu = g.shop.state().menu;
    kd('Digit2', true); g.step(0.05); kd('Digit2', false); step(3);
    out.starsNachStellen = g.wanted.stars;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); step(2);
    // Waffe ziehen: Alarm
    kd('KeyG', true); step(5);
    out.starsWaffe = g.wanted.stars;
    return out;
  });
  expect(r.locked).toBe(true);
  expect(r.inside).toBe(true);
  expect(r.menu).toBe('police');
  expect(r.starsNachStellen).toBe(0);
  expect(r.starsWaffe).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('Bautrupp richtet umgefahrene Laternen wieder auf', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.tp(0, 0, 0); step(20);
    const sm = g.city.smashProps(0, 0, 40, 99).filter((s: any) => s.pole).slice(0, 2);
    sm.forEach((s: any) => g.repairCrew.report(s.x, s.z, s.restore));
    const phases: string[] = [];
    let doneAt = -1;
    for (let i = 0; i < 6000; i++) {
      g.step(0.05);
      const a = g.repairCrew.active;
      if (a && phases[phases.length - 1] !== a.phase) phases.push(a.phase);
      if (!a && g.repairCrew.jobs.length === 0 && i > 200) { doneAt = i * 0.05; break; }
    }
    const again = g.city.smashProps(0, 0, 40, 99).filter((s: any) => s.pole).length;
    return { n: sm.length, phases, doneAt, again, trucks: g.vehicles.filter((v: any) => v.spec.name === 'Baustellenwagen').length };
  });
  expect(r.n).toBeGreaterThan(0);
  expect(r.phases).toContain('work');
  expect(r.doneAt).toBeGreaterThan(0);
  expect(r.again).toBeGreaterThanOrEqual(r.n); // wieder aufgestellt (umknickbar)
  expect(r.trucks).toBe(0);
  expect(errors).toEqual([]);
});

test('Festnahme am Steuer: Fahrer wird aus dem Wagen gezogen, danach Festnahme-Menü', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    g.ui.setTestMode(false); // echte Szenen (Ausziehen, Festnahme) statt sofortigem Respawn
    g.tp(55, 55, 0); step(10);
    const car = new g.VehicleCls(g.SPECS.sedan, 57.5, 55, 0); g.scene.add(car.group); g.vehicles.push(car);
    step(2); kd('KeyF', true); g.step(0.05); kd('KeyF', false); step(30);
    const out: any = { driving: g.getDriving() === car };
    g.wanted.atLeast(8);
    g.police.onBusted.forEach((f: () => void) => f());
    out.stateDuringExit = g.ui.state();
    step(5); out.drivingAfterStart = g.getDriving() !== null;
    step(200);
    out.drivingAfter = g.getDriving() !== null;
    return out;
  });
  await page.waitForFunction(() => (window as any).__game.ui.state() === 'dead', undefined, { timeout: 10_000 });
  r.state = await page.evaluate(() => (window as any).__game.ui.state());
  r.menu = await page.evaluate(() => document.querySelector('#menus')?.textContent ?? '');
  expect(r.driving).toBe(true);
  expect(r.stateDuringExit).toBe('playing'); // Szene läuft noch, erst danach das Menü
  expect(r.drivingAfterStart).toBe(false);   // Fahrer wurde sofort aus dem Wagen genommen
  expect(r.drivingAfter).toBe(false);
  expect(r.state).toBe('dead');
  expect(r.menu).toContain('FESTGENOMMEN');
  expect(errors).toEqual([]);
});

test('Marktstand-Überfall: ein Zeuge ruft die Polizei, ein Beamter in Sichtweite löst sofort Fahndung aus', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    let st: any = null;
    for (let x = -700; x <= 700 && !st; x += 140) for (let z = -700; z <= 700 && !st; z += 140) { g.tp(x, z, 0); step(2); const a = g.city.stallsNear(x, z, 160); if (a.length) st = a[0]; }
    if (!st) return { found: false };
    g.tp(st.x, st.z - st.back * 2.0, 0); step(120); // Passanten nachrücken lassen
    g.police.clear(); g.wanted.clear();
    // Abbrüche mitschreiben: Fällt der Test in der CI, steht der Grund in der Meldung
    const why: string[] = [], pm = g.pedestrians, drop = pm.dropHelp.bind(pm);
    pm.dropHelp = (p: any) => { if (p.help?.mode === 'report') why.push(`Rest ${p.help.t.toFixed(2)} s, Panik ${p.panic.toFixed(1)}, HP ${p.hp}, ${p.state}, ${Math.hypot(p.x - st.x, p.z - st.z).toFixed(1)} m vom Stand, ${Math.hypot(p.x - g.player.position.x, p.z - g.player.position.z).toFixed(1)} m vom Spieler, ${(new Error().stack ?? '').split('\n').slice(2, 6).map((l) => l.trim().split(' ')[1]).join(' < ')}`); drop(p); };
    kd('KeyG', true); step(3);
    // Der nächste Passant ab 16 m vom Stand ruft an, legt aber auf, wenn unter 14 m von ihm geschossen wird (`CALL_SCARE`); der Spieler steht 2 m neben
    // dem Stand. Wer dazwischen steht, geht deshalb vorher weg, und es muss jemand in sicherem Abstand da sein.
    const dist = (p: any) => Math.hypot(p.x - st.x, p.z - st.z), safe = () => pm.peds.some((p: any) => p.state === 'walk' && !p.bridge && !p.help && !p.dodge && dist(p) > 20 && dist(p) < 38);
    for (let i = 0; i < 400 && !safe(); i++) g.step(0.05);
    for (const p of [...pm.peds]) if (dist(p) > 5 && dist(p) < 20) { g.scene.remove(p.human.group); pm.peds.splice(pm.peds.indexOf(p), 1); }
    kd('KeyE', true); g.step(0.05); kd('KeyE', false);
    const callers = g.pedestrians.peds.filter((p: any) => p.help?.mode === 'report').length;
    const reports: number[] = [];
    g.pedestrians.onReport.push(() => reports.push(g.wanted.heat));
    // Verkehr am Stand anhalten (Zeuge steht 16 bis 40 m entfernt): ein vorbeirasendes Auto erschreckt den Zeugen (Anruf bricht ab) oder fährt ihn um
    const calm = () => { for (const v of g.vehicles) if (Math.hypot(v.x - st.x, v.z - st.z) < 60) { v.vx = 0; v.vz = 0; } };
    for (let i = 0; i < 140; i++) { calm(); g.player.position.set(st.x, g.player.position.y, st.z - st.back * 2.0); g.step(0.05); }
    why.push(`am Ende: ${pm.peds.filter((p: any) => p.help).map((p: any) => `${p.help.mode} ${p.help.t.toFixed(1)}`).join(', ')}; Spieler HP ${g.stats.hp}, Fahndung ${g.wanted.heat}, ${pm.peds.length} Passanten`);
    return { found: true, callers, reports: reports.length, why };
  });
  expect(r.found).toBe(true);
  expect(r.callers).toBe(1);
  expect(r.reports, r.why?.join('\n')).toBe(1);
  expect(errors).toEqual([]);
});

test('Laden-Überfall: Folgen draußen (Absperrung, Farbbeutel, Rauchspur, Radiomeldung)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const step = (n: number) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const banners: string[] = [];
    const seen = new MutationObserver(() => {}); // Änderungen sammeln und am Ende auslesen (die Schleife läuft synchron)
    seen.observe(document.getElementById('banner')!, { childList: true, subtree: true });
    const collect = () => { for (const rec of seen.takeRecords()) rec.addedNodes.forEach((n) => banners.push(n.textContent ?? '')); };
    const sh = g.city.shopsNear(0, 0, 900).find((s: any) => s.kind === 'kiosk');
    g.tp(sh.x + sh.nx * 3, sh.z + sh.nz * 3, 0); step(5);
    g.shop.enter('kiosk', sh.x, sh.z); g.step(0.05);
    const rnd = Math.random; Math.random = () => 0.01; // Farbbeutel sicher (das Modul liest Math.random erst beim Aufruf)
    kd('KeyG', true); for (let i = 0; i < 50; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    kd('KeyH', true); g.step(0.05); kd('KeyH', false); step(90);
    kd('KeyG', false);
    const pendingInside = g.aftermath.pending, m0 = g.stats.money;
    g.shop.leave(); g.step(0.05);
    Math.random = rnd;
    collect();
    const out = { pendingInside, pendingAfter: g.aftermath.pending, lost: m0 - g.stats.money, marked: g.aftermath.marked, stars: 0, cordon: false, radio: '', dye: banners.some((b) => b.startsWith('FARBBEUTEL')) };
    step(160); // 8 s: Radiomeldung, Streife unterwegs
    out.stars = g.wanted.stars;
    out.cordon = g.police.investigations.list.some((n: any) => n.accident && Math.hypot(n.x - sh.x, n.z - sh.z) < 10);
    collect();
    out.radio = banners.find((b) => b.startsWith('RADIO')) ?? '';
    return out;
  });
  expect(r.pendingInside).toBe(true);
  expect(r.pendingAfter).toBe(false);
  expect(r.dye).toBe(true);
  expect(r.lost).toBeGreaterThan(0);
  expect(r.marked).toBeGreaterThan(50);
  expect(r.stars).toBeGreaterThanOrEqual(1);
  expect(r.cordon).toBe(true);
  expect(r.radio).toContain('Kiosk');
  expect(errors).toEqual([]);
});
