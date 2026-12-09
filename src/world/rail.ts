import { CELL, BLOCK, ROAD, CHUNK_CELLS } from './dims';
import { filterProps } from './propFilter';
import type { ChunkData, Prop } from './city';

/**
 * Bahnstrecke: Eine Blockreihe (Reihe RAIL_J) der Stadt gehört der Bahn. Die Gleise laufen in x-Richtung durch die Blöcke
 * und über die Nord-Süd-Straßen (Bahnübergänge). Alles hier ist reine Geometrie und Daten; Zug und Schranken stehen in trains/.
 */
export const RAIL_J = 4;
/** Erster und letzter Block (Index i) mit Gleisen. */
export const RAIL_I0 = -15;
export const RAIL_I1 = 15; // die kleinere Stadt (terrain.ts CITY_SCALE) reicht in Gleisrichtung von Block -15 bis 15
/** Gleismitte (z) und Block-Unterkante der Reihe. */
export const RAIL_Z = RAIL_J * CELL + BLOCK / 2;
/** x der Nord-Süd-Straßenmitte rechts vom Block i. */
export const gapX = (i: number) => i * CELL + BLOCK + ROAD / 2;
/** Bahnhöfe: Blockindex, Name. */
export const STATIONS: { i: number; name: string }[] = [
  { i: -14, name: 'Westend' },
  { i: 0, name: 'Hauptbahnhof' },
  { i: 14, name: 'Ostbahnhof' },
];
/** Mitte des Bahnsteigblocks (x). */
export const stationX = (s: { i: number }) => s.i * CELL + BLOCK / 2;
/** Gleis liegt auf Gehwegniveau. */
export const RAIL_H = 0.25;
/** Schrankenstandort: Abstand der Haltelinie von der Gleismitte (m). */
export const STOP_LINE = 6.5;

/** Zustand für den Verkehr: welche Bahnübergänge (Index k = Straße rechts von Block k) gerade geschlossen sind. */
export const railState = {
  closed: new Set<number>(),
  /** Wagen (Mitte x, halbe Länge) und Tempo/Richtung des Zuges, vom TrainSystem gesetzt (für Fußgänger). */
  cars: [] as { x: number; hl: number }[],
  speed: 0,
  dir: 1,
};

/**
 * Muss ein Fußgänger an (x, z) vor dem Gleisband warten? Ja, wenn er auf das Band zugeht (dzToward = Vorzeichen seiner z-Bewegung
 * zum Gleis hin) und dort ein Wagen steht oder in wenigen Sekunden vorbeikommt. Wer schon auf dem Band steht, geht weiter.
 */
export function pedMustWaitForTrain(x: number, z: number, dzToward: number, cars = railState.cars, speed = railState.speed): boolean {
  if (cars.length === 0 || dzToward === 0) return false;
  const off = Math.abs(z - RAIL_Z);
  if (off < 2.6 || off > 8) return false; // auf dem Band: weitergehen; weit weg: noch kein Grund
  if ((RAIL_Z - z) * dzToward <= 0) return false; // läuft vom Gleis weg
  const reach = Math.abs(speed) > 1.5 ? Math.abs(speed) * 3 : 0; // fahrender Zug: Vorlauf von etwa drei Sekunden
  return cars.some((c) => Math.abs(x - c.x) < c.hl + 1 + reach);
}

/** Abstand (m) bis zur Haltelinie vor einem geschlossenen Bahnübergang in Fahrtrichtung (dx, dz), sonst null. */
export function railStopDistance(x: number, z: number, _dx: number, dz: number): number | null {
  if (dz === 0 || railState.closed.size === 0) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (Math.abs(x - gapX(k)) > ROAD / 2 + 1 || !railState.closed.has(k)) return null;
  const d = (RAIL_Z - z) * dz - STOP_LINE;
  return d > 0 && d < 70 ? d : null;
}

/** Index des Bahnübergangs (rechts von Block k), falls (x, z) im Übergangsbereich liegt. */
export function crossingAt(x: number, z: number): number | null {
  if (Math.abs(z - RAIL_Z) > STOP_LINE) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (k < RAIL_I0 || k >= RAIL_I1 || Math.abs(x - gapX(k)) > ROAD / 2) return null;
  return k;
}

const onTrack = (i: number, j: number) => j === RAIL_J && i >= RAIL_I0 && i <= RAIL_I1;

/**
 * Macht aus den Blöcken der Bahnreihe Gleisbett: räumt Häuser, Läden und Bäume ab und setzt Schotter, Schwellen, Schienen,
 * Oberleitung, Bahnsteige und Bahnhofsgebäude (kein Zufallsstrom, alles aus der Lage). Läuft nach der normalen Erzeugung,
 * damit die übrige Stadt unverändert bleibt.
 */
