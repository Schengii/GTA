import { CELL, BLOCK, CHUNK_CELLS } from './dims';
import { filterProps } from './propFilter';
import { RAIL_J, RAIL_Z } from './rail';
/** Südende des Gleisdamms: der Damm bleibt so breit wie zur Zeit der drei Gleise (der Fluss ändert sich nicht). */
const RAIL_Z_LAST = RAIL_Z + 18;
import { special } from './specials';
import type { ChunkData, Prop } from './city';

/**
 * Stadtfluss: Eine Blockspalte (Spalte RIVER_I) von RIVER_J0 bis RIVER_J1 gehört dem Fluss. Das Flussbett ist abgesenkt: Asphalt und
 * Gehweg sind dort im Shader ausgespart (`RIVER_HOLE` in render/materials.ts), man sieht die Meeresfläche auf `SEA_LEVEL`. Die
 * Querstraßen sind Bogenbrücken, unter denen das Wasser durchläuft (`riverBridge`). Kaimauern, Treppen, Geländer, Bögen und Boote
 * zeichnet `world/riverScene.ts` (nachgeladen); hier stehen Maße, Hindernisse, Bodenhöhe, Balustraden und die Promenade.
 * Die Bahn quert den Fluss im Block RAIL_J auf ihrem Damm. Alles deterministisch ohne Zufallsstrom (kommt nach der übrigen Stadt).
 */
export const RIVER_I = 6;
export const RIVER_J0 = -9;
export const RIVER_J1 = 9;
/** Wasserbreite (m), mittig im Block. */
export const RIVER_W = 30;
/** Abstand der Brüstungen zur Blockkante: dazwischen liegen Gehweg und Brückenzufahrt (Fußgängerknoten bei 0,75 m). */
export const BRIDGE_INSET = 2.8;
const H = 0.25;
/** Halbe Breite des Einstiegs in der Kaimauer, Länge und Steigung der Treppe ins Wasser (m). */
export const STEP_HALF = 2.4, STEP_LEN = 2.8, STEP_SLOPE = 0.8;
/** Bodenhöhe im Fluss: tief genug zum Schwimmen (`SEA_LEVEL` − 0,7). */
export const RIVER_FLOOR = -2.2;
/** Blöcke mit offener Bogenbrücke zum nächsten Block (nicht am Gleisdamm und nicht am Flussende). */
export const riverBridge = (j: number) => j >= RIVER_J0 && j < RIVER_J1 && j !== RAIL_J;

/** Wasserfläche im Weltraum: x-Bereich und z-Bereich eines Flussblocks j (ohne Brückenzufahrten). */
export function riverBlockWater(j: number) {
  const bx = RIVER_I * CELL, bz = j * CELL;
  return { x0: bx + (BLOCK - RIVER_W) / 2, x1: bx + (BLOCK + RIVER_W) / 2, z0: bz + BRIDGE_INSET, z1: bz + BLOCK - BRIDGE_INSET };
}

/** Liegt (x, z) im Wasser (nicht auf Brücken und nicht im Gleisdamm)? */
export function inCityRiver(x: number, z: number): boolean {
  const j = Math.floor(z / CELL);
  if (j < RIVER_J0 || j > RIVER_J1) return false;
  const w = riverBlockWater(j);
  if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) return false;
  return !(j === RAIL_J && z > RAIL_Z - 3.4 && z < RAIL_Z_LAST + 3.4);
}

/** Alle Wasserblöcke (für die Karte). */
export function riverBlocks() {
  const out: { x0: number; x1: number; z0: number; z1: number }[] = [];
  for (let j = RIVER_J0; j <= RIVER_J1; j++) {
    const w = riverBlockWater(j);
    if (j === RAIL_J) { out.push({ ...w, z1: RAIL_Z - 3.4 }); if (w.z1 > RAIL_Z_LAST + 4.4) out.push({ ...w, z0: RAIL_Z_LAST + 3.4 }); } else out.push(w);
  }
  return out;
}

/** Boden des Flusses an (x, z): Treppe, Wasser oder (für Schwimmer, `y` unter der Fahrbahn) unter den Brücken; null = fester Boden. */
export function riverGround(x: number, z: number, y = Infinity): number | null {
  const bx = RIVER_I * CELL, x0 = bx + (BLOCK - RIVER_W) / 2, x1 = x0 + RIVER_W;
  if (x < x0 || x > x1) return null;
  const j = Math.floor(z / CELL);
  if (!inCityRiver(x, z)) return y < -0.6 && ((z - j * CELL > BLOCK / 2 && riverBridge(j)) || (z - j * CELL < BLOCK / 2 && riverBridge(j - 1) && j <= RIVER_J1)) ? RIVER_FLOOR : null;
  const w = riverBlockWater(j), zm = (w.z0 + (j === RAIL_J ? RAIL_Z - 3.4 : w.z1)) / 2, d = Math.min(x - x0, x1 - x);
  return Math.abs(z - zm) < STEP_HALF && d < STEP_LEN ? Math.max(RIVER_FLOOR, H - d * STEP_SLOPE) : RIVER_FLOOR;
}

