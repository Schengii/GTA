import { test, expect, type Page } from '@playwright/test';

/** Neue Missionsarten im echten Spiel: Entdeckung, Schusswechsel, Entscheidungen, Zwischenstände, Aufzug im FBI. */
async function start(page: Page) {
  await page.goto('/?seed=2&norender&manual');
  await page.waitForFunction(() => !!(window as any).__game?.quests);
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(true); g.setTime(0.5); g.step(0.05);
    (window as any).T = {
      step: (n = 1) => { for (let i = 0; i < n; i++) g.step(0.05); },
      key: (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); g.step(0.05); },
      talk: () => { for (let k = 0; k < 14 && document.getElementById('dialog')!.style.display === 'block'; k++) (window as any).T.key('Enter'); },
      /** Kapitel `id` ab Ziel `obj`, Spieler an (x, z). */
      begin: (which: string, id: string, obj: number, x: number, z: number, h = 0) => {
        const r = g[which]; r.index = r.chapters.findIndex((c: any) => c.id === id); r.phase = 'play'; r.begin(obj);
        g.tp(x, z, h); g.wanted.clear(); g.police.clear(); g.stats.health = 200; (window as any).T.step(20); (window as any).T.talk(); (window as any).T.step(3);
      },
      choices: () => [...document.querySelectorAll<HTMLButtonElement>('[data-act="choice"]')].filter((b) => b.offsetParent),
      text: () => document.getElementById('story')!.textContent,
    };
  });
}

test('Schleichen: Wachen entdecken den Spieler, Notwehr bringt keine Fahndung', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, T = (window as any).T;
    T.begin('story', 'nest', 0, -69, 365);
    const quiet = T.text() as string;
    g.tp(-112, 352, Math.PI); // mitten in den Hof
    let spotted = -1, hurt = 0;
    for (let i = 0; i < 400; i++) { const h = g.stats.health; T.step(); hurt += Math.max(0, h - g.stats.health); if (spotted < 0 && T.text().includes('entdeckt')) spotted = i * 0.05; g.stats.health = 200; }
    const foes = g.quests.actors.foes().length;
    const before = g.progress.shots;
    for (let k = 0; k < 5; k++) { T.key('KeyG'); T.step(10); } // zurückschießen
    return { quiet, spotted, hurt, foes, fired: g.progress.shots - before, stars: g.wanted.stars };
  });
  expect(r.quiet).toContain('unbemerkt');
  expect(r.spotted).toBeGreaterThan(0);
  expect(r.spotted).toBeLessThan(5);
  expect(r.foes).toBeGreaterThanOrEqual(4);
  expect(r.hurt).toBeGreaterThan(10);
  expect(r.fired).toBeGreaterThan(2);
  expect(r.stars).toBe(0);
});

test('Finale: Dante gibt auf, das Menü fragt nach (auch nach Esc), die Folgen gelten dauerhaft', async ({ page }) => {
  await start(page);
  const fight = await page.evaluate(() => {
    const g = (window as any).__game, T = (window as any).T;
    T.begin('story', 'dante', 1, 980, 1030);
    const text = T.text();
    for (let k = 0; k < 6; k++) { const b = g.quests.actors.foes().find((f: any) => f.threat && Math.hypot(f.x - g.story.mark.x, f.z - g.story.mark.z) < 0.5); b?.hit(100); T.step(2); }
    const others = g.quests.actors.foes().filter((f: any) => f.threat).length;
    T.step(10); T.talk(); T.step(4);
    return { text, others, options: T.choices().map((b: any) => b.textContent), state: g.ui.state() };
  });
  expect(fight.text).toContain('Dante: 100 %');
  expect(fight.others).toBe(0);
  expect(fight.options).toHaveLength(3);
  expect(fight.state).toBe('paused');
  await page.keyboard.press('Escape');
  const again = await page.evaluate(() => { const g = (window as any).__game, T = (window as any).T; const closed = g.ui.state(); T.step(30); return { closed, open: T.choices().length }; });
  expect(again).toEqual({ closed: 'playing', open: 3 });
  const done = await page.evaluate(() => {
    const g = (window as any).__game, T = (window as any).T, money = g.stats.money;
    T.choices()[2].click(); T.step(2); T.talk(); T.step(4);
    return { paid: g.stats.money - money, stars: g.wanted.stars, perks: g.quests.perks, mid: g.story.mid };
  });
  expect(done.paid).toBeGreaterThanOrEqual(4000);
  expect(done.stars).toBeGreaterThan(0);
  expect(done.perks.guns).toBeLessThan(1);
  // Neuladen: Entscheidung und Zwischenstand bleiben, der Marker steht am letzten Ort
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game?.quests);
  const back = await page.evaluate(() => {
    const g = (window as any).__game; g.ui.start(); g.wanted.clear(); g.tp(980, 985, 0); g.step(0.05); g.step(0.05); // weg vom Marker, sonst geht es sofort weiter
    return { choices: { ...g.quests.choices }, index: g.story.index, phase: g.story.phase, mid: g.story.mid, mark: g.story.mark, text: document.getElementById('story')!.textContent };
  });
  expect(back.choices.dante).toBe('voss');
  expect(back.index).toBe(16);
  expect(back.phase).toBe('offer');
  expect(back.mid!.o).toBe(done.mid!.o);
  expect(back.mark!.z).toBeCloseTo(done.mid!.z, 1);
  expect(back.text).toContain('Zwischenstand');
});

test('FBI-Hauptquartier: Aufzug nur mit Ausweis, Treppenhaus führt zurück', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const g = (window as any).__game, T = (window as any).T, hint = () => document.getElementById('hint')!.textContent, out: Record<string, unknown> = {};
    const toLift = () => { g.player.position.x = -100 + 6.4; g.player.position.z = -165.8 + 1; T.step(2); };
    g.shop.enter('fbi', -100, -165.8); T.step(5); toLift();
    out.locked = hint(); T.key('KeyE'); out.denied = T.choices().length;
    g.fbi.index = 1; T.step(2);
    out.open = hint(); T.key('KeyE'); out.floors = T.choices().map((b: any) => b.textContent);
    T.choices()[0].click(); T.step(60);
    const p = g.player.position; out.inside = Math.hypot(p.x + 100, p.z + 165.8) < 9;
    g.player.position.x = -100; g.player.position.z = -165.8 + 5; T.step(2); out.stairs = hint();
    T.key('KeyE'); T.step(60); g.player.position.x = -100; g.player.position.z = -165.8 + 5; T.step(2); out.exit = hint();
    T.key('KeyE'); T.step(60); out.outside = !g.shop.state().interior;
    return out;
  });
  expect(r.locked).toContain('Dienstausweis');
  expect(r.denied).toBe(0);
  expect(r.open).toContain('Aufzug');
  expect(r.floors).toHaveLength(2);
  expect(r.inside).toBe(true);
  expect(r.stairs).toContain('Treppenhaus');
  expect(r.exit).toContain('verlassen');
  expect(r.outside).toBe(true);
});
