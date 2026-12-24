import { test, expect, type Page } from '@playwright/test';

/** Spiel starten (frischer Spielstand) und `window.__game` bereitstellen. */
async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
}
const key = (page: Page, code: string, ms = 0) => page.evaluate(({ code, ms }) => { const g = (window as any).__game; window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(Math.max(0.02, ms)); window.dispatchEvent(new KeyboardEvent('keyup', { code })); }, { code, ms });
const steps = (page: Page, n: number, dt = 0.05) => page.evaluate(({ n, dt }) => { const g = (window as any).__game; for (let i = 0; i < n; i++) g.step(dt); }, { n, dt });

test('Spiel startet ohne Fehler', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await steps(page, 40);
  expect(await page.evaluate(() => (window as any).__game.ui.state())).toBe('playing');
  expect(errors).toEqual([]);
});

test('Gefängnis: Zelle, Haftzeit läuft, danach frei', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as any).__game.jailTest.start(1));
  await steps(page, 3);
  expect(await page.evaluate(() => (window as any).__game.shop.state().interior)).toBe(true);
  await steps(page, 900); // 45 s
  expect(await page.evaluate(() => (window as any).__game.jailTest.state())).toBeNull();
  expect(await page.evaluate(() => (window as any).__game.shop.state().interior)).toBe(false);
});

test('Hotel: Zimmer heilt voll und kostet Geld', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const sh = g.city.shopsNear(0, 0, 900).find((s: any) => s.kind === 'hotel') ?? { x: -16.1, z: -150 };
    g.stats.health = 40; g.stats.money = 500;
    g.shop.enter('hotel', sh.x, sh.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false);
    const menu = g.shop.state().menu;
    kd('Digit1', true); g.step(0.05); kd('Digit1', false);
    return { menu, health: g.stats.health, max: g.stats.maxHealth, money: g.stats.money };
  });
  expect(r.menu).toBe('hotel');
  expect(r.health).toBe(r.max);
  expect(r.money).toBeLessThan(500);
});

test('Bankraub: Beute, Alarm verriegelt die Tür, danach frei', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const sh = g.city.shopsNear(0, 0, 900).find((s: any) => s.kind === 'bank');
    g.tp(sh.x + sh.nx * 3, sh.z + sh.nz * 3, 0); g.step(0.05);
    g.shop.enter('bank', sh.x, sh.z); g.step(0.05);
    const m0 = g.stats.money;
    kd('KeyG', true); for (let i = 0; i < 50; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    kd('KeyH', true); g.step(0.05); kd('KeyH', false); for (let i = 0; i < 90; i++) g.step(0.05); // Kasse leeren dauert etwa 3,6 s
    const loot = g.stats.money - m0, stars = g.wanted.stars;
    kd('KeyG', false);
    for (let i = 0; i < 40; i++) { kd('KeyS', true); g.step(0.05); } kd('KeyS', false);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); for (let i = 0; i < 20; i++) g.step(0.05);
    const lockedIn = g.shop.state().interior;
    for (let i = 0; i < 300; i++) g.step(0.05);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); for (let i = 0; i < 20; i++) g.step(0.05);
    return { loot, stars, lockedIn, freeAfter: !g.shop.state().interior };
  });
  expect(r.loot).toBeGreaterThanOrEqual(1500);
  expect(r.stars).toBeGreaterThan(0);
  expect(r.lockedIn).toBe(true);
  expect(r.freeAfter).toBe(true);
});

test('Ladentür: E am Eingang führt in den Laden, E am Ausgang wieder hinaus', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const sh = g.city.shopsNear(0, 0, 400).find((s: any) => s.kind === 'garage' || s.kind === 'food' || s.kind === 'gun');
    g.tp(sh.x + sh.nx * 1.2, sh.z + sh.nz * 1.2, Math.atan2(-sh.nx, -sh.nz)); for (let i = 0; i < 20; i++) g.step(0.05);
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 30; i++) g.step(0.05);
    const inside = g.shop.state().interior;
    for (let i = 0; i < 30; i++) { kd('KeyS', true); g.step(0.05); } kd('KeyS', false);
    kd('KeyE', true); g.step(0.02); kd('KeyE', false);
    for (let i = 0; i < 30; i++) g.step(0.05);
    return { inside, outside: !g.shop.state().interior };
  });
  expect(r.inside).toBe(true);
  expect(r.outside).toBe(true);
});

