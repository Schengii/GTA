import { expect, test } from '@playwright/test';

/** Jedes Ziel der Schnellreise führt an eine freie Stelle: nicht in Wänden, nicht unter Wasser, bei den Läden direkt am Eingang. */
test('Schnellreise: alle Ziele sind frei begehbar', async ({ page }) => {
  await page.goto('/?seed=2&manual&norender');
  await page.waitForFunction(() => !!(window as any).__game);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.step(0.05);
    const key = (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
    const click = (sel: string) => (document.querySelector(sel) as HTMLElement).click();
    const open = async () => { // die Liste kommt nachgeladen
      key('Escape'); g.step(0.05); click('#menus [data-act="travel"]');
      for (let k = 0; k < 200 && !document.querySelector('#menus [data-act="travelto"]'); k++) await new Promise((ok) => setTimeout(ok, 25));
    };
    await open();
    const names = [...document.querySelectorAll('#menus [data-act="travelto"]')].map((b) => b.textContent!);
    const out: { name: string; push: number; y: number; hint: boolean }[] = [];
    for (let i = 0; i < names.length; i++) {
      if (i) await open();
      click(`#menus [data-act="travelto"][data-i="${i}"]`);
      for (let k = 0; k < 800 && g.ui.state() !== 'playing'; k++) await new Promise((ok) => setTimeout(ok, 25)); // Bonn lädt erst
      const p = g.player.position, x0 = p.x, z0 = p.z;
      for (let k = 0; k < 20; k++) { g.step(0.05); g.police.clear(); g.wanted.clear(); g.stats.health = 200; }
      out.push({ name: names[i], push: +Math.hypot(p.x - x0, p.z - z0).toFixed(1), y: +p.y.toFixed(1), hint: /E[: ][^\n]*betreten/.test(document.body.innerText) });
    }
    return out;
  });
  console.log('Schnellreise', JSON.stringify(r));
  expect(r.length).toBeGreaterThanOrEqual(40);
  const doors = ['Hauptbahnhof', 'Flughafen', 'Stadtflughafen', 'Krankenhaus', 'Polizeiwache', 'Feuerwache', 'Rettungswache', 'FBI-Hauptquartier', 'Gefängnis', 'Waffenladen', 'Autohaus', 'Werkstatt', 'Bank', 'Juwelier', 'Makler', 'Hotel', 'Café', 'Fitnessstudio', 'Bibliothek', 'Kirche', 'Zuhause (Garage)'];
  for (const s of r) {
    if (doors.includes(s.name)) expect(s.hint, `${s.name}: Hinweis zum Betreten`).toBe(true);
    expect(s.push, s.name).toBeLessThan(0.8); // nicht aus einem Hindernis herausgeschoben
    expect(s.y, s.name).toBeGreaterThan(-1.5); // Strand: Sand kurz vor der Wasserlinie
  }
});
