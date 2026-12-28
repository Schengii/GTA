import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { facadeGeometry } from '../world/facadeScene';
import { buildTile } from './build';
import { BORD, RINNE, UNTEN } from './buildGround';
import { NAMEN, Sammler, TEIL } from './fassaden';
import { beeteFrei, FREIZEIT, freizeitBauen, orteAnwenden, type FreizeitTeil, leer, type OrteKachel, ort, person, POSEN, readOrte, writeOrte, zapfplaetze } from './freizeit';
import { GRABTEILE } from './friedhof';
import { PARKHAUS } from './parkbauten';
import { Ground, Side, Style, beckenZu, readTile } from './format';
import { setBonnBase } from './region';
import { KAHL } from './gebiet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let orte: Map<string, OrteKachel>; beforeAll(() => { setBonnBase(load('basis')); orte = readOrte(load('orte')); });
const inRing = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
/** Alle Kacheln mit Freibecken, siehe `scripts/bonn/baeder.mjs`. */
const BAEDER = [[-58, 10], [-58, 11], [-57, 10], [-57, 11], [-27, -3], [-26, -3], [-20, 23], [-19, 23], [-42, -11], [-41, -11], [-42, -10], [-41, -10], [-45, 7], [-44, 7], [-35, 15], [-34, 15]] as const;

describe('Bonn: Freizeitanlagen', () => {
  it('jedes Modell liegt vor, passt zu seinem Hindernis und steht irgendwo in Bonn', () => {
    const da = new Set([...orte.values()].flatMap((k) => k.orte.map((o) => FREIZEIT[o.n].name as string)));
    for (const f of FREIZEIT) {
      const g = facadeGeometry(f.name); g.computeBoundingBox(); const b = g.boundingBox!; if ('dazu' in f) for (const d of f.dazu) { const q = facadeGeometry(d.aus[0]); q.computeBoundingBox(); b.expandByPoint(q.boundingBox!.max).expandByPoint(new Vector3(0, 0, d.z * 1.4)); } expect(b.max.x - b.min.x + b.max.z - b.min.z, f.name).toBeGreaterThan(0.05);
      for (const [x0, x1, z0, z1, h] of 'hart' in f ? (f.hart as readonly (readonly number[])[]) : []) { expect(x0 >= b.min.x - 0.3 && x1 <= b.max.x + 0.3 && z0 >= b.min.z - 0.3 && z1 <= b.max.z + 0.3, f.name).toBe(true); expect(h, f.name).toBeLessThanOrEqual(b.max.y + 0.3); }
    }
    expect(FREIZEIT.map((f) => f.name as string).filter((n) => !da.has(n))).toEqual([]);
  });
  it('Orte überstehen Schreiben und Lesen; eine Liste in anderer Reihenfolge fällt auf', () => {
    const k = leer(); k.orte.push(ort('Rutsche', 12.34, 200.5, 1, { farbe: 0x112233 }), ort('Sandkasten-Bonn', 1, 2, 0, { l: 3.5, b: 3, y: -1.25 })); k.leute.push(person('swim', 5, 6, 2, 3, 4.5)); k.laeden.push([1, 2, 3]); k.frei.push([4, 5, 6]);
    const b = writeOrte(new Map([['-3_4', k]])); expect(readOrte(b).get('-3_4')).toEqual(k); b[0] ^= 1; expect(() => readOrte(b)).toThrow(/orte\.mjs/);
  });
  it('gebaute Kacheln zeigen genau die Modelle aus orte.bin', () => {
    const [cx, cz] = BAEDER[9], o = orte.get(`${cx}_${cz}`)!, { teile } = buildTile(load(`${cx}_${cz}`), cx, cz, o).fassaden, n = (m: FreizeitTeil) => { let s = 0; for (let i = 0; i < teile.length; i += TEIL) if (NAMEN[teile[i]] === m) s++; return s; };
    for (const m of ['Startblock', 'Schwimmleine', 'Beckenleiter'] as const) { const soll = o.orte.filter((q) => FREIZEIT[q.n].name === m).length; expect(soll, m).toBeGreaterThan(0); expect(n(m), m).toBe(soll); }
  });
  it('an jeder Zapfsäule kann von zwei Seiten getankt werden, quer zur Insel', () => {
    let n = 0; for (const [key, k] of orte) { const [cx, cz] = key.split('_').map(Number), inseln = k.orte.filter((o) => FREIZEIT[o.n].name === 'Zapfinsel').map((o) => [cx * 248 + o.x / 100, cz * 248 + o.z / 100]), l = zapfplaetze(k, cx * 248, cz * 248); n += l.length; for (const p of l) { expect(Math.hypot(p.x - p.col!.x, p.z - p.col!.z)).toBeCloseTo(2.4); expect(Math.min(...inseln.map(([a, b]) => Math.hypot(a - p.x, b - p.z)))).toBeGreaterThan(2.3); } }
    expect(n).toBeGreaterThan(150);
    const key = [...orte].find(([, k]) => zapfplaetze(k, 0, 0).length)![0], [cx, cz] = key.split('_').map(Number); expect(buildTile(load(key), cx, cz, orte.get(key)).things.pumps!.length).toBeGreaterThan(0);
  });
  it('Zapfinseln stehen nie ineinander', () => {
    const l = [...orte].flatMap(([key, k]) => { const [cx, cz] = key.split('_').map(Number); return k.orte.filter((o) => FREIZEIT[o.n].name === 'Zapfinsel').map((o) => [cx * 248 + o.x / 100, cz * 248 + o.z / 100]); }); expect(l.length).toBeGreaterThan(40);
    l.forEach(([x, z], i) => l.slice(i + 1).forEach(([a, b]) => expect(Math.hypot(a - x, b - z), `${x} ${z}`).toBeGreaterThan(4)));
  });
});

