/**
 * Weitere Straßenmöbel auf dem Gehweg: Litfaßsäulen, Verteilerkästen, Parkscheinautomaten, Fahrradbügel und Blumenkübel.
 * Eigener Zufallsstrom und nur Anhängen an die Listen, damit die bestehende Stadtanordnung gleich bleibt. Jede Stelle wird gegen
 * vorhandene Hindernisse, Bäume, Masten, Ladentüren, Stellplätze und Gebäude geprüft; Brücken, Fluss und Bahn bleiben frei.
 */
import type { ChunkData, Prop, PropShape } from './city';
import { BLOCK, CELL, CHUNK_CELLS } from './dims';
import { hashCoords, makeRng } from './rng';
import type { StreetModel } from './propShapes';
import { overpassHeight } from './overpass';
import { footbridgeHeight } from './footbridge';
import { inCityRiver } from './river';
import { RAIL_J } from './rail';

/** Gehweg-Oberkante (wie `SIDEWALK_H` in city.ts; hier eigen, damit kein Ringbezug zur Laufzeit entsteht). */
const H = 0.25;
/** Abstand der Möbelreihe zur Bordsteinkante (m ins Blockinnere) und Mindestabstände. */
export const FURNITURE = { curb: 0.4, mid: 0.9, back: 1.15, clear: 0.9, shop: 3.5, park: 5, building: 0.4 };

/** Farben der Plakate auf Litfaßsäulen (dunkel gewählt, Props werden aufgehellt). */
const POSTERS = [0xb5302a, 0x2f6fb5, 0xd9a21f, 0x3f8f4a, 0x8a3fb5, 0xd9661e];

/** Prüfung, ob der Kreis (x, z, r) auf dem Gehweg frei ist (auch für `walkways.ts`). */
export const clearSpot = (data: ChunkData) => (x: number, z: number, r: number) => {
  if (overpassHeight(x, z) > 0 || footbridgeHeight(x, z) > 0 || inCityRiver(x, z)) return false;
  for (const c of data.colliders) if (c.r > 0 && !c.bench && Math.hypot(c.x - x, c.z - z) < c.r + r + FURNITURE.clear * 0.5) return false; // Bänke zählen nicht: die Anordnung bleibt wie vor ihrer Hitbox
  for (const t of data.trees) if (Math.hypot(t.x - x, t.z - z) < r + 1.0) return false;
  for (const l of data.lamps) if (Math.hypot(l.x - x, l.z - z) < r + 1.0) return false;
  for (const s of data.signals) if (Math.hypot(s.x - x, s.z - z) < r + 1.0) return false;
  for (const s of data.shops) if (Math.hypot(s.x - x, s.z - z) < r + FURNITURE.shop) return false;
  for (const p of data.parking) if (Math.hypot(p.x - x, p.z - z) < r + FURNITURE.park) return false;
  for (const b of data.buildings) if (Math.abs(b.x - x) < b.w / 2 + r + FURNITURE.building && Math.abs(b.z - z) < b.d / 2 + r + FURNITURE.building) return false;
  return true;
};

