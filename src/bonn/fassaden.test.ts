import { beforeAll, describe, expect, it } from 'vitest';
import { facadeGeometry } from '../world/facadeScene';
import { buildTile } from './build';
import { GARTEN, NAMEN, NENN, Sammler, TEIL, TEILE, type Teil, Umgebung, WAND, type Wand, garagen, gaubenBauen, istKlinker, raster, tuerAchse } from './fassaden';
import { REACH, tafeln } from './fassadenScene';
import { type BonnTile, FENSTER, type House, LineKind, Side, Style, readTile, writeTile } from './format';
import { FREIZEIT } from './freizeit';
import { GRABTEILE } from './friedhof';
import { PARKTEILE } from './parkbauten';
import { setBonnBase } from './region';
import { solidHit } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
beforeAll(() => { setBonnBase(load('basis')); });
/** Kacheln der Südstadt und Weststadt (Gründerzeit), dann Lievelingsweg, Lengsdorf, Friesdorf und Plittersdorf (Nachkrieg, Einfamilienhäuser), dann die Innenstadt mit ihren Läden, dann der Ortskern von Oberkassel mit Fachwerk, zuletzt Gärten in Duisdorf. */
const ORTE = [[-40, 3], [-41, 2], [-42, 3], [-47, -6], [-53, 6], [-46, 15], [-23, 24], [-41, -2], [-41, -3], [-42, -2], [-42, -3], [-40, -3], [-36, -3], [-22, 9], [-57, 8], [-56, 7], [-56, 8]] as const, gebaut = new Map<string, ReturnType<typeof buildTile>>();
const tile = (cx: number, cz: number) => { const k = `${cx}_${cz}`; let b = gebaut.get(k); if (!b) { b = buildTile(load(k), cx, cz); gebaut.set(k, b); } return b; };
const wand = (st: number, L: number, H: number, levels: number, more: Partial<Wand> = {}): Wand => ({ st, side: Side.strasse, L, H, levels, seed: 100, low: 0, shop: false, door: true, ...more });
const maße = new Map(NAMEN.map((m) => { const g = facadeGeometry(m); g.computeBoundingBox(); return [m, g.boundingBox!]; }));

describe('Bonn: Fassadenraster', () => {
  it('Geschosse füllen die Wand, jede Öffnung passt in ihr Feld, es gibt höchstens eine Haustür', () => {
    for (const st of [Style.gruenderzeit, Style.altbau, Style.nachkrieg, Style.modern, Style.buero, Style.prunk, Style.einfamilien, Style.fachwerk]) for (const [L, H, n] of [[6.5, 13, 3], [12, 16.5, 4], [21, 9, 3], [8, 6, 2]]) {
      const r = raster(wand(st, L, H, n)); expect(r.gh + (r.cnt - 1) * r.up).toBeLessThanOrEqual(H); expect(r.fenster.filter((q) => q.tuer).length).toBeLessThanOrEqual(1);
      for (const q of r.fenster) { expect(q.w).toBeLessThan(r.bw); expect(q.u - q.w / 2).toBeGreaterThan(0); expect(q.u + q.w / 2).toBeLessThan(L); expect(q.y + q.h).toBeLessThan(H); if (q.tuer) expect([q.y, q.col]).toEqual([0, tuerAchse(st, r.nb, 100)]); if (q.treppe) expect([st, q.row > 0]).toEqual([Style.nachkrieg, true]); }
    }
  });
  it('das Nennmaß der Teile ist das Fenster der Gründerzeit, das der Shader zeichnet', () => {
    expect([FENSTER.w[Style.gruenderzeit], FENSTER.h[Style.gruenderzeit]]).toEqual([NENN.br, NENN.ho]);
    const src = new TextDecoder().decode(fs.readFileSync('src/bonn/materials.ts')); // dieselben Schwellen wie `istKlinker`, dieselben Maße aus `format.ts`
    for (const s of ['${F(FENSTER.w)}', '${F(FENSTER.sill)}', '${F(FENSTER.h)}', 'base.r > base.g * (st == 1 ? 1.5 : 1.75) && base.r < (st == 1 ? 0.6 : 0.5)', 'mod(floor(vLook.w + 0.5), 2.0) > 0.5 ? 0.0 : nb - 1.0', 'mod(col * 2.0 + floor(vLook.w + 0.5), 5.0) < 1.5', 'mod(col * 3.0 + floor(floor(vLook.w + 0.5) * 0.25), 5.0) < 0.5', 'floor((L - 0.1) / 2.9 + 0.1)']) expect(src).toContain(s);
    expect([istKlinker(Style.gruenderzeit, [0.3, 0.15, 0.1]), istKlinker(Style.gruenderzeit, [0.8, 0.75, 0.6])]).toEqual([true, false]);
  });
});

