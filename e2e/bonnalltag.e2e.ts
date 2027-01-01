import { expect, test, type Page } from '@playwright/test';

/** Bonn: Nach dem Tod geht es vor dem nächsten Krankenhaus weiter, nach der Haft vor der Bonner Wache, und Zufallsereignisse laufen auch dort. */
const los = async (page: Page) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(async () => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load();
    for (let k = 0; k < 600 && !g.bonn.traffic; k++) await new Promise((ok) => setTimeout(ok, 50)); // Karte, Gehwege und Verkehr
    (window as any).__platzFrei = (x: number, z: number) => { // eine Straßenbahn am Halt schöbe die Figur weg: warten, bis sie weiter ist
      for (let k = 0; k < 90; k++) { g.tp(x, z); g.step(0.05); if (Math.hypot(g.player.position.x - x, g.player.position.z - z) < 0.3) return; for (let i = 0; i < 20; i++) { g.step(0.05); g.stats.health = 200; } }
    };
  });
  return errors;
};

test('Bonn: aufwachen vor dem Krankenhaus, nach der Haft zurück zur Wache', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, p = g.player.position, ruhe = () => { g.police.clear(); g.wanted.clear(); }, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    await g.bonn.arrive(-9905, -404); g.tp(-9905, -404); g.step(0.05); ruhe(); g.stats.money = 2150; g.stats.damage(99999, 1);
    for (let i = 0; i < 200 && g.ui.state() === 'playing'; i++) g.step(0.05);
    const tot = g.ui.state(); (document.querySelector('#menus [data-act="respawn"]') as HTMLElement).click();
    for (let k = 0; k < 600 && g.ui.state() !== 'playing'; k++) await warte(50);
    const wach = { x: p.x, y: p.y, z: p.z, state: g.ui.state() }; for (let i = 0; i < 160; i++) { g.step(0.05); ruhe(); } const steht = { d: Math.hypot(p.x - wach.x, p.z - wach.z), y: p.y - wach.y, health: g.stats.health };
    // Festnahme am Markt, Haft absitzen, Entlassung
    await g.bonn.arrive(-9905, -404); g.tp(-9905, -404); g.step(0.05); g.wanted.atLeast(8); g.police.onBusted.forEach((f: () => void) => f());
    for (let i = 0; i < 300 && g.ui.state() !== 'dead'; i++) g.step(0.05); (document.querySelector('#menus [data-act="respawn"]') as HTMLElement).click(); for (let k = 0; k < 100 && g.ui.state() !== 'playing'; k++) await warte(50);
    for (let i = 0; i < 600 && !g.jailTest.state(); i++) g.step(0.05); const haft = { x: g.player.position.x, da: !!g.jailTest.state() };
    for (let i = 0; i < 6000 && g.jailTest.state(); i++) g.step(0.05); for (let k = 0; k < 900 && g.player.position.x > -5000; k++) { g.step(0.05); if (k % 5 === 0) await warte(20); } // die Figur wird beim Umziehen ersetzt, daher immer frisch holen
    for (let i = 0; i < 60; i++) g.step(0.05); return { tot, wach, steht, haft, frei: { x: g.player.position.x, z: g.player.position.z, interior: g.shop.state().interior } };
  });
  console.log('BONN WACH', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.tot).toBe('dead'); expect(r.wach.state).toBe('playing');
  expect(Math.hypot(r.wach.x + 10222, r.wach.z - 344)).toBeLessThan(80); expect(r.steht.d).toBeLessThan(2); expect(Math.abs(r.steht.y)).toBeLessThan(0.5); expect(r.steht.health).toBeGreaterThan(0);
  expect(r.haft.da).toBe(true); expect(r.haft.x).toBeGreaterThan(-3000); expect(r.frei.interior).toBeFalsy(); expect(Math.hypot(r.frei.x + 10298, r.frei.z + 230)).toBeLessThan(80);
});