test('Kanister und Pannenhilfe (Taste K)', async ({ page }) => {
  await start(page);
  await page.evaluate(() => { const g = (window as any).__game; g.stats.money = 500; g.tp(0, 0, 0); g.step(0.05); });
  // Fahrzeug in der Nähe nehmen, Tank leeren, Pannenhilfe rufen
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    const v = g.parkedCars?.[0]?.v ?? g.parkedCars?.[0] ?? g.vehicles.find((x: any) => !x.wrecked && Math.abs(x.speed) < 1) ?? g.vehicles[0];
    g.tp(v.x + 2.5, v.z, 0); for (let i = 0; i < 10; i++) g.step(0.05);
    v.fuel = 0; const m0 = g.stats.money;
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 40; i++) g.step(0.05);
    const driving = g.getDriving();
    if (!driving) return { driving: false };
    driving.fuel = 0;
    kd('KeyK', true); g.step(0.05); kd('KeyK', false);
    return { driving: true, fuel: driving.fuel, paid: m0 - g.stats.money };
  });
  expect(r.driving).toBe(true);
  expect(r.fuel).toBeGreaterThan(10);
  expect(r.paid).toBe(80);
});

test('Fahndung: schwere Tat bei 3 Sternen kostet Leben, Spieler stirbt nicht in Sekunden', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.wanted.atLeast(15); g.wanted.markLethal();
    const h0 = g.stats.health;
    let t = 0, minH = h0;
    for (let i = 0; i < 1200 && g.stats.health > 0; i++) { g.step(0.05); t += 0.05; minH = Math.min(minH, g.stats.health); }
    return { h0, minH, t, stars: g.wanted.stars };
  });
  console.log('Fahndung:', JSON.stringify(r));
  expect(r.minH).toBeLessThan(r.h0); // Polizei trifft
  expect(r.t).toBeGreaterThan(5); // aber kein Tod in wenigen Sekunden
});

test('Waffenmenü (Tab) und Ortsanzeige funktionieren nach Auslagerung', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await key(page, 'Tab');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('wmenu')!).display)).toBe('block');
  expect(await page.evaluate(() => document.querySelectorAll('#wmenu .wm-row').length)).toBe(11); // alle Waffen, auch nicht besessene
  await key(page, 'Digit2');
  await steps(page, 3);
  await key(page, 'Tab');
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('wmenu')!).display)).toBe('none');
  await steps(page, 5);
  expect(await page.evaluate(() => document.getElementById('place')!.textContent!.length)).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('Zufallsmission startet am Marker, Zeit läuft, Ziel wird angezeigt', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, m = g.missions;
    g.tp(m.offer.x, m.offer.z); g.step(0.05); g.step(0.05);
    const t0 = m.timeLeft; for (let i = 0; i < 20; i++) g.step(0.05);
    return { phase: m.phase, title: m.def?.title, steps: m.def?.steps.length, ran: t0 - m.timeLeft, hint: document.getElementById('mission')?.textContent ?? '' };
  });
  expect(r.phase).toBe('active');
  expect(r.steps).toBeGreaterThan(1);
  expect(r.ran).toBeGreaterThan(0.5);
  expect(r.hint).toContain(r.title);
});

test('Wachen: Feuerwehr und Rettung haben Bereitschaftswagen auf dem Vorplatz', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 650 });
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, out: Record<string, number> = {};
    for (const kind of ['fire', 'ems']) {
      const st = g.city.stationsNear(0, 0, 1500).find((s: any) => s.kind === kind);
      if (!st) { out[kind] = -1; continue; }
      g.tp(st.x + 25, st.z, -Math.PI / 2); for (let i = 0; i < 80; i++) g.step(0.05);
      const name = kind === 'fire' ? 'Feuerwehr' : 'Krankenwagen';
      out[kind] = g.vehicles.filter((v: any) => v.spec.name === name && !v.aiControlled && Math.hypot(v.x - st.x, v.z - st.z) < 40).length;
    }
    return out;
  });
  await page.screenshot({ path: 'test-results/wache.png' });
  expect(r.fire).toBeGreaterThanOrEqual(1);
  expect(r.ems).toBeGreaterThanOrEqual(1);
});

