/**
 * Einzelne Dinge einer Bonner Kachel als gewöhnliche Chunk-Daten (`ChunkData`): Bäume, Laternen, Ampeln und Möbel laufen damit durch dieselben
 * Netze, Kollisionen und Trümmer wie in der Stadt. Hinderniskreise für Zäune, Mauern und Hecken stehen ebenfalls hier. Läuft im Hintergrund.
 */
import type { ChunkData, Collider } from '../world/city';
import type { StreetModel } from '../world/propShapes';
import { withModel, type PartBox } from '../world/playground';
import { CHUNK_SIZE } from '../world/dims';
import { type BonnTile, LineKind, ThingKind as T } from './format';
import { MALE, type Mal, malLesen } from './mal';
import { RN } from './buildGround';
import { type BonnCut, cutFloor, meshHeight } from './region';
import { split } from './buildGround';
import { inCourt } from './landmarks';

/** Höhe (m) der Baumform mit Maßstab 1 (`treeData.ts`). */
const TREE_H = 5.6;
/** So beginnt die Kennung der Stellplätze (Karte: kein Zeichen je Platz). */
export const PARK_ID = 'bonn:';
/** In diesen Straßen stehen Bonns Japanische Blütenkirschen. */
const CHERRY = /^(Heerstraße|Breite Straße|Paulstraße|Maxstraße|Wolfstraße|Dorotheenstraße)$/;
const hash = (x: number, z: number, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };

export function emptyChunk(cx: number, cz: number): ChunkData {
  return { cx, cz, kind: 'wild', bonn: true, buildings: [], towers: [], blocks: [], lamps: [], trees: [], dashes: [], specials: [], roofs: [], crosswalks: [], awnings: [], trims: [], gables: [], antennas: [], shops: [], parking: [], signals: [], props: [], glows: [], busStops: [], colliders: [], sites: [], labels: [], seats: [], furniture: [] };
}

/** Bodenhöhe samt Gehweg an einer Stelle der Kachel (m ab Nordwestecke). */
export const groundAt = (h: Float32Array, raise: Uint8Array, cuts: readonly BonnCut[] = []) => (x: number, z: number) => (cuts.length ? cutFloor(cuts, x, z) : null) ?? meshHeight(h, (x / CHUNK_SIZE) * 64, (z / CHUNK_SIZE) * 64) + raise[Math.max(0, Math.min(RN - 1, Math.floor(z * 2))) * RN + Math.max(0, Math.min(RN - 1, Math.floor(x * 2)))] % 128 / 100;