export function carveRail(data: ChunkData, cx: number, cz: number) {
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color } as Prop);
  const H = RAIL_H;
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
      if (!onTrack(i, j)) continue;
      const bx = i * CELL, bz = j * CELL, zc = bz + BLOCK / 2;
      const m = 1.2;
      const inside = (x: number, z: number) => x > bx + m && x < bx + BLOCK - m && z > bz + m && z < bz + BLOCK - m;
      data.buildings = data.buildings.filter((o) => !inside(o.x, o.z));
      data.towers = data.towers.filter((o) => !inside(o.x, o.z));
      data.roofs = data.roofs.filter((o) => !inside(o.x, o.z));
      data.trims = data.trims.filter((o) => !inside(o.x, o.z));
      data.gables = data.gables.filter((o) => !inside(o.x, o.z));
      data.antennas = data.antennas.filter((o) => !inside(o.x, o.z));
      data.awnings = data.awnings.filter((o) => !inside(o.x, o.z));
      data.shops = data.shops.filter((o) => !inside(o.x, o.z) && !(o.x > bx && o.x < bx + BLOCK && o.z > bz - 1 && o.z < bz + BLOCK + 1));
      data.parking = data.parking.filter((o) => !inside(o.x, o.z));
      data.trees = data.trees.filter((o) => !inside(o.x, o.z));
      filterProps(data, (o) => !inside(o.x, o.z));
      data.glows = data.glows.filter((o) => !inside(o.x, o.z));
      data.colliders = data.colliders.filter((o) => !inside(o.x, o.z));
      data.labels = data.labels.filter((o) => !inside(o.x, o.z));
      for (const bl of data.blocks) if (Math.abs(bl.x - (bx + BLOCK / 2)) < 1 && Math.abs(bl.z - zc) < 1) bl.park = false;

      // Gleisbett: Schotter in zwei Lagen (Bettung, Krone), Betonschwellen, Schienen aus Fuß, Steg und blankem Kopf
      P(bx + BLOCK / 2, H, zc, BLOCK - 2, 0.12, 5.6, 0x55504a);
      P(bx + BLOCK / 2, H + 0.12, zc, BLOCK - 2, 0.08, 3.7, 0x6a655d);
      for (const s of [-1, 1]) P(bx + BLOCK / 2, H + 0.12, zc + s * 2.3, BLOCK - 2, 0.03, 0.9, 0x5f5a53);
      for (let t = bx + 1.0; t < bx + BLOCK - 0.6; t += 1.2) P(t, H + 0.17, zc, 0.28, 0.1, 2.6, 0x8e8b85);
      for (const s of [-0.72, 0.72]) {
        P(bx + BLOCK / 2, H + 0.27, zc + s, BLOCK - 1, 0.02, 0.15, 0x55595e);
        P(bx + BLOCK / 2, H + 0.29, zc + s, BLOCK - 1, 0.04, 0.05, 0x6e7378);
        P(bx + BLOCK / 2, H + 0.33, zc + s, BLOCK - 1, 0.03, 0.08, 0xc3c7cc);
      }
      // Oberleitung: Doppel-T-Masten wechselseitig alle 24 m auf Betonfundament, Ausleger aus zwei Rohren mit Isolator,
      // Tragseil mit Durchhang (in Stufen) und Hängern, Fahrdraht
      for (const [k, t] of [[0, 8], [1, 32]] as const) {
        const side = k === 0 ? -1 : 1, mz = zc + side * 3.6, mx = bx + t;
        P(mx, H, mz, 0.7, 0.35, 0.7, 0x9a978f);
        for (const f of [-0.11, 0.11]) P(mx + f, H + 0.35, mz, 0.04, 6.7, 0.26, 0x5e646b);
        P(mx, H + 0.35, mz, 0.2, 6.7, 0.04, 0x5e646b);
        P(mx, H + 6.25, mz - side * 1.9, 0.09, 0.09, 3.8, 0x6a7077); // oberes Rohr (Tragseil)
        P(mx, H + 5.62, mz - side * 1.9, 0.07, 0.07, 3.8, 0x6a7077); // unteres Rohr (Fahrdraht)
        P(mx, H + 5.62, zc, 0.06, 0.7, 0.06, 0x6a7077); // Stütze am Rohrende
        P(mx, H + 6.1, mz - side * 0.45, 0.16, 0.3, 0.16, 0x7b3e2a); // Isolator
        P(mx, H + 5.5, mz - side * 0.45, 0.14, 0.26, 0.14, 0x7b3e2a);
        data.colliders.push({ x: mx, z: mz, r: 0.35, h: 7 });
      }
      P(bx + BLOCK / 2, H + 5.5, zc, BLOCK - 1, 0.05, 0.05, 0x22262a);
      { // Tragseil zwischen den Masten (t = 8 → 32 → 8 im Nachbarblock), Durchhang 0,5 m
        const spans: [number, number][] = [[bx + 8, bx + 32]];
        if (i < RAIL_I1) spans.push([bx + 32, bx + CELL + 8]);
        if (i > RAIL_I0) spans.push([bx - CELL + 32, bx + 8]);
        for (const [a, b] of spans) {
          const n = 12;
          for (let q = 0; q < n; q++) {
            const x0 = a + ((b - a) * q) / n, x1 = a + ((b - a) * (q + 1)) / n, xm = (x0 + x1) / 2;
            if (xm < bx || xm >= bx + CELL) continue; // jeder Block zeichnet nur seinen Teil (inkl. Bahnübergang rechts)
            const u = (xm - a) / (b - a), y = H + 6.25 - 0.5 * (1 - (2 * u - 1) ** 2);
            P(xm, y, zc, x1 - x0 + 0.02, 0.04, 0.04, 0x22262a);
            if (q > 0) P(x0, H + 5.55, zc, 0.02, y - H - 5.55, 0.02, 0x22262a); // Hänger
          }
        }
      }

      // Bahnübergang über die Straße rechts des Blocks: Decke, Schienen, Warnkreuze an den Gehwegkanten
      if (i < RAIL_I1) {
        const gx = bx + BLOCK + ROAD / 2;
        P(gx, 0, zc, ROAD, H + 0.08, 5.8, 0x2a2c2f);
        for (const s of [-1.6, 1.6]) P(gx, H + 0.08, zc + s, ROAD, 0.02, 0.5, 0x45484c); // Gummiplatten am Rand
        for (const s of [-0.72, 0.72]) { P(gx, H + 0.08, zc + s, ROAD, 0.25, 0.1, 0x6e7378); P(gx, H + 0.33, zc + s, ROAD, 0.03, 0.08, 0xc3c7cc); }
        P(gx, H + 5.5, zc, ROAD + 0.2, 0.05, 0.05, 0x22262a); // Fahrdraht über den Übergang
        for (const [px, pz] of [[bx + BLOCK - 0.6, zc - STOP_LINE + 1.8], [bx + BLOCK + ROAD + 0.6, zc + STOP_LINE - 1.8]] as const) {
          P(px, H, pz, 0.12, 3.0, 0.12, 0xdddddd);
          data.colliders.push({ x: px, z: pz, r: 0.14, h: 3.0 });
          data.labels.push({ x: px, y: H + 2.6, z: pz, ry: pz < zc ? 0 : Math.PI, w: 0.95, h: 0.95, text: 'Zug', style: 'warn' });
        }
      } else { // Gleisende: Prellbock
        P(bx + BLOCK - 1.6, H + 0.1, zc, 0.5, 0.9, 3.2, 0xc4281c);
        P(bx + BLOCK - 1.6, H + 0.9, zc, 0.6, 0.12, 3.4, 0xf4f0e4);
      }
      if (i === RAIL_I0) P(bx + 1.6, H + 0.1, zc, 0.5, 0.9, 3.2, 0xc4281c);

      // Bahnhof: Bahnsteige, Dächer, Gebäude mit Schild, Bänke
      const st = STATIONS.find((s) => s.i === i);
      if (st) {
        for (const s of [-1, 1]) {
          P(bx + BLOCK / 2, H, zc + s * 3.9, 44, 0.05, 3.6, 0x9a968c);
          P(bx + BLOCK / 2, H + 0.05, zc + s * 2.3, 44, 0.01, 0.22, 0xe3c93a);
          P(bx + BLOCK / 2, H + 3.5, zc + s * 4.6, 44, 0.16, 5.2, 0x555b62);
          for (const lz of [-1.4, 1.4]) data.glows.push({ x: bx + BLOCK / 2, y: H + 3.38, z: zc + s * 4.6 + lz, w: 40, h: 0.06, d: 0.35, color: 0xdfe6ee }); // Lichtbänder unter dem Dach (die Unterseite wäre sonst schwarz)
          for (let t = bx + 4; t < bx + BLOCK - 2; t += 9) {
            P(t, H, zc + s * 6.6, 0.22, 3.5, 0.22, 0x4a5058);
            data.colliders.push({ x: t, z: zc + s * 6.6, r: 0.22, h: 3.5 });
          }
          for (const t of [10, 24, 38]) P(bx + t, H + 0.42, zc + s * 5.6, 1.7, 0.08, 0.45, 0x7a5a3a);
        }
        data.buildings.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34, d: 9, h: 7.5, color: 0xb8a58a });
        data.trims.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34.6, d: 9.6, y: H, h: 0.7, color: 0x6a5a48 });
        data.labels.push({ x: bx + BLOCK / 2, y: H + 5.6, z: zc - 17.5 + 4.7, ry: 0, w: 6.6, h: 0.9, text: st.name.toUpperCase(), style: 'shopdealer' });
        data.labels.push({ x: bx + BLOCK / 2 + 9, y: H + 2.9, z: zc - 6.7, ry: 0, w: 1.0, h: 1.0, text: 'Gleis 1', style: 'parking' });
        data.buildings.push({ x: bx + 38, z: zc + 16.5, w: 8, d: 5, h: 3.2, color: 0xd8c6a0 });
      }
    }
  }
}