export function carveRiver(data: ChunkData, cx: number, cz: number) {
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color } as Prop);
  const i = RIVER_I;
  if (Math.floor(i / CHUNK_CELLS) !== cx) return;
  for (let b = 0; b < CHUNK_CELLS; b++) {
    const j = cz * CHUNK_CELLS + b;
    if (j < RIVER_J0 || j > RIVER_J1) continue;
    const bx = i * CELL, bz = j * CELL, mx = bx + BLOCK / 2, mz = bz + BLOCK / 2;
    const m = 1.2;
    const inside = (x: number, z: number) => x > bx + m && x < bx + BLOCK - m && z > bz + m && z < bz + BLOCK - m;
    const rail = j === RAIL_J; // der Gleisdamm wurde schon freigeräumt und bleibt erhalten
    if (!rail) {
      data.buildings = data.buildings.filter((o) => !inside(o.x, o.z));
      data.towers = data.towers.filter((o) => !inside(o.x, o.z));
      data.roofs = data.roofs.filter((o) => !inside(o.x, o.z));
      data.trims = data.trims.filter((o) => !inside(o.x, o.z));
      data.gables = data.gables.filter((o) => !inside(o.x, o.z));
      data.antennas = data.antennas.filter((o) => !inside(o.x, o.z));
      data.awnings = data.awnings.filter((o) => !inside(o.x, o.z));
      data.shops = data.shops.filter((o) => !inside(o.x, o.z));
      data.parking = data.parking.filter((o) => !inside(o.x, o.z));
      data.trees = data.trees.filter((o) => !inside(o.x, o.z));
      filterProps(data, (o) => !inside(o.x, o.z));
      data.glows = data.glows.filter((o) => !inside(o.x, o.z));
      data.colliders = data.colliders.filter((o) => !inside(o.x, o.z));
      data.labels = data.labels.filter((o) => !inside(o.x, o.z));
      data.lamps = data.lamps.filter((o) => !inside(o.x, o.z));
      data.stations = (data.stations ?? []).filter((o) => !inside(o.x, o.z));
      for (const k of ['stalls', 'pumps', 'lit'] as const) if (data[k]) (data[k] as { x: number; z: number }[]) = data[k]!.filter((o: { x: number; z: number }) => !inside(o.x, o.z)); // sonst stünden dort Händler ohne Stand
    }
    const w = riverBlockWater(j);
    if (!rail) { // Promenade: Streifen um das Wasser herum
      const a = bx + 1, b = bx + BLOCK - 1, c = bz + 1, d = bz + BLOCK - 1;
      P((a + w.x0) / 2, H, mz, w.x0 - a, 0.04, d - c, 0xb3aa98); P((b + w.x1) / 2, H, mz, b - w.x1, 0.04, d - c, 0xb3aa98);
      P(mx, H, (c + w.z0) / 2, RIVER_W, 0.04, w.z0 - c, 0xb3aa98); P(mx, H, (d + w.z1) / 2, RIVER_W, 0.04, d - w.z1, 0xb3aa98);
    }
    const wm = (w.x0 + w.x1) / 2, ws = RIVER_W;
    const south = w.z1 > RAIL_Z_LAST + 4.4; // südlich des Damms bleibt bei drei Gleisen kein Wasser, nur die Mauer
    const zs: [number, number][] = rail ? [[w.z0, RAIL_Z - 3.4], ...(south ? [[RAIL_Z_LAST + 3.4, w.z1] as [number, number]] : [])] : [[w.z0, w.z1]];
    if (rail && !south) {
      P(wm, H, w.z1 + 0.35, ws + 1.4, 0.6, 0.7, 0x77746e);
      for (let x = w.x0 - 0.5; x <= w.x1 + 0.5; x += 1.2) data.colliders.push({ x, z: w.z1 + 0.35, r: 0.6, h: 1.0 });
    }
    for (const [z0, z1] of zs) {
      const zm = (z0 + z1) / 2;
      for (const sx of [w.x0 - 0.35, w.x1 + 0.35]) { // Geländer links und rechts (gezeichnet in riverScene.ts) mit einer Treppe in der Mitte
        const px = sx + Math.sign(sx - wm) * 0.75; // Poller: hält Autos von der Treppe fern
        P(px, H, zm, 0.26, 0.85, 0.26, 0x2e3338); data.colliders.push({ x: px, z: zm, r: 0.2, h: 0.9 });
        for (let z = z0 + 1; z < z1; z += 1.2) if (Math.abs(z - zm) > STEP_HALF + 0.3) data.colliders.push({ x: sx, z, r: 0.95, h: 0.8 });
      }
      for (const sz of [z0 - 0.35, z1 + 0.35]) { // Stirnseite = Brüstung der Brücke bzw. Gleisdamm
        if (rail && ((sz === z1 + 0.35 && z1 < RAIL_Z) || (sz === z0 - 0.35 && z0 > RAIL_Z_LAST))) { // Dammseite: nur niedrige Mauer
          P(wm, H, sz, ws + 1.4, 0.6, 0.7, 0x77746e);
        } else {
          // Steinerne Balustrade: Sockel, Docken, Abdeckung; Pfeilervorlagen an den Enden und in der Mitte
          const half = (ws + 1.4) / 2;
          special(data, { model: 'Flussbruecke', x: wm, y: 0, z: sz, ry: sz < zm ? 0 : Math.PI, color: 0xb3ab9a }, () => { // nahe: Modell mit Keilsteinen, Docken und Kandelabern
          P(wm, H, sz, ws + 1.4, 0.3, 0.7, 0x8c8a84);
          for (let x = wm - half + 0.6; x <= wm + half - 0.6; x += 0.7) if (Math.abs(x - wm) > 0.6 && half - Math.abs(x - wm) > 0.7) P(x, H + 0.3, sz, 0.18, 0.58, 0.18, 0xa9a69e); // Docken (Kästen: wenige Dreiecke)
          P(wm, H + 0.88, sz, ws + 1.6, 0.16, 0.85, 0xb7b3aa);
          for (const px of [wm - half + 0.3, wm, wm + half - 0.3]) { P(px, H, sz, 0.9, 1.2, 1.0, 0x9a978f); P(px, H + 1.2, sz, 1.05, 0.12, 1.15, 0xb7b3aa); }
          for (const px of [wm - half + 0.3, wm + half - 0.3]) { // Kandelaber an den Brückenenden
            data.props.push({ x: px, y: H + 1.32, z: sz, w: 0.16, h: 3.3, d: 0.16, color: 0x2e3338, shape: 'cyl' } as Prop);
            P(px, H + 4.55, sz, 0.42, 0.5, 0.42, 0x2e3338);
            data.glows.push({ x: px, y: H + 4.62, z: sz, w: 0.34, h: 0.36, d: 0.34, color: 0xffe2a0 });
          }
          });
        }
        for (let x = w.x0 - 0.5; x <= w.x1 + 0.5; x += 1.2) data.colliders.push({ x, z: sz, r: 0.95, h: 0.85, y: H + 0.15 }); // etwas höher: Schwimmer kommen unter der Brücke durch
      }
    }
    // Promenade: Laternen, Bänke, Bäume entlang beider Ufer (feste Abstände)
    for (const side of [-1, 1]) {
      const px = side < 0 ? w.x0 - 3.6 : w.x1 + 3.6;
      for (const t of [0.2, 0.5, 0.8]) {
        const z = bz + BLOCK * t;
        if (rail && z > RAIL_Z - 6 && z < RAIL_Z_LAST + 6) continue;
        data.lamps.push({ x: px, z });
      }
      for (const t of [0.35, 0.65]) {
        const z = bz + BLOCK * t;
        if (rail && z > RAIL_Z - 6 && z < RAIL_Z_LAST + 6) continue;
        P(px + side * 1.2, H, z, 0.6, 0.45, 1.8, 0x7a5a3a);
        P(px + side * 1.5, H + 0.45, z, 0.12, 0.45, 1.8, 0x7a5a3a);
        (data.furniture ??= []).push({ model: 'Bank', x: px + side * 1.2, y: H, z, ry: -side * Math.PI / 2, br: [data.props.length - 2, data.props.length] }); // Lehne zur Außenseite
      }
      for (const t of [0.12, 0.38, 0.62, 0.88]) {
        const z = bz + BLOCK * t;
        if (rail && z > RAIL_Z - 6 && z < RAIL_Z_LAST + 6) continue;
        data.trees.push({ x: px + side * 3.4, z, s: 0.9 + (t * 7 % 1) * 0.4, kind: 1 });
      }
    }
  }
}
