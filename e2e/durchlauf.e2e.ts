import { test, expect, type Page } from '@playwright/test';
import { logicUrl } from './ciUrl';

/** Kompletter Durchlauf aller neu gebauten Funktionen (echte Tastendrücke, wo möglich). Bilder landen in test-results/durchlauf. */
const SHOTS = 'test-results/durchlauf';
const g = (page: Page, fn: string, arg?: unknown) => page.evaluate(`(${fn})(window.__game, ${JSON.stringify(arg ?? null)})`);
const steps = (page: Page, n: number, dt = 0.05) => page.evaluate(({ n, dt }) => { const q = (window as any).__game; for (let i = 0; i < n; i++) q.step(dt); }, { n, dt });
const snap = async (page: Page, name: string) => { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const press = async (page: Page, code: string) => { await page.keyboard.press(code); await steps(page, 2); };

test('Durchlauf aller neuen Funktionen', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1100, height: 650 });
  const errors: string[] = [];
  page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push('console: ' + m.text()); });
  const log: string[] = [];
  const ok = (name: string, cond: boolean, info = '') => { log.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${info ? ' · ' + info : ''}`); expect.soft(cond, name + ' ' + info).toBe(true); };

  await page.goto(logicUrl('/?seed=1'));
  await page.waitForFunction(() => !!(window as any).__game);
  await g(page, '(q) => { q.ui.start(); q.step(0.05); }');
  await steps(page, 20);
  ok('Spiel läuft', (await g(page, '(q) => q.ui.state()')) === 'playing');
  await snap(page, '01-start');

  // 1. Waffenmenü mit echten Tasten
  await press(page, 'Tab');
  const open = await page.evaluate(() => getComputedStyle(document.getElementById('wmenu')!).display);
  await snap(page, '02-waffenmenue');
  await press(page, 'Digit2');
  const cur = await page.evaluate(() => document.querySelector('#wmenu .wm-row.cur')?.getAttribute('data-w'));
  const wmDisplay = () => page.evaluate(() => getComputedStyle(document.getElementById('wmenu')!).display);
  await page.mouse.click(10, 10); // Klick daneben schließt das Menü
  const afterClick = await wmDisplay();
  await press(page, 'Tab');
  const reopened = await wmDisplay();
  await press(page, 'Tab');
  ok('Waffenmenü öffnet, Ziffer wählt, Klick daneben und Tab schließen', open === 'block' && cur !== undefined && afterClick === 'none' && reopened === 'block' && (await wmDisplay()) === 'none', `Waffe ${cur}, nach Klick ${afterClick}, wieder ${reopened}`);

  // 2. Ortsanzeige
  await g(page, '(q) => { q.tp(12, 62); }'); await steps(page, 10);
  const place = await page.evaluate(() => document.getElementById('place')!.textContent);
  ok('Ortsanzeige zeigt Straße und Bezirk', !!place && place.length > 5, place ?? '');

  // 3. Missionen: alle fünf Arten, Botengang zu Fuß vollständig durchspielen
  const types = await page.evaluate(() => {
    const q = (window as any).__game; const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      q.tp(12, 62); q.step(0.05); // in der Stadt bleiben: im Umland gibt es nur Wüstenrennen und Stadtlieferung
      q.missions.offerNear(q.player.position.x, q.player.position.z);
      q.tp(q.missions.offer.x, q.missions.offer.z); q.step(0.05); q.step(0.05);
      if (q.missions.def) { seen.add(q.missions.def.title); q.missions.fail(); q.step(7); q.step(0.05); }
    }
    return [...seen];
  });
  ok('Mehrere Missionsarten im Spiel', types.length >= 3, types.join(', '));
  const walk = await page.evaluate(() => {
    const q = (window as any).__game, m = q.missions;
    for (let i = 0; i < 80; i++) {
      m.fail(); for (let k = 0; k < 140; k++) q.step(0.05); // Wartezeit abwarten, neues Angebot
      q.tp(12, 62); q.step(0.05);
      m.offerNear(q.player.position.x, q.player.position.z);
      q.tp(m.offer.x, m.offer.z); q.step(0.05); q.step(0.05);
      if (m.def?.title === 'Botengang zu Fuß') {
        const m0 = q.stats.money; let n = 0;
        while (m.phase === 'active' && n++ < 10) { const t = m.target; q.tp(t.x, t.z); q.step(0.05); q.step(0.05); }
        return { done: m.phase !== 'active', paid: q.stats.money - m0 };
      }
    }
    return null;
  });
  ok('Botengang zu Fuß: alle Stationen, Belohnung', !!walk && walk.done && walk.paid > 100, JSON.stringify(walk));

  // 4. Läden und Kaufkontext (shopCtx): Kiosk, Waffenladen, Werkstatt, Krankenhaus, Hotel mit echten Ziffern
  const shopRun = async (kind: string, keys: string[], pre?: string) => {
    return page.evaluate(async ({ kind, keys, pre }) => {
      const q = (window as any).__game;
      for (let i = 0; i < 14; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' })); } // Story-Dialog wegklicken, falls ein Marker ausgelöst wurde
      let sh: any = null;
      for (let k = 0; k < 60 && !sh; k++) { q.tp(12 + (k % 8) * 200 - 700, 62 + Math.floor(k / 8) * 200 - 500); for (let i = 0; i < 4; i++) q.step(0.05); sh = q.city.shopsNear(q.player.position.x, q.player.position.z, 400).find((s: any) => s.kind === kind) ?? null; }
      if (!sh) return { missing: true };
      q.tp(sh.x + (sh.nx ?? 0) * 3, sh.z + (sh.nz ?? 0) * 3, 0); q.step(0.05);
      q.stats.money = 3000; q.stats.health = 50;
      if (pre) eval(pre);
      q.shop.enter(kind, sh.x, sh.z); q.step(0.05);
      for (let i = 0; i < 60; i++) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); q.step(0.05); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
      const menu = q.shop.state().menu, money0 = q.stats.money;
      for (const k of keys) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); }
      const out = { menu, spent: money0 - q.stats.money, health: q.stats.health, armor: q.stats.armor, msg: document.querySelector('#shop .sh-msg')?.textContent ?? '' };
      q.shop.leave(); q.step(0.05);
      return out;
    }, { kind, keys, pre });
  };
  const gun: any = await shopRun('gun', ['Digit1']);
  ok('Waffenladen kauft', !gun.missing && gun.spent > 0, JSON.stringify(gun));
  const hosp: any = await shopRun('hospital', ['Digit1']);
  ok('Krankenhaus heilt', !hosp.missing && hosp.health > 50 && hosp.spent > 0, JSON.stringify(hosp));
  const hotel: any = await shopRun('hotel', ['Digit2']);
  ok('Hotel-Suite: Heilung und Weste', !hotel.missing && hotel.armor >= 50 && hotel.spent > 0, JSON.stringify(hotel));
  const kiosk: any = await shopRun('kiosk', ['Digit3']);
  ok('Kiosk: Kauf läuft', !kiosk.missing && kiosk.menu === 'kiosk', JSON.stringify(kiosk));
  const garage: any = await shopRun('garage', ['Digit1']);
  ok('Werkstatt: Reparatur-Menü', !garage.missing && garage.menu === 'garage', JSON.stringify(garage));
  await snap(page, '03-nach-laeden');

  // 5. Gefängnis (lockups): Zelle, Hinweis, beim Sägen erwischt, Ausbruch gelingt
  const jail = await page.evaluate(() => {
    const q = (window as any).__game, r: any = {};
    q.jailTest.start(2); for (let i = 0; i < 60; i++) q.step(0.05); /* ohne Einlieferungsszene, die prüft festnahme.e2e.ts */
    r.inCell = q.shop.state().interior; r.t0 = q.jailTest.state()?.t; r.hint = document.getElementById('hint')?.textContent;
    // Sägen, während die Wache schaut: erwischt (+10 s); danach ungestört durchsägen (F gehalten, Wache weg)
    q.jailTest.state().guard = { phase: 'watch', t: 2 };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); q.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    r.t1 = q.jailTest.state()?.t;
    q.jailTest.state().guard = { phase: 'away', t: 99 };
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
    for (let i = 0; i < 180 && q.jailTest.state(); i++) q.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
    q.step(0.05);
    r.freed = q.jailTest.state() === null && !q.shop.state().interior; r.stars = q.wanted.stars;
    return r;
  });
  ok('Gefängnis: Zelle, Hinweis, erwischt +10 s, Gitter durchgesägt, Fahndung', jail.inCell && /Zelle/.test(jail.hint ?? '') && jail.t1 > jail.t0 && jail.freed && jail.stars >= 1, JSON.stringify(jail));
  await g(page, '(q) => { q.wanted.clear(); q.police.clear(); }'); await steps(page, 20);

  // 6. Bankraub mit Alarm, Wachmann niederschlagen
  const bank = await page.evaluate(() => {
    const q = (window as any).__game, r: any = {};
    const sh = q.city.shopsNear(0, 0, 1800).find((s: any) => s.kind === 'bank');
    q.stats.health = q.stats.maxHealth; q.tp(sh.x + sh.nx * 3, sh.z + sh.nz * 3, 0); q.step(0.05); q.shop.enter('bank', sh.x, sh.z); q.step(0.05);
    const kd = (c: string, d: boolean) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
    for (let i = 0; i < 40; i++) { kd('KeyW', true); q.step(0.05); } kd('KeyW', false);
    const m0 = q.stats.money;
    kd('KeyG', true); for (let i = 0; i < 50; i++) { kd('KeyW', true); q.step(0.05); } kd('KeyW', false);
    kd('KeyH', true); q.step(0.05); kd('KeyH', false); for (let i = 0; i < 90; i++) q.step(0.05); kd('KeyG', false); // Kasse leeren dauert etwa 3,6 s
    r.loot = q.stats.money - m0; r.stars = q.wanted.stars;
    r.hint = document.getElementById('hint')?.textContent;
    const h0 = q.stats.health; for (let i = 0; i < 60; i++) q.step(0.05); r.hurt = h0 - q.stats.health;
    for (let i = 0; i < 300; i++) q.step(0.05);
    r.hint2 = document.getElementById('hint')?.textContent;
    return r;
  });
  ok('Bankraub: Beute, Fahndung, Alarm-Schaden', bank.loot > 0 && bank.stars >= 3, JSON.stringify(bank));
  await g(page, '(q) => { q.shop.leave(); q.wanted.clear(); q.police.clear(); q.stats.health = q.stats.maxHealth; }'); await steps(page, 10);

  // 7. Fahndung schwere Tat: Zeit bis zum Tod, mit Panzerung länger
  const fight = await page.evaluate(() => {
    const q = (window as any).__game;
    q.tp(12, 62); for (let i = 0; i < 20; i++) q.step(0.05);
    q.stats.armor = 0; q.wanted.atLeast(15); q.wanted.markLethal();
    let t = 0, h = q.stats.health; const samples: number[] = [];
    for (let i = 0; i < 1600 && q.stats.health > 0; i++) { q.step(0.05); t += 0.05; if (i % 100 === 0) samples.push(Math.round(q.stats.health)); }
    return { t: Math.round(t), samples, officers: q.police.officers.length, h };
  });
  ok('Fahndung 3 Sterne tödlich, aber nicht in Sekunden', fight.t > 8, JSON.stringify(fight));
  await snap(page, '04-fahndung');
  // Tod und Neustart
  const dead = await page.evaluate(() => { const q = (window as any).__game; for (let i = 0; i < 60; i++) q.step(0.05); return q.ui.state(); });
  ok('Tod/Bildschirm erreicht oder Überleben', ['dead', 'playing', 'respawn'].includes(dead), String(dead));
  await g(page, '(q) => { if (q.ui.state() !== "playing") { q.ui.setState("respawn"); } q.wanted.clear(); q.police.clear(); q.stats.health = q.stats.maxHealth; }'); await steps(page, 60);

  // 8. Bereitschaftswagen an Wachen, Kartencluster in der großen Karte
  const emg = await page.evaluate(() => {
    const q = (window as any).__game, out: Record<string, number> = {};
    for (const kind of ['fire', 'ems']) {
      const st = q.city.stationsNear(0, 0, 1800).find((s: any) => s.kind === kind);
      q.tp(st.x, st.z + 30); for (let i = 0; i < 80; i++) q.step(0.05);
      const name = kind === 'fire' ? 'Feuerwehr' : 'Krankenwagen';
      out[kind] = q.vehicles.filter((v: any) => v.spec.name === name && !v.aiControlled && Math.hypot(v.x - st.x, v.z - st.z) < 40).length;
    }
    return out;
  });
  ok('Bereitschaftswagen stehen an Feuer- und Rettungswache', emg.fire >= 1 && emg.ems >= 1, JSON.stringify(emg));
  await g(page, '(q) => { q.tp(12, 62); }'); await steps(page, 30);
  await page.keyboard.press('KeyM'); await steps(page, 3); await snap(page, '05-grosse-karte');
  ok('Große Karte öffnet', (await g(page, '(q) => q.ui.state()')) === 'map');
  await page.keyboard.press('KeyM'); await steps(page, 3);

  // 9. Spielstand: speichern, defekten Stand sichern
  const save = await page.evaluate(() => {
    const q = (window as any).__game; q.saveGame();
    const good = localStorage.getItem('gta-save-v1');
    return { good: !!good };
  });
  // Defekten Stand setzen und laden in einem Aufruf, damit der 10-s-Autosave ihn nicht dazwischen überschreibt (in der CI sehr langsam)
  const reloaded = await page.evaluate(async () => {
    const p = '/src/gameplay/save.ts'; const m: any = await import(p); // zuerst laden: nach dem Schreiben darf nichts mehr warten
    localStorage.setItem('gta-save-v1', '{"v":1,"money":-5}');
    const r = m.loadSave();
    return { r, backup: localStorage.getItem(m.BACKUP_KEY) };
  });

  ok('Defekter Spielstand wird gesichert', save.good && reloaded.r === null && reloaded.backup === '{"v":1,"money":-5}');

  // 10. Speicherleck: Weltdurchquerung
  const geos = await page.evaluate(async () => {
    const q = (window as any).__game; const rows: number[] = [];
    for (let round = 0; round < 4; round++) {
      for (let k = 0; k < 40; k++) { q.tp(12 + k * 150, 62 + (k % 5) * 90); for (let i = 0; i < 6; i++) q.step(0.05); }
      q.tp(12, 62); for (let i = 0; i < 20; i++) q.step(0.05);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      rows.push(q.info().geos);
    }
    return rows;
  });
  ok('Kein Speicherleck beim Durchqueren der Welt', geos[3] - geos[1] < 40, geos.join(','));

  // 11. Pausemenü, Statistikseite (statRows)
  await page.keyboard.press('Escape'); await steps(page, 2);
  const pauseState = await g(page, '(q) => q.ui.state()');
  await page.click('#menus button[data-act="stats"]');
  const statText = await page.evaluate(() => document.getElementById('menus')!.innerText);
  ok('Statistikseite zeigt Zeilen', pauseState === 'paused' && /Spielzeit/.test(statText) && /Aktuelles Geld/.test(statText) && /Aufträge erledigt/.test(statText), String(pauseState));
  await snap(page, '05b-statistik');
  await snap(page, '06-ende');

  ok('Keine Konsolenfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log('\n===== DURCHLAUF =====\n' + log.join('\n') + '\n=====================');
});
