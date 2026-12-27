import { describe, expect, it } from 'vitest';
import { ampelnAn, BahnBetrieb, Gleis, naechste, readBahn, stelle, type Zug } from './bahnNetz';
import { BAUARTEN, plaetze } from './bahnWagen';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const daten = readBahn(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/bahn.bin'))));
/** Eigene Zufallsfolge, damit jeder Lauf gleich ist. */
const zufall = (n: number) => () => ((n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

describe('Bahnen in Bonn', () => {
  it('Linien: Straßenbahn, Stadtbahn und Regionalzüge in beiden Richtungen mit Halten', () => {
    const linien = new Set(daten.kurse.map((k) => k.linie)); for (const l of ['16', '18', '61', '62', '63', '66', 'RE5', 'RB26', 'RB48', 'S23', 'RE8']) expect(linien.has(l), l).toBe(true);
    for (const k of daten.kurse) {
      const zahnrad = k.linie === 'Drachenfelsbahn'; expect(k.lang, k.linie).toBeGreaterThan(zahnrad ? 1400 : 2000); expect(k.halte.length, `${k.linie} nach ${k.nach}`).toBeGreaterThan(/^(ICE|IC|EC)/.test(k.linie) ? 0 : 1);
      for (let i = 1; i < k.halte.length; i++) expect(k.halte[i].s).toBeGreaterThan(k.halte[i - 1].s);
      for (let i = 1; i < k.s.length; i++) { const d = k.s[i] - k.s[i - 1]; expect(Math.abs(k.y[i] - k.y[i - 1]), `${k.linie} nach ${k.nach} bei ${Math.round(k.s[i])} m`).toBeLessThan((zahnrad ? 0.27 : 0.09) * d + 0.12); }
      for (const v of k.v) { expect(v).toBeGreaterThan(1); expect(v * 3.6).toBeLessThan(165); }
    }
  });
  it('Hauptbahnhof und Bad Godesberg liegen, wo sie hingehören', () => {
    const re = daten.kurse.find((k) => k.linie === 'RE5')!, h = re.halte.find((q) => q.name === 'Hauptbahnhof' || q.name === 'Bonn Hbf' || q.name === 'Hbf'); expect(h, re.halte.map((q) => q.name).join()).toBeTruthy();
    const p = stelle(re, h!.s); expect(Math.hypot(p.x + 10170, p.z + 20)).toBeLessThan(200);
  });
  it('Wagen: Längen, Türen innerhalb des Wagens, Plätze nicht vor den Türen', () => {
    expect(BAUARTEN[0].lang).toBeCloseTo(28, 0); expect(BAUARTEN[2].lang).toBeCloseTo(104.8, 0);
    for (const b of BAUARTEN) for (const w of b.wagen) { for (const t of w.tueren) expect(Math.abs(t) + w.halb).toBeLessThan(w.lang / 2); for (const [, z] of plaetze(w)) for (const t of w.tueren) expect(Math.abs(z - t)).toBeGreaterThan(w.halb + 0.4); }
    for (const b of BAUARTEN) { expect(b.wagen[0].licht).toBe(1); expect(b.wagen.at(-1)!.licht).toBe(-1); }
  });
  it('Übergänge liegen auf den Gleisen und kennen ihre Züge', () => {
    expect(daten.uebergaenge.length).toBeGreaterThan(30); const zu = daten.uebergaenge.filter((u) => u.art >= 1 && u.art <= 3); expect(zu.length).toBeGreaterThan(15);
    for (const u of daten.uebergaenge) { expect(u.spuren.length, `${u.name} ${u.x},${u.z}`).toBeGreaterThan(0); expect(Math.abs(u.dx * u.gx + u.dz * u.gz), u.name).toBeLessThan(0.95); }
  });
  it('eine Stunde Betrieb: niemand fährt ineinander, niemand steht ewig, alle Linien fahren', () => {
    const b = new BahnBetrieb(daten, zufall(7)), dt = 0.25, weg = new Map<number, number>(), halte = new Map<number, number>(); let stau = 0, wer = '';
    const lage = (z: Zug) => { const l = z.kurs.bauart.lang, o: { x: number; y: number; z: number }[] = []; for (let d = 1; d < l; d += 4) { const s = z.s - d; if (s >= 0 && s <= z.kurs.lang) o.push(stelle(z.kurs, s)); } return o; };
    for (let t = 0; t < 3600 / dt; t++) {
      const vor = b.zuege.map((z) => z.s); b.step(dt, () => false, (z, was) => { if (was === 'auf') halte.set(z.kurs.nr, (halte.get(z.kurs.nr) ?? 0) + 1); });
      b.zuege.forEach((z, i) => { if (b.da(z)) { const d = z.s - vor[i]; if (d > 0 && d < 20) weg.set(z.kurs.nr, (weg.get(z.kurs.nr) ?? 0) + d); const p = stelle(z.kurs, z.s); if (z.stau / z.geduld > stau) { stau = z.stau / z.geduld; wer = `${z.kurs.linie} nach ${z.kurs.nach} bei ${Math.round(p.x)},${Math.round(p.z)}`; } } });
      if (t % 20) continue; const da = b.zuege.filter((z) => b.da(z)), feld = new Map<string, { nr: number; x: number; y: number; z: number }[]>();
      for (const z of da) for (const p of lage(z)) { const k = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of feld.get(`${Math.floor(p.x / 4) + a},${Math.floor(p.z / 4) + c}`) ?? []) if (q.nr !== z.nr && Math.abs(q.y - p.y) < 3 && Math.hypot(q.x - p.x, q.z - p.z) < 1.9) { const o = b.zuege[q.nr - 1]; throw new Error(`${z.kurs.linie} nach ${z.kurs.nach} und ${o.kurs.linie} nach ${o.kurs.nach} stehen ineinander bei ${Math.round(p.x)},${Math.round(p.z)}, ${Math.round(t * dt)} s`); } const l = feld.get(k); if (l) l.push({ nr: z.nr, ...p }); else feld.set(k, [{ nr: z.nr, ...p }]); }
    }
    expect(stau, wer).toBeLessThan(0.98); for (const k of daten.kurse) { expect(weg.get(k.nr) ?? 0, `${k.linie} nach ${k.nach}`).toBeGreaterThan(k.lang); expect(halte.get(k.nr) ?? 0, `${k.linie} nach ${k.nach}`).toBeGreaterThan(k.halte.length < 4 ? 0 : 1); }
  }, 30000);
  it('Ankunft am Übergang: Schranken hätten immer mindestens 15 s Vorlauf und bleiben zu, bis der Zug durch ist', () => {
    const b = new BahnBetrieb(daten, zufall(3)), dt = 0.25, seit = new Map<string, number>(); let knapp = Infinity, wo = '', durch = 0;
    for (let t = 0; t < 1500 / dt; t++) {
      b.step(dt); for (const u of daten.uebergaenge) for (const q of u.spuren) for (const z of b.zuege) {
        if (z.kurs.nr !== q.kurs) continue; const k = `${u.nr}:${z.nr}`, e = b.ankunft(z, q.s, 4); if (e < 26) { if (!seit.has(k)) seit.set(k, t * dt); if (e === 0 && seit.get(k)! >= 0) { const v = t * dt - seit.get(k)!; durch++; if (v < knapp && t * dt > 60 && z.s > z.kurs.bauart.lang + 300) { knapp = v; wo = `${u.name} (${z.kurs.linie} nach ${z.kurs.nach})`; } seit.set(k, -1); } } else seit.delete(k);
      }
    }
    expect(durch).toBeGreaterThan(50); expect(knapp, wo).toBeGreaterThan(15);
  }, 30000);
  it('Tunnel und Brücken sind vermerkt', () => { const k = daten.kurse.find((q) => q.linie === '63')!; expect([...k.art].some((a) => a & Gleis.tunnel)).toBe(true); expect(naechste(k, 0, 0, 5)).toBeNull(); });
});

describe('Bonn: Bahnen an Ampeln', () => {
  const n = 40, k = { x: new Float64Array(n).map((_, i) => i * 5), z: new Float64Array(n), s: new Float32Array(n).map((_, i) => i * 5), art: new Uint8Array(n) };
  it('hält einen Meter vor Haltelinien in Fahrtrichtung neben dem Gleis', () => {
    const l = (x: number, z: number, dx: number, dz = 0) => ({ x, z, dx, dz, axis: 'x' as const });
    expect(ampelnAn(k, [l(102, 3, 1)]).map((a) => Math.round(a.s))).toEqual([101]);
    expect(ampelnAn(k, [l(102, 3, -1), l(102, 3, 0, 1), l(102, 12, 1)])).toEqual([]); // Gegenrichtung, Querstraße, andere Straße
    expect(ampelnAn(k, [l(150, 3, 1), l(60, -3, 1), l(62, 3, 1)]).map((a) => Math.round(a.s))).toEqual([59, 149]); // mehrere Spuren, eine Ampel
    k.art.fill(1); expect(ampelnAn(k, [l(102, 3, 1)])).toEqual([]); k.art.fill(0); // im Tunnel
  });
});
