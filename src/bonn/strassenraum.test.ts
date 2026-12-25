import { describe, expect, it } from 'vitest';
import { kenntTafel } from '../render/tafelArt';
import { BODEN, bodenNummer } from './bodenzeichen';
import { type BonnTile, LOW, LineKind, ThingKind as T, ZONE, readTile } from './format';
import { layAngles } from './buildGround';
import { LEUCHTEN, leuchte } from './leuchten';
import { tafelMass, tafeln } from './zeichen';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const lade = (n: string) => readTile(new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))));

describe('Bonn: Straßenleuchten', () => {
  const bytes = Uint8Array.from(fs.readFileSync('src/bonn/strasse.bin')), kopf = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + new DataView(bytes.buffer).getUint32(0, true)))) as Record<string, unknown>;
  it('jede Bauform hat ihre drei Modelle: nah, fern und das leuchtende Glas', () => {
    for (const l of LEUCHTEN) for (const e of ['', '-fern', '-licht']) expect(Object.keys(kopf), l.name + e).toContain(l.name + e);
  });
  it('Lichtpunkte liegen unter der Mastspitze, die Nummern sind eindeutig', () => {
    LEUCHTEN.forEach((l, i) => { expect(leuchte(l.name)).toBe(i); for (const [x, y] of l.licht) { expect(y).toBeGreaterThan(3); if (l.h) expect(y).toBeLessThan(l.h); expect(Math.abs(x)).toBeLessThan(2.5); } });
  });
});

describe('Bonn: Verkehrszeichen am Mast', () => {
  it('Tafeln stapeln sich ohne Überschneidung, die unterste hängt über Kopfhöhe', () => {
    const { tafeln: l, mast } = tafeln('zone:30|living|plus:Rad frei'); expect(l.map((t) => t.art)).toEqual(['zone', 'living', 'plus']);
    expect(l[2].y - l[2].h / 2).toBeCloseTo(2.15); for (let i = 1; i < l.length; i++) expect(l[i - 1].y - l[i - 1].h / 2).toBeGreaterThan(l[i].y + l[i].h / 2); expect(mast).toBeGreaterThan(l[0].y + l[0].h / 2);
  });
  it('die Leitbake einer Verkehrsinsel steht unten, das Pfeilschild darüber', () => {
    const { tafeln: l } = tafeln('keepright|bake:r'); expect(l[1].y - l[1].h / 2).toBeCloseTo(0.25); expect(l[0].y).toBeGreaterThan(l[1].y + tafelMass('bake')[1] / 2); expect(l[1].text).toBe('bake:r');
  });
});

describe('Bonn: Fahrbahnzeichen', () => {
  it('passen in ihren Fahrstreifen und haben eindeutige Namen', () => {
    expect(new Set(BODEN.map((b) => b[0])).size).toBe(BODEN.length); expect(bodenNummer('rad')).toBeGreaterThan(0);
    for (const [name, f] of BODEN) { expect(f.striche.length + f.flaechen.length, name).toBeGreaterThan(0); for (const p of [...f.striche.map((q) => q.p), ...f.flaechen]) p.forEach((v, i) => expect(Math.abs(v), name).toBeLessThan(i % 2 ? 6.1 : 1.35)); }
  });
});

describe('Bonn: Pflaster der Fußgängerzonen', () => {
  it('liegt auf Höhe des Gehwegs', () => { for (const k of ZONE) expect(LOW.has(k)).toBe(false); });
  it('richtet sich auch nach Gassen ohne Fahrbahn, mit Richtung statt nur im rechten Winkel', () => {
    const t = { lines: [{ kind: LineKind.gasse, a: 0, b: 0, pts: [12400, 0, 12400, 24800] }] } as unknown as BonnTile, a = layAngles(t); expect(a[32 * 64 + 32]).toBe(30);
    t.lines[0].pts = [0, 12400, 24800, 12400]; expect(layAngles(t)[32 * 64 + 32]).toBe(0);
  });
});

describe('Bonn: Straßenraum in den Kacheln', () => {
  it('jedes Schild hat ein Bild, jede Leuchte eine Bauform, jedes Fahrbahnzeichen eine Form', () => {
    let schilder = 0, leuchten = 0, boden = 0; const formen = new Set<number>();
    for (const n of ['-41_-2', '-42_-3', '-40_3', '-35_-4', '-27_21', '-56_7']) for (const o of lade(n).things) {
      if (o.kind === T.zeichen) { schilder++; for (const t of tafeln(o.text!).tafeln) expect(kenntTafel(t.art), t.text).toBe(true); }
      if (o.kind === T.laterne) { leuchten++; formen.add(o.n); expect(LEUCHTEN[o.n], `Laterne ${o.n} in ${n}`).toBeDefined(); }
      if (o.kind === T.bodenzeichen) { boden++; expect(BODEN[o.n]).toBeDefined(); }
    }
    expect(schilder).toBeGreaterThan(60); expect(leuchten).toBeGreaterThan(150); expect(boden).toBeGreaterThan(10); expect(formen.size).toBeGreaterThan(4);
  });
});