describe('Bonn: Friedhöfe', () => {
  const an = (x: number, z: number, r: number) => [...orte].flatMap(([key, k]) => { const [cx, cz] = key.split('_').map(Number); return k.orte.map((o) => ({ n: FREIZEIT[o.n].name as string, x: cx * 248 + o.x / 100, z: cz * 248 + o.z / 100 })).filter((o) => Math.hypot(o.x - x, o.z - z) < r); });
  it('Teile der Reihen liegen vor und passen in den Platz einer Reihe', () => {
    for (const n of Object.keys(GRABTEILE)) { const g = facadeGeometry(n); g.computeBoundingBox(); const b = g.boundingBox!; expect(b.min.x, n).toBeGreaterThan(-2.8); expect(b.max.x, n).toBeLessThan(2.8); expect(b.max.z, n).toBeLessThan(2.3); expect(b.min.y, n).toBeLessThan(0); }
  });
  it('jeder große Friedhof hat Gräber; jüdische Friedhöfe haben nur schlichte Steine', () => {
    for (const [x, z] of [[-12249, -2483], [-11350, 1436], [-8535, 3070], [-6796, 3927], [-10705, -487], [-6792, 5243]]) expect(an(x, z, 120).filter((o) => /^(Grab|Alt)/.test(o.n)).length, `${x} ${z}`).toBeGreaterThan(80);
    const j = an(-10181, -1767, 35).map((o) => o.n); expect(j.length).toBeGreaterThan(40); expect(j.filter((n) => !n.startsWith('Steinreihe'))).toEqual([]);
  });
  it('eine Doppelreihe stellt Rückgrat, zwei Steinreihen und zwei Beete auf, jede auf ihrer Bodenhöhe', () => {
    const k = leer(), aus = new Sammler(); k.orte.push(ort('Grabhecke', 50, 60, Math.PI / 2)); const { solids } = freizeitBauen(k, aus, (x) => x * 0.1, 0, 0), { teile } = aus.done(), l = Array.from({ length: teile.length / TEIL }, (_, i) => ({ n: NAMEN[teile[i * TEIL]] as string, x: teile[i * TEIL + 1], y: teile[i * TEIL + 2] }));
    expect(l.length).toBe(5); expect(solids.length).toBe(1); expect(l.filter((t) => t.n.startsWith('Grabsteine')).map((t) => +t.x.toFixed(2)).sort()).toEqual([49.58, 50.42]); for (const t of l) expect(t.y).toBeCloseTo(t.x * 0.1, 3);
  });
  it('auf den Beeten wächst kein Gras, daneben schon; Wege bleiben Wege', () => {
    const k = leer(), n = 496, r = new Uint8Array(n * n).fill(138), an = (x: number, z: number) => r[Math.floor(z * 2) * n + Math.floor(x * 2)]; r[Math.floor(61.5 * 2) * n + 100] = 10; k.orte.push(ort('Grabkante', 50, 60, 0)); beeteFrei(k, r, n);
    expect(an(51, 61.5)).toBe(KAHL); expect(an(48, 62)).toBe(KAHL); expect(an(51, 58)).toBe(138); expect(an(54, 61.5)).toBe(138); expect(an(50, 61.5)).toBe(10);
  });
});

