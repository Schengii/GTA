import { test, expect } from '@playwright/test';
import { perfViewport } from './ciUrl';

test.use({ viewport: perfViewport });

/** Messung mit Budget: Drawcalls und Dreiecke je Ort nach echten Frames. Die Budgets liegen rund 25 % über dem Stand vom 2026-12-02 nach dem Grafik-Umbau (Stadt 391 / 407k, Stadtrand 263 / 437k, Wüste 65 / 86k; vorher 238k und 325k Dreiecke, mehr Details an Autos, Möbeln, Bäumen). Nach der Baum-Fernstufe: Stadt 405k, Stadtrand 425k. Headless nutzt Software-GL, die FPS werden nur ausgegeben, nicht geprüft. */
const BUDGET: Record<string, { calls: number; tris: number }> = {
  // 2026-12-22: Figuren aus Blender (rund 9.000 statt 2.500 Dreiecke nah). Gemessen Stadt 515k, Wüste 118k, Flughafen 128k, Basis 150k, Abend 521k, Unfallort 676k; Bildrate unverändert.
  // 2026-12-22: Pkw aus Blender (rund 9.000 Dreiecke je Karosserie): Abend bis 547k, Stadt-Grenzen daher 580k.
  // 2026-12-22: Flugzeuge aus Blender, Flughafen mit abgestellten Maschinen 144k, Grenze daher 155k.
  // 2026-12-22: Panzer aus Blender, Militärbasis 161k bis 164k (schwankt mit dem Verkehr), Grenze daher 175k.
  // 2026-12-22: Unfallort schwankt mit der Zahl der Fahrzeuge zwischen 697k und 763k, Grenze daher 800k.
  // 2026-12-23: Vorfeld und Basis aus Blender, nah im Mittel +9k und +7k (Flughafen 152k bis 158k, Basis 168k bis 179k). Schon ohne diese Modelle lagen
  // Basis (175,6k) und Unfallort (813k) in einzelnen Läufen über der Grenze (6 Vergleichsläufe je Stand); Grenzen daher 165k, 190k und 840k.
  // Draw-Calls Stadt, Abend und Unfallort: nach dem Zusammenfassen der Meshes (2026-12-13) gemessen 263 bis 360, Reserve rund 25 %
  // 2026-12-19: Bahnübergänge zusammengefasst und nur im Umkreis von 190 m gebaut (vorher 11 Übergänge mit je 20 Meshes, rund 150 von 410 Draw-Calls): Stadt 240 bis 250
  // 2026-12-23: Gebäude aus Blender (Fassadenteile, Sonderbauten, Dächer): Stadt 626k, Rand 562k, Abend 629k, Unfallort 854k, je 14 bis 20 Draw-Calls mehr.
  // Bildrate im direkten Wechsel (`fps-vergleich.mjs`) 8 bis 12 % niedriger, das sind rund 0,5 ms je Bild.
  stadt: { calls: 360, tris: 690_000 },
  'stadt-rand': { calls: 340, tris: 620_000 },
  wueste: { calls: 100, tris: 135_000 }, // 2026-12-23 von 125 000: gerippte Kakteen und Felsen mit Schatten im Nahbereich (gemessen 127 000 bis 132 000)
  // Flughafen und Basis mit nachgeladener Ausstattung (world/siteDecor.ts), gemessen 2026-12-03: 59 / 74k und 92 / 116k
  // (Flughafen 2026-12-13: 92k bis 96k Dreiecke, Grenze daher mit rund 20 % Reserve)
  // 2026-12-26: Flughafen in vier Läufen 157k, 160k, 162k und 166k (CI), je nach Flugverkehr, Grenze daher 175k
  flughafen: { calls: 115, tris: 175_000 }, // Draw-Calls schwanken hier stark (gemessen 48 bis 97, je nach nachgeladener Deko und Flugverkehr)
  basis: { calls: 120, tris: 190_000 },
  stadtflughafen: { calls: 300, tris: 300_000 },
  // Tiefe Sonne: der Schattenbereich reicht weiter (2026-12-07: vorher 582k, nach `viewOrder` für Meshes ohne Schatten 477k)
  'stadt-abend': { calls: 400, tris: 690_000 }, // 2026-12-28: gemessen 296 bis 349 (lokal, drei Läufe), 384 in der CI; vorher 259 bis 332 mit Grenze 380
  // Unfallort mit zwei Wracks nach 60 s (Polizei, Feuerwehr, Rettungswagen, Absperrung), Mittag
  // Draw-Calls schwanken je nach Einsatzfahrzeugen von Lauf zu Lauf (373 bis 467 ohne Codeänderung): Grenze am oberen Ende
  unfallort: { calls: 490, tris: 930_000 }, // gemessen 365 bis 397 Draw-Calls; Dreiecke 2026-12-19: 600k bis 625k (2026-12-16: 518k bis 565k; schwankt mit den Einsatzfahrzeugen)
};

