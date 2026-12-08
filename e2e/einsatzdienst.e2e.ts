import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); g.police.clear(); g.wanted.clear(); });
}

/** Dienstwagen holen, einsteigen, J drücken und auf das erste Einsatzangebot warten. */
const BOARD = `(g, spec) => {
  const kd = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
  // Straße x = 117 hat keine Straßenbahn (auf x = 55 streifte der Wagen je nach Fahrplan die Bahn)
  g.tp(117, 70, 0); for (let i = 0; i < 20; i++) g.step(0.05);
  const car = new g.VehicleCls(spec, 117 + 3.5, 80, 0); g.scene.add(car.group); g.vehicles.push(car); car.sync();
  g.tp(117 + 6, 80, 0); for (let i = 0; i < 4; i++) g.step(0.05);
  kd('KeyF', true); g.step(0.05); kd('KeyF', false);
  for (let i = 0; i < 80 && g.getDriving() !== car; i++) g.step(0.05);
  kd('KeyJ', true); g.step(0.05); kd('KeyJ', false);
  for (let i = 0; i < 120 && g.duty.phase !== 'goto'; i++) g.step(0.05);
  return car;
}`;

/** Wagen an eine Stelle setzen, anhalten und warten. */
const PARK = `(g, car, x, z, steps) => { car.x = x; car.z = z; car.vx = 0; car.vz = 0; car.sync(); for (let i = 0; i < steps; i++) { car.vx = 0; car.vz = 0; g.step(0.05); } }`;

test('Einsatzdienst: Rettungswagen, Feuerwehr und Streife bringen Geld und zählen', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  const r = await page.evaluate(([BOARD, PARK]) => {
    const g = (window as any).__game, board = eval(BOARD), park = eval(PARK), out: any = {};
    const money = () => g.stats.money;
    // Rettungswagen: hin, einsteigen lassen, ins Krankenhaus
    let car = board(g, g.SPECS.ambulance);
    out.amb = { offered: g.duty.phase, kind: g.duty.kind };
    let m0 = money();
    park(g, car, g.duty.target.x + 4, g.duty.target.z, 90);
    out.amb.loaded = g.duty.phase;
    park(g, car, g.duty.target.x, g.duty.target.z, 10);
    out.amb.gain = money() - m0; out.amb.level = g.duty.level;
    g.getDriving() && (window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })), g.step(0.05), window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' })));
    for (let i = 0; i < 60; i++) g.step(0.05);
    // Feuerwehr: Brand löschen
    car = board(g, g.SPECS.firetruck);
    const wreck = g.getDutyWreck();
    out.fire = { offered: g.duty.phase, burning: !!wreck && wreck.burn > 0 };
    m0 = money();
    // freien Platz 8 bis 12 m neben dem Wrack suchen (in einem Haus oder Wagen schöbe die Kollision die Feuerwehr weit weg)
    let spot = { x: wreck.x + 9, z: wreck.z + 4 };
    search: for (const r of [9, 11, 8, 12]) for (let k = 0; k < 16; k++) {
      const x = wreck.x + Math.cos(k * Math.PI / 8) * r, z = wreck.z + Math.sin(k * Math.PI / 8) * r;
      if (!g.city.pushOutCircle(x, z, 2.4) && !g.vehicles.some((v: any) => v !== car && Math.hypot(v.x - x, v.z - z) < 6)) { spot = { x, z }; break search; }
    }
    park(g, car, spot.x, spot.z, 150);
    out.fire.gain = money() - m0; out.fire.burnAfter = wreck.burn;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    for (let i = 0; i < 60; i++) g.step(0.05);
    // Streife: Fluchtwagen rammen (nur ohne Fahndung; je nach Zufallsstrom kann die Feuerwehrfahrt Sterne gebracht haben)
    g.police.clear(); g.wanted.clear();
    car = board(g, g.POLICE_SPEC);
    // 2 s mit Fluchtwagen abwarten; scheitert ein Einsatz (je nach Zufallsstrom), kommt nach DUTY_WAIT der nächste
    // Fluchttempo: höchstes Tempo in den ersten 5 s (ein Einzelwert nach 2 s hängt vom Verkehr an der Startstelle ab)
    let top = 0, last: any = null;
    for (let i = 0, n = 0; i < 800 && n < 100; i++) {
      g.step(0.05);
      const s = g.getDutySuspect();
      if (s !== last) { last = s; top = 0; }
      n = s && g.duty.phase === 'goto' ? n + 1 : 0;
      if (s && n > 0) top = Math.max(top, s.speed);
      if (n >= 40 && top > 4) break;
    }
    const sus = g.getDutySuspect();
    out.police = { offered: g.duty.phase, suspect: !!sus, fled: sus ? Math.round(top) : -1,
      diag: { kind: g.duty.kind, drive: g.getDriving()?.spec?.name ?? null, stars: g.wanted.stars, mission: g.missions.phase, money: money() } };
    if (!sus) return out;
    m0 = money();
    sus.damage(60); for (let i = 0; i < 4; i++) g.step(0.05);
    out.police.gain = money() - m0;
    out.jobs = g.progress.dutyJobs;
    return out;
  }, [BOARD, PARK]);
  console.log('Einsatzdienst:', JSON.stringify(r));
  expect(r.amb.offered).toBe('goto');
  expect(r.amb.loaded).toBe('deliver');
  expect(r.amb.gain).toBeGreaterThanOrEqual(200);
  expect(r.amb.level).toBe(2);
  expect(r.fire.burning).toBe(true);
  expect(r.fire.gain).toBeGreaterThanOrEqual(250);
  expect(r.fire.burnAfter).toBeLessThanOrEqual(6);
  expect(r.police.suspect, JSON.stringify(r.police)).toBe(true);
  expect(r.police.fled).toBeGreaterThan(2); // flieht
  expect(r.police.gain).toBeGreaterThanOrEqual(350);
  expect(r.jobs).toBeGreaterThanOrEqual(3); // ein Fluchtwagen kann vorher verunglücken, dann zählt ein weiterer Streifeneinsatz
  expect(errors).toEqual([]);
});