export function furnishStreets(data: ChunkData, cx: number, cz: number) {
  const fr = makeRng(hashCoords(cx - 2297, cz + 6151));
  const SIDES = [
    { alongX: false, inward: -1, edgeAt: BLOCK },
    { alongX: false, inward: 1, edgeAt: 0 },
    { alongX: true, inward: -1, edgeAt: BLOCK },
    { alongX: true, inward: 1, edgeAt: 0 },
  ];
  const free = clearSpot(data);
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const bx = (cx * CHUNK_CELLS + a) * CELL, bz = (cz * CHUNK_CELLS + b) * CELL;
      if (cz * CHUNK_CELLS + b === RAIL_J) continue; // Gleisbett (carveRail räumt ohnehin ab)
      for (const sd of SIDES) {
        const t0 = sd.alongX ? bx : bz, edge = (sd.alongX ? bz : bx) + sd.edgeAt;
        const pt = (t: number, inset: number) => (sd.alongX ? { x: t0 + t, z: edge + sd.inward * inset } : { x: edge + sd.inward * inset, z: t0 + t });
        /** Quader in Kantenkoordinaten (along entlang der Kante, across quer). */
        const put = (t: number, inset: number, y: number, along: number, across: number, h: number, color: number, shape?: PropShape) => {
          const p = pt(t, inset);
          const o: Prop = sd.alongX ? { x: p.x, y, z: p.z, w: along, h, d: across, color } : { x: p.x, y, z: p.z, w: across, h, d: along, color };
          if (shape) o.shape = shape;
          data.props.push(o);
        };
        const col = (t: number, inset: number, r: number, h: number, br?: [number, number]) => { const p = pt(t, inset); data.colliders.push(br ? { x: p.x, z: p.z, r, h, br } : { x: p.x, z: p.z, r, h }); };
        /** Feines Modell für die Props ab `from`. */
        const model = (name: StreetModel, t: number, inset: number, from: number) => (data.furniture ??= []).push({ model: name, ...pt(t, inset), y: H, ry: sd.alongX ? (sd.inward < 0 ? 0 : Math.PI) : -sd.inward * Math.PI / 2, br: [from, data.props.length] });
        /** Sucht eine freie Stelle entlang der Kante (bis zu drei Versuche); gibt t zurück oder null. */
        const spot = (inset: number, r: number, len = 0) => {
          for (let k = 0; k < 3; k++) {
            const t = 6 + fr() * (BLOCK - 12);
            const ok = len > 0 ? [-len / 2, 0, len / 2].every((d) => free(pt(t + d, inset).x, pt(t + d, inset).z, r)) : free(pt(t, inset).x, pt(t, inset).z, r);
            if (ok) return t;
          }
          return null;
        };

        if (fr() < 0.05) { // Litfaßsäule: Sockel, Säule mit Plakatband, Gesims und Kuppel
          const t = spot(FURNITURE.mid, 0.6);
          if (t !== null) {
            const c = POSTERS[Math.floor(fr() * POSTERS.length)], n0 = data.props.length;
            put(t, FURNITURE.mid, H, 1.15, 1.15, 0.3, 0x4a4d50, 'cyl');
            put(t, FURNITURE.mid, H + 0.3, 1.0, 1.0, 2.2, 0xd8d2c0, 'cyl');
            put(t, FURNITURE.mid, H + 0.9, 1.03, 1.03, 1.2, c, 'cyl');
            put(t, FURNITURE.mid, H + 2.5, 1.2, 1.2, 0.12, 0x2f5a3a, 'cyl');
            put(t, FURNITURE.mid, H + 2.62, 0.8, 0.8, 0.22, 0x2f5a3a, 'cyl');
            model('Litfass', t, FURNITURE.mid, n0);
            col(t, FURNITURE.mid, 0.55, 2.9);
          }
        }
        if (fr() < 0.1) { // Verteilerkasten: grauer Schaltschrank mit Dachkante und Türfuge, hinten am Gehweg
          const t = spot(FURNITURE.back, 0.5);
          if (t !== null) {
            const n0 = data.props.length;
            put(t, FURNITURE.back, H, 0.9, 0.38, 1.15, 0x8d9194);
            put(t, FURNITURE.back, H + 1.15, 0.96, 0.44, 0.05, 0x5c6064);
            put(t, FURNITURE.back - 0.2, H + 0.12, 0.02, 0.01, 0.9, 0x4a4e52); // Türfuge zur Straße
            model('Verteiler', t, FURNITURE.back, n0);
            col(t, FURNITURE.back, 0.48, 1.2);
          }
        }
        if (fr() < 0.08) { // Parkscheinautomat am Bordstein: Mast, Gehäuse, Anzeige (zerbrechlich wie der Briefkasten)
          const t = spot(FURNITURE.curb, 0.25);
          if (t !== null) {
            const n0 = data.props.length;
            put(t, FURNITURE.curb, H, 0.1, 0.1, 1.0, 0x4a4f55, 'cyl');
            put(t, FURNITURE.curb, H + 0.95, 0.32, 0.24, 0.48, 0x2f5f9a);
            put(t, FURNITURE.curb - 0.13, H + 1.22, 0.18, 0.02, 0.12, 0x9fd8ff); // Anzeige zur Fahrbahn
            put(t, FURNITURE.curb - 0.13, H + 1.08, 0.08, 0.02, 0.05, 0x1a1a1a); // Münzschlitz
            model('Parkautomat', t, FURNITURE.curb, n0);
            col(t, FURNITURE.curb, 0.2, 1.45, [n0, data.props.length]);
          }
        }
        if (fr() < 0.05) { // Fahrradbügel: drei Anlehnbügel quer zum Gehweg
          const t = spot(FURNITURE.mid, 0.6, 1.8);
          if (t !== null) {
            for (const d of [-0.8, 0, 0.8]) {
              const n0 = data.props.length;
              for (const s of [-0.3, 0.3]) put(t + d, FURNITURE.mid + s, H, 0.06, 0.06, 0.8, 0x6d7378);
              put(t + d, FURNITURE.mid, H + 0.78, 0.06, 0.66, 0.06, 0x6d7378);
              model('Radbuegel', t + d, FURNITURE.mid, n0);
            }
            for (const d of [-0.8, 0.8]) col(t + d, FURNITURE.mid, 0.35, 0.85);
            col(t, FURNITURE.mid, 0.35, 0.85);
          }
        }
        if (fr() < 0.05) { // Blumenkübel: Betontrog mit Busch, als Paar
          const t = spot(FURNITURE.mid, 0.5, 2.4);
          if (t !== null) {
            const bloom = [0xb5302a, 0xd9a21f, 0x8a3fb5][Math.floor(fr() * 3)];
            for (const d of [-1.2, 1.2]) {
              const n0 = data.props.length;
              put(t + d, FURNITURE.mid, H, 0.85, 0.85, 0.55, 0x8a8680);
              put(t + d, FURNITURE.mid, H + 0.55, 0.92, 0.92, 0.05, 0x6f6c66); // Rand
              put(t + d, FURNITURE.mid, H + 0.5, 0.74, 0.74, 0.42, 0x2f5a26, 'cyl'); // Busch
              put(t + d, FURNITURE.mid, H + 0.9, 0.3, 0.3, 0.1, bloom);
              model('Kuebel', t + d, FURNITURE.mid, n0);
              col(t + d, FURNITURE.mid, 0.45, 1.0);
            }
          }
        }
      }
    }
  }
}
