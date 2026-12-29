import { describe, expect, it } from 'vitest';
import { facadeGeometry } from '../world/facadeScene';
import { teilflaechen } from './buildHouses';
import { NAMEN, TEIL, type Teil, Umgebung } from './fassaden';
import { buildTile } from './build';
import { type BonnTile, SHOPS, Side, readTile } from './format';
import { AUSLAGE, BRUESTUNG, KENNFARBE, LADEN, OBERLICHT, RAHMEN, eingangSeite, feldHinten, feldVorn, gestalt, laeden, ladenzeile, scheiben } from './laden';
import { NENN_LADEN, zonenLaeden } from './ladenfront';
import { setBonnBase } from './region';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
/** Innenstadt: Markt, Münsterplatz und Remigiusstraße. */
const MITTE = [[-41, -2], [-41, -3]] as const;

describe('Bonn: Einteilung der Ladenfronten', () => {
  it('jeder Laden der Karte bekommt eine Einheit, die Einheiten füllen die Wand ohne Lücke', () => {
    for (const L of [3, 5.5, 9, 16, 31]) for (const n of [1, 2, 3]) for (const door of [true, false]) {
      const shops = Array.from({ length: n }, (_, i) => [((i + 0.5) * L * 100) / n, i] as const), { un, side, list } = laeden(L, shops, 37, door), [a, b] = ladenzeile(L, side); expect(list).toHaveLength(un); expect(list[0].a).toBeCloseTo(a); expect(list[un - 1].b).toBeCloseTo(b);
      for (let i = 1; i < un; i++) expect(list[i].a).toBeCloseTo(list[i - 1].b); expect(new Set(list.map((q) => q.art)).size).toBe(Math.min(n, un)); expect(side).toBe(eingangSeite(L, door, 37, un)); if (!door) expect(side).toBe(0);
      for (const q of list) { const m = scheiben(q, 4); expect(m.tuer).toBeLessThan(m.n); expect(m.w).toBeGreaterThan(0.7); expect(m.w).toBeLessThan(2.7); expect(m.hoch).toBeLessThan(m.band); expect(m.n * m.w + 2 * LADEN.pfeiler).toBeCloseTo(q.b - q.a); }
    }
    expect(laeden(12, [], 1, true).un).toBe(0);
  });
  it('Name, Farbe, Schild und Rahmen liegen in ihren Listen, jede Ladenart hat Auslage und Rückwand im Bild', () => {
    for (let art = 1; art <= SHOPS.length; art++) { for (let va = 0; va < 16; va++) { const g = gestalt(art, va); expect(g.kenn).toBeLessThan(KENNFARBE.length); expect(g.rahmen).toBeLessThan(RAHMEN.length); expect(g.schild).toBeLessThan(4); } expect(AUSLAGE[SHOPS[art - 1]]).toBeDefined(); expect([feldVorn(art) >= 8, feldVorn(art) < 20, feldHinten(art) < 8]).toEqual([true, true, true]); }
  });
  it('der Wand-Shader rechnet mit denselben Maßen', () => {
    const src = new TextDecoder().decode(fs.readFileSync('src/bonn/materials.ts')); for (const s of ['LADEN.', 'BRUESTUNG', 'OBERLICHT', 'KENNFARBE', 'RAHMEN']) expect(src).toContain(s); expect(OBERLICHT.bei).toBeGreaterThan(BRUESTUNG);
  });
  it('Bauteile haben ihr Nennmaß', () => {
    const breit = (m: Teil) => { const g = facadeGeometry(m); g.computeBoundingBox(); return g.boundingBox!.max.x - g.boundingBox!.min.x; };
    expect(breit('Ladenfenster-Metall')).toBeCloseTo(NENN_LADEN.scheibe[0], 1); expect(breit('Schildkasten')).toBeCloseTo(NENN_LADEN.schild, 1); expect(breit('Schildtafel')).toBeCloseTo(NENN_LADEN.tafel, 1); expect(Math.abs(breit('Ladenvordach') - NENN_LADEN.dach)).toBeLessThan(0.15);
  });
});

describe('Bonn: Läden in der Innenstadt', () => {
  it('ladenlose Häuser der Fußgängerzone und Rückwände von Arkaden bekommen einen Laden, Häuser mit Namen nie', () => {
    let n = 0, arkade = 0; for (const [x, z] of MITTE) { const t: BonnTile = readTile(load(`${x}_${z}`)), neu = zonenLaeden(t, new Umgebung(t)); n += neu.size; for (const [f, shops] of neu) { const h = t.houses.find((q) => q.facades.includes(f))!; expect(h.name).toBe(''); expect(f.shops).toHaveLength(0); expect(shops.every(([, k]) => k >= 0 && k < SHOPS.length)).toBe(true); if (f.side & Side.innen) arkade++; else expect(h.facades.every((q) => !q.shops.length)).toBe(true); } }
    expect(n).toBeGreaterThan(8); expect(arkade).toBeGreaterThan(3);
  });
  it('vor den Läden stehen Schaufenster, Türen und Zeichen, alles bleibt im Rahmen', () => {
    setBonnBase(load('basis')); const zahl = new Map<string, number>(); for (const [x, z] of MITTE) { const { teile } = buildTile(load(`${x}_${z}`), x, z).fassaden; expect(teile.every(Number.isFinite)).toBe(true); expect(teile.length / TEIL).toBeLessThan(7000); for (let i = 0; i < teile.length; i += TEIL) { const m = NAMEN[teile[i]].replace(/-.*/, ''); zahl.set(m, (zahl.get(m) ?? 0) + 1); } }
    expect(zahl.get('Ladenfenster')).toBeGreaterThan(400); expect(zahl.get('Ladentuer')).toBeGreaterThan(100); expect(zahl.get('Ausleger')).toBeGreaterThan(40); expect(zahl.get('Cafeschirm')).toBeGreaterThan(0);
  });
  it('Decken von Arkaden: Splitter vor dem Umriss machen aus der Fläche kein Loch', () => {
    const gross = [0, 0, 1000, 0, 1000, 500, 0, 500], loch = [200, 200, 200, 300, 300, 300, 300, 200], splitter = [0, 0, 10, 0, 20, 0], weit = [2000, 0, 3000, 0, 3000, 500, 2000, 500];
    expect(teilflaechen([splitter, gross])).toEqual([[gross]]); expect(teilflaechen([gross, loch, weit])).toEqual([[gross, loch], [weit]]);
  });
});

describe('Bonn: begehbare Läden', () => {
  it('fast jede Ladenfront der Innenstadt hat eine Tür, vor der man auf dem Boden steht', () => {
    for (const [cx, cz] of MITTE) {
      const b = buildTile(load(`${cx}_${cz}`), cx, cz), { teile } = b.fassaden, tuer = ['Ladennische', 'Ladentuer-Holz', 'Ladentuer-Metall'].map((m) => NAMEN.indexOf(m as Teil)); let n = 0; for (let i = 0; i < teile.length; i += TEIL) if (tuer.includes(teile[i])) n++;
      expect(b.tueren.length).toBeGreaterThan(20); expect(b.tueren.length).toBeLessThanOrEqual(n); expect(b.tueren.length / n).toBeGreaterThan(0.8);
      for (const t of b.tueren) { expect(Math.hypot(t.nx, t.nz)).toBeCloseTo(1, 1); expect(t.art).toBeGreaterThan(0); expect(t.art).toBeLessThanOrEqual(SHOPS.length); expect(t.y).toBeGreaterThan(0); }
      expect(new Set(b.tueren.map((t) => t.art)).size).toBeGreaterThan(5);
    }
  });
});
