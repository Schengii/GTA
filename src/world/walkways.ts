/**
 * Leben auf den Gehwegen: Baumscheiben unter den Straßenbäumen und je Bezirk eigene Möbel (Stadtplan, Paketstation, Altglas,
 * Ladesäule, Zeitungskästen, E-Roller, Schwengelpumpe, Pollerkette, Standuhr), Pflasterarbeiten an Baustellen, Räder an den Bügeln.
 * Modelle aus `scripts/blender/gehweg.py`. Eigener Zufallsstrom, nur Anhängen: Die übrige Stadt bleibt, wie sie ist.
 */
import type { ChunkData } from './city';
import { BLOCK, CELL, CHUNK_CELLS, CHUNK_SIZE, ROAD } from './dims';
import { districtAt, type District } from './names';
import { segment } from './network';
import { withModel, type PartBox } from './playground';
import type { WalkModel } from './propShapes';
import { RAIL_J } from './rail';
import { rampPush } from './rampSolid';
import { hashCoords, makeRng } from './rng';
import { clearSpot } from './streetFurniture';
import { TRAM_STOP_SPOTS } from './tramRoute';

/** Gehweg-Oberkante (wie `SIDEWALK_H` in city.ts, hier eigen, damit kein Ringbezug entsteht). */
const H = 0.25;
/** Anteil der Gehwegseiten mit einem zusätzlichen Möbel. */
export const WALK_SHARE = 0.34;
type Kind = Exclude<WalkModel, 'Baumscheibe' | 'Baumgitter' | 'Kanaldeckel' | 'Strassenablauf' | 'Pflasterarbeiten' | 'Stadtrad' | 'Stadtrad-blau'> | 'Standuhr' | 'Trennstation' | 'Muelltonnen';
/** Deckelfarben der Tonnenreihe (Rest, Papier, Verpackung, Bio), auch für die Müllabfuhr (`traffic/refuse.ts`). */
export const LID_COLORS = [0x26292c, 0x1c62b4, 0xe0b20c, 0x7a4a24] as const;

/**
 * Je Möbel: Abstand zur Bordsteinkante, halbe Länge, einfache Teile für die Ferne (Vorderseite +z) und Hindernisse als
 * [Versatz längs, Radius, Höhe]. Fußgänger laufen 0,75 m von der Kante (`INSET` in npc/pedGraph.ts), diese Spur bleibt frei.
 * `soft`: bricht beim Anfahren weg wie der Briefkasten.
 */