/** Möbel, Bäume und Hindernisse; Denkmäler kommen in die Liste `male`. */
export function buildThings(t: BonnTile, h: Float32Array, raise: Uint8Array, cuts: readonly BonnCut[], cx: number, cz: number, male: Mal[]): ChunkData {
  const d = emptyChunk(cx, cz), ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE, Y = groundAt(h, raise, cuts), ways = t.lines.filter((l) => l.kind === LineKind.achse), cherry = ways.filter((l) => CHERRY.test(l.name ?? ''));
  const col = (x: number, z: number, r: number, hgt: number, y: number, more: Partial<Collider> = {}) => d.colliders.push({ x, z, r, h: hgt, y, ...more });
  /** Liegt der Punkt (cm) höchstens `r` cm neben einer dieser Linien? */
  const beside = (lines: typeof ways, x: number, z: number, r: number) => lines.some((l) => { for (let i = 2; i < l.pts.length; i += 2) { const ax = l.pts[i - 2], az = l.pts[i - 1], dx = l.pts[i] - ax, dz = l.pts[i + 1] - az, q = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)); if (Math.hypot(ax + dx * k - x, az + dz * k - z) < r) return true; } return false; });
  /** Möbel mit Modell; `parts` relativ zum Fuß, ungedreht (nur in der Ferne zu sehen). */
  const kit = (model: StreetModel, x: number, y: number, z: number, ry: number, r: number, hgt: number, parts: (b: PartBox) => void, s?: number) => { const n0 = d.props.length; withModel(d, model, x, y, z, ry, parts, s); if (r) col(x, z, r, hgt, y, { br: [n0, d.props.length] }); };
  for (const o of t.things) {
    const lx = o.x / 100, lz = o.z / 100, x = ox + lx, z = oz + lz, ry = (o.ry / 256) * Math.PI * 2, y = Y(lx, lz), v = hash(x, z);
    switch (o.kind) {
      case T.laubbaum: case T.nadelbaum: {
        const blossom = o.kind === T.laubbaum && beside(cherry, o.x, o.z, 1100), s = Math.max(0.6, Math.min(4.6, (blossom ? 6.5 + v * 2 : o.n / 10) / TREE_H));
        d.trees.push({ x, z, s, kind: o.kind === T.laubbaum ? 1 : 0, y: y - 0.03, ...(blossom && { cherry: true as const }) }); col(x, z, 0.16 + s * 0.06, 2 * s, y); break;
      }
      case T.busch: { const s = o.n / 10; d.props.push({ x, y: y - 0.05, z, w: s * 1.3, h: s, d: s * 1.2, color: v < 0.5 ? 0x4d6b38 : 0x5d7a42, shape: 'bush', ry: v * 6.28 }); break; }
      case T.laterne: col(x, z, 0.14, 6.2, y, { pole: { kind: 'lamp', i: d.lamps.length } }); d.lamps.push({ x, z, y, ry: ry - Math.PI / 2 }); break;
      case T.schild: { // Mast mit zwei Straßennamen, jeder längs seiner Straße; `ry` und `n` sind die Richtungen der Straßen
        const [a, b] = (o.text ?? '').split('|'), sign = d.colliders.length; d.props.push({ x, y, z, w: 0.07, h: 2.95, d: 0.07, color: 0x8c9299, shape: 'cyl' }); col(x, z, 0.08, 2.9, y, { br: [d.props.length - 1, d.props.length], soft: 'sign', sign, plate: [0x123c7c, 1.6, 0.27] });
        [[a, ry, 2.78], [b, (o.n / 256) * Math.PI * 2, 2.48]].forEach(([text, dir, h]) => { if (!text) return; const w = Math.min(2.1, Math.max(1.05, 0.3 + String(text).length * 0.085)), r = dir as number; d.labels.push({ x: x + Math.sin(r) * (w / 2 + 0.03), y: y + (h as number), z: z + Math.cos(r) * (w / 2 + 0.03), ry: r + Math.PI / 2, w, h: 0.27, text: String(text), style: 'street', sign }); }); break;
      }
      case T.ampel: col(x, z, 0.14, 4.6, y, { pole: { kind: 'signal', i: d.signals.length } }); d.signals.push({ x, z, y, dx: -Math.sin(ry), dz: -Math.cos(ry), ...(o.n && { arm: true }) }); break;
      case T.bank: {
        const n0 = d.props.length; withModel(d, 'Bank', x, y, z, ry, (b) => b(0, 0, 0, 1.4, 0.5, 0.6, 0x7a5a3a)); col(x, z, 0.42, 0.9, y, { br: [n0, d.props.length], bench: true });
        for (const a of [-0.45, 0.45]) d.seats!.push({ x: x + Math.cos(ry) * a - Math.sin(ry) * 0.1, z: z - Math.sin(ry) * a - Math.cos(ry) * 0.1, ry }); break;
      }
      case T.papierkorb: kit('Muelleimer', x, y, z, ry, 0.25, 0.95, (b) => b(0, 0, 0, 0.45, 0.95, 0.45, 0x5b6266, 'cyl')); break;
      case T.hydrant: kit('Hydrant', x, y, z, ry, 0.2, 0.8, (b) => b(0, 0, 0, 0.3, 0.8, 0.3, 0xb8301c, 'hydrant')); break;
      case T.poller: col(x, z, 0.12, 0.95, y, { br: [d.props.length, d.props.length + 1] }); d.props.push({ x, y, z, w: 0.14, h: 0.95, d: 0.14, color: 0x3b4044, shape: 'cyl' }); break;
      case T.fahrradstaender: { const n = Math.min(12, Math.max(2, Math.round(o.n / 2))); for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.9, px = x + Math.cos(ry) * a, pz = z - Math.sin(ry) * a, py = Y(px - ox, pz - oz); if (beside(ways, (px - ox) * 100, (pz - oz) * 100, 130) || inCourt(px, pz)) continue; /* nie mitten auf dem Weg */ kit('Radbuegel', px, py, pz, ry, 0.12, 0.85, (b) => b(0, 0, 0, 0.06, 0.85, 0.6, 0x8b9196)); d.furniture![d.furniture!.length - 1].reach = 2.4; if (hash(px, pz) < 0.45) d.furniture!.push({ model: hash(pz, px) < 0.5 ? 'Stadtrad' : 'Stadtrad-blau', x: px + Math.cos(ry) * 0.25, y: py, z: pz - Math.sin(ry) * 0.25, ry, br: [d.props.length - 1, d.props.length] }); } break; }
      case T.haltestelle:
        if (o.n) { kit('Wartehaus', x, y, z, ry, 0, 0, (b) => { b(0, 2.3, 0, 3.2, 0.12, 1.5, 0x5a6470); b(0, 0, -0.6, 3, 2.3, 0.06, 0x8a9ba4, 'glass'); }); for (const a of [-1.2, -0.4, 0.4, 1.2]) col(x + Math.cos(ry) * a - Math.sin(ry) * 0.6, z - Math.sin(ry) * a - Math.cos(ry) * 0.6, 0.35, 2.4, y); }
        else kit('Haltestelle', x, y, z, ry, 0.1, 2.6, (b) => b(0, 0, 0, 0.1, 2.6, 0.1, 0x8c9299, 'cyl')); break;
      case T.briefkasten: kit('Briefkasten', x, y, z, ry, 0.3, 1.3, (b) => b(0, 0, 0, 0.5, 1.3, 0.4, 0xe8b400)); break;
      case T.litfass: kit('Litfass', x, y, z, ry, 0.75, 3.4, (b) => b(0, 0, 0, 1.4, 3.4, 1.4, 0xb8b2a4, 'cyl')); break;
      case T.container: kit('Altglas', x, y, z, ry, 1.1, 1.5, (b) => { b(-0.62, 0, 0, 1.04, 1.5, 1.04, 0x2d5835, 'cyl'); b(0.62, 0, 0, 1.04, 1.5, 1.04, 0x9d9b96, 'cyl'); }); break;
      case T.schaltkasten: kit('Verteiler', x, y, z, ry, 0.5, 1.2, (b) => b(0, 0, 0, 1.0, 1.2, 0.4, 0x7d8580)); break;
      case T.automat: kit('Parkautomat', x, y, z, ry, 0.25, 1.6, (b) => b(0, 0, 0, 0.35, 1.6, 0.3, 0x4a5a6a)); break;
      case T.stellplatz: if (hash(x, z, 3) < (o.n ? 0.62 : 0.78)) d.parking.push({ x, z, y, heading: ry, id: `${PARK_ID}${Math.round(x * 10)},${Math.round(z * 10)}`, seed: Math.floor(hash(x, z, 9) * 9973), len: 5.2 }); break;
      case T.fahne: d.props.push({ x, y, z, w: 0.12, h: 8, d: 0.12, color: 0xd8dadb, shape: 'cyl' }); col(x, z, 0.1, 8, y); break;
      case T.mal: { const { form, s } = malLesen(o.n), m = MALE[form]; male.push({ form, x, y, z, ry, s }); if (m[1]) col(x, z, m[1] * s, m[2] * s, y); break; }
    }
  }
  for (const l of t.lines) { // Mauern, Zäune und Hecken halten auf: Kreise in dichter Folge
    if (l.kind !== LineKind.mauer && l.kind !== LineKind.zaun && l.kind !== LineKind.hecke) continue; const p = split(l.pts.map((v) => v / 100), 0.7), r = l.kind === LineKind.hecke ? Math.max(0.3, l.b / 200) : 0.3, hgt = l.a / 100;
    for (let i = 0; i < p.length; i += 2) col(ox + p[i], oz + p[i + 1], r, hgt, Y(p[i], p[i + 1]));
  }
  return d;
}