test('Messung: update-Zeit und Renderlast', async ({ page }) => {
  test.setTimeout(480_000); // zeichnet immer; ohne Grafikkarte (CI) reichen 120 s nicht
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(() => { const g = (window as any).__game; g.ui.start(); g.step(0.05); });
  const res: any = {};
  const spots: [string, number, number, number?][] = [['stadt', 12, 62], ['stadt-rand', 700, 300], ['wueste', 2500, 0], ['flughafen', 2110, -540], ['basis', 3100, 120], ['stadtflughafen', -1215, -50], ['stadt-abend', 12, 62, 0.78], ['unfallort', 30, 62, 0.5]];
  for (const [name, x, z, time] of spots) {
    await page.evaluate(([x, z, time, crash]) => {
      const g = (window as any).__game;
      if (time !== undefined) g.setTime(time);
      g.tp(x, z);
      // Basis: die Wachen schießen auf Eindringlinge, die Fahndung stiege in 12 s auf 5 Sterne und Militär rückte an
      // (Draw-Calls 45 bis 157 je nach Zeitpunkt). Gemessen wird die Basis selbst, deshalb ruht die Fahndung bis zum Ende der Messung.
      clearInterval((window as any).__calm);
      if (x === 3100) (window as any).__calm = setInterval(() => { g.wanted.clear(); g.police.clear(); }, 100);
      if (crash) { // zwei Wracks an der Kreuzung, Einsatzkräfte 60 s Spielzeit anfahren lassen
        const ctor = g.vehicles[0].constructor, spec = g.vehicles[0].spec;
        for (const [wx, wz, h] of [[25, 36, 0.25], [30, 41, 2.6]]) { const w = new ctor(spec, wx, wz, h); w.aiControlled = true; w.damage(1000); g.vehicles.push(w); g.scene.add(w.group); }
        g.police.report(27, 37, true);
        for (let i = 0; i < 1200; i++) g.step(0.05);
        g.setTime(time); g.tp(x, z, 0);
      }
    }, [x, z, time, name === 'unfallort'] as const);
    // Warten, bis Chunks und nachgeladene Ausstattung (siteDecor) da sind: Drawcalls drei Messungen in Folge stabil (höchstens 8 s).
    // Vorher maß der Test nach festen 1,5 s ein einzelnes Bild, mal vor, mal nach dem Nachladen (Basis schwankte 96 bis 124).
    await page.evaluate(async () => {
      const g = (window as any).__game, seen: number[] = [];
      for (let t = 0; t < 8000; t += 400) {
        await new Promise((r) => setTimeout(r, 400));
        seen.push(g.info().calls);
        const last = seen.slice(-3);
        if (last.length === 3 && Math.max(...last) - Math.min(...last) <= 3) return;
      }
    });
    res[name] = await page.evaluate(async () => {
      const g = (window as any).__game, calls: number[] = [], tris: number[] = [];
      const frames = await new Promise<number>((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (n % 2 === 0 && calls.length < 30) { const i = g.info(); calls.push(i.calls); tris.push(i.tris); } performance.now() - t0 < 2000 ? requestAnimationFrame(f) : r(n); }; requestAnimationFrame(f); });
      const med = (a: number[]) => a.slice().sort((x, y) => x - y)[a.length >> 1];
      return { fps: frames / 2, ...g.info(), calls: med(calls), tris: med(tris), callsMax: Math.max(...calls) };
    });
  }
  console.log('PERF', JSON.stringify(res));
  for (const [name, b] of Object.entries(BUDGET)) {
    expect(res[name].calls, `Drawcalls ${name}`).toBeLessThanOrEqual(b.calls);
    expect(res[name].tris, `Dreiecke ${name}`).toBeLessThanOrEqual(b.tris);
  }
});

