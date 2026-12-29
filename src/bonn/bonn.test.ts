import { beforeAll, describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../world/dims';
import { terrainHeight } from '../world/terrain';
import { ZEILEN } from './gebiet';
import { TUNNEL_COVER_R, rainCover } from '../render/rainCover';
import { navPath, pathLength } from '../ui/navRoute';
import { type BonnBuilt, buildTile, transfers } from './build';
import { HN, LOW, LineKind, SHOPS, ThingKind, readTile, writeTile } from './format';
import { readMap, writeMap } from './mapFormat';
import { PER_KIND, SHOP_SIGNS } from './names';
import { BONN_BOX, bonnCoarse, bonnGrass, bonnSurface, bonnTown, inBonn, cutAt, profile, setBonnBase, setBonnGround } from './region';
import { SIGHTS, bonnSpots } from './sights';
import { collectibles } from '../world/collectibles';
import { deckAt } from './buildParts';
import { BAUTEN } from './bauten';
import { LANDMARKS, frame, inRing, landmarkOf, toWorld } from './landmarks';
import { MALE, malLesen, malZahl } from './mal';
import { solidHit, solidPush, solidRay } from './solids';
import { generateMission } from '../gameplay/missions';
import { makeRng } from '../world/rng';
import { BonnTown, bonnDrive, bonnSpawn, bonnSpot } from './town';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array; readdirSync(p: string): string[] }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const built = new Map<string, BonnBuilt>(), tile = (cx: number, cz: number) => { const k = `${cx}_${cz}`; let b = built.get(k); if (!b) { b = buildTile(load(k), cx, cz); built.set(k, b); } return b; };
const bekannt = new Set(fs.readdirSync('public/bonn').map((f) => f.replace('.bin', '')));
beforeAll(() => { setBonnBase(load('basis')); });

describe('Bonn: Dateien', () => {
  it('es gibt jede Kachel des Gebiets', () => {
    const n = fs.readdirSync('public/bonn').filter((f) => /^-?\d+_-?\d+\.bin$/.test(f)).length; expect(n).toBe(ZEILEN.reduce((s, r) => s + r.reduce((a, v, i) => a + (i % 2 ? v + 1 : -v), 0), 0));
  });
  it('Kachel und Karte lassen sich verlustfrei schreiben und lesen', () => {
    const b = load('-41_-2'); expect(writeTile(readTile(b))).toEqual(b); const m = load('karte'); expect(writeMap(readMap(m))).toEqual(m);
  });
  it('jede Ladenart hat ihre Namen, alle passen auf das Schild', () => {
    for (const k of SHOPS) { expect(SHOP_SIGNS[k]).toHaveLength(PER_KIND); for (const n of SHOP_SIGNS[k]) expect(n.length).toBeLessThan(24); }
  });
});

describe('Bonn: Gelände', () => {
  it('Höhen stimmen an der Naht zweier Kacheln überein und passen zum groben Raster', () => {
    const a = readTile(load('-41_-2')).heights, b = readTile(load('-40_-2')).heights;
    for (let j = 1; j <= 65; j++) expect(a[j * HN + 65]).toBe(b[j * HN + 1]);
    const x = -41 * CHUNK_SIZE, z = -2 * CHUNK_SIZE; for (const [i, j] of [[0, 0], [8, 8], [32, 40], [64, 64]]) expect(Math.abs(bonnCoarse(x + i * 3.875, z + j * 3.875) - a[(j + 1) * HN + i + 1] / 100)).toBeLessThan(0.02);
  });
  it('Päckchen im Übergang zum echten Gelände liegen auf dem Boden', () => {
    const nah = collectibles().filter((c) => c.x < -1500); expect(nah.length).toBeGreaterThan(3); for (const c of nah) expect(Math.abs(c.y - 0.4 - terrainHeight(c.x, c.z)), `${c.x}/${c.z}: ${terrainHeight(c.x, c.z)}`).toBeLessThan(0.6);
  });
  it('die Innenstadt liegt rund 60 m über dem Meer, der Rhein tiefer', () => {
    expect(terrainHeight(-9920, -420)).toBeGreaterThan(9); expect(terrainHeight(-9920, -420)).toBeLessThan(17); expect(terrainHeight(-9200, -300)).toBeLessThan(-1.5);
  });
});

