import { test } from '@playwright/test';

/**
 * Messlauf Feuerwehr-Anfahrt (kein Test mit Prüfung): 3 Startwerte × 8 Orte × 8 Läufe, je ein brennendes Wrack.
 * Läuft nur über `npm run measure:dispatch` (playwright.config.ts schließt die Datei sonst aus), parallel rund zwei Minuten.
 * Ausgabe: Ankunftszeiten (Median, P90, Maximum) und Sprünge (Umsetzen oder harter Sprung bei FINAL_LIMIT).
 * Vergleichswerte (2026-12-02, PLAN F2): vor RELOCATE_CUTOFF 4,7 % Läufe mit Sprung, 17 Sprünge, 7 doppelt;
 * danach 3,6 %, 7 Sprünge, 0 doppelt; Median 15 s, Maximum 42 s.
 * Mit Neuplanung bei verpasster Abbiegung (MISS_REPLAN in traffic/autodrive.ts): 2,1 %, 4 Sprünge, Median 15,0 s, P90 22,6 s, Maximum 38,1 s.
 */
const SPOTS: [string, number, number][] = [['Mitte', 55, 55], ['West', -300, -250], ['Ost', 300, 200], ['Nord-West', -150, 350], ['Süd-Ost', 450, -120], ['Süd-West', -250, -100], ['Nord', 50, 400], ['Nord-Ost', 250, 380]];
const SEEDS = [1, 2, 3], RUNS = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.MESS_RUNS ?? 8); // schneller Zwischenstand: MESS_RUNS=2

interface Run { seed: number; spot: string; arrival: number | null; jumps: number }
const all: Run[] = [];

/** Unabhängige Teile (je Startwert die Orte in Vierergruppen), damit der Messlauf parallel in rund zwei Minuten fertig ist. */
const PARTS = SEEDS.flatMap((seed) => [0, 4].map((from) => ({ seed, from })));
for (const { seed, from } of PARTS) test(`Feuerwehr-Messung Startwert ${seed}, Orte ab ${from}`, async ({ page }) => {
  test.setTimeout(900_000);
  await page.goto(`/?seed=${seed}&norender&manual`);
  await page.waitForFunction(() => !!(window as any).__game);
  const res: Omit<Run, 'seed'>[] = await page.evaluate(({ SPOTS, RUNS }) => {
    const g = (window as any).__game; g.ui.start(); g.step(0.05);
    const out: { spot: string; arrival: number | null; jumps: number }[] = [];
    for (let run = 0; run < RUNS; run++) for (const [spot, x0, z] of SPOTS) {
      const x = x0 + run * 3;
      g.police.clear(); g.wanted.clear(); g.tp(x, z, 0);
      for (let i = 0; i < 30; i++) g.step(0.05);
      const car = new g.VehicleCls(g.SPECS.sedan, x + 12, z + 12, 0); g.scene.add(car.group); g.vehicles.push(car);
      car.damage(9999); g.explode(car);
      for (let i = 0; i < 20; i++) g.step(0.05);
      g.phoneEnv.emergency('fire');
      const c0 = g.dispatch.calls[0];
      if (!c0) { out.push({ spot, arrival: null, jumps: -1 }); continue; }
      let t = 0, arrival: number | null = null, jumps = 0, v = c0.r.v, lx = v.x, lz = v.z;
      for (let i = 0; i < 2400 && g.dispatch.calls.length; i++) { // höchstens 120 s
        g.step(0.05); t += 0.05;
        const c = g.dispatch.calls[0]; if (!c) break;
        const w = c.r.v;
        if (w !== v || Math.hypot(w.x - lx, w.z - lz) > 20) jumps++; // neuer Wagen (Umsetzen) oder Sprung desselben Wagens
        v = w; lx = w.x; lz = w.z;
        if (c.phase === 'serve') { arrival = t; break; }
      }
      out.push({ spot, arrival, jumps });
      for (const c of [...g.dispatch.calls]) { const w = c.r.v; g.dispatch.release(w); g.scene.remove(w.group); g.vehicles.splice(g.vehicles.indexOf(w), 1); } // Rückfahrt gehört nicht zur Messung
    }
    return out;
  }, { SPOTS: SPOTS.slice(from, from + 4), RUNS });
  all.push(...res.map((r) => ({ seed, ...r })));
});

test.afterAll(() => {
  for (const r of all) console.log('LAUF ' + JSON.stringify(r)); // je Arbeitsprozess; Gesamtauswertung über alle Zeilen: scripts/messung-auswerten.mjs
  const started = all.filter((r) => r.jumps >= 0), arr = started.filter((r) => r.arrival !== null).map((r) => r.arrival!).sort((a, b) => a - b);
  const q = (p: number) => arr[Math.floor(p * (arr.length - 1))] ?? NaN;
  const jumped = started.filter((r) => r.jumps > 0);
  const pct = (n: number) => (started.length ? (100 * n / started.length).toFixed(1) : '0') + ' %';
  console.log([
    `Feuerwehr-Messung: ${all.length} Läufe, angenommen ${started.length}, angekommen ${arr.length}`,
    `Anfahrt: Median ${q(0.5).toFixed(1)} s, P90 ${q(0.9).toFixed(1)} s, Maximum ${(arr[arr.length - 1] ?? NaN).toFixed(1)} s`,
    `Läufe mit Sprung: ${jumped.length} (${pct(jumped.length)}), Sprünge gesamt ${jumped.reduce((a, r) => a + r.jumps, 0)}, doppelt ${jumped.filter((r) => r.jumps > 1).length}`,
    ...jumped.map((r) => `  Startwert ${r.seed}, ${r.spot}: ${r.jumps} Sprung/Sprünge, Ankunft ${r.arrival?.toFixed(1) ?? '-'} s`),
  ].join('\n'));
});
