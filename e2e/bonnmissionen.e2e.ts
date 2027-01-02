import { expect, test, type Page } from '@playwright/test';

/** Bonner Missionsreihe im echten Spiel: fahrende Ziele auf echten Straßen, Verfolger, Wachen, Entscheidung und Endkampf. */
async function start(page: Page, errors: string[]) {
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?seed=3&manual&norender'); await page.waitForFunction(() => !!(window as any).__game?.quests);
  await page.evaluate(() => {
    const g = (window as any).__game, warte = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    g.ui.start(); g.step(0.05); g.ui.setTestMode(true); g.setTime(0.5);
    const T: any = (window as any).T = {
      lauf: async (n: number, je?: () => boolean | void) => { for (let i = 0; i < n; i++) { g.stats.health = 200; g.step(0.05); if (i % 10 === 0) await warte(1); if (je?.()) return i; } return -1; },
      key: (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); g.step(0.05); window.dispatchEvent(new KeyboardEvent('keyup', { code })); g.step(0.05); },
      talk: () => { for (let k = 0; k < 14 && document.getElementById('dialog')!.style.display === 'block'; k++) T.key('Enter'); },
      text: () => document.getElementById('story')!.textContent,
      begin: async (id: string, obj: number, x: number, z: number) => {
        const r = g.bonnStory; await g.bonn.arrive(x, z); g.tp(x, z, 0); await T.lauf(60); g.wanted.clear(); g.police.clear();
        r.index = r.chapters.findIndex((c: any) => c.id === id); r.phase = 'play'; r.begin(obj); await T.lauf(4); T.talk(); await T.lauf(4);
      },
      wagen: (tag: string) => g.quests.actors.vehicleOf?.(tag) ?? g.vehicles.find((v: any) => v.aiControlled && !v.disposable && v.spec && Math.hypot(v.x - g.bonnStory.mark.x, v.z - g.bonnStory.mark.z) < 3),
    };
  });
}

test('Bonn: Auftakt mit Merle am Hauptbahnhof, Markt und Foto im Hofgarten', async ({ page }) => {
  test.setTimeout(120_000); const errors: string[] = []; await start(page, errors);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, T = (window as any).T;
    await g.bonn.arrive(-10100, -95); g.tp(-10100, -95, 0); await T.lauf(40); const zeile = T.text(), kontakt = g.quests.contacts(-10100, -95);
    g.tp(-10130, -73, 0); await T.lauf(6); const dialog = document.getElementById('dialog')!.textContent; T.talk(); await T.lauf(3); const ziel = T.text();
    g.tp(-9905, -404, 0); await T.lauf(60); const foto = g.bonnStory.objective?.type; g.tp(-9800, -95, 0); await T.lauf(40);
    return { zeile, kontakt, dialog, ziel, foto, leute: g.quests.actors.get?.('falk-wiese') ?? null, mark: g.bonnStory.mark };
  });
  console.log(JSON.stringify(r)); expect(errors).toEqual([]);
  expect(r.zeile).toContain('Bonn 1'); expect(r.dialog).toContain('Merle'); expect(r.ziel).toContain('Alten Rathaus'); expect(r.foto).toBe('photo'); expect(r.kontakt.some((c: any) => c.who === 'Merle')).toBe(true);
});

/** Fährt ein Ziel über die Bonner Straßen; der Spieler bleibt `abstand` m dahinter. */
async function fahrt(page: Page, id: string, x: number, z: number, abstand: number, schritte: number, heil = false) {
  return page.evaluate(async ([id, x, z, abstand, schritte, heil]) => {
    const g = (window as any).__game, T = (window as any).T; await T.begin(id, 0, x as number, z as number);
    const r = g.bonnStory, v = T.wagen(r.objective.tag), start = [v.x, v.z], spur: [number, number][] = []; let weg = 0, still = 0, stillMax = 0, alt = [v.x, v.z], verfolger = 0, sprung = 0; const index = r.index;
    const n = await T.lauf(schritte, () => {
      if (heil && v.hp < 60) v.hp = 60; // die Testfigur wehrt die Rammer nicht ab: geprüft wird die Fahrt, nicht der Kampf
      const d = Math.hypot(v.x - alt[0], v.z - alt[1]); weg += d; if (d > 6) sprung++; still = d < 0.02 ? still + 0.05 : 0; stillMax = Math.max(stillMax, still); alt = [v.x, v.z]; spur.push([v.x, v.z]);
      let k = spur.length - 1; while (k > 0 && Math.hypot(spur[k][0] - v.x, spur[k][1] - v.z) <= (abstand as number)) k--;
      if (k > 0) g.player.position.set(spur[k][0], v.group.position.y, spur[k][1]); // erst losfahren, wenn der Abstand stimmt
      verfolger = Math.max(verfolger, g.vehicles.filter((q: any) => q !== v && q.aiControlled && !q.disposable && q.spec.color === 0x16171a).length);
      return r.index !== index || r.objective?.tag !== (r.chapters[index].objectives[0] as any).tag || r.phase !== 'play';
    });
    return { start, sekunden: n * 0.05, weg, stillMax, sprung, verfolger, ende: [v.x, v.z], phase: r.phase, index: r.index - index, obj: r.objective?.type, hp: v.hp, text: T.text() };
  }, [id, x, z, abstand, schritte, heil] as const);
}