test('Bonn: Zufallsereignisse in Innenstadt, Beuel und Bad Godesberg', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: Record<string, { lief: boolean; weg: number; ende: string; wagen?: boolean; hoch: number }> = {};
    for (const [ort, x, z] of [['Markt', -9905, -404], ['Beuel', -8560, -850], ['Godesberg', -6440, 5430]] as const) {
      await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 20; i++) g.step(0.05);
      for (const art of ['thief', 'mugging', 'pursuit', 'breakdown'] as const) {
        const ev = g.streetEvents; ev.clear(); let lief = false; for (let k = 0; k < 12 && !lief; k++) lief = ev.start(art);
        const e = ev.current, q = (e?.thief ?? e?.person)?.group.position, a = q && { x: q.x, z: q.z }; for (let i = 0; i < 200; i++) { g.step(0.05); g.police.clear(); g.wanted.clear(); g.stats.health = 200; if (i === 60 && art === 'mugging' && ev.current?.phase === 'threat') g.tp(q.x + 3, q.z); }
        out[`${ort} ${art}`] = { lief, weg: a ? Math.round(Math.hypot(q.x - a.x, q.z - a.z)) : 0, ende: ev.current?.phase ?? 'vorbei', hoch: q ? +(q.y - g.player.position.y).toFixed(1) : 0, ...(art === 'breakdown' && { wagen: !!e?.car && g.vehicles.includes(e.car) }) };
      }
      g.streetEvents.clear();
    } return out;
  });
  console.log('BONN EREIGNISSE', JSON.stringify(r)); expect(errors).toEqual([]);
  for (const [name, e] of Object.entries(r)) { if (name === 'Markt breakdown') continue; /* Fußgängerzone ohne Stellplätze, dort wählt das Spiel ein anderes Ereignis */ expect(e.lief, name).toBe(true); if (name.endsWith('breakdown')) expect(e.wagen, name).toBe(true); else if (!(name.endsWith('pursuit') && e.ende !== 'chase')) expect(e.weg, name).toBeGreaterThan(8); /* sonst ist der Dieb schon gefasst */ }
});

test('Bonn: Schichten als Rettungsdienst, Feuerwehr, Müllabfuhr und Streife', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: Record<string, Record<string, unknown>> = {}, kd = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, net = g.bonn.traffic.roads, x0 = -8560, z0 = -850; await g.bonn.arrive(x0, z0);
    const { EINSATZ } = await import('/src/bonn/einsatz.ts' as string);
    for (const [art, name] of [['ambulance', 'Rettungswagen'], ['fire', 'Hilfeleistungslöschfahrzeug'], ['garbage', 'Müllsammelfahrzeug'], ['police', 'Funkstreifenwagen']] as const) {
      const e = net.graph.snap(x0, z0, 200, (w: any, k: number) => w.cls >= 3 && w.cls <= 5 && net.graph.edges[k].len > 40), p = net.at(e.edge * 2, net.graph.edges[e.edge].len / 2);
      g.tp(p.x, p.z); await g.bonn.arrive(p.x, p.z); g.step(0.05); const h = Math.atan2(p.tx, p.tz); (window as any).__platzFrei(p.x + 1.8 * Math.cos(h), p.z - 1.8 * Math.sin(h)); const car = new g.VehicleCls(EINSATZ[name], p.x, p.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(p.x + 1.8 * Math.cos(h), p.z - 1.8 * Math.sin(h));
      for (let k = 0; k < 4 && g.getDriving() !== car; k++) { kd('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
      ruhe(); kd('KeyJ'); for (let i = 0; i < 200 && g.duty?.phase !== 'goto'; i++) { g.step(0.05); ruhe(); }
      const o: Record<string, unknown> = out[art] = { sitzt: g.getDriving() === car, art: g.duty.kind, phase: g.duty.phase, weit: Math.round(Math.hypot(g.duty.target.x - p.x, g.duty.target.z - p.z)) }, geld = g.stats.money;
      const stell = async (n: number) => { const t = g.duty.target; g.bonn.town.ready(t.x, t.z) || await g.bonn.arrive(t.x, t.z); for (let i = 0; i < n; i++) { car.x = t.x; car.z = t.z; car.vx = car.vz = 0; g.step(0.05); ruhe(); } };
      if (art === 'police') {
        const v = g.getDutySuspect(), a = { x: v.x, z: v.z }; let neben = 0, weg = 0, vor = a; for (let i = 0; i < 800 && weg < 62; i++) { // im Stau dauert es länger; bis 60 m bleibt er näher als 300 m und entkommt dem stehenden Streifenwagen nicht
          g.step(0.05); ruhe(); weg += Math.hypot(v.x - vor.x, v.z - vor.z); vor = { x: v.x, z: v.z }; const s = net.graph.snap(v.x, v.z, 60); if (!s || s.d > net.graph.ways[net.graph.edges[s.edge].way].w / 20 + 1.5) neben++; }
        o.weg = Math.round(weg); o.neben = neben; v.hp = 40; for (let i = 0; i < 6; i++) g.step(0.05); o.geld = g.stats.money - geld;
      } else {
        const w = g.getDutyWreck(), s = net.graph.snap(g.duty.target.x, g.duty.target.z, 60); o.strasse = +s.d.toFixed(1); if (w) o.wrack = +net.graph.snap(w.x, w.z, 60).d.toFixed(1);
        for (let k = 0; k < 24 && g.stats.money === geld; k++) { const vorher = g.duty.phase; await stell(art === 'garbage' ? 260 : 150); (o.ablauf ??= [] as string[]) && (o.ablauf as string[]).push(`${vorher}>${g.duty.phase}`); }
        o.geld = g.stats.money - geld; o.ziel = { x: Math.round(car.x), z: Math.round(car.z) };
      }
      kd('KeyF'); for (let i = 0; i < 60; i++) g.step(0.05); car.disposable = true; g.vehicles.splice(g.vehicles.indexOf(car), 1); g.scene.remove(car.group);
    } return out;
  });
  console.log('BONN SCHICHT', JSON.stringify(r)); expect(errors).toEqual([]);
  for (const [name, o] of Object.entries(r)) { expect(o.sitzt, name).toBe(true); expect(o.art, name).toBe(name); expect(o.geld as number, name).toBeGreaterThan(100); if (name !== 'police') expect(o.strasse as number, name).toBeLessThan(9); }
  expect(r.police.weit as number).toBeLessThan(230); expect(r.police.weg as number).toBeGreaterThan(60); expect(r.police.neben as number).toBeLessThan(45);
});

