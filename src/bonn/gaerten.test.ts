import { beforeAll, describe, expect, it } from 'vitest';
import { buildTile } from './build';
import { durchgaenge, zaunkoerper } from './gartenbau';
import { GARTENDINGE, dingLesen, dingZahl } from './gartendinge';
import { type BonnTile, GARTENLINIE, Ground, LineKind, ThingKind, readTile } from './format';
import { setBonnBase } from './region';
import { solidHit } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
/** Duisdorf: Einfamilienhäuser mit langen Gärten. */
const ORT = [-56, 7] as const; let t: BonnTile; beforeAll(() => { setBonnBase(load('basis')); t = readTile(load(ORT.join('_'))); });
const FAHRBAHN = new Set<number>([Ground.asphalt, Ground.radrot]);
const imVieleck = (rings: readonly (readonly number[])[], x: number, z: number) => { let c = false; for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if ((r[i + 1] > z) !== (r[k + 1] > z) && x < r[i] + ((r[k] - r[i]) * (z - r[i + 1])) / (r[k + 1] - r[i + 1])) c = !c; return c; };

describe('Bonn: Gärten', () => {
  it('Nummer eines Gartendings behält Name und Maße', () => {
    for (const g of GARTENDINGE) { const q = dingLesen(dingZahl(g.name)); expect([q.g.name, q.sx, q.sz]).toEqual([g.name, 1, 1]); }
    const b = dingLesen(dingZahl('Schwimmbecken', 6, 3)); expect([b.g.name, b.sx, b.sz]).toEqual(['Schwimmbecken', 0.75, 0.75]); expect(dingLesen(dingZahl('Gartentor', 4.4)).sx).toBeCloseTo(4.5 / 3.5); expect(() => dingZahl('Raumschiff')).toThrow();
    expect(new Set(GARTENDINGE.map((g) => g.name)).size).toBe(GARTENDINGE.length); expect(GARTENDINGE.length).toBeLessThan(64); // sechs Bit für die Stelle in der Liste
  });
  it('ein Wohnviertel hat Hecken, mehrere Zaunarten und eingerichtete Gärten', () => {
    const linien = t.lines.filter((l) => l.name === GARTENLINIE); expect(linien.filter((l) => l.kind === LineKind.hecke).length).toBeGreaterThan(40); expect(new Set(linien.filter((l) => l.kind === LineKind.zaun).map((l) => l.b)).size).toBeGreaterThan(4);
    for (const l of linien) { expect(l.a).toBeGreaterThanOrEqual(40); expect(l.a).toBeLessThanOrEqual(270); }
    expect(new Set(t.things.filter((o) => o.kind === ThingKind.garten).map((o) => dingLesen(o.n).g.name)).size).toBeGreaterThan(10);
  });
  it('Einfriedungen und Gartendinge stehen nicht auf der Fahrbahn', () => {
    const bahn = t.areas.filter((a) => FAHRBAHN.has(a.kind)), auf = (x: number, z: number) => bahn.some((a) => imVieleck(a.rings, x, z)); expect(bahn.length).toBeGreaterThan(0); let n = 0, falsch = 0;
    for (const l of t.lines) if (l.name === GARTENLINIE) for (let i = 2; i < l.pts.length; i += 2) { n++; if (auf((l.pts[i] + l.pts[i - 2]) / 2, (l.pts[i + 1] + l.pts[i - 1]) / 2)) falsch++; }
    expect(n).toBeGreaterThan(200); expect(falsch / n).toBeLessThan(0.01); expect(t.things.filter((o) => o.kind === ThingKind.garten && auf(o.x, o.z))).toEqual([]);
  });
  it('ein Weg zur Haustür öffnet nur die Einfriedung, die er quert', () => {
    const zaun = { kind: LineKind.zaun, a: 120, b: 3, name: GARTENLINIE, pts: [0, 0, 1000, 0] }, alt = { ...zaun, name: '' }, fern = { ...zaun, pts: [0, 900, 1000, 900] }, o = { lines: [zaun, alt, fern] }; durchgaenge(o, [[500, 20]]);
    expect(o.lines.filter((l) => l.name === '').map((l) => l.pts)).toEqual([alt.pts]); expect(o.lines).toContainEqual(fern); const teile = o.lines.filter((l) => l.name && l.pts[1] === 0); expect(teile).toHaveLength(2); const [a, b] = [Math.max(...teile[0].pts.filter((_, i) => !(i % 2))), Math.min(...teile[1].pts.filter((_, i) => !(i % 2)))];
    expect(b - a).toBeGreaterThan(110); expect(b - a).toBeLessThan(150);
  });
  it('Zäune und Hecken halten auf, am Hang in jedem Stück auf Geländehöhe', () => {
    const k = zaunkoerper({ lines: [{ kind: LineKind.hecke, a: 180, b: 80, name: GARTENLINIE, pts: [0, 0, 2000, 0] }, { kind: LineKind.zaun, a: 120, b: 2, name: '', pts: [0, 500, 900, 500] }] }, (x) => x * 0.1);
    expect(k).toHaveLength(4); expect(k[0]).toMatchObject({ base: 0, top: 205 }); expect(k[3].base).toBe(150); expect(Math.max(...k[0].ring.filter((_, i) => i % 2))).toBeCloseTo(40);
    const { solids } = buildTile(load(ORT.join('_')), ...ORT), hoehen = Array.from({ length: 200 }, (_, i) => 20 + i / 2), l = t.lines.find((q) => q.name === GARTENLINIE && q.kind === LineKind.hecke && Math.hypot(q.pts[2] - q.pts[0], q.pts[3] - q.pts[1]) > 600)!, x = ORT[0] * 248 + (l.pts[0] + l.pts[2]) / 200, z = ORT[1] * 248 + (l.pts[1] + l.pts[3]) / 200;
    expect(hoehen.some((y) => solidHit(solids, x, y, z, 0.2))).toBe(true);
  });
});
