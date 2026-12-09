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
  { i: -1, name: 'Hauptbahnhof' },
  { i: 14, name: 'Ostbahnhof' },
];
/** Mitte des Bahnsteigblocks (x). */
export const stationX = (s: { i: number }) => s.i * CELL + BLOCK / 2;
/** Zweites Gleis: Abstand zum ersten (m). Zwischen beiden liegt am Bahnhof der Mittelbahnsteig. */
export const RAIL2_DZ = 9;
export const RAIL_Z2 = RAIL_Z + RAIL2_DZ;
/** Gleis liegt auf Gehwegniveau. */
export const RAIL_H = 0.25;
/** Schrankenstandort: Abstand der Haltelinie von der Gleismitte (m). */
export const STOP_LINE = 6.5;

/** Zustand für den Verkehr: welche Bahnübergänge (Index k = Straße rechts von Block k) gerade geschlossen sind. */
export const railState = {
  closed: new Set<number>(),
  /** Wagen (Mitte x, z, halbe Länge) und Tempo/Richtung der Züge, von den TrainSystemen gesetzt (für Fußgänger). */
  cars: [] as { x: number; z: number; hl: number }[],
  speed: 0,
  dir: 1,
  /** Zustand je Gleis; `mergeRailState` fasst zusammen. */
  parts: [] as { cars: { x: number; z: number; hl: number }[]; speed: number; dir: number; closed: Set<number> }[],
};
/** Fasst die Gleise zusammen: alle Wagen, geschlossene Übergänge (einer genügt), Tempo und Richtung des schnellsten Zuges. */
export function mergeRailState() {
  railState.cars = railState.parts.flatMap((p) => p?.cars ?? []);
  railState.closed.clear();
  let fast = { speed: 0, dir: 1 };
  for (const p of railState.parts) { if (!p) continue; for (const k of p.closed) railState.closed.add(k); if (p.speed >= fast.speed) fast = p; }
  railState.speed = fast.speed; railState.dir = fast.dir;
}

/**
 * Muss ein Fußgänger an (x, z) vor dem Gleisband warten? Ja, wenn er auf das Band zugeht (dzToward = Vorzeichen seiner z-Bewegung
 * zum Gleis hin) und dort ein Wagen steht oder in wenigen Sekunden vorbeikommt. Wer schon auf dem Band steht, geht weiter.
 */
export function pedMustWaitForTrain(x: number, z: number, dzToward: number, cars = railState.cars, speed = railState.speed): boolean {
  if (cars.length === 0 || dzToward === 0) return false;
  const off = Math.abs(z - (RAIL_Z + RAIL2_DZ / 2)), half = RAIL2_DZ / 2 + 1.5; // Gleisband beider Gleise
  if (off < half + 1.1 || off > half + 6.5) return false; // auf dem Band: weitergehen; weit weg: noch kein Grund
  if ((RAIL_Z + RAIL2_DZ / 2 - z) * dzToward <= 0) return false; // läuft vom Gleis weg
  const reach = Math.abs(speed) > 1.5 ? Math.abs(speed) * 3 : 0; // fahrender Zug: Vorlauf von etwa drei Sekunden
  return cars.some((c) => Math.abs(x - c.x) < c.hl + 1 + reach);
}

/** Abstand (m) bis zur Haltelinie vor einem geschlossenen Bahnübergang in Fahrtrichtung (dx, dz), sonst null. */
export function railStopDistance(x: number, z: number, _dx: number, dz: number): number | null {
  if (dz === 0 || railState.closed.size === 0) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (Math.abs(x - gapX(k)) > ROAD / 2 + 1 || !railState.closed.has(k)) return null;
  const d = (RAIL_Z - z) * dz - (dz > 0 ? STOP_LINE : STOP_LINE + RAIL2_DZ); // von Süden liegt die Haltelinie hinter dem zweiten Gleis
  return d > 0 && d < 70 ? d : null;
}

/** Index des Bahnübergangs (rechts von Block k), falls (x, z) im Übergangsbereich liegt. */
export function crossingAt(x: number, z: number): number | null {
  if (z < RAIL_Z - STOP_LINE || z > RAIL_Z2 + STOP_LINE) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (k < RAIL_I0 || k >= RAIL_I1 || Math.abs(x - gapX(k)) > ROAD / 2) return null;
  return k;
}