describe('Bonn: Parkhäuser und Tiefgaragen', () => {
  it('eine Wand wird lückenlos in Felder geteilt', () => {
    const k = leer(), aus = new Sammler(); k.orte.push(ort('Parkfeld-1', 100, 100, 0, { l: 21, b: 11.6, y: 5 })); freizeitBauen(k, aus, () => 0, 0, 0); const { teile } = aus.done(), n = teile.length / TEIL; expect(n).toBe(4 * 4);
    const xs = [...new Set(Array.from({ length: n }, (_, i) => +teile[i * TEIL + 1].toFixed(2)))].sort((a, b) => a - b); expect(xs[0] - 21 / 8).toBeCloseTo(89.5, 1); expect(teile[4] * 5 * 4).toBeCloseTo(21, 3); expect(teile[5] * 2.8 * 4).toBeCloseTo(11.6, 3);
  });
  it('Parkhäuser haben keine Fenster, Türen und Läden mehr, aber Decks und eine Einfahrt', () => {
    let decks = 0, haeuser = 0; for (const [key, o] of orte) { const m = o.laeden.filter((l) => l[2] === PARKHAUS); if (!m.length) continue; const t = readTile(load(key)); orteAnwenden(t, o); decks += o.orte.filter((q) => 'raster' in FREIZEIT[q.n]).length;
      for (const [x, z] of m) { const h = t.houses.find((q) => q.facades.some((f) => f.x === x && f.z === z))!; expect(h, key).toBeDefined(); haeuser++; expect(h.style).toBe(Style.schuppen); expect(h.facades.every((f) => f.side === Side.blind && !f.shops.length)).toBe(true); } }
    expect(haeuser).toBeGreaterThan(20); expect(decks).toBeGreaterThan(200); expect([...orte.values()].flatMap((k) => k.orte).filter((q) => FREIZEIT[q.n].name === 'Parkhauseinfahrt').length).toBeGreaterThan(15);
  });
});

describe('Bonn: Freibecken', () => {
  it('Wasser steht in einem gefliesten Einschnitt, Schwimmende sind im Wasser, Liegen daneben', () => {
    let becken = 0, schwimmer = 0, liegen = 0;
    for (const [cx, cz] of BAEDER) {
      const t = readTile(load(`${cx}_${cz}`)), o = orte.get(`${cx}_${cz}`), nass = t.water.filter((w) => beckenZu(t.cuts, w)), im = (x: number, z: number) => nass.some((w) => inRing(w.rings[0], x, z)); becken += nass.length;
      for (const w of nass) { const c = beckenZu(t.cuts, w)!; expect(c.areas.every((a) => a.kind === Ground.becken)).toBe(true); const tief = w.y - c.line[1]; expect(tief).toBeGreaterThan(30); expect(tief).toBeLessThan(400); }
      for (const p of o?.leute ?? []) if (POSEN[p.pose] === 'swim') { schwimmer++; expect(im(p.x, p.z), `${cx}_${cz} ${p.x} ${p.z}`).toBe(true); }
      for (const q of o?.orte ?? []) if (FREIZEIT[q.n].name === 'Badeliege') { liegen++; expect(im(q.x, q.z)).toBe(false); }
      for (const d of t.things) expect(im(d.x, d.z), `Ding ${d.kind} in ${cx}_${cz}`).toBe(false);
    }
    expect(becken).toBeGreaterThanOrEqual(22); expect(schwimmer).toBeGreaterThan(60); expect(liegen).toBeGreaterThan(80);
  });
});

describe('Bonn: Bodenarten', () => {
  it('keine Bodenart benutzt eine Nummer von Bordstein, Rinne oder Untergrund', () => {
    const l = Object.values(Ground) as number[]; expect(new Set(l).size).toBe(l.length); for (const k of [BORD, RINNE, UNTEN]) expect(l).not.toContain(k);
  });
});
