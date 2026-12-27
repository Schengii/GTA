import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { type BonnBuilt, buildTile } from './build';
import { BAY, readTile, STOREY, Style, ThingKind } from './format';
import { FRIESDORF } from './friesdorf';
import { HAUSFORMEN, hausteile, inFriesdorf, raster } from './hausteile';
import { frame, inRing, LANDMARKS, landmarkOf, toWorld } from './landmarks';
import { setBonnBase } from './region';
import { bonnSpots, SIGHTS } from './sights';
import { solidPush } from './solids';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const kopf = (n: string) => { const b = Uint8Array.from(fs.readFileSync(`src/bonn/${n}.bin`)); return JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + new DataView(b.buffer).getUint32(0, true)))) as Record<string, unknown>; };
const built = new Map<string, BonnBuilt>(), tile = (x: number, z: number) => { const k = `${Math.floor(x / CHUNK_SIZE)}_${Math.floor(z / CHUNK_SIZE)}`; let b = built.get(k); if (!b) { b = buildTile(load(k), +k.split('_')[0], +k.split('_')[1]); built.set(k, b); } return b; };
/** Wohngebiete in Friesdorf. */
const KACHELN = [[-34, 15], [-33, 14], [-35, 14], [-32, 15]] as const;
const teileVon = (cx: number, cz: number) => { const t = readTile(load(`${cx}_${cz}`)); return { t, ox: cx * CHUNK_SIZE, oz: cz * CHUNK_SIZE, ...hausteile(t, cx * CHUNK_SIZE, cz * CHUNK_SIZE, CHUNK_SIZE, () => 15) }; };
beforeAll(() => { setBonnBase(load('basis')); });

describe('Friesdorf: Bauten', () => {
  it('jedes Modell steht in seiner Datei', () => {
    const f = kopf('friesdorf'), h = kopf('hausteile'); for (const l of FRIESDORF) expect(f[l.model], l.model).toBeDefined(); for (const [m] of Object.values(HAUSFORMEN)) expect(h[m], m).toBeDefined();
    for (const l of FRIESDORF) expect(LANDMARKS.filter((q) => q.model === l.model).length, l.model).toBe(1); // die Aufzüge der U-Bahn stehen mehrfach
  });
  it('jeder Punkt in `over` trifft ein Haus der Karte, das dann diesem Modell gehört', () => {
    for (const l of FRIESDORF) for (const [x, z] of l.over) {
      const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE); let n = 0; // Häuser an der Kachelgrenze stehen auch beim Nachbarn
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const ox = (cx + i) * CHUNK_SIZE, oz = (cz + k) * CHUNK_SIZE; for (const h of readTile(load(`${cx + i}_${cz + k}`)).houses) if (h.solids.some((s) => inRing(s.ring, (x - ox) * 100, (z - oz) * 100))) { n++; expect(landmarkOf(h.solids, ox, oz)?.model, l.model).toBe(l.model); } }
      expect(n, `${l.model} ${x} ${z}`).toBeGreaterThan(0);
    }
  });
  it('Mauern, Brunnen und Kreuze halten auf, der Torbogen am Turmhaus und der Platz sind frei', () => {
    const an = (model: string, x: number, z: number, h = 0.5) => { const l = FRIESDORF.find((q) => q.model === model)!, [wx, wz] = toWorld(frame(l), x, z); return solidPush(tile(wx, wz).solids, wx, wz, 0.4, l.y + h); };
    expect(an('Turmhaus', -15, -0.5)).not.toBeNull(); expect(an('Turmhaus', -7.5, -0.3)).toBeNull(); expect(an('Klufterbrunnen', 0, 0)).not.toBeNull(); expect(an('Klufterplatz', 3, 9)).toBeNull(); expect(an('Wegekreuz-Klufterplatz', 0, 0)).not.toBeNull(); expect(an('St-Servatius', 0, -2)).not.toBeNull();
  });
  it('Reiseziele in Friesdorf liegen frei', () => {
    const ziele = bonnSpots().filter((s) => inFriesdorf(s.x, s.z)); expect(ziele.length).toBeGreaterThanOrEqual(3); expect(SIGHTS.some((s) => s.name === 'Klufterhof')).toBe(true);
    for (const s of ziele) { const b = tile(s.x, s.z); expect(solidPush(b.solids, s.x, s.z, 0.45, b.h ? undefined : 0), s.name).toBeNull(); }
  });
});