test('Handy (P): Notruf, Bank, Navi, Taxi, Sperre im Gefängnis', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 650 });
  await start(page);
  const q = (fn: string) => page.evaluate(`(${fn})(window.__game)`);
  const tap = async (code: string) => { await page.keyboard.press(code); await steps(page, 2); };
  const vis = () => page.evaluate(() => getComputedStyle(document.getElementById('phone')!).display);

  await q('(g) => { g.tp(55, 55); g.stats.money = 1000; g.stats.bank = 0; }'); await steps(page, 20);
  await tap('KeyP');
  expect(await vis()).toBe('block');
  const wpn0 = await q('(g) => g.loadout.current');
  await tap('Digit2'); await tap('Digit1'); // Taxi ohne Markierung: Meldung, keine Waffenwahl
  expect(await page.evaluate(() => document.querySelector('#phone .ph-msg')!.textContent)).toContain('Markierung');
  expect(await q('(g) => g.loadout.current')).toBe(wpn0);
  await tap('Backspace');

  // Bank: 100 einzahlen
  await tap('Digit4'); await tap('Digit1');
  expect(await q('(g) => [g.stats.money, g.stats.bank]')).toEqual([900, 100]);
  await tap('Backspace');

  // Navi: erstes Ziel wählen, Markierung steht
  await tap('Digit6'); await tap('Digit1');
  expect(await page.evaluate(() => document.querySelector('#phone .ph-msg')!.textContent)).toContain('Navi');
  await page.screenshot({ path: 'test-results/handy-navi.png' });
  await tap('Backspace');

  // Aufträge per SMS: Kontakt schickt einen Auftrag, Startmarker steht, zweiter Anruf wird abgelehnt
  await q('(g) => { g.missions.phase = "offer"; }');
  await tap('Digit5'); await tap('Digit2'); await tap('Digit1');
  expect(await page.evaluate(() => document.querySelector('#phone .ph-msg')!.textContent)).toContain('Lena');
  expect(await q('(g) => g.missions.phase')).toBe('offer');
  await tap('Digit1');
  expect(await page.evaluate(() => document.querySelector('#phone .ph-msg')!.textContent)).toContain('noch mal');
  await page.screenshot({ path: 'test-results/handy-nachrichten.png' });
  await tap('Backspace'); await tap('Backspace');

  // Notruf: Rettungswagen kommt, heilt, kostet 150
  await q('(g) => { g.stats.health = 60; }');
  await tap('Digit1'); await tap('Digit2');
  await page.screenshot({ path: 'test-results/handy-notruf.png' });
  const r = await q(`(g) => { const m0 = g.stats.money; let arrived = false, t = 0;
    for (let i = 0; i < 4000 && (g.dispatch.calls.length); i++) { g.step(0.05); t += 0.05; const c = g.dispatch.calls[0]; if (c) { g.tp(c.r.v.x + 8, c.r.v.z, 0); arrived = arrived || c.phase !== 'drive'; } }
    return { arrived, t: Math.round(t), health: g.stats.health, max: g.stats.maxHealth, paid: m0 - g.stats.money, left: g.dispatch.calls.length }; }`) as any;
  expect(r.arrived).toBe(true);
  expect(r.health).toBe(r.max);
  expect(r.paid).toBe(150);
  expect(r.left).toBe(0);
  await tap('KeyP'); expect(await vis()).toBe('none');

  // Taxi zur Markierung (weit weg)
  await q('(g) => { g.tp(55, 55); g.phoneEnv.setWaypoint(55 + 900, 55, "Test"); }'); await steps(page, 10);
  const taxi = await q(`(g) => { const m0 = g.stats.money; const msg = g.phoneEnv.taxiToWaypoint(); for (let i = 0; i < 40; i++) g.step(0.05); return { msg, paid: m0 - g.stats.money, x: Math.round(g.player.position.x) }; }`) as any;
  expect(taxi.msg).toContain('Taxi unterwegs');
  expect(taxi.paid).toBe(75);
  expect(taxi.x).toBeGreaterThan(900);

  // Gefängnis: Handy einkassiert
  await q('(g) => g.jailTest.start(1)'); await steps(page, 5);
  await tap('KeyP');
  expect(await vis()).toBe('none');
});