describe('Bonn: gebaute Kachel', () => {
  it('Netze sind heil: keine NaN, Indizes im Bereich, vernünftige Größe', () => {
    for (const [cx, cz] of [[-41, -2], [-43, 3]]) for (const [name, g] of Object.entries(tile(cx, cz).geos)) {
      const n = g.attrs.position.array.length / 3; let top = 0; for (const i of g.index) if (i > top) top = i; if (n) expect(top, name).toBeLessThan(n); expect(g.index.length / 3, name).toBeLessThan(90000);
      for (const a of Object.values(g.attrs)) expect(a.array.every((v) => v === v)).toBe(true);
      const p = g.attrs.position.array; for (let i = 0; i < p.length; i += 3) { if (p[i] < cx * CHUNK_SIZE - 160 || p[i] > (cx + 1) * CHUNK_SIZE + 160 || p[i + 1] < -20 || p[i + 1] > 200) throw new Error(`${name}: Punkt ${p[i]}, ${p[i + 1]}, ${p[i + 2]}`); }
    }
  });
  it('jeder Punkt hat eine Normale (sonst wird das Bild schwarz)', () => {
    for (const [name, g] of Object.entries(tile(-39, -2).geos)) { const n = g.attrs.normal; if (!n) continue; let bad = 0; for (let i = 0; i < n.array.length; i += n.size) if (!n.array[i] && !n.array[i + 1] && !n.array[i + 2]) bad++; expect(bad, name).toBe(0); }
  });
  it('Straßenmarkierungen zeigen nach oben (sonst sind sie unsichtbar)', () => {
    for (const [cx, cz] of [[-41, -2], [-35, 7]]) { const { attrs, index } = tile(cx, cz).geos.marks, p = attrs.position.array; let down = 0; expect(index.length).toBeGreaterThan(100);
      for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]; if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < -1e-4) down++; } expect(down).toBe(0); }
  });
  it('verschickt jeden Speicherblock nur einmal', () => { const t = transfers(tile(-41, -2)); expect(new Set(t).size).toBe(t.length); });
  it('Häuser halten auf: Schieben, Treffer und Strahl', () => {
    const s = tile(-41, -2).solids, t = readTile(load('-41_-2')), h = t.houses.filter((q) => q.solids[0]?.ring.length >= 8 && q.solids[0].top - q.base > 800).sort((a, b) => b.solids[0].top - a.solids[0].top)[0], r = h.solids[0].ring;
    let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / (r.length / 2) / 100; z += r[i + 1] / (r.length / 2) / 100; } x += -41 * CHUNK_SIZE; z += -2 * CHUNK_SIZE; const y = h.base / 100 + 2;
    expect(solidHit(s, x, y, z, 0.2)).toBe(true); expect(solidPush(s, x, z, 0.3)).not.toBeNull();
    expect(solidRay(s, { ox: x - 80, oy: y, oz: z, dx: 1, dy: 0, dz: 0 }, 200)).not.toBeNull();
  });
  it('durch Durchfahrten kommt man hindurch, darüber ist das Haus fest', () => {
    let frei = 0, n = 0;
    for (const [cx, cz] of [[-41, -2], [-41, -3], [-40, -4], [-42, -3]]) {
      const s = tile(cx, cz).solids; for (const h of readTile(load(`${cx}_${cz}`)).houses) for (const q of h.tore) {
        expect(q.y - h.base).toBeGreaterThan(200); if (q.stuetzen.length) continue; const r = q.rings[0], m = r.length / 2; let x = 0, z = 0, A = 0; for (let i = 0, j = m - 1; i < m; j = i++) { const c = r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; A += c; x += (r[j * 2] + r[i * 2]) * c; z += (r[j * 2 + 1] + r[i * 2 + 1]) * c; }
        if (Math.abs(A) < 4e5 || m > 16) continue; x = x / (3 * A) / 100; z = z / (3 * A) / 100; if (x < 1 || z < 1 || x > CHUNK_SIZE - 1 || z > CHUNK_SIZE - 1) continue; x += cx * CHUNK_SIZE; z += cz * CHUNK_SIZE; const y = h.base / 100; n++; // Schwerpunkt der Öffnung
        if (!solidHit(s, x, y + 1.2, z, 0.35) && !solidPush(s, x, z, 0.35, y)) frei++;
        expect(solidHit(s, x, q.y / 100 + 0.8, z, 0.2)).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(12); expect(frei / n).toBeGreaterThan(0.9);
    const s = tile(-40, -2).solids; for (const [x, z] of [[-9770.5, -442], [-9769, -439], [-9766.4, -433.4]]) { expect(solidPush(s, x, z, 0.35, 12), `${x},${z}`).toBeNull(); } expect(solidHit(s, -9769, 18, -439, 0.2)).toBe(true); // steht nur in der Straßenkarte, nicht im Kataster
  });
  it('Stellplätze liegen frei: nicht in Häusern und nicht übereinander', () => {
    const b = tile(-43, 0), p = b.things.parking; expect(p.length).toBeGreaterThan(20); expect(new Set(p.map((q) => q.id)).size).toBe(p.length);
    for (const q of p) { const s = Math.sin(q.heading), c = Math.cos(q.heading); for (const k of [-2, 0, 2]) expect(solidHit(b.solids, q.x + s * k, q.y! + 1, q.z + c * k, 0.3), q.id).toBe(false); for (const o of p) if (o !== q) expect(Math.hypot(o.x - q.x, o.z - q.z)).toBeGreaterThan(1.9); }
  });
  it('Bäume, Laternen und Schilder stehen auf dem Boden, nicht in Häusern', () => {
    const b = tile(-41, -2), d = b.things; setBonnGround(-41, -2, { h: b.h, raise: b.raise }); expect(d.lamps.length).toBeGreaterThan(10); expect(d.trees.length).toBeGreaterThan(3); expect(tile(-42, -3).things.labels.length).toBeGreaterThan(3);
    for (const l of [...d.lamps, ...d.trees]) { expect(Math.abs(terrainHeight(l.x, l.z) - l.y!)).toBeLessThan(0.2); }
    for (const l of d.lamps) expect(solidHit(b.solids, l.x, l.y! + 2, l.z, 0.05)).toBe(false); setBonnGround(-41, -2, null);
  });
  it('die Kennedybrücke liegt auf ihrer echten Höhe, trägt kein Haus und hat zwischen den Spuren keine Lücke; die Treppe führt hinauf', () => {
    const b = tile(-37, -4), D = (x: number, z: number, y = 30) => deckAt(b.decks, x + 37 * CHUNK_SIZE, z + 4 * CHUNK_SIZE, y);
    for (let s = -10; s <= 10; s++) { const x = -9060 + s * 0.19, z = -772.5 + s * 0.98, h = D(x, z); expect(h, `quer ${s}`).toBeGreaterThan(11); expect(h).toBeLessThan(12.2); expect(solidHit(b.solids, x, h! + 1, z, 0.3)).toBe(false); }
    let y = 4.9; for (let i = 0; i <= 18; i++) { const h = D(-9098.9 - i, -781 + i * 0.21, y); expect(h, `Treppe ${i}`).not.toBeNull(); expect(Math.abs(h! - y)).toBeLessThan(1); y = h!; } expect(y).toBeGreaterThan(11.5);
  });
  it('alle drei Rheinbrücken sind von Ufer zu Ufer frei befahrbar und nachts beleuchtet, darunter stehen Pfeiler im Rhein und die Uferstraße ist offen', () => {
    const at = (x: number, z: number) => { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE); return { b: tile(cx, cz), deck: () => bonnSurface(x, z, 40) }; }, da: [number, number][] = [];
    for (const [x0, x1, z0, z1] of [[-39, -37, -4, -3], [-30, -28, 5, 7], [-42, -40, -13, -11]]) for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) { const b = tile(cx, cz); da.push([cx, cz]); setBonnGround(cx, cz, { h: b.h, raise: b.raise, deck: (x, z, y) => deckAt(b.decks, x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE, y) }); }
    for (const [name, um, a, von, bis, spuren, y0, y1, p] of [['Kennedy', [-9344.2, -718], [0.981896, -0.189419], -250, 315, [-6.2, 6.2], 10, 18.7, 97.9], ['Süd', [-7063.2, 1633.6], [0.427702, -0.90392], -235, 235, [-8, 8], 19, 23, 115], ['Nord', [-10036.83, -2779.56], [0.782028, -0.623243], -250, 330, [-11, -5, 5, 11], 13, 19.2, 140]] as const) {
      const w = (s: number, v: number) => [um[0] + a[0] * s - a[1] * v, um[1] + a[1] * s + a[0] * v] as const;
      for (const v of spuren) for (let s = von; s <= bis; s += 3) { const [x, z] = w(s, v), q = at(x, z), h = q.deck(); expect(h, `${name} ${s}/${v}`).toBeGreaterThan(y0); expect(h).toBeLessThan(y1); expect(solidPush(q.b.solids, x, z, 1.1, h), `${name} ${s}/${v}`).toBeNull(); }
      const fugen = new Set<string>(); for (let s = von; s <= bis; s += 2) for (let v = spuren[0]; v <= spuren[spuren.length - 1]; v += 0.05) { const [x, z] = w(s, v); if (bonnSurface(x, z, 40) < y0) fugen.add(`${name} ${s}/${v.toFixed(1)}`); } expect([...fugen], 'Fugen zwischen Fahrbahn, Gleis und Gehweg: dort fielen Autos in den Rhein').toEqual([]);
      for (const s of [-p, p]) { const [x, z] = w(s, 0); expect(solidHit(at(x, z).b.solids, x, 0, z, 0.4), `${name} Pfeiler ${s}`).toBe(true); } const [x, z] = w(0, 0); expect(solidHit(at(x, z).b.solids, x, 0, z, 3)).toBe(false);
      for (let s = -p; s <= p; s += 40) { const [x, z] = w(s, spuren[0]), { b } = at(x, z), u = (q: number) => Math.min(255, Math.floor((q / CHUNK_SIZE - Math.floor(q / CHUNK_SIZE)) * 256)); expect(b.light[(u(z) * 256 + u(x)) * 2], `Licht ${name} ${s}`).toBeGreaterThan(8); expect(b.things.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 12), `Laterne im Rhein ${name} ${s}`).toBe(false); }
      if (name === 'Kennedy') for (const v of [-12, 0, 12]) { const [x, z] = w(-223, v); expect(solidHit(at(x, z).b.solids, x, 7, z, 2), `Brassertufer ${v}`).toBe(false); }
    }
    for (const [cx, cz] of da) setBonnGround(cx, cz, null);
  });
  it('auf der Godesburg sind Burgtor, Hof, Terrassenhalle und Aufzugsteg begehbar, Bergfried und Mauern halten auf', () => {
    const X = -6634, Z = 5256, b = tile(-27, 21); setBonnGround(-27, 21, { h: b.h, raise: b.raise, deck: (x, z, y) => deckAt(b.decks, x + 27 * CHUNK_SIZE, z - 21 * CHUNK_SIZE, y) });
    const weg = [[-12.2, -17], [-11.6, -13.4], [-9.5, -9.8], [-7.6, -7], [-8, 2], [-6, 9], [4, 10], [10, 9], [12.2, 6], [15, 6.4], [22, 7], [24, 6.6]] as const; let y = bonnSurface(X + weg[0][0], Z + weg[0][1], 72.5);
    for (let i = 1; i < weg.length; i++) for (let k = 0; k <= 10; k++) { const [x, z] = [0, 1].map((c) => [X, Z][c] + weg[i - 1][c] + ((weg[i][c] - weg[i - 1][c]) * k) / 10), h = bonnSurface(x, z, y + 0.5); expect(Math.abs(h - y), `Stufe bei ${x}/${z}`).toBeLessThan(0.75); expect(solidPush(b.solids, x, z, 0.35, h), `${x}/${z}`).toBeNull(); y = h; }
    expect(y).toBeCloseTo(74.52, 1); expect(bonnSurface(X - 25, Z + 12.1, 74.6)).toBeCloseTo(74.07, 1); expect(solidPush(b.solids, X - 24, Z + 11.1, 0.35, 74.1)).toBeNull();
    for (const [x, z] of [[4.5, 0], [0, -20], [-22, -6], [30, -8], [4, 19.3], [-13.5, 16.3], [23.5, 13.4]]) expect(solidHit(b.solids, X + x, 75, Z + z, 0.3), `Mauer ${x}/${z}`).toBe(true);
    expect(solidHit(b.solids, X + 24, 76, Z + 6.6, 0.3)).toBe(false); expect(solidHit(b.solids, X + 24, 78, Z + 6.6, 0.3)).toBe(true); setBonnGround(-27, 21, null);
  });
  it('Unterführungen sind durchgehend begehbar, darüber liegt das Gelände, die Wände halten auf', () => {
    let n = 0; for (const [cx, cz, x, z] of [[-41, 0, -10102, 28], [-36, 5, -8890, 1429], [-35, 8, -8440, 2059], [-44, 3, -10872, 935], [-43, -1, -10450, -132], [-35, -6, -8480, -1266], [-40, -3, -9751, -539]]) {
      const b = tile(cx, cz), lx = x - cx * CHUNK_SIZE, lz = z - cz * CHUNK_SIZE, c = b.cuts.find((q) => q.art === 2 && cutAt([q], lx, lz, true)); expect(c, `${x}/${z}`).toBeDefined(); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts });
      const oben = bonnSurface(x, z), boden = profile(c!.line, lx, lz); expect(oben - boden).toBeGreaterThan(c!.dach!); expect(bonnSurface(x, z, oben)).toBe(oben); expect(bonnSurface(x, z, boden + 0.4)).toBeCloseTo(boden, 0); expect(rainCover(x, boden + 1.7, z)).toBe(TUNNEL_COVER_R); expect(rainCover(x, oben + 1.7, z)).toBe(0);
      expect(solidPush(b.solids, x, z, 0.5, boden + 0.2), `frei ${x}/${z}`).toBeNull(); expect(solidPush(b.solids, x, z, 0.5, oben + 0.05), `oben ${x}/${z}`).toBeNull();
      const wand = c!.ring.reduce<[number, number, number]>((q, _, i, r) => { if (i % 2) return q; const mx = (r[i] + r[(i + 2) % r.length]) / 2, mz = (r[i + 1] + r[(i + 3) % r.length]) / 2, d = Math.hypot(mx - lx, mz - lz); return d < q[0] ? [d, mx, mz] : q; }, [99, 0, 0]); expect(wand[0]).toBeLessThan(14); n++; setBonnGround(cx, cz, null);
    }
    expect(n).toBe(7);
  });
  it('Gleise tauchen im Bahntrog mit Fahrleitung unter die Straße, am Ende liegt ein Portal; die Karte zeichnet dort keine zweiten Gleise', () => {
    for (const [cx, cz, x, z] of [[-29, 16, -7138, 4141], [-31, 12, -7591, 3097], [-27, 4, -6520, 1051]]) {
      const t = readTile(load(`${cx}_${cz}`)), troege = t.cuts.filter((c) => c.art === 1 && c.halb! > 9000);
      expect(troege.length, `${x}/${z}`).toBeGreaterThan(0); for (const c of troege) { expect(c.tore!.length).toBeGreaterThan(0); expect(new Set(c.lines!.map((l) => l.kind))).toEqual(new Set([LineKind.gleis, LineKind.draht])); }
      const im = (px: number, pz: number) => cutAt(tile(cx, cz).cuts.filter((c) => c.art === 1 && c.halb! > 90), px, pz, true); let doppelt = 0;
      for (const l of t.lines) if (l.kind === LineKind.gleis || l.kind === LineKind.draht) for (let i = 0; i + 3 < l.pts.length; i += 2) if (im((l.pts[i] + l.pts[i + 2]) / 200, (l.pts[i + 1] + l.pts[i + 3]) / 200)) doppelt++; expect(doppelt, `doppelte Gleise ${x}/${z}`).toBe(0);
    }
  });
  it('kein Baum und keine Laterne steht im Gleis', () => {
    let n = 0; for (const k of ['-30_15', '-30_16', '-42_-3', '-33_-4', '-21_9']) {
      const t = readTile(load(k)), gleise = t.lines.filter((l) => l.kind === LineKind.gleis); expect(gleise.length, k).toBeGreaterThan(0);
      for (const o of t.things) if (o.kind === ThingKind.laubbaum || o.kind === ThingKind.nadelbaum || o.kind === ThingKind.laterne) for (const { pts: p } of gleise) for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], u = Math.max(0, Math.min(1, ((o.x - p[i - 2]) * dx + (o.z - p[i - 1]) * dz) / (dx * dx + dz * dz || 1))); n++; expect(Math.hypot(o.x - p[i - 2] - dx * u, o.z - p[i - 1] - dz * u), `${k} ${o.kind} ${o.x}/${o.z}`).toBeGreaterThan(150);
      }
    } expect(n).toBeGreaterThan(100);
  });
  it('Bäume und Büsche stehen nie auf der Fahrbahn, und auf Pflaster nur mit Abstand zueinander', () => {
    let n = 0; for (const k of ['-41_-1', '-40_3', '-26_21', '-35_-3', '-44_1']) {
      const t = readTile(load(k)), auf = (x: number, z: number) => t.areas.find((a) => { let on = false; for (const r of a.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; })?.kind;
      for (const o of t.things) if (o.kind === ThingKind.laubbaum || o.kind === ThingKind.nadelbaum || o.kind === ThingKind.busch) { n++; const g = auf(o.x, o.z); if (g !== undefined) expect(LOW.has(g), `${k}: Baum bei ${o.x / 100}, ${o.z / 100} auf Belag ${g}`).toBe(false); }
    } expect(n).toBeGreaterThan(100);
  });
  it('Hochbahnsteige liegen auf Höhe der Wagentüren, ihre Enden sind Rampen', () => {
    const b = tile(-30, 16); setBonnGround(-30, 16, { h: b.h, raise: b.raise, cuts: b.cuts }); const steig = bonnSurface(-7236, 3989), gleis = 15.1 + 0.2; expect(steig - gleis).toBeGreaterThan(0.7); expect(steig - gleis).toBeLessThan(1.1); setBonnGround(-30, 16, null);
  });
  it('der Alte Zoll ist eine Terrasse 14 m über der Straße: Der Hang führt hinauf, Mauer und Brüstung halten auf, es steht kein Haus darauf', () => {
    const b = tile(-39, -2); setBonnGround(-39, -2, b); const H = (x: number, z: number) => bonnSurface(x, z);
    expect(H(-9520, -335)).toBeCloseTo(17.5, 1); expect(H(-9525, -353)).toBeCloseTo(17.5, 1); expect(H(-9488, -335)).toBeLessThan(4.5);
    for (let x = -9580; x < -9543; x += 1) expect(H(x + 1, -329.5) - H(x, -329.5), `Hang bei ${x}`).toBeLessThan(0.5); expect(H(-9543, -330.4)).toBeGreaterThan(16.4);
    expect(solidHit(b.solids, -9501, 18, -330, 0.4)).toBe(true); expect(solidHit(b.solids, -9499, 5, -338, 0.4)).toBe(true); expect(solidHit(b.solids, -9520, 18.4, -335, 0.4)).toBe(false); setBonnGround(-39, -2, null);
  });
  it('Denkmäler und Brunnen stehen frei auf dem Boden, jede Zahl im Kachelformat ergibt wieder Form und Maßstab', () => {
    for (const [f, s] of [[0, 1], [18, 0.65], [19, 2.2], [22, 1]]) { const q = malLesen(malZahl(f, s)); expect(q.form).toBe(f); expect(q.s).toBeCloseTo(s, 5); }
    let n = 0; for (const [cx, cz] of [[-41, -2], [-40, -2], [-39, 0]]) for (const m of tile(cx, cz).male) { n++; expect(MALE[m.form], `Form ${m.form}`).toBeDefined(); if (MALE[m.form][1]) expect(solidHit(tile(cx, cz).solids, m.x, m.y + 1, m.z, 0.05), `${MALE[m.form][0]} ${m.x}, ${m.z}`).toBe(false); } expect(n).toBeGreaterThan(3);
  });
  it('Straßenschilder nennen zwei Straßen der Karte', () => {
    const names = new Set(readMap(load('karte')).ways.map((w) => w.name)); let n = 0; for (const [cx, cz] of [[-42, -3], [-43, 3]]) for (const o of readTile(load(`${cx}_${cz}`)).things) if (o.kind === ThingKind.schild) { n++; const [a, b] = o.text!.split('|'); expect(a).not.toBe(b); expect(names.has(a) && names.has(b)).toBe(true); } expect(n).toBeGreaterThan(3);
  });
});