test('Bonn: Abschleppdienst als Schicht', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: Record<string, Record<string, unknown>> = {}, kd = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, net = g.bonn.traffic.roads, x0 = -8560, z0 = -850; await g.bonn.arrive(x0, z0);
    for (const [art, spec] of [['tow', g.SPECS.flatbed]] as const) {
      const e = net.graph.snap(x0, z0, 200, (w: any, k: number) => w.cls >= 3 && w.cls <= 5 && net.graph.edges[k].len > 40), p = net.at(e.edge * 2, net.graph.edges[e.edge].len / 2);
      g.tp(p.x, p.z); await g.bonn.arrive(p.x, p.z); g.step(0.05); const h = Math.atan2(p.tx, p.tz); (window as any).__platzFrei(p.x + 1.9 * Math.cos(h), p.z - 1.9 * Math.sin(h)); const car = new g.VehicleCls(spec, p.x, p.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(p.x + 1.9 * Math.cos(h), p.z - 1.9 * Math.sin(h));
      for (let k = 0; k < 4 && g.getDriving() !== car; k++) { kd('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
      ruhe(); kd('KeyJ'); for (let i = 0; i < 200 && g.duty?.phase !== 'goto'; i++) { g.step(0.05); ruhe(); }
      const geld = g.stats.money, o: Record<string, unknown> = out[art] = { sitzt: g.getDriving() === car, art: g.duty.kind, phase: g.duty.phase }, ablauf: string[] = [], w = g.getDutyWreck();
      const stell = async (x: number, z: number, n: number) => { await g.bonn.arrive(x, z); for (let i = 0; i < n && g.stats.money === geld; i++) { car.x = x; car.z = z; car.vx = car.vz = 0; g.step(0.05); ruhe(); } };
      for (let k = 0; k < 9 && g.stats.money === geld; k++) {
        const t = g.duty.target, vorher = g.duty.phase; if (art === 'tow' && vorher === 'goto') { car.heading = w.heading; await new Promise((ok) => setTimeout(ok, 1500)); await stell(w.x + Math.sin(w.heading) * 8.8, w.z + Math.cos(w.heading) * 8.8, 900); } else await stell(t.x, t.z, 130);
        ablauf.push(`${vorher}>${g.duty.phase}`);
      }
      o.ablauf = ablauf; o.geld = g.stats.money - geld; kd('KeyF'); for (let i = 0; i < 60; i++) g.step(0.05); g.vehicles.splice(g.vehicles.indexOf(car), 1); g.scene.remove(car.group);
    } return out;
  });
  console.log('BONN SCHICHT 2', JSON.stringify(r)); expect(errors).toEqual([]);
  for (const [name, o] of Object.entries(r)) { expect(o.sitzt, name).toBe(true); expect(o.art, name).toBe(name); expect(o.geld as number, name).toBeGreaterThan(100); }
});