describe('Friesdorf: Bausteine der Wohnhäuser', () => {
  it('Straße, Haus und Baum bleiben frei von Vorgärten und Gartendingen', () => {
    const boden = new Set(['buche', 'eibe', 'holz', 'metall', 'klinker', 'bruch', 'trampolin', 'spinne', 'schaukel', 'sand', 'hochbeet', 'grill']), n: Record<string, number> = {};
    for (const [cx, cz] of KACHELN) {
      const { t, ox, oz, teile } = teileVon(cx, cz), strasse = t.areas.filter((a) => a.kind === 9 || a.kind === 23);
      for (const q of teile) {
        n[q.form] = (n[q.form] ?? 0) + 1; expect(q.x >= ox && q.x < ox + CHUNK_SIZE && q.z >= oz && q.z < oz + CHUNK_SIZE).toBe(true); if (!boden.has(q.form)) continue; const x = (q.x - ox) * 100, z = (q.z - oz) * 100;
        for (const a of strasse) expect(a.rings.filter((r) => inRing(r, x, z)).length % 2, `${q.form} ${q.x} ${q.z}`).toBe(0);
        for (const h of t.houses) for (const s of h.solids) expect(inRing(s.ring, x, z), `${q.form} ${q.x} ${q.z}`).toBe(false);
        for (const o of t.things) if (o.kind === ThingKind.laubbaum) expect(Math.hypot(o.x - x, o.z - z), q.form).toBeGreaterThan(50);
      }
    }
    for (const f of ['schlepp', 'sattel', 'tuerZiegel', 'tuerBeton', 'balkonBeton', 'laeden', 'rohr', 'platten', 'buche', 'terrasseRot', 'trampolin', 'solar']) expect(n[f], f).toBeGreaterThan(0);
  });
  it('Gauben bleiben unter dem First und stecken mit dem Fuß im Dach', () => {
    const hoch: Record<string, number> = { schlepp: 1.42, flach: 1.5, breit: 1.42, sattel: 2.02 }; let n = 0;
    for (const [cx, cz] of KACHELN) { const { t, ox, oz, teile } = teileVon(cx, cz); for (const q of teile) if (q.form in hoch) { n++; const x = (q.x - ox) * 100, z = (q.z - oz) * 100, dach = t.houses.flatMap((h) => h.roofs).filter((r) => inRing(r.rings[0].filter((_, i) => i % 3 !== 1), x - Math.sin(q.ry) * 30, z - Math.cos(q.ry) * 30)); expect(dach.length).toBeGreaterThan(0); expect(Math.max(...dach.map((r) => Math.max(...r.rings[0].filter((_, i) => i % 3 === 1)))) / 100, `${q.form} ${q.x} ${q.z}`).toBeGreaterThan(q.y + hoch[q.form]); } }
    expect(n).toBeGreaterThan(40);
  });
  it('das Fensterraster rechnet wie der Shader', () => {
    const g = raster({ style: Style.nachkrieg, levels: 2, base: 0, eave: 600 }, 9, 6); expect(g.cnt).toBe(2); expect(g.nb).toBe(Math.floor((9 - 1.1) / BAY[Style.nachkrieg] + 0.3)); expect(g.gh).toBeCloseTo(3.27); expect(g.boden(1)).toBeCloseTo(3.27); expect(g.u(0)).toBeCloseTo(0.55 + g.bw / 2);
    expect(raster({ style: Style.nachkrieg, levels: 1, base: 0, eave: 900 }, 9, 9).cnt).toBe(Math.floor(8.6 / STOREY[Style.nachkrieg] + 0.5)); // Angabe der Karte passt nicht zur Höhe
  });
  it('gleiche Kachel, gleiche Teile; außerhalb nichts', () => {
    expect(teileVon(-34, 15).teile).toEqual(teileVon(-34, 15).teile); expect(teileVon(-41, -2).teile).toEqual([]); expect(inFriesdorf(-8287, 3807)).toBe(true); expect(inFriesdorf(-6600, 5250)).toBe(false);
  });
});