test('Bonn: Brockmann fährt beschattet zum Museum Koenig', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; await start(page, errors); const r = await fahrt(page, 'bonn-wagen', -9666, -262, 32, 7000);
  console.log(JSON.stringify(r)); expect(errors).toEqual([]); expect(r.sekunden).toBeGreaterThan(30); expect(r.obj).toBe('photo'); expect(r.stillMax).toBeLessThan(20);
});

test('Bonn: Lenz kommt trotz Verfolgern in Friesdorf an', async ({ page }) => {
  test.setTimeout(300_000); const errors: string[] = []; await start(page, errors); const r = await fahrt(page, 'bonn-zeuge', -8020, 1890, 14, 10000, true);
  console.log(JSON.stringify(r)); expect(errors).toEqual([]); expect(r.verfolger).toBeGreaterThan(0); expect(r.phase).toBe('outro'); expect(r.stillMax).toBeLessThan(20);
});

test('Bonn: Falks Fahrer flieht über Straßen und gibt beschädigt auf', async ({ page }) => {
  test.setTimeout(180_000); const errors: string[] = []; await start(page, errors);
  const r = await page.evaluate(async () => {
    const g = (window as any).__game, T = (window as any).T; await T.begin('bonn-jagd', 0, -10762, -1340); const s = g.bonnStory, v = T.wagen('fahrer'), a = [v.x, v.z]; let weit = 0, still = 0, max = 0, alt = [v.x, v.z];
    await T.lauf(900, () => { g.player.position.set(v.x - Math.sin(v.heading) * 25, v.group.position.y, v.z - Math.cos(v.heading) * 25); weit = Math.max(weit, Math.hypot(v.x - a[0], v.z - a[1])); const d = Math.hypot(v.x - alt[0], v.z - alt[1]); still = d < 0.02 ? still + 0.05 : 0; max = Math.max(max, still); alt = [v.x, v.z]; });
    v.damage(v.hp - 20); const n = await T.lauf(300, () => s.phase !== 'play'); return { weit, max, n, phase: s.phase, index: s.index, hp: v.hp };
  });
  console.log(JSON.stringify(r)); expect(errors).toEqual([]); expect(r.weit).toBeGreaterThan(120); expect(r.max).toBeLessThan(20); expect(r.n).toBeGreaterThan(-1);
});

test('Bonn: Wachen im Botanischen Garten, Entscheidung und Endkampf am Bonner Bogen', async ({ page }) => {
  test.setTimeout(240_000); const errors: string[] = []; await start(page, errors);
  const garten = await page.evaluate(async () => {
    const g = (window as any).__game, T = (window as any).T; await T.begin('bonn-garten', 0, -10552, 661); const ruhig = T.text(); g.tp(-10618, 877, 0); /* im Blick der Wache auf ihrem Rundgang */ const n = await T.lauf(200, () => T.text().includes('entdeckt')); return { ruhig, n, foes: g.quests.actors.foes().length };
  });
  console.log(JSON.stringify(garten)); expect(garten.ruhig).toContain('Botanischen Garten'); expect(garten.n).toBeGreaterThan(-1); expect(garten.foes).toBe(5);
  const wahl = await page.evaluate(async () => {
    const g = (window as any).__game, T = (window as any).T; await T.begin('bonn-liste', 3, -6664, 5204); await T.lauf(4); T.talk(); await T.lauf(4);
    const k = [...document.querySelectorAll<HTMLButtonElement>('[data-act="choice"]')].filter((b) => b.offsetParent), texte = k.map((b) => b.textContent); k[1]?.click(); await T.lauf(3); T.talk(); await T.lauf(3); T.talk(); await T.lauf(3); return { texte, akten: g.quests.choices.akten, index: g.bonnStory.index };
  });
  console.log(JSON.stringify(wahl)); expect(wahl.texte).toHaveLength(3); expect(wahl.akten).toBe('bka'); expect(wahl.index).toBe(7);
  const kampf = await page.evaluate(async () => {
    const g = (window as any).__game, T = (window as any).T; await T.begin('bonn-bogen', 0, -6452, 1672); const text = T.text(), zahl: number[] = []; const hoehe = g.quests.actors.foes().map((f: any) => f.y);
    for (let i = 0; i < 40 && g.bonnStory.objective?.type === 'fight'; i++) { for (const f of g.quests.actors.foes()) if (f.threat) f.hit(60); zahl.push(g.quests.actors.foes().filter((f: any) => f.threat).length); await T.lauf(20); T.talk(); }
    return { text, zahl, hoehe, boden: g.player.position.y, ziel: T.text(), phase: g.bonnStory.phase };
  });
  console.log(JSON.stringify(kampf)); expect(errors).toEqual([]); expect(kampf.text).toContain('Brockmann: 100 %'); expect(kampf.ziel).toContain('Alten Zoll');
});