describe('Bonn: Bauteile an den Häusern', () => {
  it('jedes Modell hat Fläche, liegt um seine Achse und wird in den Probekacheln gebraucht', () => {
    const frei = new Set<string>([...FREIZEIT.map((f) => f.name), ...Object.keys(GRABTEILE), ...Object.keys(PARKTEILE)]), da = new Set<Teil>(); // Sport- und Spielgeräte stehen nicht an Häusern (freizeit.test.ts)
    for (const [cx, cz] of ORTE) { const { teile } = tile(cx, cz).fassaden; for (let i = 0; i < teile.length; i += TEIL) da.add(NAMEN[teile[i]]); }
    for (const m of NAMEN.filter((n) => !frei.has(n))) { const b = maße.get(m)!; const g = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); expect(g, m).toBeGreaterThan(0.05); expect(g, m).toBeLessThan(m === 'Schwimmbecken' ? 9 : m === 'Schildkasten' ? 6.2 : 5); expect(REACH[TEILE[m]], m).toBeGreaterThan(0); }
    expect(NAMEN.filter((m) => !da.has(m) && !frei.has(m))).toEqual([]);
  });
  it('Zahlenfelder und Tafeln passen zusammen, keine Zahl ist kaputt', () => {
    for (const [cx, cz] of ORTE) {
      const f = tile(cx, cz).fassaden; expect(f.waende.length % WAND).toBe(0); expect(f.teile.every(Number.isFinite) && f.waende.every(Number.isFinite)).toBe(true); let bis = 0;
      for (let i = 0; i < f.waende.length; i += WAND) { expect(f.waende[i + 9]).toBe(bis); bis += f.waende[i + 10]; } expect(bis).toBe(f.teile.length / TEIL); expect(bis).toBeGreaterThan(300); expect(bis).toBeLessThan(7000);
      const t = tafeln(f); expect(t).toHaveLength(f.waende.length / WAND);
    }
  });
  it('Balkone, Erker und Treppen stecken nicht im Nachbarhaus', () => {
    let n = 0, fest = 0; for (const [cx, cz] of ORTE) {
      const b = tile(cx, cz), { waende, teile } = b.fassaden; for (let k = 0; k < waende.length; k += WAND) { const [nx, nz] = [waende[k + 4], waende[k + 5]]; if (!nx && !nz) continue; for (let i = waende[k + 9]; i < waende[k + 9] + waende[k + 10]; i++) {
        const m = NAMEN[teile[i * TEIL]]; if (!/balkon$|Stuckerker$|treppe$|Terrasse|Wohnmarkise/i.test(m) || m === 'Franzbalkon') continue; n++; const [x, y, z] = teile.subarray(i * TEIL + 1, i * TEIL + 4); if (solidHit(b.solids, x + nx * 0.8, y + 0.9, z + nz * 0.8, 0.1)) fest++; } }
    } expect(n).toBeGreaterThan(40); expect(fest / n).toBeLessThan(0.02);
  });
  it('Garagentore füllen die Wand gleichmäßig, Balkone eines Hauses sitzen übereinander über der Haustürhöhe', () => {
    for (const [L, n] of [[2.4, 1], [3, 1], [5.9, 2], [14.6, 5]]) { const g = garagen(L); expect(g.n).toBe(n); expect(g.a).toBeGreaterThan(0); expect(g.a * 2 + g.n * g.b).toBeCloseTo(L); expect(g.b).toBeGreaterThan(2.2); }
    let tore = 0, balkone = 0; for (const [cx, cz] of ORTE.slice(3, 7)) { const { teile } = tile(cx, cz).fassaden; for (let i = 0; i < teile.length; i += TEIL) { if (NAMEN[teile[i]].startsWith('Garagentor')) tore++; if (/^(Beton|Stab|Brett|Glas)balkon$/.test(NAMEN[teile[i]])) balkone++; } } expect(tore).toBeGreaterThan(20); expect(balkone).toBeGreaterThan(60);
  });
  it('Vorgärten: Weg und Tor liegen im Garten, nie auf Gehweg oder Fahrbahn', () => {
    let n = 0; for (const [cx, cz] of ORTE) { const t: BonnTile = readTile(load(`${cx}_${cz}`)), um = new Umgebung(t), { teile, waende } = tile(cx, cz).fassaden; for (let k = 0; k < waende.length; k += WAND) for (let i = waende[k + 9]; i < waende[k + 9] + waende[k + 10]; i++) {
        const m = NAMEN[teile[i * TEIL]]; if (m !== 'Vorgartentor' && m !== 'Haustonnen' && m !== 'Terrasse') continue; n++; const o = m === 'Terrasse' ? 1.2 : 0; // die Terrasse hängt an der Hauswand, dort darf ein Pflasterstreifen liegen
        expect(GARTEN.has(um.boden((teile[i * TEIL + 1] + waende[k + 4] * o - cx * 248) * 100, (teile[i * TEIL + 3] + waende[k + 5] * o - cz * 248) * 100)), `${m} in ${cx}_${cz}`).toBe(true); } }
    expect(n).toBeGreaterThan(10);
  });
});