describe('Bonn: Wahrzeichen', () => {
  it.each([0, 1, 2])('jedes Modell ersetzt mindestens ein Haus der Karte und steht mit der Front davor (Teil %i)', (teil) => { // Zugänge der U-Bahn: `ubahn.test.ts`
    // Bauten aus `bauten.ts`: nur nachsehen, ob unter jedem Punkt ein Haus steht (ganze Kacheln bauen dauert dafür zu lange), Stichprobe unten
    const roh = new Map<string, ReturnType<typeof readTile> | null>(), haus = (cx: number, cz: number) => { const k = `${cx}_${cz}`; if (!roh.has(k)) roh.set(k, bekannt.has(k) ? readTile(load(k)) : null); return roh.get(k); };
    const eigen = new Set(BAUTEN.slice(2).map((l) => l.model));
    for (const [nr, l] of LANDMARKS.entries()) if (nr % 3 === teil && l.file !== 'ubahn' && l.file !== 'unterwege') for (const [x, z] of l.over) if (eigen.has(l.model)) { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
      expect([0, -1, 1].some((i) => [0, -1, 1].some((j) => haus(cx + i, cz + j)?.houses.some((h) => landmarkOf(h.solids, (cx + i) * CHUNK_SIZE, (cz + j) * CHUNK_SIZE) === l && h.solids.some((s) => inRing(s.ring, (x - (cx + i) * CHUNK_SIZE) * 100, (z - (cz + j) * CHUNK_SIZE) * 100))))), `${l.model} ${x} ${z}`).toBe(true);
    } else { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE); expect([0, -1, 1].some((i) => [0, -1, 1].some((j) => tile(cx + i, cz + j).far.some((f) => f.model === l.model && f.roofs.index.length > 0))), l.model).toBe(true); }
  });
  it('durch das Koblenzer Tor kommt man auf beiden Fahrbahnen und beiden Fußwegen, daneben steht Mauer', () => {
    const l = LANDMARKS.find((q) => q.model === 'Koblenzer-Tor')!, f = frame(l), stuck = (x: number, z: number, r: number) => { const [wx, wz] = toWorld(f, x, z), cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE); return solidPush(tile(cx, cz).solids, wx, wz, r, l.y + 0.2) !== null; };
    for (const [x, r] of [[0.15, 1.1], [-13.95, 1.1], [-6.08, 0.4], [6.4, 0.4]]) for (let z = 3; z > -22; z -= 0.5) expect(stuck(x, z, r), `${x} / ${z}`).toBe(false);
    for (const x of [-20, -9, -3.5, 4, 12]) expect(stuck(x, -8, 0.4), String(x)).toBe(true);
  });
  it('durch das Poppelsdorfer Schloss kommt man in den Rundhof und unter die Arkaden, ringsum steht Mauer', () => {
    const l = LANDMARKS.find((q) => q.model === 'Poppelsdorfer-Schloss')!, f = frame(l), stuck = (x: number, z: number, r: number) => { const [wx, wz] = toWorld(f, x, z), cx = Math.floor(wx / CHUNK_SIZE), cz = Math.floor(wz / CHUNK_SIZE); return solidPush(tile(cx, cz).solids, wx, wz, r, l.y + 1.6) !== null; };
    for (let z = 4; z > -50; z -= 0.5) expect(stuck(0.1, z, 1.1), String(z)).toBe(false); const at = (g: number, r: number): [number, number] => [0.2 + r * Math.sin(g), -35.2 + r * Math.cos(g)];
    for (let g = 0; g < Math.PI * 2; g += 0.05) { expect(stuck(...at(g, 15), 0.4), `Hof ${g}`).toBe(false); expect(stuck(...at(g, 19.6), 0.4), `Arkade ${g}`).toBe(false); if (g > 0.15 && g < 6.13) expect(stuck(...at(g, 21.6), 0.4), `Rückwand ${g}`).toBe(true); }
    for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) { const g = (k * 90 + 9.75 + 14.1 * (i + 0.5)) * (Math.PI / 180); for (let r = 15; r < 20; r += 0.4) expect(stuck(...at(g, r), 0.4), `Bogen ${k}/${i}`).toBe(false); }
    const [mx, mz] = toWorld(f, 0.2, -35.2), bx = Math.floor(mx / CHUNK_SIZE), bz = Math.floor(mz / CHUNK_SIZE), b = tile(bx, bz); setBonnGround(bx, bz, { h: b.h, raise: b.raise }); expect(bonnGrass(mx, mz)).toBe(false); setBonnGround(bx, bz, null);
    for (const [x, z] of [[-10, -6], [12, -6], [-28, -35], [28, -20], [0, -63], [-19, -16], [20, -54]]) expect(stuck(x, z, 0.4), `${x}/${z}`).toBe(true);
  });
  it('auf jeder Treppe der Wahrzeichen ist die Mittellinie frei', () => {
    for (const l of LANDMARKS) for (const d of l.decks ?? []) { const f = frame(l), p = d.pts, n = Math.hypot(p[3] - p[0], p[5] - p[2]); if (Math.abs(p[4] - p[1]) < 0.1 * n) continue;
      for (let s = 0; s <= n; s += 0.25) { const k = s / n, [x, z] = toWorld(f, p[0] + (p[3] - p[0]) * k, p[2] + (p[5] - p[2]) * k), t = tile(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)); expect(solidPush(t.solids, x, z, 0.45, l.y + p[1] + (p[4] - p[1]) * k), `${l.model} bei ${s.toFixed(1)} von ${n.toFixed(1)} m`).toBeNull(); } }
  });
  it('die Freitreppe des Rathauses ist begehbar, durch ihr Mauerwerk kommt man nicht', () => {
    const l = LANDMARKS[0], f = frame(l), [cx, cz] = [Math.floor(f.x / CHUNK_SIZE), Math.floor(f.z / CHUNK_SIZE)], b = tile(cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, deck: (x, z, y) => deckAt(b.decks, x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE, y) });
    for (const s of [-1, 1]) { // Platz → Podest → Balkon
      const way = [[0, 6], [0, 3.2], [2.2, 3.25], [6.5, 3.25], [7, 1], [6, 1], [2, 1], [0, 1.5]]; let y = bonnSurface(...toWorld(f, 0, 6), 15);
      for (let i = 1; i < way.length; i++) for (let k = 1; k <= 20; k++) { const [x, z] = toWorld(f, s * (way[i - 1][0] + ((way[i][0] - way[i - 1][0]) * k) / 20), way[i - 1][1] + ((way[i][1] - way[i - 1][1]) * k) / 20), up = bonnSurface(x, z, y); expect(up - y).toBeLessThan(0.45); y = up; expect(solidPush(b.solids, x, z, 0.3, y), `${s} ${i} ${k}`).toBeNull(); }
      expect(y - l.y).toBeCloseTo(4.35, 1);
    }
    const [x, z] = toWorld(f, 5, 4); expect(solidPush(b.solids, x, z, 0.3, l.y + 0.8)).not.toBeNull(); setBonnGround(cx, cz, null);
  });
});

