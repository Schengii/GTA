import { test, type Page } from '@playwright/test';

/** Beobachtung (keine Prüfung): spielt Handy-Situationen durch und protokolliert genau, was passiert. */
const strip = (code: string) => code.replace(/: (?:any\b|string\[\]|string\b|boolean\b)/g, '').replace(/ as const/g, '');
const ev = async <T>(page: Page, fn: string) => { try { return await (page.evaluate(`(${strip(fn)})(window.__game)`) as Promise<T>); } catch (e) { throw new Error('ev fehlgeschlagen bei: ' + fn.slice(0, 120).replace(/s+/g, ' ') + ' :: ' + (e as Error).message.slice(0, 200)); } };
const out: string[] = [];
const say = (s: string) => { out.push(s); };

test('Handy: Situationen beobachten', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1100, height: 650 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('response', (r) => { if (r.status() === 404) errors.push('404 ' + r.url()); });
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await ev(page, '(g) => { g.ui.start(); g.step(0.05); g.tp(55, 55); for (let i = 0; i < 30; i++) g.step(0.05); }');

  // A) Eigenes Auto kaufen, fahren, aussteigen, weit weggehen, Wagen holen
  const A = await ev<any>(page, `(g) => {
    const r: any = {}; const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    let sh: any = null;
    for (let k = 0; k < 60 && !sh; k++) { g.tp(12 + (k % 8) * 200 - 700, 62 + Math.floor(k / 8) * 200 - 500); for (let i = 0; i < 4; i++) g.step(0.05); sh = g.city.shopsNear(g.player.position.x, g.player.position.z, 400).find((s: any) => s.kind === 'dealer') ?? null; }
    g.stats.money = 90000; g.tp(sh.x + (sh.nx ?? 0) * 3, sh.z + (sh.nz ?? 0) * 3, 0); g.step(0.05);
    g.shop.enter('dealer', sh.x, sh.z); g.step(0.05);
    for (let i = 0; i < 60; i++) { kd('KeyW', true); g.step(0.05); } kd('KeyW', false);
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); kd('Digit1', true); g.step(0.05); kd('Digit1', false);
    r.menu = g.shop.state().menu; r.owned = g.owned.length;
    kd('KeyE', true); g.step(0.05); kd('KeyE', false); g.shop.leave(); for (let i = 0; i < 20; i++) g.step(0.05);
    r.ownedCar = g.owned[0] ? { name: g.owned[0].v.spec.name, x: Math.round(g.owned[0].v.x), z: Math.round(g.owned[0].v.z) } : null;
    return r;
  }`);
  say('A1 Autohaus-Kauf: ' + JSON.stringify(A));
  const B = await ev<any>(page, `(g) => {
    const r: any = {}; const o = g.owned[0]; if (!o) return { err: 'kein Auto' };
    g.tp(o.v.x + 1.5, o.v.z + 1.5, 0); for (let i = 0; i < 10; i++) g.step(0.05);
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 60; i++) g.step(0.05);
    r.driving = !!g.getDriving();
    // fahren
    kd('KeyW', true); for (let i = 0; i < 60; i++) g.step(0.05); kd('KeyW', false); for (let i = 0; i < 40; i++) g.step(0.05);
    r.drovePos = [Math.round(o.v.x), Math.round(o.v.z)];
    // Handy im Auto: Wagen holen muss ablehnen
    r.fetchWhileDriving = g.phoneEnv.fetchCar();
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 80; i++) g.step(0.05);
    r.exited = !g.getDriving();
    return r;
  }`);
  say('A2 Fahren/Aussteigen: ' + JSON.stringify(B));
  const C = await ev<any>(page, `(g) => {
    const r: any = {}; const o = g.owned[0]; const p0 = [o.v.x, o.v.z];
    g.tp(o.v.x + 350, o.v.z + 120, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    r.dist0 = Math.round(Math.hypot(g.player.position.x - o.v.x, g.player.position.z - o.v.z));
    const m0 = g.stats.money; r.msg = g.phoneEnv.fetchCar();
    r.paid = m0 - g.stats.money;
    r.dist1 = Math.round(Math.hypot(g.player.position.x - o.v.x, g.player.position.z - o.v.z));
    r.inVehicles = g.vehicles.includes(o.v); r.pos = [Math.round(o.v.x), Math.round(o.v.z)];
    r.speed = o.v.speed; r.y = +o.v.group.position.y.toFixed(2);
    for (let i = 0; i < 40; i++) g.step(0.05);
    r.afterDrift = Math.round(Math.hypot(o.v.x - g.player.position.x, o.v.z - g.player.position.z));
    // wieder einsteigen
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    g.tp(o.v.x + 1.5, o.v.z + 1.5, 0); g.step(0.05); kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 40; i++) g.step(0.05);
    r.canDriveFetched = !!g.getDriving();
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 30; i++) g.step(0.05);
    // Totalschaden
    o.v.hp = 0; o.v.wrecked = true; r.wreckMsg = g.phoneEnv.fetchCar();
    return r;
  }`);
  say('A3 Wagen holen: ' + JSON.stringify(C));

  // B) Einsatzwagen: Anfahrt an mehreren Orten beobachten
  for (const [name, x, z] of [['Stadtmitte', 55, 55], ['Stadtrand', 700, 300], ['Nordteil', -300, -420], ['Westen', -650, 100], ['Hügel (außerhalb)', -1200, 100]] as const) {
    const R = await page.evaluate(({ x, z }) => {
      const g = (window as any).__game; const res: any = {};
      g.police.clear(); g.wanted.clear(); g.stats.health = g.stats.maxHealth;
      g.tp(x, z, 0); for (let i = 0; i < 40; i++) g.step(0.05);
      g.stats.health = 40; g.stats.money = 500;
      res.msg = g.phoneEnv.emergency('ambulance');
      const c = g.dispatch.calls[0];
      if (!c) return { msg: res.msg, noCall: true };
      res.start = Math.round(Math.hypot(c.r.v.x - x, c.r.v.z - z)); res.phases = [] as string[]; let last = '', t = 0, minD = 1e9, maxSpeed = 0, stuck = 0;
      for (let i = 0; i < 4000 && g.dispatch.calls.length; i++) {
        g.step(0.05); t += 0.05;
        const cc = g.dispatch.calls[0]; if (!cc) break;
        if (cc.phase !== last) { last = cc.phase; res.phases.push(cc.phase + '@' + t.toFixed(0)); }
        const d = Math.hypot(cc.r.v.x - x, cc.r.v.z - z); minD = Math.min(minD, d); maxSpeed = Math.max(maxSpeed, cc.r.v.speed);
        if (cc.phase === 'drive' && cc.r.v.speed < 0.3) stuck += 0.05;
        if (cc.phase === 'serve' && d > 20) g.tp(cc.r.v.x + 6, cc.r.v.z, 0); // Spieler bleibt am Wagen
      }
      res.t = Math.round(t); res.minD = Math.round(minD); res.maxSpeed = Math.round(maxSpeed); res.stuckSec = Math.round(stuck);
      res.health = g.stats.health; res.max = g.stats.maxHealth; res.money = g.stats.money; res.left = g.dispatch.calls.length;
      res.vehLeft = g.vehicles.filter((v: any) => v.spec.name === 'Krankenwagen' && !v.aiControlled).length;
      return res;
    }, { x, z });
    say(`B ${name}: ` + JSON.stringify(R));
  }

  // C) Spieler läuft weg, während der Rettungswagen behandelt
  const D = await ev<any>(page, `(g) => {
    const r: any = {}; g.police.clear(); g.wanted.clear(); g.tp(55, 55, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    g.stats.health = 40; g.stats.money = 500; g.phoneEnv.emergency('ambulance');
    for (let i = 0; i < 4000 && g.dispatch.calls[0] && g.dispatch.calls[0].phase !== 'serve'; i++) g.step(0.05);
    const c = g.dispatch.calls[0]; if (!c) return { err: 'kein Einsatz' };
    g.tp(c.r.v.x + 70, c.r.v.z, 0); const m0 = g.stats.money; g.stats.health = 40;
    for (let i = 0; i < 400; i++) g.step(0.05); // 20 s ohne Spieler
    r.stillWaiting = g.dispatch.calls.length === 1 && g.dispatch.calls[0].phase === 'serve'; r.notice = document.getElementById('banner')?.textContent; r.paidWhileAway = m0 - g.stats.money;
    g.tp(c.r.v.x + 10, c.r.v.z, 0);
    for (let i = 0; i < 1500 && g.dispatch.calls.length; i++) g.step(0.05);
    r.health = Math.round(g.stats.health); r.paid = m0 - g.stats.money; r.left = g.dispatch.calls.length;
    return r;
  }`);
  say('C Spieler zu weit weg: ' + JSON.stringify(D));

  // D) Doppelte Anrufe, Voll gesund, kein Geld
  const E = await ev<any>(page, `(g) => {
    const r: any = {}; g.police.clear(); g.wanted.clear(); g.tp(55, 55, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    g.stats.health = g.stats.maxHealth; r.healthy = g.phoneEnv.emergency('ambulance');
    g.stats.health = 30; g.stats.money = 10; r.broke = g.phoneEnv.emergency('ambulance');
    g.stats.money = 500; r.first = g.phoneEnv.emergency('ambulance'); r.second = g.phoneEnv.emergency('ambulance');
    for (let i = 0; i < 4000 && g.dispatch.calls.length; i++) { g.step(0.05); const c = g.dispatch.calls[0]; if (c && c.phase === 'serve') g.tp(c.r.v.x + 6, c.r.v.z, 0); }
    r.nothingBurns = g.phoneEnv.emergency('fire');
    return r;
  }`);
  say('D Sonderfälle Rettung: ' + JSON.stringify(E));

  // E) Feuerwehr mit brennendem Wrack
  const F = await ev<any>(page, `(g) => {
    const r: any = {}; g.police.clear(); g.wanted.clear(); g.tp(55, 55, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    const car = g.vehicles.find((v: any) => !v.aiControlled === false && !v.wrecked && Math.hypot(v.x - 55, v.z - 55) < 120) ?? g.vehicles.find((v: any) => !v.wrecked && v !== g.getDriving());
    if (!car) return { err: 'kein Auto zum Anzünden' };
    g.tp(car.x + 12, car.z + 12, 0); g.step(0.05); car.damage(9999); g.explode(car); for (let i = 0; i < 20; i++) g.step(0.05);
    r.wrecked = car.wrecked; r.burn0 = Math.round(car.burn);
    r.msg = g.phoneEnv.emergency('fire');
    const c = g.dispatch.calls[0]; if (!c) return { ...r, noCall: true };
    let t = 0; const ph: string[] = []; let last = '';
    for (let i = 0; i < 4000 && g.dispatch.calls.length; i++) {
      g.step(0.05); t += 0.05; const cc = g.dispatch.calls[0]; if (!cc) break;
      if (cc.phase !== last) { last = cc.phase; ph.push(cc.phase + '@' + t.toFixed(0)); }
      if (cc.phase === 'serve') g.tp(cc.r.v.x + 8, cc.r.v.z, 0);
    }
    r.phases = ph; r.burnAfter = Math.round(car.burn); r.left = g.dispatch.calls.length;
    return r;
  }`);
  say('E Feuerwehr: ' + JSON.stringify(F));

  // F) Polizei: ohne Fahndung, mit Fahndung, Streifenwagen klauen
  const G = await ev<any>(page, `(g) => {
    const r: any = {}; g.police.clear(); g.wanted.clear(); g.tp(55, 55, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    r.callMsg = g.phoneEnv.emergency('police');
    let t = 0; for (let i = 0; i < 4000 && g.dispatch.calls[0] && g.dispatch.calls[0].phase !== 'serve'; i++) { g.step(0.05); t += 0.05; }
    const c = g.dispatch.calls[0]; r.arriveT = Math.round(t); r.starsDuring = g.wanted.stars;
    for (let i = 0; i < 400 && g.dispatch.calls.length; i++) { g.step(0.05); const cc = g.dispatch.calls[0]; if (cc && cc.phase === 'serve') g.tp(cc.r.v.x + 6, cc.r.v.z, 0); }
    r.left = g.dispatch.calls.length; r.starsAfter = g.wanted.stars;
    // mit Fahndung
    g.wanted.atLeast(8); const s0 = g.wanted.stars; r.wantedMsg = g.phoneEnv.emergency('police'); r.starsWanted = [s0, g.wanted.stars]; r.spawned = g.dispatch.calls.length;
    g.wanted.clear(); g.police.clear();
    // Streifenwagen klauen
    g.phoneEnv.emergency('police'); for (let i = 0; i < 4000 && g.dispatch.calls[0] && g.dispatch.calls[0].phase !== 'serve'; i++) g.step(0.05);
    const cc = g.dispatch.calls[0]; if (!cc) return { ...r, noSecond: true };
    const v = cc.r.v; g.tp(v.x + 1.5, v.z + 1.5, 0); g.step(0.05);
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    kd('KeyF', true); g.step(0.05); kd('KeyF', false); for (let i = 0; i < 40; i++) g.step(0.05);
    r.stolen = g.getDriving() === v; r.callsAfterSteal = g.dispatch.calls.length; r.starsAfterSteal = g.wanted.stars; r.banner = document.getElementById('banner')?.textContent;
    return r;
  }`);
  say('F Polizei: ' + JSON.stringify(G));

  // G) Taxi-Sonderfälle
  const H = await ev<any>(page, `(g) => {
    const r: any = {}; g.police.clear(); g.wanted.clear(); g.tp(55, 55, 0); for (let i = 0; i < 30; i++) g.step(0.05);
    g.stats.money = 1000;
    r.noWp = g.phoneEnv.taxiToWaypoint();
    g.phoneEnv.setWaypoint(90, 55, 'nah'); r.tooNear = g.phoneEnv.taxiToWaypoint();
    g.phoneEnv.setWaypoint(55 + 600, 55, 'fern'); g.stats.money = 5; r.broke = g.phoneEnv.taxiToWaypoint();
    g.stats.money = 1000; g.wanted.atLeast(8); r.wanted = g.phoneEnv.taxiToWaypoint(); g.wanted.clear(); g.police.clear();
    // Wüste, Meer, Gebirge als Ziel
    const res: any = {};
    for (const [n, x, z] of [['Wüste', 2700, 100], ['Meer', 200, 2300], ['Hügel', -1500, -300]] as const) {
      g.tp(55, 55, 0); for (let i = 0; i < 10; i++) g.step(0.05); g.phoneEnv.setWaypoint(x, z, n);
      g.phoneEnv.taxiToWaypoint(); for (let i = 0; i < 40; i++) g.step(0.05);
      res[n] = { x: Math.round(g.player.position.x), y: +g.player.position.y.toFixed(1), z: Math.round(g.player.position.z) };
    }
    r.ziele = res;
    return r;
  }`);
  say('G Taxi: ' + JSON.stringify(H));

  // H) Handy-Bedienung: während Fahrt, im Laden, Dialog, Pause
  const I = await page.evaluate(async () => {
    const g = (window as any).__game; const r: any = {};
    const vis = () => getComputedStyle(document.getElementById('phone')!).display;
    g.tp(55, 55, 0); for (let i = 0; i < 20; i++) g.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); r.openOnFoot = vis();
    g.ui.setState('pause'); g.step(0.05); r.afterPause = vis(); g.ui.setState('resume'); g.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); r.reopen = vis();
    g.shop.enter('kiosk', 55, 55); g.step(0.1); r.inShop = vis(); g.shop.leave(); g.step(0.1);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); r.noStaleOpen = vis();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })); r.closed = vis();
    return r;
  });
  say('H Bedienung: ' + JSON.stringify(I));

  const hang = await ev<any>(page, '(g) => ({ calls: g.dispatch.calls.length, geos: g.info().geos, vehicles: g.vehicles.length })');
  say('Z Ende: ' + JSON.stringify(hang));
  say('FEHLER: ' + (errors.length ? errors.join(' | ') : 'keine'));
  console.log('\n===== BEOBACHTUNG =====\n' + out.join('\n') + '\n=======================');
});