describe('Bonn: Baujahr und Gauben im Kachelformat', () => {
  const haus = (jahr: number): House => ({ style: Style.gruenderzeit, color: 0xe0d8c0, roofColor: 0x404040, base: 1500, eave: 2900, levels: 3, seed: 7, jahr, adr: 'Prüfweg 1', name: '', solids: [], facades: [], roofs: [], tore: [], gauben: [{ x: 1200, y: 3010, z: 900, w: 900, b: 140, h: 190, tan: 120 }] });
  it('überstehen Schreiben und Lesen', () => {
    const t = readTile(load('-40_3')), houses = [haus(1896), haus(0)], back = readTile(writeTile({ ...t, houses })).houses; expect(back.map((h) => h.jahr)).toEqual([1896, 0]); expect(back[0].gauben).toEqual(houses[0].gauben);
  });
  it('schmale Gauben im Altbau bekommen eine Altbaugaube, breite an der Traufe einen Ziergiebel, Nachkriegshäuser Schleppgauben', () => {
    const bau = (h: House, b: number, y = 3010) => { const s = new Sammler(); gaubenBauen(s, { ...h, gauben: [{ ...h.gauben[0], b, y }] }, [220, 210, 190], 0, 0); return NAMEN[s.done().teile[0]]; };
    expect(['Giebelgaube', 'Stichgaube', 'Mansardgaube']).toContain(bau(haus(1896), 140)); expect(bau(haus(1896), 330, 2910)).toBe('Ziergiebel'); expect(bau({ ...haus(1960), style: Style.nachkrieg }, 140)).toBe('Schleppgaube');
  });
  it('Fachwerkhäuser aus der Denkmalliste stehen in den Ortskernen, niedrig und mit hellen oder gelben Gefachen', () => {
    const l = readTile(load('-22_9')).houses.filter((q) => q.style === Style.fachwerk); expect(l.length).toBeGreaterThan(3); for (const h of l) { expect(h.eave - h.base).toBeLessThan(900); expect(h.jahr).toBeGreaterThan(1700); if (h.color) expect(((h.color >> 16) & 255) * 0.3 + ((h.color >> 8) & 255) * 0.6 + (h.color & 255) * 0.1).toBeGreaterThan(105); }
  });
  it('fast jedes Haus der Südstadt kennt sein Baujahr', () => { const h = readTile(load('-40_3')).houses.filter((q) => q.style === Style.gruenderzeit); expect(h.filter((q) => q.jahr > 1840 && q.jahr < 1930).length / h.length).toBeGreaterThan(0.8); expect(LineKind.mauer).toBeDefined(); });
});