describe('Bonn: Karte und Navi', () => {
  let town: BonnTown; beforeAll(() => { town = bonnTown.map = new BonnTown(load('karte')); });
  it('kennt Straßen, Plätze und Ortsteile', () => {
    expect(town.streetAt(-9920, -420)).toBe('Markt'); expect(town.streetAt(-10364, -658)).toBe('Breite Straße'); expect(town.streetAt(-10150, -455)).toBe('Sternstraße');
    expect(town.quarterAt(-9920, -420)).toBe('Zentrum'); expect(town.quarterAt(-10364, -658)).toBe('Nordstadt'); expect(town.quarterAt(-10658, 751)).toBe('Poppelsdorf'); expect(town.quarterAt(-8738, -800)).toBe('Beuel-Mitte');
  });
  it('findet zu Fuß und im Wagen einen Weg, der auf den Straßen bleibt', () => {
    const from = { x: -9905, z: -404 }, to = { x: -10658, z: 751 };
    for (const heading of [null, 0]) { const r = town.route(from, to, heading), l = pathLength(r); expect(l).toBeGreaterThan(1350); expect(l).toBeLessThan(3200); const g = heading === null ? town.foot : town.drive; for (const p of r) expect(g.snap(p.x, p.z, 5)!.d).toBeLessThan(0.3); }
  });
  it('führt von der bisherigen Stadt über die Autobahn nach Bonn und zurück', () => {
    const hin = navPath(60, 70, -10120, -72, 0), her = navPath(-10120, -72, 60, 70, 0); for (const r of [hin, her]) { expect(r.length).toBeGreaterThan(60); expect(pathLength(r)).toBeLessThan(18000); for (let i = 1; i < r.length; i++) expect(r[i].x === r[i].x).toBe(true); }
    expect(hin.some((p) => Math.abs(p.z - 241) < 1 && p.x < -1500 && p.x > -2980)).toBe(true);
  });
  it('Aufträge führen in Bonn über echte Straßen, Einsatzwagen fahren rechts der Mitte an', () => {
    Object.assign(bonnTown, { drive: bonnDrive, spawn: bonnSpawn, spot: bonnSpot }); const rnd = makeRng(7), titles = new Set<string>();
    for (let i = 0; i < 60; i++) { const m = generateMission(rnd, -9905, -404); titles.add(m.title); expect(m.race).toBeFalsy(); for (const s of m.steps) expect(town.drive.snap(s.x, s.z, 5)!.d, m.title).toBeLessThan(0.1); }
    expect(titles.size).toBeGreaterThan(3); const s = bonnSpawn(town, -9528, 90, [150, 260], () => true, rnd)!; expect(Math.hypot(s.x + 9528, s.z - 90)).toBeGreaterThan(80);
    const way = bonnDrive(town, s, { x: -9528, z: 90 }, null); for (let i = 1; i < way.length; i++) expect(Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z)).toBeLessThan(20);
  });
  it('Reiseziele liegen in Bonn auf festem Boden, nicht in einem Haus', () => {
    expect(SIGHTS.every((s) => inBonn(s.x, s.z))).toBe(true); expect(BONN_BOX.x1).toBeLessThan(-2000);
    for (const s of bonnSpots()) { const cx = Math.floor(s.x / CHUNK_SIZE), cz = Math.floor(s.z / CHUNK_SIZE); expect(solidHit(tile(cx, cz).solids, s.x, tile(cx, cz).h[0] + 60, s.z, 0.1), s.name).toBe(false); expect(solidPush(tile(cx, cz).solids, s.x, s.z, 0.6), s.name).toBeNull(); expect(terrainHeight(s.x, s.z), s.name).toBeGreaterThan(-1); }
  });
});
