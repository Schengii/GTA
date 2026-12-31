/**
 * Einzelne Dinge einer Bonner Kachel als gewöhnliche Chunk-Daten (`ChunkData`): Bäume, Laternen, Ampeln und Möbel laufen damit durch dieselben
 * Netze, Kollisionen und Trümmer wie in der Stadt. Hinderniskreise für Zäune, Mauern und Hecken stehen ebenfalls hier. Läuft im Hintergrund.
 */
import type { ChunkData, Collider } from '../world/city';
import type { StreetModel } from '../world/propShapes';
import { withModel, type PartBox } from '../world/playground';
import { CHUNK_SIZE } from '../world/dims';
import { type BonnTile, GARTENLINIE, LineKind, ThingKind as T } from './format';
import { dingLesen } from './gartendinge';
import { MALE, type Mal, malLesen } from './mal';
import { RN } from './buildGround';
import { type BonnCut, cutFloor, meshHeight } from './region';
import { split } from './buildGround';
import { inCourt } from './landmarks';
import { LEUCHTEN } from './leuchten';
import { imSchacht } from './ubahn';
import { tafeln, weiserMass } from './zeichen';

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
  /** Ort im Bauraum eines gedrehten Dings (`a` nach rechts, `b` nach vorn) in der Welt. */
  const ort = (x: number, z: number, ry: number, a: number, b: number): [number, number] => [x + Math.cos(ry) * a + Math.sin(ry) * b, z - Math.sin(ry) * a + Math.cos(ry) * b];
  /** Steht ein Mast hier auf der Fahrbahn oder näher als 40 cm an ihr? (Dort ist der Boden nicht aufgehöht.) */
  const fahrbahn = (x: number, z: number) => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => { const i = Math.floor((x + a - ox) * 2), j = Math.floor((z + b - oz) * 2); return i >= 0 && j >= 0 && i < RN && j < RN && !raise[j * RN + i]; });
  /** Haltestelle: Mast mit Tafel (Name und Linien, von beiden Fahrtrichtungen lesbar), mit `n` = 1 daneben eine Wartehalle mit Glaswänden und Bank. */
  const halt = (x: number, y: number, z: number, ry: number, n: number, text: string) => {
    if (n) {
      kit('Wartehalle', x, y, z, ry, 0, 0, (b) => b(0, 2.4, 0, 4.1, 0.14, 1.75, 0x2b2f34)); const glas = (a: number, b: number, w: number, q: number) => { const [gx, gz] = ort(x, z, ry, a, b); d.props.push({ x: gx, y: y + 0.16, z: gz, w, h: 2.1, d: q, color: 0x9fb2ba, shape: 'glass', ry }); }; glas(0, -0.65, 3.82, 0.02); for (const s of [-1, 1]) glas(s * 1.95, -0.15, 0.02, 0.9);
      for (const a of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) col(...ort(x, z, ry, a, -0.62), 0.2, 2.4, y); for (const s of [-1, 1]) for (const b of [-0.25, 0.1]) col(...ort(x, z, ry, s * 1.95, b), 0.16, 2.4, y); for (const a of [-1.2, -0.55, 0.1]) d.seats!.push({ x: ort(x, z, ry, a, -0.35)[0], z: ort(x, z, ry, a, -0.35)[1], ry });
    }
    const [mx, mz] = n ? ([[2.75, 0.45], [-2.75, 0.45], [2.45, -0.5], [-2.45, -0.5]].map(([a, b]) => ort(x, z, ry, a, b)).find(([a, b]) => !fahrbahn(a, b) && imSchacht(a, b, 0.4) < 0) ?? ort(x, z, ry, 1.6, -0.95)) : [x, z], my = n ? Y(mx - ox, mz - oz) : y, sign = d.colliders.length, n0 = d.props.length; withModel(d, 'Haltestellenmast', mx, my, mz, ry, (b) => b(0, 0, 0, 0.08, 3.1, 0.08, 0x6e7478, 'cyl')); col(mx, mz, 0.1, 3.1, my, { br: [n0, d.props.length], sign });
    if (text) for (const s of [-1, 1]) { const [tx, tz] = ort(mx, mz, ry, s * 0.016, 0.32); d.labels.push({ x: tx, y: my + 2.7, z: tz, ry: ry + (s * Math.PI) / 2, w: 0.52, h: 0.72, text: `halt:${text}`, style: 'tafel', sign }); }
  };
  for (const o of t.things) {
    const lx = o.x / 100, lz = o.z / 100, x = ox + lx, z = oz + lz, ry = (o.ry / 256) * Math.PI * 2, y = Y(lx, lz), v = hash(x, z); if (imSchacht(x, z, 0.25) >= 0) continue; // nichts auf den Treppen der U-Bahn
    switch (o.kind) {
      case T.laubbaum: case T.nadelbaum: {
        const blossom = o.kind === T.laubbaum && beside(cherry, o.x, o.z, 1100), s = Math.max(0.6, Math.min(4.6, (blossom ? 6.5 + v * 2 : o.n / 10) / TREE_H));
        d.trees.push({ x, z, s, kind: o.kind === T.laubbaum ? 1 : 0, y: y - 0.03, ...(blossom && { cherry: true as const }) }); col(x, z, 0.16 + s * 0.06, 2 * s, y); break;
      }
      case T.busch: { const s = o.n / 10; d.props.push({ x, y: y - 0.05, z, w: s * 1.3, h: s, d: s * 1.2, color: v < 0.5 ? 0x4d6b38 : 0x5d7a42, shape: 'bush', ry: v * 6.28 }); break; }
      case T.laterne: { const l = LEUCHTEN[o.n] ?? LEUCHTEN[0]; if (l.r) col(x, z, l.r, l.h, y, { pole: { kind: 'lamp', i: d.lamps.length } }); d.lamps.push({ x, z, y, ry: ry - Math.PI / 2, form: l.name }); break; }
      case T.schild: { // Mast mit zwei Straßennamen, jeder längs seiner Straße; `ry` und `n` sind die Richtungen der Straßen
        const [a, b] = (o.text ?? '').split('|'), sign = d.colliders.length; d.props.push({ x, y, z, w: 0.07, h: 2.95, d: 0.07, color: 0x8c9299, shape: 'cyl' }); col(x, z, 0.08, 2.9, y, { br: [d.props.length - 1, d.props.length], soft: 'sign', sign, plate: [0x123c7c, 1.6, 0.27] });
        [[a, ry, 2.78], [b, (o.n / 256) * Math.PI * 2, 2.48]].forEach(([text, dir, h]) => { if (!text) return; const w = Math.min(2.1, Math.max(1.05, 0.3 + String(text).length * 0.085)), r = dir as number; d.labels.push({ x: x + Math.sin(r) * (w / 2 + 0.03), y: y + (h as number), z: z + Math.cos(r) * (w / 2 + 0.03), ry: r + Math.PI / 2, w, h: 0.27, text: String(text), style: 'street', sign }); }); break;
      }
      case T.zeichen: { // Verkehrszeichen: Vorderseite nach `ry`; die Einbahntafel liegt längs der Straße und zeigt von beiden Seiten in ihre Richtung
        const q = tafeln(o.text ?? ''), sign = d.colliders.length, t0 = q.tafeln[0];
        if (t0.art === 'weis' || t0.art === 'portal') { // Vorwegweiser auf zwei Pfosten, Schilderbrücke über der Fahrbahn (dieses Ding ist ihr rechter Pfosten)
          const portal = t0.art === 'portal', breit = portal ? +t0.text.slice(7) / 10 : t0.w, dick = portal ? 0.32 : 0.09, hoch = portal ? 6.75 : q.mast;
          for (const a of portal ? [0, -breit] : breit > 1.4 ? [0.3 - breit / 2, breit / 2 - 0.3] : [0]) { const [px, pz] = ort(x, z, ry, a, 0), py = Math.min(y, Y(px - ox, pz - oz)), n = d.props.length; d.props.push({ x: px, y: py, z: pz, w: dick, h: y + hoch - py, d: dick, color: 0x8c9299, ry, ...(!portal && { shape: 'cyl' as const }) }); col(px, pz, portal ? 0.24 : 0.09, hoch, py, portal ? {} : { br: [n, n + 1], soft: 'sign', sign, plate: [t0.text[5] === 'b' ? 0x123c7c : t0.text[5] === 'w' ? 0xe8e8e2 : 0xf5bd0a, t0.w, t0.h] }); }
          if (portal) { const [bx, bz] = ort(x, z, ry, -breit / 2, -0.05); d.props.push({ x: bx, y: y + 6.1, z: bz, w: breit, h: 0.5, d: 0.3, color: 0x8c9299, ry }); }
          for (const t of q.tafeln.slice(portal ? 1 : 0)) { const [px, pz] = ort(x, z, ry, portal ? weiserMass(t.text.slice(5)).seitlich : 0, portal ? 0.2 : 0.06); d.labels.push({ x: px, y: y + (portal ? 5.15 + t.h / 2 : t.y), z: pz, ry, w: t.w, h: t.h, text: t.text, style: 'weiser', ...(!portal && { sign }) }); }
          break;
        }
        if (o.n === 1) { const [px, pz] = ort(x, z, ry, 0.36, 0.1); for (const p of q.tafeln) d.labels.push({ x: px, y: y + p.y, z: pz, ry, w: p.w, h: p.h, text: p.text, style: 'tafel' }); break; } // Tafel am Ampelmast, ohne eigenen Pfosten
        for (const s of t0.w > 1.2 ? [-t0.w * 0.3, t0.w * 0.3] : []) { const [px, pz] = ort(x, z, ry, s, 0); d.props.push({ x: px, y, z: pz, w: 0.065, h: q.mast, d: 0.065, color: 0x8c9299, shape: 'cyl' }); }
        if (t0.w <= 1.2) d.props.push({ x, y, z, w: 0.065, h: q.mast, d: 0.065, color: 0x8c9299, shape: 'cyl' }); col(x, z, 0.08, q.mast, y, { br: [d.props.length - 1, d.props.length], soft: 'sign', sign, plate: [t0.art === 'town' ? 0xf5bd0a : 0xe8e8e2, t0.w, t0.h] });
        const tafel = (r: number, p: (typeof q.tafeln)[number], text: string) => d.labels.push({ x: x + Math.sin(r) * 0.05, y: y + p.y, z: z + Math.cos(r) * 0.05, ry: r, w: p.w, h: p.h, text, style: 'tafel', sign });
        for (const p of q.tafeln) if (p.art === 'oneway') { tafel(ry + Math.PI / 2, p, 'oneway:l'); tafel(ry - Math.PI / 2, p, 'oneway:r'); } else tafel(ry, p, p.text); break;
      }
      case T.ampel: col(x, z, 0.14, 4.6, y, { pole: { kind: 'signal', i: d.signals.length } }); d.signals.push({ x, z, y, dx: -Math.sin(ry), dz: -Math.cos(ry), ...(o.n && { arm: true }) }); break;
      case T.bank: {
        const n0 = d.props.length; withModel(d, 'Bank', x, y, z, ry, (b) => b(0, 0, 0, 1.4, 0.5, 0.6, 0x7a5a3a)); col(x, z, 0.42, 0.9, y, { br: [n0, d.props.length], bench: true });
        for (const a of [-0.45, 0.45]) d.seats!.push({ x: x + Math.cos(ry) * a - Math.sin(ry) * 0.1, z: z - Math.sin(ry) * a - Math.cos(ry) * 0.1, ry }); break;
      }
      case T.papierkorb: kit('Muelleimer', x, y, z, ry, 0.25, 0.95, (b) => b(0, 0, 0, 0.45, 0.95, 0.45, 0x5b6266, 'cyl')); break;
      case T.hydrant: kit('Hydrant', x, y, z, ry, 0.2, 0.8, (b) => b(0, 0, 0, 0.3, 0.8, 0.3, 0xb8301c, 'hydrant')); break;
      case T.poller: kit('Poller-Bonn', x, y, z, ry, 0.12, 0.95, (b) => b(0, 0, 0, 0.1, 0.95, 0.1, 0x2c3a36, 'cyl')); break;
      case T.fahrradstaender: { const n = Math.min(12, Math.max(2, Math.round(o.n / 2))); for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.9, px = x + Math.cos(ry) * a, pz = z - Math.sin(ry) * a, py = Y(px - ox, pz - oz); if (beside(ways, (px - ox) * 100, (pz - oz) * 100, 130) || inCourt(px, pz) || imSchacht(px, pz, 0.4) >= 0) continue; /* nie mitten auf dem Weg */ kit('Radbuegel', px, py, pz, ry, 0.12, 0.85, (b) => b(0, 0, 0, 0.06, 0.85, 0.6, 0x8b9196)); d.furniture![d.furniture!.length - 1].reach = 2.4; if (hash(px, pz) < 0.45) d.furniture!.push({ model: hash(pz, px) < 0.5 ? 'Stadtrad' : 'Stadtrad-blau', x: px + Math.cos(ry) * 0.25, y: py, z: pz - Math.sin(ry) * 0.25, ry, br: [d.props.length - 1, d.props.length] }); } break; }
      case T.haltestelle:
        halt(x, y, z, ry, o.n, o.text ?? ''); break;
      case T.wegweiser: { // je Tafel eine Peilung: Sie ragt vom Mast in diese Richtung und ist von beiden Seiten zu lesen
        const [art, ...l] = (o.text ?? '').split('|'), sign = d.colliders.length; kit('Zeigermast', x, y, z, 0, 0.09, 3.3, (b) => b(0, 0, 0, 0.11, 3.3, 0.11, 0x3a3032, 'cyl')); d.colliders[sign].sign = sign;
        l.slice(0, 4).forEach((t, i) => { const [p, ziel, weit] = t.split(':'), a = (+p / 128) * Math.PI, bx = Math.sin(a), bz = Math.cos(a), r = Math.atan2(-bz, bx); for (const s of [0, 1]) { const q = r + s * Math.PI; d.labels.push({ x: x + bx * 0.64 + Math.sin(q) * 0.012, y: y + 3.15 - i * 0.25, z: z + bz * 0.64 + Math.cos(q) * 0.012, ry: q, w: 1.16, h: 0.18, text: `${s ? 'l' : 'r'}:${ziel}:${weit}${art === 'rad' ? ':rad' : ''}`, style: 'zeiger', sign }); } }); break;
      }
      case T.stadtplan: kit('Stadtplan', x, y, z, ry, 0.5, 2.1, (b) => b(0, 0.4, 0, 1.1, 1.6, 0.1, 0x3a4048)); break;
      case T.briefkasten: kit('Briefkasten', x, y, z, ry, 0.3, 1.3, (b) => b(0, 0, 0, 0.5, 1.3, 0.4, 0xe8b400)); break;
      case T.litfass: kit('Litfass', x, y, z, ry, 0.75, 3.4, (b) => b(0, 0, 0, 1.4, 3.4, 1.4, 0xb8b2a4, 'cyl')); break;
      case T.container: kit('Altglas', x, y, z, ry, 1.1, 1.5, (b) => { b(-0.62, 0, 0, 1.04, 1.5, 1.04, 0x2d5835, 'cyl'); b(0.62, 0, 0, 1.04, 1.5, 1.04, 0x9d9b96, 'cyl'); }); break;
      case T.schaltkasten: kit('Verteiler', x, y, z, ry, 0.5, 1.2, (b) => b(0, 0, 0, 1.0, 1.2, 0.4, 0x7d8580)); break;
      case T.automat: kit('Parkautomat', x, y, z, ry, 0.25, 1.6, (b) => b(0, 0, 0, 0.35, 1.6, 0.3, 0x4a5a6a)); break;
      case T.stellplatz: if (hash(x, z, 3) < (o.n ? 0.62 : 0.78)) d.parking.push({ x, z, y, heading: ry, id: `${PARK_ID}${Math.round(x * 10)},${Math.round(z * 10)}`, seed: Math.floor(hash(x, z, 9) * 9973), len: 5.2 }); break;
      case T.garten: { const { g, sx } = dingLesen(o.n); if (g.hart[0]) col(x, z, g.hart[0] * sx, g.hart[1], y); break; }
      case T.fahne: d.props.push({ x, y, z, w: 0.12, h: 8, d: 0.12, color: 0xd8dadb, shape: 'cyl' }); col(x, z, 0.1, 8, y); break;
      case T.mal: { const { form, s } = malLesen(o.n), m = MALE[form]; male.push({ form, x, y, z, ry, s }); if (m[1]) col(x, z, m[1] * s, m[2] * s, y); break; }
    }
  }
  for (const l of t.lines) { // Mauern, Zäune und Hecken halten auf: Kreise in dichter Folge
    if (l.kind !== LineKind.mauer && l.kind !== LineKind.zaun && l.kind !== LineKind.hecke || l.name === GARTENLINIE) continue; const p = split(l.pts.map((v) => v / 100), 0.7), r = l.kind === LineKind.hecke ? Math.max(0.3, l.b / 200) : 0.3, hgt = l.a / 100;
    for (let i = 0; i < p.length; i += 2) col(ox + p[i], oz + p[i + 1], r, hgt, Y(p[i], p[i + 1]));
  }
  return d;
}