test('Eigener Wagen bleibt bestehen, wenn man weit weggeht, und lässt sich per Handy holen', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    let sh: any = null;
    for (let k = 0; k < 60 && !sh; k++) { g.tp(12 + (k % 8) * 200 - 700, 62 + Math.floor(k / 8) * 200 - 500); for (let i = 0; i < 4; i++) g.step(0.05); sh = g.city.shopsNear(g.player.position.x, g.player.position.z, 400).find((s: any) => s.kind === 'dealer') ?? null; }
    g.stats.money = 90000; g.tp(sh.x + (sh.nx ?? 0) * 3, sh.z + (sh.nz ?? 0) * 3, 0); g.step(0.05);
    g.shop.enter('dealer', sh.x, sh.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); kd('Digit2', true); g.step(0.05); kd('Digit2', false); kd('KeyE', true); g.step(0.05); kd('KeyE', false); g.shop.leave();
    for (let i = 0; i < 20; i++) g.step(0.05);
    const o = g.owned[g.owned.length - 1]; const res: any = { bought: !!o };
    g.tp(o.v.x + 1.5, o.v.z + 1.5, 0); g.step(0.05); kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 60; i++) g.step(0.05);
    res.boarded = g.getDriving() === o.v; res.disposable = o.v.disposable;
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 80; i++) g.step(0.05);
    g.tp(o.v.x + 500, o.v.z + 100, 0); for (let i = 0; i < 40; i++) g.step(0.05);
    res.stillThere = g.vehicles.includes(o.v) && g.owned.some((e: any) => e.v === o.v);
    const m0 = g.stats.money; res.msg = g.phoneEnv.fetchCar(); res.paid = m0 - g.stats.money;
    res.dist = Math.round(Math.hypot(o.v.x - g.player.position.x, o.v.z - g.player.position.z));
    return res;
  });
  expect(r.bought).toBe(true);
  expect(r.boarded).toBe(true);
  expect(r.disposable).toBe(false);
  expect(r.stillThere).toBe(true);
  expect(r.paid).toBe(50);
  expect(r.dist).toBeLessThan(30);
});

test('Wrack-Einsatz: Polizei, Rettung, Feuerwehr, dann Abschleppwagen, Wrack verschwindet', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    g.tp(0, 0); g.step(0.1);
    const spec = g.vehicles[0].spec;
    const ctor = g.vehicles[0].constructor;
    const wreck = new ctor(spec, 30, 40, 0);
    wreck.damage(1000);
    g.vehicles.push(wreck);
    g.scene?.add?.(wreck.group);
    let phases = new Set<string>(), gone = -1;
    for (let i = 0; i < 6000; i++) { // 300 s (Rettung wartet auf die Absperrung, Abschleppwagen rangiert: rund 200 s)
      g.step(0.05);
      for (const inc of g.rescue.incidents) phases.add(String(inc.phase));
      if (!g.vehicles.includes(wreck)) { gone = i * 0.05; break; }
    }
    return { phases: [...phases], gone, incidents: g.rescue.incidents.length };
  });
  expect(r.gone).toBeGreaterThan(0); // Wrack wurde abgeschleppt
  expect(r.phases).toContain('haul');
  expect(errors).toEqual([]);
});

test('Test-Schnittstelle: Spielerfigur hebt die Hände (__game.playerHuman)', async ({ page }) => {
  await start(page);
  const armsUp = () => page.evaluate(() => {
    const g = (window as any).__game; g.step(0.05);
    let up = 0; g.playerHuman.group.traverse((o: any) => { if (o.rotation.x < -2) up++; }); // Arme über dem Kopf: Drehung um etwa −2,7
    return up;
  });
  expect(await armsUp()).toBe(0);
  await page.evaluate(() => (window as any).__game.playerHuman.handsUp(1));
  expect(await armsUp()).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => { const g = (window as any).__game; return g.playerHuman.group === g.player; })).toBe(true);
});

test('Straßenbahn: an der Haltestelle einsteigen, bis zum nächsten Halt fahren, aussteigen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game;
    const key = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); g.step(0.05); };
    let t: any = null;
    for (let i = 0; i < 6000 && !t; i++) { g.step(0.05); t = g.trams.trams.find((x: any) => x.dwell > 4); }
    const sp = g.trams.stopSpot(t); g.tp(sp.x, sp.z, 0); g.step(0.05);
    const m0 = g.stats.money;
    key('KeyB');
    const boarded = !g.player.visible, paid = m0 - g.stats.money, first = t.nextStop;
    let moved = false;
    for (let i = 0; i < 8000; i++) { g.step(0.05); if (t.nextStop !== first) moved = true; if (moved && t.dwell > 4) break; }
    key('KeyB');
    const sp2 = g.trams.stopSpot(t);
    return { boarded, paid, moved, visible: g.player.visible, d: Math.hypot(g.player.position.x - sp2.x, g.player.position.z - sp2.z) };
  });
  expect(r.boarded).toBe(true);
  expect(r.paid).toBe(2);
  expect(r.moved).toBe(true);
  expect(r.visible).toBe(true);
  expect(r.d).toBeLessThan(3);
  expect(errors).toEqual([]);
});
