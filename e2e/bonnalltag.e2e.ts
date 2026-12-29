import { expect, test, type Page } from '@playwright/test';

/** Bonn: Nach dem Tod geht es vor dem nächsten Krankenhaus weiter, nach der Haft vor der Bonner Wache, und Zufallsereignisse laufen auch dort. */
const los = async (page: Page) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(async () => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05); g.ui.setTestMode(false); await g.bonn.load();
    for (let k = 0; k < 600 && !g.bonn.traffic; k++) await new Promise((ok) => setTimeout(ok, 50)); // Karte, Gehwege und Verkehr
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
  for (const [name, e] of Object.entries(r)) { if (name === 'Markt breakdown') continue; /* Fußgängerzone ohne Stellplätze, dort wählt das Spiel ein anderes Ereignis */ expect(e.lief, name).toBe(true); if (name.endsWith('breakdown')) expect(e.wagen, name).toBe(true); else expect(e.weg, name).toBeGreaterThan(8); }
});

test('Bonn: Schichten als Rettungsdienst, Feuerwehr, Müllabfuhr und Streife', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: Record<string, Record<string, unknown>> = {}, kd = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, net = g.bonn.traffic.roads, x0 = -8560, z0 = -850; await g.bonn.arrive(x0, z0);
    const { EINSATZ } = await import('/src/bonn/einsatz.ts' as string);
    for (const [art, name] of [['ambulance', 'Rettungswagen'], ['fire', 'Hilfeleistungslöschfahrzeug'], ['garbage', 'Müllsammelfahrzeug'], ['police', 'Funkstreifenwagen']] as const) {
      const e = net.graph.snap(x0, z0, 200, (w: any, k: number) => w.cls >= 3 && w.cls <= 5 && net.graph.edges[k].len > 40), p = net.at(e.edge * 2, net.graph.edges[e.edge].len / 2);
      g.tp(p.x, p.z); await g.bonn.arrive(p.x, p.z); g.step(0.05); const h = Math.atan2(p.tx, p.tz), car = new g.VehicleCls(EINSATZ[name], p.x, p.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(p.x + 1.8 * Math.cos(h), p.z - 1.8 * Math.sin(h));
      for (let k = 0; k < 4 && g.getDriving() !== car; k++) { kd('KeyF'); for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05); }
      ruhe(); kd('KeyJ'); for (let i = 0; i < 200 && g.duty?.phase !== 'goto'; i++) { g.step(0.05); ruhe(); }
      const o: Record<string, unknown> = out[art] = { sitzt: g.getDriving() === car, art: g.duty.kind, phase: g.duty.phase, weit: Math.round(Math.hypot(g.duty.target.x - p.x, g.duty.target.z - p.z)) }, geld = g.stats.money;
      const stell = async (n: number) => { const t = g.duty.target; g.bonn.town.ready(t.x, t.z) || await g.bonn.arrive(t.x, t.z); for (let i = 0; i < n; i++) { car.x = t.x; car.z = t.z; car.vx = car.vz = 0; g.step(0.05); ruhe(); } };
      if (art === 'police') {
        const v = g.getDutySuspect(), a = { x: v.x, z: v.z }; let neben = 0, weg = 0, vor = a; for (let i = 0; i < 300; i++) { g.step(0.05); ruhe(); weg += Math.hypot(v.x - vor.x, v.z - vor.z); vor = { x: v.x, z: v.z }; const s = net.graph.snap(v.x, v.z, 60); if (!s || s.d > net.graph.ways[net.graph.edges[s.edge].way].w / 20 + 1.5) neben++; }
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

test('Bonn: Abschleppdienst und Buslinie als Schicht', async ({ page }) => {
  test.setTimeout(240_000); const errors = await los(page);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, out: Record<string, Record<string, unknown>> = {}, kd = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); };
    const ruhe = () => { g.police.clear(); g.wanted.clear(); g.stats.health = 200; }, net = g.bonn.traffic.roads, x0 = -8560, z0 = -850; await g.bonn.arrive(x0, z0);
    for (const [art, spec] of [['tow', g.SPECS.flatbed], ['bus', g.SPECS.bus]] as const) {
      const e = net.graph.snap(x0, z0, 200, (w: any, k: number) => w.cls >= 3 && w.cls <= 5 && net.graph.edges[k].len > 40), p = net.at(e.edge * 2, net.graph.edges[e.edge].len / 2);
      g.tp(p.x, p.z); await g.bonn.arrive(p.x, p.z); g.step(0.05); const h = Math.atan2(p.tx, p.tz), car = new g.VehicleCls(spec, p.x, p.z, h); g.scene.add(car.group); g.vehicles.push(car); car.sync(); g.tp(p.x + 1.9 * Math.cos(h), p.z - 1.9 * Math.sin(h));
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
