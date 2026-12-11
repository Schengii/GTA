import { test, expect, type Page } from '@playwright/test';

/**
 * Durchlauf aller Kapitel der Hauptstory und aller Nebenaufträge im echten Spiel. Die Wege werden übersprungen
 * (Versetzen), alles andere läuft wie beim Spielen: Dialoge mit Enter, Türen mit E, Einsteigen mit F, Belohnung.
 */
async function start(page: Page) {
  await page.goto('/?seed=1&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game?.story.ready && (window as any).__game.side.ready);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.ui.setTestMode(true); g.setTime(0.4); g.step(0.05); });
}

/** Spielt das nächste Kapitel von `which` zu Ende. */
function playChapter(page: Page, which: 'story' | 'side') {
  return page.evaluate((which) => {
    const g = (window as any).__game, r = g[which];
    const step = (n = 1) => { for (let i = 0; i < n; i++) g.step(0.05); };
    const key = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); step(); window.dispatchEvent(new KeyboardEvent('keyup', { code })); step(); };
    const talking = () => document.getElementById('dialog')!.style.display === 'block';
    const id = r.chapter.id, index = r.index, money = g.stats.money, log: string[] = [];
    let flying: any = null, driven: any = null;
    const place = (v: any, x: number, z: number) => { v.x = x; v.z = z; v.speed = 0; v.sync(); };
    const board = (v: any) => {
      for (let k = 0; k < 4; k++) {
        const side = k % 2 ? -1 : 1, d = (v.spec?.width ?? 3) / 2 + 0.8 + (k > 1 ? 0.6 : 0);
        g.tp(v.x + Math.cos(v.heading) * d * side, v.z - Math.sin(v.heading) * d * side, 0);
        key('KeyF'); step(60);
        if (!g.player.visible) return true;
      }
      return false;
    };
    let last = '', tries = 0;
    for (let n = 0; n < 400 && r.index === index; n++) {
      g.wanted.clear(); g.police.clear(); g.stats.health = 200;
      if (talking()) { key('Enter'); continue; }
      const m = r.mark;
      if (r.phase === 'offer') { if (m) g.tp(m.x, m.z, 0); step(3); continue; }
      if (r.phase !== 'play') { step(3); continue; }
      const o = r.chapter.objectives[r.obj];
      const label = `${r.obj}:${o.type}`;
      if (label !== last) { last = label; tries = 0; log.push(label); }
      if (++tries > 25) return { id, ok: false, stuck: `${label} ${o.text}`, log };
      step(2);
      if (o.type === 'enter' || o.type === 'hold') {
        if (o.type === 'enter' || g.shop.state().interior === false) { g.tp(m.x, m.z, 0); step(3); key('KeyE'); step(80); }
        else step(100);
      } else if (o.type === 'fly') {
        const heli = g.aircraft.filter((a: any) => a.kind === 'heli' && !a.crashed)
          .sort((a: any, b: any) => Math.hypot(a.x - g.player.position.x, a.z - g.player.position.z) - Math.hypot(b.x - g.player.position.x, b.z - g.player.position.z))[0];
        g.tp(heli.x + 2.5, heli.z, 0); step(5); key('KeyF'); step(10);
        if (!g.player.visible) flying = heli;
      } else if (o.type === 'altitude') {
        flying.y += o.min + 15 - (flying.y > o.min ? o.min : 0); flying.vy = 0; step(2);
      } else if (o.type === 'goto' && o.flying) {
        flying.x = m.x; flying.z = m.z; flying.y = Math.max(flying.y, 90); flying.vy = 0; step(2);
      } else if (o.type === 'goto' && o.boat) {
        if (!driven || driven.spec.kind !== 'boat') {
          g.tp(m.x, m.z, 0);
          const boat = g.vehicles.filter((v: any) => v.spec.kind === 'boat')[0];
          if (boat && board(boat)) driven = boat;
          continue;
        }
        place(driven, m.x, m.z); step(3);
      } else if (o.type === 'goto') {
        g.tp(m.x, m.z, 0); step(3);
      } else if (o.type === 'steal') {
        const v = g.storyVehicles.get(o.tag);
        if (v && board(v)) driven = v;
      } else if (o.type === 'deliver') {
        place(g.storyVehicles.get(o.tag), m.x, m.z); step(3);
      } else if (o.type === 'escape') {
        step(20);
      } else if (o.type === 'destroy') {
        const v = g.storyVehicles.get(o.tag);
        if (v) { v.damage(1e6); step(10); }
      }
    }
    // Aussteigen/aufräumen für das nächste Kapitel
    if (flying) { // landen und aussteigen; am Platz kann schon der Dialog des nächsten Auftrags offen sein (er schluckt F)
      flying.reset(); step(5);
      for (let k = 0; k < 10 && talking(); k++) key('Enter');
      key('KeyF'); step(20);
      if (!g.player.visible) return { id, ok: false, paid: 0, stuck: 'Aussteigen nach dem Flug', log };
    }
    g.tp(0, 0, 0); step(5);
    r.fail(); // schon angelaufenes nächstes Kapitel (Dialog am Landeplatz) wieder von vorn
    return { id, ok: r.index !== index || r.phase === 'done', paid: g.stats.money - money, log };
  }, which);
}

for (const which of ['story', 'side'] as const) {
  test(which === 'story' ? 'Alle Kapitel der Hauptstory sind durchspielbar' : 'Alle Nebenaufträge sind durchspielbar', async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await start(page);
    const total = await page.evaluate((w) => (window as any).__game[w].total, which);
    expect(total).toBeGreaterThanOrEqual(12);
    const failed: unknown[] = [];
    for (let i = 0; i < total; i++) {
      const res = await playChapter(page, which);
      console.log(JSON.stringify(res));
      if (!res.ok || !(res.paid! > 0)) { failed.push(res); break; }
    }
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });
}