const KIT: Record<Kind, { inset: number; half: number; soft?: true; cols: readonly [number, number, number][]; far(box: PartBox): void }> = {
  'Stadtplan': { inset: 1.3, half: 0.65, soft: true, cols: [[-0.4, 0.2, 2.2], [0, 0.2, 2.2], [0.4, 0.2, 2.2]], far: (b) => { b(0, 0, 0, 1.14, 2.2, 0.08, 0x262f34); b(0, 0.9, 0, 0.98, 1.0, 0.09, 0x8a8a70); } },
  'Paketstation': { inset: 1.4, half: 1.05, cols: [[-0.7, 0.32, 1.95], [0, 0.32, 1.95], [0.7, 0.32, 1.95]], far: (b) => { b(0, 0, 0, 2, 1.95, 0.5, 0xa07c10); b(0, 1.95, 0.05, 2.1, 0.07, 0.7, 0x7e1e16); b(-0.165, 0.2, 0.01, 0.32, 1.7, 0.5, 0x1e2125); } },
  'Altglas': { inset: 1.55, half: 1.15, cols: [[-0.62, 0.52, 1.5], [0.62, 0.52, 1.5]], far: (b) => { b(-0.62, 0, 0, 1.04, 1.5, 1.04, 0x2d5835, 'cyl'); b(0.62, 0, 0, 1.04, 1.5, 1.04, 0x9d9b96, 'cyl'); } },
  'Ladesaeule': { inset: 0.35, half: 0.3, soft: true, cols: [[0, 0.22, 1.5]], far: (b) => { b(0, 0, 0, 0.38, 1.55, 0.22, 0xa4a7a8); b(0, 1.35, 0, 0.39, 0.18, 0.23, 0x16587f); } },
  'Zeitungskasten': { inset: 1.35, half: 0.7, soft: true, cols: [[-0.45, 0.22, 1.1], [0, 0.22, 1.1], [0.45, 0.22, 1.1]], far: (b) => ([[-0.46, 0x8a1e17], [0, 0xa78411], [0.46, 0x1e4979]] as const).forEach(([x, c]) => b(x, 0.35, 0, 0.42, 0.78, 0.34, c)) },
  'E-Roller': { inset: 1.45, half: 0.6, soft: true, cols: [[-0.25, 0.3, 1.1], [0.35, 0.3, 1.1]], far: (b) => { for (const x of [-0.32, 0.34]) { b(x, 0.05, 0, 0.12, 0.14, 1.0, 0x2d3135); b(x + 0.05, 0.1, 0.3, 0.06, 1.0, 0.06, 0x228456); } } },
  'Schwengelpumpe': { inset: 1.4, half: 0.45, cols: [[0, 0.36, 1.8]], far: (b) => { b(0, 0, -0.12, 0.26, 1.85, 0.26, 0x203e31, 'cyl'); b(0, 0, 0.31, 0.68, 0.42, 0.46, 0x706c63); } },
  'Pollerkette': { inset: 0.3, half: 1.6, soft: true, cols: [[-1.5, 0.12, 0.95], [0, 0.12, 0.95], [1.5, 0.12, 0.95]], far: (b) => { for (const x of [-1.5, 0, 1.5]) b(x, 0, 0, 0.15, 0.95, 0.15, 0x1f2427, 'cyl'); } },
  'Trennstation': { inset: 1.35, half: 0.75, soft: true, cols: [[-0.45, 0.24, 1.2], [0, 0.24, 1.2], [0.45, 0.24, 1.2]], far: (b) => { ([[-0.44, 0x174a86], [0, 0x9c7a08], [0.44, 0x24282c]] as const).forEach(([x, c]) => b(x, 0, 0, 0.44, 1.12, 0.42, c)); b(0, 1.12, 0, 1.44, 0.07, 0.54, 0x33383d); } },
  'Muelltonnen': { inset: 1.35, half: 1.3, soft: true, cols: [[-0.99, 0.3, 1], [-0.33, 0.3, 1], [0.33, 0.3, 1], [0.99, 0.3, 1]], far: (b) => { ([0x131516, 0x0f3f78, 0x8f7204, 0x4a2c14] as const).forEach((c, k) => { b(-0.99 + 0.66 * k, 0, 0, 0.48, 0.92, 0.54, 0x1d2023); b(-0.99 + 0.66 * k, 0.92, 0, 0.53, 0.06, 0.6, c); }); } },
  'Standuhr': { inset: 1.4, half: 0.4, cols: [[0, 0.3, 4]], far: (b) => { b(0, 0, 0, 0.45, 0.6, 0.45, 0x1e352b); b(0, 0.6, 0, 0.16, 2.4, 0.16, 0x1e352b); b(0, 2.98, 0, 0.62, 0.8, 0.62, 0x8a8678); } },
};

/** Auswahl je Bezirk (Anteile, zusammen 1). */
const MIX: Record<District, readonly (readonly [Kind, number])[]> = {
  Zentrum: [['Stadtplan', 0.2], ['E-Roller', 0.18], ['Ladesaeule', 0.12], ['Zeitungskasten', 0.18], ['Trennstation', 0.16], ['Pollerkette', 0.08], ['Paketstation', 0.08]],
  Altstadt: [['Schwengelpumpe', 0.18], ['Pollerkette', 0.2], ['Muelltonnen', 0.12], ['Stadtplan', 0.14], ['Standuhr', 0.12], ['Zeitungskasten', 0.14], ['E-Roller', 0.1]],
  Hafenviertel: [['Pollerkette', 0.2], ['Trennstation', 0.14], ['Stadtplan', 0.16], ['E-Roller', 0.16], ['Altglas', 0.17], ['Zeitungskasten', 0.17]],
  Wohnviertel: [['Muelltonnen', 0.34], ['Altglas', 0.18], ['Paketstation', 0.16], ['Ladesaeule', 0.14], ['E-Roller', 0.1], ['Zeitungskasten', 0.08]],
  Industriegebiet: [['Muelltonnen', 0.35], ['Altglas', 0.25], ['Paketstation', 0.2], ['Ladesaeule', 0.2]],
  Parkviertel: [['Stadtplan', 0.2], ['Trennstation', 0.15], ['E-Roller', 0.12], ['Schwengelpumpe', 0.18], ['Altglas', 0.17], ['Standuhr', 0.18]],
};