test('Bonn: Buslinie selbst fahren, Halt für Halt nach Fahrplan', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }; await g.bonn.arrive(-9465, 232); g.tp(-9465, 232);
    for (let k = 0; k < 400 && !g.bonn.traffic?.busse; k++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
    const o = g.bonn.traffic.busse.halteNah(-9465, 232, 500)[0], h = Math.atan2(o.dx, o.dz), car = new g.VehicleCls(g.SPECS.bus, o.x, o.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync();
    g.tp(o.x + 1.9 * Math.cos(h), o.z - 1.9 * Math.sin(h)); for (let k = 0; k < 4 && g.getDriving() !== car; k++) { taste('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
    const start = async () => { taste('KeyJ'); for (let i = 0; i < 200 && !g.buslinie; i++) { g.step(0.05); ruhe(); if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 20)); } return g.buslinie; };
    const geld = g.stats.money, eins = await start(), name = `${eins?.linie.linie} ${eins?.linie.nach}`; taste('KeyJ'); g.step(0.05); const aus = g.buslinie === null, f = await start(), zwei = `${f?.linie.linie} ${f?.linie.nach}`, namen: string[] = []; let tuer = 0;
    for (let k = 0; k < 3; k++) {
      const q = f.h, z = f.ziel; namen.push(f.halt.name); await g.bonn.arrive(z.x, z.z); for (let i = 0; i < 160; i++) { car.x = z.x; car.z = z.z; car.vx = car.vz = 0; g.step(0.05); ruhe(); } if (f.haelt && f.steigt === 1) tuer++;
      const n = f.linie.halte[q + 1], d = Math.hypot(n.x - z.x, n.z - z.z); car.x += ((n.x - z.x) / d) * 20; car.z += ((n.z - z.z) / d) * 20; g.step(0.05); if (f.h !== q + 1) namen.push('hängt');
    }
    const kasse = f.geld, bedient = f.bedient; taste('KeyJ'); for (let i = 0; i < 5; i++) g.step(0.05); return { sitzt: g.getDriving() === car, name, zwei, aus, namen, tuer, bedient, kasse, bezahlt: g.stats.money - geld, ende: g.buslinie === null };
  });
  console.log('BONN LINIE', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.sitzt).toBe(true); expect(r.aus).toBe(true); expect(r.zwei).not.toBe(r.name);
  expect(new Set(r.namen).size).toBe(3); expect(r.namen).not.toContain('hängt'); expect(r.tuer).toBe(3); expect(r.bedient).toBe(3); expect(r.kasse).toBeGreaterThan(150); expect(r.bezahlt).toBe(r.kasse); expect(r.ende).toBe(true);
});

