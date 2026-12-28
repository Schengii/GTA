import { CHUNK_SIZE } from './dims';
import { HW_ENG, HW_HALF, HW_X0, HW_Z, hwRest, hwVoll, ROAD_OFFSET, WILD_ROAD_SPACING, highwayHeight } from './terrain';
import type { ChunkData } from './city';
import type { HighwayModel } from './propShapes';

/** x-Positionen der Anschlussstellen: dort kreuzen die Nord-Süd-Landstraßen (Leitplanke und Mittelstreifen unterbrochen). */
const interchangeX = (x: number) => ROAD_OFFSET + Math.round((x - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;
const GAP = 15;

/** Leitplanke und Mittelstreifen stehen an der Stelle x (Mitte eines 6-m-Stücks). */
const railed = (x: number) => hwRest(x) >= 10 && x - HW_X0 > HW_ENG && Math.abs(x - interchangeX(x)) >= GAP;
/** Abstand der Schilderbrücken und Notrufsäulen von der Mitte der Anschlussstelle. */
const GANTRY = 60, SOS = 132;

/**
 * Ausstattung der Autobahn A1 in einem Wildnis-Chunk: Betonschutzwand, Schutzplanken (mit Kollision), Leitpfosten, Notrufsäulen und
 * Schilderbrücken an den Anschlussstellen. Die Quader stehen in der Ferne, nah ersetzen sie Modelle aus Blender (`furniture`).
 * Die Fahrbahn selbst malt der Gelände-Shader, die Höhe kommt aus terrain.ts (highwayHeight).
 */
export function addHighway(data: ChunkData, cx: number, cz: number) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  if (HW_Z + HW_HALF + 2 < z0 || HW_Z - HW_HALF - 2 > z0 + CHUNK_SIZE) return;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  /** Feines Modell für alle Quader, die `parts` setzt. */
  const M = (model: HighwayModel, x: number, y: number, z: number, ry: number, tilt: number, parts: () => void) => {
    const from = data.props.length; parts();
    (data.furniture ??= []).push({ model, x, y, z, ry, tilt: ry ? -tilt : tilt, br: [from, data.props.length] });
  };
  const STEP = 6;
  for (let xs = Math.ceil(x0 / STEP) * STEP; xs < x0 + CHUNK_SIZE; xs += STEP) {
    const x = xs + STEP / 2;
    if (!railed(x)) { // in der Verengung vor Bonn nur Leitpfosten am schmaleren Rand
      if (hwRest(x) > 0 && x - HW_X0 <= HW_ENG && xs % 24 === 0) for (const s of [-1, 1]) { const y = highwayHeight(x), z = HW_Z + s * (6.35 + 5 * hwVoll(x)); M('Leitpfosten', x, y, z, 0, 0, () => P(x, y, z, 0.1, 1.05, 0.15, 0xe9eae6)); }
      continue;
    }
    const y = highwayHeight(x), ya = highwayHeight(x - STEP / 2), yb = highwayHeight(x + STEP / 2), ym = (ya + yb) / 2, tilt = Math.atan2(yb - ya, STEP); // Modelle folgen der Steigung, Stöße ohne Stufe
    const west = !railed(x - STEP), east = !railed(x + STEP); // Ende zur Kreuzung hin
    M(west || east ? 'Schutzwand-Ende' : 'Schutzwand', x, ym, HW_Z, west ? Math.PI : 0, tilt, () => P(x, y, HW_Z, STEP + 0.05, 0.85, 0.55, 0xb9b9b4));
    for (const s of [-1, 1]) {
      const z = HW_Z + s * (HW_HALF - 0.2);
      M(east ? (s > 0 ? 'Planke-Ende-R' : 'Planke-Ende-L') : west ? (s > 0 ? 'Planke-Ende-L' : 'Planke-Ende-R') : 'Schutzplanke', x, ym, z, s > 0 ? 0 : Math.PI, tilt, () => {
        P(x, y + 0.45, z, STEP + 0.05, 0.35, 0.12, 0xaeb3b8);
        for (const dx of [-2.5, 2.5]) P(x + dx, y, z, 0.12, 0.8, 0.12, 0x70757a);
      });
      if (xs % 24 === 0) M('Leitpfosten', x, y, HW_Z + s * (HW_HALF + 0.35), 0, 0, () => P(x, y, HW_Z + s * (HW_HALF + 0.35), 0.1, 1.05, 0.15, 0xe9eae6));
    }
    for (const t of [-1.5, 1.5]) {
      data.colliders.push({ x: x + t, z: HW_Z, r: 0.5, h: 0.85, y });
      data.colliders.push({ x: x + t, z: HW_Z - HW_HALF + 0.2, r: 0.4, h: 0.8, y });
      data.colliders.push({ x: x + t, z: HW_Z + HW_HALF - 0.2, r: 0.4, h: 0.8, y });
    }
  }
  // Schilderbrücken kurz vor jeder Anschlussstelle, je Fahrtrichtung eine Tafel über der eigenen Fahrbahn
  for (let k = Math.floor((x0 - ROAD_OFFSET) / WILD_ROAD_SPACING) - 1; k <= Math.ceil((x0 + CHUNK_SIZE - ROAD_OFFSET) / WILD_ROAD_SPACING) + 1; k++) {
    const xr = ROAD_OFFSET + k * WILD_ROAD_SPACING;
    if (hwRest(xr) < 100) continue;
    for (const side of [-1, 1]) { // -1: vor der Ausfahrt für Ostverkehr, 1: für Westverkehr
      const xs = xr + side * SOS, zs = HW_Z - side * (HW_HALF + 1.4);
      if (xs >= x0 && xs < x0 + CHUNK_SIZE) {
        const y = highwayHeight(xs);
        M('Notrufsaeule', xs, y, zs, side < 0 ? 0 : Math.PI, 0, () => P(xs, y, zs, 0.4, 1.75, 0.3, 0xe8641a));
        data.colliders.push({ x: xs, z: zs, r: 0.35, h: 1.75, y });
      }
      const xg = xr + side * GANTRY;
      if (xg < x0 || xg >= x0 + CHUNK_SIZE) continue;
      const y = highwayHeight(xg), zp = HW_Z - side * 5.9; // Rechtsverkehr: nach Osten auf der Seite +z
      M('Schilderbruecke', xg, y, HW_Z, side < 0 ? 0 : Math.PI, 0, () => {
        for (const sd of [-1, 1]) {
          P(xg, y, HW_Z + sd * (HW_HALF + 1.2), 0.9, 7.4, 0.25, 0x868c91);
          data.colliders.push({ x: xg, z: HW_Z + sd * (HW_HALF + 1.2), r: 0.6, h: 7.5, y });
        }
        for (const h of [6.18, 7.38]) P(xg, y + h, HW_Z, 0.9, 0.15, 2 * (HW_HALF + 1.2) + 0.2, 0x868c91);
        P(xg + side * 0.6, y + 5.55, zp, 0.15, 2.8, 9.4, 0x14499a);
      });
      const L = (dy: number, text: string) => data.labels.push({ x: xg + side * 0.71, y: y + dy, z: zp, ry: side * Math.PI / 2, w: 8.9, h: 1.26, text, style: 'motorway' });
      L(7.6, `A1:s:${side < 0 ? (xg < 0 ? 'Stadt · Ost' : 'Ost · Wüste') : xg < 0 ? 'Bonn' : 'Stadt · Bonn'}`);
      L(6.28, `${Math.abs(k) + 1}:r:Landstraße`);
    }
  }
}