/** Dasselbe für Bonn (Kacheln, eigene Shader, Bahn und Bus): Innenstadt am Markt, Haltestelle Rheinaue mit Blick auf Brücke und Autobahn, Bad Godesberg bei Nacht. */
const BUDGET_BONN: Record<string, { calls: number; tris: number }> = {
  // 2026-12-29 gemessen, Innenstadt mit Wochenmarkt und Hofgarten neu: 410 bis 467 / 3,26 Mio. (davor 359; der Rest sind Händler, Kundschaft und ihre Schatten), 339 (höchstens 356) / 2,57 Mio., 163 / 0,88 Mio., überall 60 Bilder je Sekunde; Grenzen rund 25 % darüber
  'bonn-innenstadt': { calls: 550, tris: 3_850_000 },
  'bonn-rheinaue': { calls: 440, tris: 3_200_000 },
  'bonn-godesberg-nacht': { calls: 210, tris: 1_150_000 },
};

test('Messung: Renderlast in Bonn', async ({ page }) => {
  test.setTimeout(480_000);
  await page.goto('/?seed=1');
  await page.waitForFunction(() => !!(window as any).__game);
  await page.evaluate(async () => { const g = (window as any).__game; g.ui.start(); g.step(0.05); await g.bonn.load(); });
  const res: Record<string, { fps: number; calls: number; tris: number; callsMax: number }> = {};
  for (const [name, x, z, time] of [['bonn-innenstadt', -9905, -404, 0.5], ['bonn-rheinaue', -7990, 1790, 0.5], ['bonn-godesberg-nacht', -6440, 5430, 0.95]] as const) {
    res[name] = await page.evaluate(async ([x, z, time]) => {
      const g = (window as any).__game, warte = (ms: number) => new Promise((r) => setTimeout(r, ms)), med = (a: number[]) => a.slice().sort((p, q) => p - q)[a.length >> 1];
      await g.bonn.arrive(x, z); g.setTime(time); g.tp(x, z); await g.bonn.arrive(x, z);
      const seen: number[] = []; for (let t = 0; t < 15_000; t += 500) { await warte(500); seen.push(g.info().calls); const l = seen.slice(-4); if (t > 3000 && Math.max(...l) - Math.min(...l) <= 4) break; } // Kacheln und Fernsicht fertig
      const calls: number[] = [], tris: number[] = []; let n = 0; const t0 = performance.now();
      await new Promise<void>((r) => { const f = () => { n++; const i = g.info(); calls.push(i.calls); tris.push(i.tris); if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      return { fps: Math.round((n / (performance.now() - t0)) * 1000), calls: med(calls), tris: med(tris), callsMax: Math.max(...calls) };
    }, [x, z, time] as const);
  }
  console.log('PERF BONN', JSON.stringify(res));
  for (const [name, b] of Object.entries(BUDGET_BONN)) {
    expect(res[name].calls, `Drawcalls ${name}`).toBeLessThanOrEqual(b.calls);
    expect(res[name].tris, `Dreiecke ${name}`).toBeLessThanOrEqual(b.tris);
  }
});