const SIDES = [
  { alongX: false, inward: -1, edge: BLOCK }, { alongX: false, inward: 1, edge: 0 },
  { alongX: true, inward: -1, edge: BLOCK }, { alongX: true, inward: 1, edge: 0 },
] as const;

/** Setzt ein Modell mit gedrehten einfachen Teilen; `ry` nur in Vierteldrehungen, damit die Quader passen. */
function place(data: ChunkData, model: WalkModel | Kind, x: number, z: number, ry: number, far: (box: PartBox) => void) {
  const c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry)), from = data.props.length;
  withModel(data, model, x, H, z, ry, (box) => far((px, y, pz, w, h, d, color, shape) => box(px * c + pz * s, y, pz * c - px * s, s ? d : w, h, s ? w : d, color, shape)));
  return [from, data.props.length] as [number, number];
}

/** Möbel je Gehwegseite, Pflasterarbeiten neben Baustellen und Räder an den Bügeln (vor den Räumschritten für Bahn, Fluss und Tram). */
export function dressWalks(data: ChunkData, cx: number, cz: number) {
  const wr = makeRng(hashCoords(cx + 8887, cz - 4159)), clear = clearSpot(data);
  const free = (x: number, z: number, r: number) => clear(x, z, r) && !rampPush(x, z, H, r + 0.6)
    && !data.busStops.some((s) => Math.hypot(s.x - x, s.z - z) < 10) && !TRAM_STOP_SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < 10)
    && !(data.stalls ?? []).some((s) => Math.hypot(s.x - x, s.z - z) < 5) && !(data.furniture ?? []).some((f) => f.model === 'Marktportal' && Math.hypot(f.x - x, f.z - z) < 5.5) && !(data.pumps ?? []).some((s) => Math.hypot(s.x - x, s.z - z) < 9)
    && !data.specials.some((s) => (s.model === 'Feuerwache' || s.model === 'Rettungswache') && Math.hypot(s.x - x, s.z - z) < 22);
  for (let a = 0; a < CHUNK_CELLS; a++) for (let b = 0; b < CHUNK_CELLS; b++) {
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b, bx = i * CELL, bz = j * CELL;
    if (j === RAIL_J) continue;
    for (const sd of SIDES) {
      const roll = wr(), pick = wr(), at = [wr(), wr(), wr()];
      if (roll >= WALK_SHARE) continue;
      const pt = (t: number, inset: number) => { const v = sd.edge + sd.inward * inset; return sd.alongX ? { x: bx + t, z: bz + v } : { x: bx + v, z: bz + t }; };
      const mid = pt(BLOCK / 2, 0), mix = MIX[districtAt(mid.x, mid.z)];
      let sum = 0;
      const kind = (mix.find(([, share]) => (sum += share) > pick) ?? mix[0])[0], kit = KIT[kind], r = Math.max(...kit.cols.map((c) => c[1]));
      const t = at.map((u) => 9 + u * (BLOCK - 18)).find((v) => [-kit.half, 0, kit.half].every((o) => { const p = pt(v + o, kit.inset); return free(p.x, p.z, r); }));
      if (t === undefined) continue;
      const p = pt(t, kit.inset), ry = sd.alongX ? (sd.inward < 0 ? 0 : Math.PI) : (-sd.inward * Math.PI) / 2; // Vorderseite zur Fahrbahn
      const br = place(data, kind, p.x, p.z, ry, kit.far);
      for (const [o, cr, h] of kit.cols) data.colliders.push({ x: p.x + Math.cos(ry) * o, z: p.z - Math.sin(ry) * o, r: cr, h, ...(kit.soft && { br }) });
    }
    // Pflasterarbeiten auf dem Gehweg neben der Kegelreihe einer Baustelle (`varyStreets`, gleiche Auswahl der Abschnitte)
    for (const axis of ['x', 'z'] as const) {
      const seg = axis === 'x' ? segment('x', j, i - 1) : segment('z', i, j - 1);
      if (seg.type === 'closed' || seg.type === 'deadend' || hashCoords(i, j, axis === 'x' ? 61 : 62) % 7 !== 2) continue;
      for (const side of [-1, 1]) {
        const at = (t: number, off: number) => (axis === 'x' ? { x: bx + t, z: bz + BLOCK + ROAD / 2 + side * off } : { x: bx + BLOCK + ROAD / 2 + side * off, z: bz + t });
        const cone = at(24, ROAD / 2 - 0.9), p = at(24, ROAD / 2 + 1.55);
        if (Math.floor(p.x / CHUNK_SIZE) !== cx || Math.floor(p.z / CHUNK_SIZE) !== cz) continue; // gegenüber liegt der Nachbarchunk
        if (!(data.furniture ?? []).some((f) => f.model === 'Leitkegel' && Math.hypot(f.x - cone.x, f.z - cone.z) < 5)) continue;
        if (![-1.2, 0, 1.2].every((o) => { const q = axis === 'x' ? { x: p.x + o, z: p.z } : { x: p.x, z: p.z + o }; return free(q.x, q.z, 0.4); })) continue;
        const ry = axis === 'x' ? (side < 0 ? 0 : Math.PI) : (-side * Math.PI) / 2;
        const br = place(data, 'Pflasterarbeiten', p.x, p.z, ry, (box) => { box(-0.95, 0, 0, 0.86, 0.55, 0.7, 0x6b675f); box(0.02, 0, 0, 0.8, 0.3, 0.7, 0x967f56, 'cyl'); box(0.95, 0, -0.1, 0.42, 0.9, 0.6, 0x7c5a10); });
        for (const o of [-0.95, 0, 0.95]) data.colliders.push({ x: p.x + Math.cos(ry) * o, z: p.z - Math.sin(ry) * o, r: 0.42, h: 0.6, br });
      }
    }
  }
  // Räder an etwa jedem zweiten Fahrradbügel
  for (const f of [...(data.furniture ?? [])]) {
    const h = f.model === 'Radbuegel' ? hashCoords(Math.round(f.x * 10), Math.round(f.z * 10), 9107) : 1;
    if (h % 2) continue;
    place(data, h % 4 ? 'Stadtrad' : 'Stadtrad-blau', f.x + Math.cos(f.ry) * 0.2, f.z - Math.sin(f.ry) * 0.2, h % 8 < 4 ? f.ry : f.ry + Math.PI, (box) => { box(0, 0, 0, 0.05, 0.7, 1.6, 0x3a3230); box(0, 0.9, 0.3, 0.5, 0.05, 0.1, 0x2a2c30); });
  }
}