test('Bonn: Straßenrennen auf einem Rundkurs, Prämie nach Platz', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, taste = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, x0 = -10900, z0 = -1100, net = g.bonn.traffic.roads; await g.bonn.arrive(x0, z0);
    const e = net.graph.snap(x0, z0, 300, (w: any, k: number) => w.cls >= 3 && w.cls <= 5 && net.graph.edges[k].len > 60), p = net.at(e.edge * 2, net.graph.edges[e.edge].len / 2), h = Math.atan2(p.tx, p.tz), sx = p.x - p.tz * 1.9, sz = p.z + p.tx * 1.9;
    g.tp(sx, sz); g.step(0.05); const car = new g.VehicleCls(g.SPECS.sport, sx, sz, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(sx + 1.9 * Math.cos(h), sz - 1.9 * Math.sin(h));
    for (let k = 0; k < 4 && g.getDriving() !== car; k++) { taste('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
    const steh = (x: number, z: number) => { car.x = x; car.z = z; car.vx = car.vz = 0; car.hp = 100; g.step(0.05); ruhe(); };
    for (let k = 0; k < 60 && !g.missions.def?.race; k++) { if (g.missions.def) g.missions.fail(); g.missions.forceOffer(sx, sz); g.missions.offer.x = sx; g.missions.offer.z = sz; steh(sx, sz); steh(sx, sz); }
    const def = g.missions.def, R = g.race.rivals, start = R.map((q: any) => ({ d: Math.hypot(q.v.x - sx, q.v.z - sz), y: q.v.group.position.y - car.group.position.y })), hoch: number[] = []; let t = 0, meter = 0, sprung = 0;
    for (; t < 90; t += 0.05) { const vor = R.map((q: any) => [q.v.x, q.v.z]); steh(sx, sz); R.forEach((q: any, i: number) => { const d = Math.hypot(q.v.x - vor[i][0], q.v.z - vor[i][1]); meter += d; if (d > 4) sprung++; }); if (Math.round(t * 20) % 100 === 0) { hoch.push(net.graph.snap(R[0].v.x, R[0].v.z, 60)?.d ?? 99); await new Promise((ok) => setTimeout(ok, 1)); } }
    const cps = R.map((q: any) => q.cp), geld = g.stats.money; for (const s of def.steps) { await g.bonn.arrive(s.x, s.z); steh(s.x, s.z); steh(s.x, s.z); }
    return { sitzt: g.getDriving() === car, titel: def.title, schritte: def.steps.length, start, meter: Math.round(meter / 2), sprung, neben: Math.max(...hoch), cps, geld: g.stats.money - geld, soll: def.reward, banner: document.getElementById('banner')?.textContent };
  });
  console.log('BONN RENNEN', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.sitzt).toBe(true); expect(r.titel).toMatch(/^Rennen /); expect(r.start).toHaveLength(2); for (const s of r.start) { expect(s.d).toBeLessThan(85); expect(Math.abs(s.y)).toBeLessThan(3); }
  expect(r.meter).toBeGreaterThan(350); /* je nach Verkehr 475 bis 1891 m; dass sie vorankommen, zeigen die Checkpoints */ expect(r.sprung).toBeLessThan(3); expect(r.neben).toBeLessThan(12); expect(Math.max(...r.cps)).toBeGreaterThanOrEqual(1); expect(r.banner).toMatch(/^1\. PLATZ/); expect(r.geld).toBeGreaterThanOrEqual(r.soll); /* Erster, weil der Testwagen springt; dazu kommt die Prämie für den ersten Sieg */
});

test('Bonn: Fahrgäste warten, steigen ein und aus, über und unter der Erde', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), out: Record<string, { da: number; hoch: number; rein: number; raus: number; wagen: number }> = {};
    await g.bonn.arrive(-9465, 232); g.tp(-9465, 232); for (let k = 0; k < 600 && !g.bonn.bahn; k++) { g.step(0.05); await warte(25); }
    const B = g.bonn.bahn, X = B.pax, D = B.betrieb, ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; };
    const probe = async (name: string, tief: boolean) => {
      const k = X.kanten.find((q: any) => q.name === name && q.tief === tief && !q.ende && q.halte[0].h > 0 && !q.kurs.bauart.zug), st = tief ? B.stationen.liste.find((q: any) => q.name === name) : null; await g.bonn.arrive(k.x, k.z);
      const o = X.ort(k, 0, 3.2); if (st) g.tp(o.x, o.z, 0, st.steig + 0.05, 0.12); else g.tp(o.x, o.z);
      const steig = () => X.steige.find((s: any) => s.k === k); let da = 0; for (let i = 0; i < 80; i++) { g.step(0.05); ruhe(); if (i % 20 === 0) await warte(1); } const leute = steig()?.flow.people ?? []; da = leute.length;
      const hoch = Math.max(0, ...leute.map((p: any) => Math.abs(p.human.group.position.y - (st ? st.steig : g.player.position.y))));
      const { kurs, h } = k.halte[0], zug = D.zuege.find((q: any) => q.kurs === kurs); for (const q of D.zuege) if (q.pause <= 0 && !q.kurs.bauart.zug) D.raus(q); D.stelleAuf(zug, D.ziel(zug, h) - 30); let rein = 0, raus = 0, wagen = 0; const drin = new Set(), aus = new Set();
      for (let i = 0; i < 1200 && !(zug.halt > h); i++) { g.step(0.05); ruhe(); for (const p of steig()?.flow.people ?? []) { if (p.state === 'board') drin.add(p); if (p.drop) aus.add(p); } const c = B.bilder.find((q: any) => q.bild.zug === zug)?.bild.cars[0]; if (c && zug.warte > 0) wagen = Math.max(wagen, c.group.position.y - X.ort(k, zug.s - kurs.bauart.wagen[0].ab - kurs.halte[h].s, 0).gleis); if (i % 40 === 0) await warte(1); } rein = drin.size; raus = aus.size; out[`${name}${tief ? ' unten' : ''}`] = { da, hoch: +hoch.toFixed(2), rein, raus, wagen: +wagen.toFixed(2) };
    };
    await probe('Oberkassel Nord', false); // hoher Bahnsteig dicht am Gleis
    await probe('Juridicum', true);
    g.tp(-8300, 2500); for (let i = 0; i < 20; i++) g.step(0.05); return { out, weg: X.people.length };
  });
  console.log('BONN PAX', JSON.stringify(r)); expect(errors).toEqual([]); expect(Object.keys(r.out)).toHaveLength(2); expect(r.weg).toBe(0);
  for (const q of Object.values(r.out)) { expect(q.da).toBeGreaterThan(0); expect(q.hoch).toBeLessThan(0.6); expect(q.rein).toBeGreaterThan(0); expect(q.raus).toBeGreaterThan(0); expect(q.wagen).toBeLessThan(0.6); /* steht auf dem Gleis, nicht auf der Bahnsteigkante */ }
});