/** Räumt alles ab, was innerhalb von `inside` (Blockinneres) steht: Häuser, Läden, Bäume, Möbel, Hindernisse, Schilder. Auch für den Bahnhofsplatz (hub.ts). */
export function clearInside(data: ChunkData, inside: (x: number, z: number) => boolean, bx: number, bz: number) {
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
}


/**
 * Hauptbahnhof (Block -1 der Bahnreihe, südlich des Bahnhofsplatzes): Empfangsgebäude mit Uhrenturm zum Bahnhofsplatz (Norden), Gleishalle mit Glasdach,
 * Gleisschilder, Hotel und Postgebäude im Süden. Nur Lage und Maße, kein Zufall.
 */
function grandStation(data: ChunkData, bx: number, zc: number, P: (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void) {
  const H = RAIL_H, cx = bx + BLOCK / 2;
  // Empfangsgebäude (Nordseite): langer Riegel, zwei Seitenflügel, Mittelturm mit Uhr
  data.buildings.push({ x: cx, z: zc - 18, w: 44, d: 10, h: 11, color: 0xc2ad8e });
  data.buildings.push({ x: bx + 6.5, z: zc - 17, w: 11, d: 12, h: 8.5, color: 0xb59f80 });
  data.buildings.push({ x: bx + BLOCK - 6.5, z: zc - 17, w: 11, d: 12, h: 8.5, color: 0xb59f80 });
  data.towers.push({ x: cx, z: zc - 18.5, w: 9, d: 9, h: 9, y: H + 11, color: 0xa8957a });
  data.trims.push({ x: cx, z: zc - 18, w: 44.6, d: 10.6, y: H, h: 0.8, color: 0x6a5a48 });
  data.trims.push({ x: cx, z: zc - 18, w: 44.6, d: 10.6, y: H + 10.6, h: 0.5, color: 0x6a5a48 });
  data.trims.push({ x: cx, z: zc - 18.5, w: 9.6, d: 9.6, y: H + 19.6, h: 0.5, color: 0x6a5a48 });
  const back = zc - 18 - 5.05; // Nordfront (Platz)
  data.labels.push({ x: cx, y: H + 14.4, z: back - 0.05, ry: Math.PI, w: 7.4, h: 1.0, text: 'HAUPTBAHNHOF', style: 'shopdealer' });
  data.labels.push({ x: cx, y: H + 14.4, z: zc - 18.5 + 4.55, ry: 0, w: 7.4, h: 1.0, text: 'HAUPTBAHNHOF', style: 'shopdealer' });
  for (const dx of [-12, 12]) data.labels.push({ x: cx + dx, y: H + 7.4, z: back, ry: Math.PI, w: 4.4, h: 0.8, text: dx < 0 ? 'REISEZENTRUM' : 'GEPÄCK', style: 'poster' });
  data.labels.push({ x: bx + 9, y: H + 2.9, z: zc - 6.7, ry: 0, w: 1.0, h: 1.0, text: 'Gleis 1', style: 'parking' });
  data.labels.push({ x: bx + 39, y: H + 2.9, z: zc + 6.7, ry: Math.PI, w: 1.0, h: 1.0, text: 'Gleis 2', style: 'parking' });
  // Gleishalle: Stahlstützen und Glasdach über beiden Bahnsteigen, Stahlbinder alle 8 m
  const hz0 = zc + RAIL2_DZ / 2, hw = 20 + RAIL2_DZ;
  for (const zz of [zc - 9.4, zc + RAIL2_DZ + 9.4]) for (let t = 4; t <= 44; t += 8) {
    P(bx + t, H, zz, 0.5, 9.4, 0.5, 0x4a5058);
    data.colliders.push({ x: bx + t, z: zz, r: 0.3, h: 9.4 });
  }
  for (let t = 4; t <= 44; t += 8) P(bx + t, H + 9.2, hz0, 0.4, 0.45, hw - 0.4, 0x4a5058);
  const glass = { x: cx, y: H + 9.65, z: hz0 } as const;
  data.props.push({ x: glass.x, y: glass.y, z: glass.z, w: 41, h: 0.12, d: hw - 1.2, color: 0xa9c6d6, shape: 'glass' } as Prop);
  data.props.push({ x: glass.x, y: glass.y + 0.12, z: glass.z, w: 41, h: 0.35, d: 5, color: 0xa9c6d6, shape: 'glass' } as Prop); // Firstaufsatz
  for (const sz of [-1, 1]) P(cx, H + 9.2, hz0 + sz * (hw / 2 - 0.3), 41, 0.5, 0.35, 0x4a5058); // Traufen
  for (let t = 6; t <= 42; t += 12) data.glows.push({ x: bx + t, y: H + 9.1, z: hz0, w: 0.5, h: 0.08, d: 8, color: 0xdfe6ee });
  // Südseite: Hotel und Postgebäude
  data.buildings.push({ x: bx + 15, z: zc + 19, w: 24, d: 7, h: 17, color: 0x9fa7b5 });
  data.buildings.push({ x: bx + 38, z: zc + 19, w: 12, d: 6, h: 6.5, color: 0xd8c6a0 });
  data.trims.push({ x: bx + 15, z: zc + 19, w: 24.6, d: 7.6, y: H, h: 0.7, color: 0x5d6470 });
  data.labels.push({ x: bx + 15, y: H + 11, z: zc + 19 - 3.55, ry: 0, w: 5.6, h: 0.9, text: 'HOTEL AM BAHNHOF', style: 'poster' });
  data.labels.push({ x: bx + 38, y: H + 4.6, z: zc + 19 - 3.05, ry: 0, w: 4.4, h: 0.8, text: 'POST', style: 'poster' });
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
      clearInside(data, inside, bx, bz);
      for (const bl of data.blocks) if (Math.abs(bl.x - (bx + BLOCK / 2)) < 1 && Math.abs(bl.z - zc) < 1) bl.park = false;

      for (const zt of [zc, zc + RAIL2_DZ]) {
        // Gleisbett: Schotter in zwei Lagen (Bettung, Krone), Betonschwellen, Schienen aus Fuß, Steg und blankem Kopf
        P(bx + BLOCK / 2, H, zt, BLOCK - 2, 0.12, 5.6, 0x55504a);
        P(bx + BLOCK / 2, H + 0.12, zt, BLOCK - 2, 0.08, 3.7, 0x6a655d);
        for (const s of [-1, 1]) P(bx + BLOCK / 2, H + 0.12, zt + s * 2.3, BLOCK - 2, 0.03, 0.9, 0x5f5a53);
        for (let t = bx + 1.0; t < bx + BLOCK - 0.6; t += 1.2) P(t, H + 0.17, zt, 0.28, 0.1, 2.6, 0x8e8b85);
        for (const s of [-0.72, 0.72]) {
          P(bx + BLOCK / 2, H + 0.27, zt + s, BLOCK - 1, 0.02, 0.15, 0x55595e);
          P(bx + BLOCK / 2, H + 0.29, zt + s, BLOCK - 1, 0.04, 0.05, 0x6e7378);
          P(bx + BLOCK / 2, H + 0.33, zt + s, BLOCK - 1, 0.03, 0.08, 0xc3c7cc);
        }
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
      { // zweites Gleis: Fahrdraht, Masten auf der Außenseite (nicht im Bahnhofsblock)
        const z2 = zc + RAIL2_DZ;
        P(bx + BLOCK / 2, H + 5.5, z2, BLOCK - 1, 0.05, 0.05, 0x22262a);
        if (!STATIONS.some((q) => q.i === i)) for (const t of [20, 44]) {
          const mx = bx + t, mz = z2 + 3.6;
          P(mx, H, mz, 0.7, 0.35, 0.7, 0x9a978f);
          for (const f of [-0.11, 0.11]) P(mx + f, H + 0.35, mz, 0.04, 6.7, 0.26, 0x5e646b);
          P(mx, H + 0.35, mz, 0.2, 6.7, 0.04, 0x5e646b);
          P(mx, H + 5.62, mz - 1.9, 0.07, 0.07, 3.8, 0x6a7077);
          data.colliders.push({ x: mx, z: mz, r: 0.35, h: 7 });
        }
      }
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
        P(gx, 0, zc + RAIL2_DZ / 2, ROAD, H + 0.08, 5.8 + RAIL2_DZ, 0x2a2c2f);
        for (const zt of [zc, zc + RAIL2_DZ]) {
          for (const s of [-1.6, 1.6]) P(gx, H + 0.08, zt + s, ROAD, 0.02, 0.5, 0x45484c); // Gummiplatten am Rand
          for (const s of [-0.72, 0.72]) { P(gx, H + 0.08, zt + s, ROAD, 0.25, 0.1, 0x6e7378); P(gx, H + 0.33, zt + s, ROAD, 0.03, 0.08, 0xc3c7cc); }
          P(gx, H + 5.5, zt, ROAD + 0.2, 0.05, 0.05, 0x22262a); // Fahrdraht über den Übergang
        }
        for (const [px, pz] of [[bx + BLOCK - 0.6, zc - STOP_LINE + 1.8], [bx + BLOCK + ROAD + 0.6, zc + RAIL2_DZ + STOP_LINE - 1.8]] as const) {
          P(px, H, pz, 0.12, 3.0, 0.12, 0xdddddd);
          data.colliders.push({ x: px, z: pz, r: 0.14, h: 3.0 });
          data.labels.push({ x: px, y: H + 2.6, z: pz, ry: pz < zc + RAIL2_DZ / 2 ? 0 : Math.PI, w: 0.95, h: 0.95, text: 'Zug', style: 'warn' });
        }
      } else { // Gleisende: Prellbock
        for (const zt of [zc, zc + RAIL2_DZ]) {
          P(bx + BLOCK - 1.6, H + 0.1, zt, 0.5, 0.9, 3.2, 0xc4281c);
          P(bx + BLOCK - 1.6, H + 0.9, zt, 0.6, 0.12, 3.4, 0xf4f0e4);
        }
      }
      if (i === RAIL_I0) for (const zt of [zc, zc + RAIL2_DZ]) P(bx + 1.6, H + 0.1, zt, 0.5, 0.9, 3.2, 0xc4281c);

      // Bahnhof: Bahnsteige, Dächer, Gebäude mit Schild, Bänke
      const st = STATIONS.find((s) => s.i === i);
      if (st) {
        for (const s of [-1, 1]) {
          P(bx + BLOCK / 2, H, zc + s * 3.9, 44, 0.05, 3.6, 0x9a968c);
          if (s === 1) { // Mittelbahnsteig: reicht bis zum zweiten Gleis
            P(bx + BLOCK / 2, H, zc + 5.9, 44, 0.05, 0.4, 0x9a968c);
            P(bx + BLOCK / 2, H + 0.05, zc + RAIL2_DZ - 2.3, 44, 0.01, 0.22, 0xe3c93a);
          }
          P(bx + BLOCK / 2, H + 0.05, zc + s * 2.3, 44, 0.01, 0.22, 0xe3c93a);
          P(bx + BLOCK / 2, H + 3.5, zc + s * 4.6, 44, 0.16, 5.2, 0x555b62);
          for (const lz of [-1.4, 1.4]) data.glows.push({ x: bx + BLOCK / 2, y: H + 3.38, z: zc + s * 4.6 + lz, w: 40, h: 0.06, d: 0.35, color: 0xdfe6ee }); // Lichtbänder unter dem Dach (die Unterseite wäre sonst schwarz)
          for (let t = bx + 4; t < bx + BLOCK - 2; t += 9) {
            P(t, H, zc + s * 6.6, 0.22, 3.5, 0.22, 0x4a5058);
            data.colliders.push({ x: t, z: zc + s * 6.6, r: 0.22, h: 3.5 });
          }
          for (const t of [10, 24, 38]) P(bx + t, H + 0.42, zc + s * 5.6, 1.7, 0.08, 0.45, 0x7a5a3a);
        }
        if (st.name === 'Hauptbahnhof') grandStation(data, bx, zc, P);
        else {
          data.buildings.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34, d: 9, h: 7.5, color: 0xb8a58a });
          data.trims.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34.6, d: 9.6, y: H, h: 0.7, color: 0x6a5a48 });
          data.labels.push({ x: bx + BLOCK / 2, y: H + 5.6, z: zc - 17.5 + 4.7, ry: 0, w: 6.6, h: 0.9, text: st.name.toUpperCase(), style: 'shopdealer' });
          data.labels.push({ x: bx + BLOCK / 2 + 9, y: H + 2.9, z: zc - 6.7, ry: 0, w: 1.0, h: 1.0, text: 'Gleis 1', style: 'parking' });
          data.buildings.push({ x: bx + 38, z: zc + 16.5, w: 8, d: 5, h: 3.2, color: 0xd8c6a0 });
        }
      }
    }
  }
}
