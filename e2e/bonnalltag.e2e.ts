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