test('Bonn: Taxis nehmen Fahrgäste am Straßenrand mit', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, T = g.taxiFares, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms)); let winkt = 0, rein = 0, raus = 0, hoch = 0; const orte = [[-9660, -30], [-9905, -404], [-8560, -850], [-6440, 5430]];
    for (const [x, z] of orte) { if (raus) break; await g.bonn.arrive(x, z); g.tp(x, z); for (let i = 0; i < 2400 && !raus; i++) { g.step(0.05); const mit = i % 60 === 0 && T.fares.find((f: any) => f.phase === 'ride' || f.phase === 'halt')?.ai.vehicle; if (mit && Math.hypot(mit.x - g.player.position.x, mit.z - g.player.position.z) > 110) g.tp(mit.x - Math.sin(mit.heading) * 40, mit.z - Math.cos(mit.heading) * 40); /* folgt dem besetzten Taxi (ab 220 m räumt das Spiel den Fahrgast ab), auch weit weg vom Einstieg */ if (i % 60 === 0 && !T.fares.length) { const P = g.player.position, d = g.bonn.traffic.drivers.filter((q: any) => q.vehicle.spec.roofSign && q.vehicle.speed > 4).map((q: any) => ({ v: q.vehicle, d: Math.hypot(q.vehicle.x - P.x, q.vehicle.z - P.z) })).sort((a: any, b: any) => a.d - b.d)[0]; if (d && d.d > 80) g.tp(d.v.x - Math.cos(d.v.heading) * 6 + Math.sin(d.v.heading) * 45, d.v.z + Math.sin(d.v.heading) * 6 + Math.cos(d.v.heading) * 45); } g.police.clear(); g.wanted.clear(); g.stats.health = 200; if (i % 40 === 0) await warte(1);
      for (const f of T.fares) { if (!f.gesehen) { f.gesehen = true; winkt++; } if (['stop', 'board', 'exit'].includes(f.phase)) hoch = Math.max(hoch, Math.abs(f.human.group.position.y - f.ai.vehicle.group.position.y)); if (f.phase !== f.alt) { if (f.phase === 'ride' && f.alt === 'board') rein++; if (f.phase === 'exit') raus++; f.alt = f.phase; } } } }
    return { winkt, rein, raus, hoch: +hoch.toFixed(2), taxis: g.bonn.traffic.drivers.filter((d: any) => d.vehicle.spec.roofSign).length };
  });
  console.log('BONN TAXI', JSON.stringify(r)); expect(errors).toEqual([]); expect(r.winkt).toBeGreaterThan(0); expect(r.rein).toBeGreaterThan(0); expect(r.raus).toBeGreaterThan(0); expect(r.hoch).toBeLessThan(1);
});