/** Abstand der Straßenbäume zur Bordsteinkante (`decorate` und Alleen in city.ts). */
const TREE_INSET = 1.3;
const mod = (v: number) => ((v % CELL) + CELL) % CELL;

/** Baumscheiben unter den Bäumen im Gehwegpflaster (zuletzt, wenn alle Bäume feststehen); in Parks wachsen sie im Rasen. */
export function pitTrees(data: ChunkData) {
  for (const t of data.trees) {
    const u = mod(t.x), v = mod(t.z);
    if (t.y !== undefined || u > BLOCK || v > BLOCK || Math.abs(Math.min(u, BLOCK - u, v, BLOCK - v) - TREE_INSET) > 0.06) continue;
    if (data.blocks.some((b) => b.park && Math.abs(b.x - t.x) < BLOCK / 2 && Math.abs(b.z - t.z) < BLOCK / 2)) continue;
    if (data.props.some((p) => p.h > 0.3 && p.y < 1.4 && Math.abs(p.x - t.x) < p.w / 2 + 0.75 && Math.abs(p.z - t.z) < p.d / 2 + 0.75)) continue; // Zaun oder Möbel auf der Fläche
    const old = districtAt(t.x, t.z), fine = old === 'Altstadt' || old === 'Zentrum' || hashCoords(Math.round(t.x * 4), Math.round(t.z * 4), 9109) % 4 === 0;
    place(data, fine && t.s < 0.9 ? 'Baumgitter' : 'Baumscheibe', t.x, t.z, 0, (box) => box(0, 0.002, 0, 1.5, 0.012, 1.5, 0x241d16));
  }
}
