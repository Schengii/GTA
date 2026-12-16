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
  { i: -8, name: 'Marktplatz' },
  { i: -1, name: 'Hauptbahnhof' },
  { i: 7, name: 'Messe' },
  { i: 14, name: 'Ostbahnhof' },
];
/** Index des Hauptbahnhofs in STATIONS (hier treffen sich alle Linien und man steigt um). */
export const HUB = STATIONS.findIndex((s) => s.name === 'Hauptbahnhof');
/**
 * Linien der Hauptbahn, je Gleis eine: Halte als Indizes in STATIONS (aufsteigend), Farbe. Das erste und letzte Halt sind die
 * Endpunkte; dort wendet der Zug. Gleis 1 und 2 enden im Hauptbahnhof (Umsteigen), Gleis 3 fährt als Express durch.
 */
export interface Service { code: string; name: string; color: number; stops: number[] }
export const SERVICES: Service[] = [
  { code: 'S1', name: 'S-Bahn West', color: 0xe07a1f, stops: [0, 1, 2] },
  { code: 'S2', name: 'S-Bahn Ost', color: 0x2a5fa8, stops: [2, 3, 4] },
  { code: 'RE3', name: 'Express', color: 0x1f6b45, stops: [0, 2, 4] },
];
/** Nächster Halt der Linie ab Halt `at` in Richtung `dir`; am Ende wendet der Zug. */
export function nextOnService(sv: Service, at: number, dir: 1 | -1): { next: number; dir: 1 | -1 } {
  const k = sv.stops.indexOf(at);
  const i = k < 0 ? sv.stops.findIndex((s) => (s - at) * dir > 0) : k + dir;
  if (i >= 0 && i < sv.stops.length) return { next: sv.stops[i], dir };
  const back = (-dir) as 1 | -1, j = (k < 0 ? sv.stops.length : k) + back;
  return { next: sv.stops[Math.max(0, Math.min(sv.stops.length - 1, j))], dir: back };
}
/** Endhalt der Linie in Fahrtrichtung `dir` (Ziel auf der Anzeige). */
export const serviceDest = (sv: Service, dir: 1 | -1) => STATIONS[dir > 0 ? sv.stops[sv.stops.length - 1] : sv.stops[0]].name;
/**
 * Umsteigewege von den Gleisenden der Hauptbahn zu den Zubringerbahnhöfen der Regionallinien (Ostbahnhof → „Ostbahnhof Ost“,
 * Westend → „Westend West“): Wegzug vom Bahnsteigende nach Norden und dann am Blockrand entlang bis zum Aufgang.
 */
export const TRANSFER_PATHS: { name: string; codes: string; pts: [number, number][] }[] = [
  { name: 'Ostbahnhof Ost', codes: 'R1 R2 R3 R5', pts: [[910, 266], [910, 252], [1000, 252], [1036, 262], [1036, 302]] },
  { name: 'Westend West', codes: 'R4', pts: [[-866, 266], [-866, 252], [-1000, 252], [-1028, 244]] },
];
const PATH_W = 2.2;
/** Baut die Teile der Umsteigewege, die in [x0,x1)×[z0,z1) liegen: Belag mit gelben Randlinien, Bodenschrift, Schilder. */
export function addTransferPaths(data: ChunkData, x0: number, z0: number, x1: number, z1: number, ground: (x: number, z: number) => number = () => 0) {
  const inside = (x: number, z: number) => x >= x0 && x < x1 && z >= z0 && z < z1;
  for (const tp of TRANSFER_PATHS) {
    let walked = 0, nextText = 22;
    const total = tp.pts.reduce((a, p, k) => (k ? a + Math.hypot(p[0] - tp.pts[k - 1][0], p[1] - tp.pts[k - 1][1]) : 0), 0);
    for (let k = 1; k < tp.pts.length; k++) {
      const [ax, az] = tp.pts[k - 1], [bx2, bz] = tp.pts[k], len = Math.hypot(bx2 - ax, bz - az), n = Math.ceil(len / 1.5);
      const horiz = Math.abs(bx2 - ax) >= Math.abs(bz - az);
      for (let q = 0; q < n; q++) {
        const u = (q + 0.5) / n, x = ax + (bx2 - ax) * u, z = az + (bz - az) * u;
        if (!inside(x, z)) continue;
        const y = ground(x, z) + 0.02, sw = len / n + 0.1;
        data.props.push({ x, y, z, w: horiz ? sw : PATH_W, h: 0.03, d: horiz ? PATH_W : sw, color: 0x3d6fb0 } as Prop);
        for (const e of [-1, 1]) data.props.push({ x: horiz ? x : x + e * (PATH_W / 2 - 0.1), y: y + 0.03, z: horiz ? z + e * (PATH_W / 2 - 0.1) : z, w: horiz ? sw : 0.14, h: 0.01, d: horiz ? 0.14 : sw, color: 0xf2f2ee } as Prop);
      }
      // Bodenschrift in Laufrichtung alle rund 22 m auf den geraden Stücken, Schild am Anfang
      for (let t = 0; t < len; t += 1) {
        const x = ax + ((bx2 - ax) * t) / len, z = az + ((bz - az) * t) / len;
        if (walked + t >= nextText && horiz && inside(x, z)) {
          nextText += 22;
          data.labels.push({ x, y: ground(x, z) + 0.06, z, ry: bx2 > ax ? 0 : Math.PI, w: 4.6, h: 1.0, text: `${tp.codes} >>`, style: 'ground' });
        }
      }
      if (k === 2 && inside(ax + Math.sign(bx2 - ax) * 3, az - 2.4)) {
        const sx = ax + Math.sign(bx2 - ax) * 3, sz = az - 2.4;
        data.props.push({ x: sx, y: 0, z: sz, w: 0.12, h: 2.3, d: 0.12, color: 0x4a5058 } as Prop);
        for (const [ry, dz] of [[0, 0.08], [Math.PI, -0.08]] as const) data.labels.push({ x: sx, y: 1.9, z: sz + dz, ry, w: 2.8, h: 0.7, text: `UMSTEIGEN ${tp.codes} · ${Math.round(total)} m`, style: 'poster' });
        data.colliders.push({ x: sx, z: sz, r: 0.14, h: 2.3 });
      }
      walked += len;
    }
  }
}

/** Weichenstraßen: Block, Gleis a → Gleis b, Anfang und Ende im Block (m ab Blockkante). */
export const CROSSOVERS: { i: number; a: number; b: number; t0: number; t1: number }[] = [
  { i: -13, a: 0, b: 1, t0: 4, t1: 28 }, { i: -9, a: 0, b: 1, t0: 4, t1: 28 }, { i: -7, a: 1, b: 0, t0: 4, t1: 28 },
  { i: -2, a: 0, b: 1, t0: 4, t1: 28 }, { i: -2, a: 1, b: 2, t0: 30, t1: 46 },
  { i: 0, a: 1, b: 2, t0: 4, t1: 28 }, { i: 0, a: 0, b: 1, t0: 30, t1: 46 },
  { i: 6, a: 1, b: 2, t0: 4, t1: 28 }, { i: 8, a: 2, b: 1, t0: 4, t1: 28 }, { i: 13, a: 1, b: 2, t0: 4, t1: 28 },
  // Gleiswechsel der S2 westwärts (Messe auf Gleis 1, Rückkehr auf Gleis 2 vor dem Hauptbahnhof), siehe `laneAt`
  { i: 12, a: 0, b: 1, t0: 4, t1: 28 }, { i: 2, a: 1, b: 0, t0: 4, t1: 28 },
];
/** Mitte des Bahnsteigblocks (x). */
export const stationX = (s: { i: number }) => s.i * CELL + BLOCK / 2;
/** Zweites Gleis: Abstand zum ersten (m). Zwischen beiden liegt am Bahnhof der Mittelbahnsteig. */
export const RAIL2_DZ = 9;
export const RAIL_Z2 = RAIL_Z + RAIL2_DZ;
/** Gleismitten aller Gleise, Abstand erstes bis letztes Gleis und Mitte des letzten. */
export const TRACK_ZS = [RAIL_Z, RAIL_Z2, RAIL_Z + 2 * RAIL2_DZ] as const;
export const RAIL_SPAN = (TRACK_ZS.length - 1) * RAIL2_DZ;
export const RAIL_Z_LAST = RAIL_Z + RAIL_SPAN;
/** Bahnsteigmitte, an der man von Gleis `track` aussteigt (Gleis 1 und 2: erster Mittelbahnsteig, Gleis 3: zweiter). */
export const platformZ = (track: number) => RAIL_Z + (track === 2 ? 1.5 * RAIL2_DZ : RAIL2_DZ / 2);
/**
 * Gleiswechsel der Linie S1 (Gleis 1) über die Weichenstraße im Block −7 (Verbindungsgleis: Gleis 2 am Westende, Gleis 1 am Ostende):
 * zwischen Marktplatz und Hauptbahnhof fährt sie auf Gleis 1, westlich davon (Marktplatz, Westend) auf Gleis 2, in beiden Richtungen.
 * Die Wagen folgen einzeln der S-Kurve (Seitenlage aus ihrem x); der Mittelbahnsteig bedient beide Gleise. Das Verbindungsgleis liegt
 * nur in dieser Richtung (West a, Ost b); eine Fahrt in die andere Richtung über dieselbe Weiche wäre neben den Schienen.
 * S2 und RE3 behalten ihr Gleis: die übrigen Weichenstraßen liegen so, dass jede Umlenkung dort auf Gleisen von Gegenzügen enden würde.
 */
const S1_SWITCH = CROSSOVERS.find((c) => c.i === -7)!;
/** Seitenlage auf einem Verbindungsgleis: Westende Gleis a, Ostende Gleis b, S-Kurve dazwischen (nur in dieser Lage liegen die Schienen). */
function onCrossover(c: { i: number; a: number; b: number; t0: number; t1: number }, x: number): { z: number; slope: number } {
  const len = c.t1 - c.t0, u = Math.max(0, Math.min(1, (x - c.i * CELL - c.t0) / len)), sm = u * u * (3 - 2 * u), za = TRACK_ZS[c.a], zb = TRACK_ZS[c.b];
  return { z: za + (zb - za) * sm, slope: u > 0 && u < 1 ? ((zb - za) * 6 * u * (1 - u)) / len : 0 };
}
const S2_EAST = CROSSOVERS.find((c) => c.i === 12)!, S2_WEST = CROSSOVERS.find((c) => c.i === 2)!;
/**
 * Seitenlage (z) und Neigung eines Wagens am Ort `x`. S1 (Heimatgleis 0) wechselt über −7 (siehe oben). S2 (Heimatgleis 1) fährt ostwärts
 * auf Gleis 2, westwärts ab dem Ostbahnhof über Block 12 auf Gleis 1 (Messe am anderen Bahnsteigrand) und vor dem Hauptbahnhof über
 * Block 2 zurück auf Gleis 2. Die Gleisbereiche der Linien überlappen sich nie (Test).
 */
export function laneAt(track: number, x: number, dir: 1 | -1 = 1): { z: number; slope: number } {
  if (track === 0) return onCrossover(S1_SWITCH, x);
  if (track === 1 && dir < 0) return onCrossover(x > 450 ? S2_EAST : S2_WEST, x);
  return { z: TRACK_ZS[track], slope: 0 };
}
/** Gleisnummer (0..2), auf der ein Zug der Heimatgleis `home` am Ort `x` bei Fahrtrichtung `dir` steht. */
export const laneTrack = (home: number, x: number, dir: 1 | -1) => Math.round((laneAt(home, x, dir).z - RAIL_Z) / RAIL2_DZ);
/** Gleis liegt auf Gehwegniveau. */
export const RAIL_H = 0.25;
/** Schrankenstandort: Abstand der Haltelinie von der Gleismitte (m). */
export const STOP_LINE = 6.5;

/** Zugwagen für die Fußgänger: Mitte, halbe Länge, Tempo und Fahrtrichtung seines Zuges. */
export interface RailCar { x: number; z: number; hl: number; speed?: number; dir?: number }
/** Sekunden, die ein Fußgänger braucht, um ein Gleis zu räumen. */
const PED_CLEAR_T = 6;

/** Zustand für den Verkehr: welche Bahnübergänge (Index k = Straße rechts von Block k) gerade geschlossen sind. */
export const railState = {
  closed: new Set<number>(),
  /** Wagen (Mitte x, z, halbe Länge) und Tempo/Richtung der Züge, von den TrainSystemen gesetzt (für Fußgänger). */
  cars: [] as RailCar[],
  speed: 0,
  dir: 1,
  /** Zustand je Gleis; `mergeRailState` fasst zusammen. */
  parts: [] as { cars: RailCar[]; speed: number; dir: number; closed: Set<number> }[],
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
 * Muss ein Fußgänger an (x, z) vor dem nächsten Gleis warten? Geprüft wird je Gleis (zwischen den Gleisen ist Platz zum
 * Stehen, das ganze Feld ist zu breit, um es in einem Zug zu queren): ja, wenn er kurz vor dem Gleis steht und dort ein
 * Wagen steht oder in den nächsten Sekunden vorbeikommt. Wer schon auf dem Gleis ist, geht weiter.
 */
export function pedMustWaitForTrain(x: number, z: number, dzToward: number, cars: RailCar[] = railState.cars, speed = railState.speed): boolean {
  if (cars.length === 0 || dzToward === 0) return false;
  for (const tz of TRACK_ZS) {
    const ahead = (tz - z) * Math.sign(dzToward);
    if (ahead < 2 || ahead > 4.5) continue;
    return cars.some((c) => {
      if (Math.abs(c.z - tz) > 1) return false;
      if (Math.abs(x - c.x) < c.hl + 1) return true;
      const v = Math.abs(c.speed ?? speed);
      if (v > 0.3 && c.dir !== undefined && (x - c.x) * c.dir < 0) return false; // fährt weg
      // 25 m Zuschlag: ein haltender Zug kann gleich anfahren (am Endbahnhof auch zurück)
      return Math.abs(x - c.x) < c.hl + 1 + v * PED_CLEAR_T + 25;
    });
  }
  return false;
}

/** Abstand (m) bis zur Haltelinie vor einem geschlossenen Bahnübergang in Fahrtrichtung (dx, dz), sonst null. */
export function railStopDistance(x: number, z: number, _dx: number, dz: number): number | null {
  if (dz === 0 || railState.closed.size === 0) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (Math.abs(x - gapX(k)) > ROAD / 2 + 1 || !railState.closed.has(k)) return null;
  const d = (RAIL_Z - z) * dz - (dz > 0 ? STOP_LINE : STOP_LINE + RAIL_SPAN); // von Süden liegt die Haltelinie hinter dem letzten Gleis
  return d > 0 && d < 70 ? d : null;
}

/** Index des Bahnübergangs (rechts von Block k), falls (x, z) im Übergangsbereich liegt. */
export function crossingAt(x: number, z: number): number | null {
  if (z < RAIL_Z - STOP_LINE || z > RAIL_Z_LAST + STOP_LINE) return null;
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
  if (data.seats) data.seats = data.seats.filter((o) => !inside(o.x, o.z));
  if (data.stalls) data.stalls = data.stalls.filter((o) => !inside(o.x, o.z));
}


/**
 * Eingang in die Bahnhofshalle (begehbar, `kind: 'station'`): Portal mit Rahmen, vier Glasflügeln, Vordach auf zwei Pfeilern, Stufe,
 * Uhr, Schild, Leuchten, Gepäckwagen, Fahrradständer und Bank. `s` = Blickrichtung nach außen in z (+1 Süden zu den Gleisen, -1 Norden zum Platz).
 */
function stationDoor(data: ChunkData, P: (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void, x: number, wz: number, s: 1 | -1) {
  const H = RAIL_H, ry = s > 0 ? 0 : Math.PI, o = (d: number) => wz + s * d;
  data.trims.push({ x, z: o(0.06), w: 4.2, d: 0.14, y: H, h: 3.5, color: 0xe9e4d8 }); // Rahmen
  P(x, H + 0.1, o(0.16), 3.6, 3.1, 0.06, 0x2a3a4c); // dunkle Türfläche
  for (let k = 0; k < 4; k++) P(x - 1.35 + k * 0.9, H + 0.12, o(0.22), 0.8, 2.95, 0.04, 0x5a8aa8); // Glasflügel
  P(x, H + 0.12, o(0.25), 0.07, 2.95, 0.06, 0xe9e4d8); P(x - 0.9, H + 0.12, o(0.25), 0.05, 2.95, 0.05, 0xc8ccd0); P(x + 0.9, H + 0.12, o(0.25), 0.05, 2.95, 0.05, 0xc8ccd0);
  for (const g of [-0.35, 0.35]) P(x + g, H + 1.0, o(0.3), 0.05, 0.9, 0.05, 0xc8ccd0); // Griffstangen
  P(x, H, o(1.0), 5.0, 0.12, 2.0, 0xb7b2a6); // Stufe
  P(x, H + 3.55, o(1.0), 5.2, 0.2, 2.2, 0x1f4e8c); P(x, H + 3.75, o(1.0), 5.3, 0.08, 2.3, 0xf2f2f2); // Vordach
  for (const px of [-2.3, 2.3]) { P(x + px, H, o(1.8), 0.32, 3.55, 0.32, 0xe9e4d8); data.colliders.push({ x: x + px, z: o(1.8), r: 0.3, h: 3.55 }); }
  data.glows.push({ x, y: H + 3.5, z: o(1.2), w: 3.4, h: 0.06, d: 0.3, color: 0xfff1d6 });
  for (const px of [-2.3, 2.3]) data.glows.push({ x: x + px, y: H + 2.6, z: o(2.0), w: 0.14, h: 0.4, d: 0.14, color: 0xfff1d6 });
  data.labels.push({ x, y: H + 3.95, z: o(0.09), ry, w: 3.6, h: 0.55, text: 'BAHNHOFSHALLE', style: 'poster' });
  data.labels.push({ x: x + 2.9, y: H + 2.4, z: o(0.09), ry, w: 0.8, h: 0.8, text: 'i', style: 'poster' });
  P(x - 2.9, H + 2.4, o(0.2), 0.9, 0.9, 0.06, 0xf2f2f2); P(x - 2.9, H + 2.43, o(0.24), 0.04, 0.8, 0.04, 0x111111); P(x - 2.9, H + 2.8, o(0.24), 0.8, 0.04, 0.04, 0x111111); // Wanduhr
  data.shops.push({ x, z: o(1.2), nx: 0, nz: s, kind: 'station' });
  for (let k = 0; k < 4; k++) { P(x + 4.4 + k * 0.5, H, o(1.3), 0.06, 1.1, 0.5, 0x9aa0a6); P(x + 4.4 + k * 0.5, H + 0.9, o(1.3), 0.3, 0.05, 0.55, 0x9aa0a6); } // Fahrradständer
  P(x - 5.0, H, o(1.6), 1.8, 0.5, 0.5, 0x8a6a48); P(x - 5.0, H + 0.5, o(1.85), 1.8, 0.5, 0.08, 0x8a6a48); data.colliders.push({ x: x - 5.0, z: o(1.6), r: 0.9, h: 0.6 }); // Bank
  for (const k of [0, 1]) { P(x + 3.6 + k * 0.6, H, o(2.6), 0.6, 1.0, 0.9, 0x7a808a); P(x + 3.6 + k * 0.6, H + 1.0, o(2.6), 0.6, 0.06, 0.95, 0xc8ccd0); } // Gepäckwagen
  data.colliders.push({ x: x + 3.9, z: o(2.6), r: 0.8, h: 1.1 });
  data.props.push({ x: x - 3.4, y: H, z: o(2.4), w: 0.22, h: 0.9, d: 0.22, color: 0x1f4e8c, shape: 'cyl' }, { x: x + 3.4, y: H, z: o(2.4), w: 0.22, h: 0.9, d: 0.22, color: 0x1f4e8c, shape: 'cyl' });
  data.colliders.push({ x: x - 3.4, z: o(2.4), r: 0.2, h: 0.9 }, { x: x + 3.4, z: o(2.4), r: 0.2, h: 0.9 });
}

/**
 * Hauptbahnhof (Block -1 der Bahnreihe, südlich des Bahnhofsplatzes): Empfangsgebäude mit Uhrenturm zum Bahnhofsplatz (Norden), Gleishalle mit Glasdach,
 * Gleisschilder. Hotel und Post stehen am Busbahnhof (world/busStation.ts). Nur Lage und Maße, kein Zufall.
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
  stationDoor(data, P, cx, zc - 13, 1); stationDoor(data, P, cx + 14, back, -1);
  data.labels.push({ x: bx + 9, y: H + 2.9, z: zc - 6.7, ry: 0, w: 1.0, h: 1.0, text: '1', style: 'track' });
  data.labels.push({ x: bx + 39, y: H + 2.9, z: zc + 6.7, ry: Math.PI, w: 1.0, h: 1.0, text: '2', style: 'track' });
  data.labels.push({ x: bx + 24, y: H + 2.9, z: zc + RAIL2_DZ + 6.7, ry: Math.PI, w: 1.0, h: 1.0, text: '3', style: 'track' });
  // Gleishalle: Stahlstützen und Glasdach über allen Bahnsteigen, Stahlbinder alle 8 m (die Südstützen bleiben im Block)
  const zn = zc - 9.4, zs = zc + RAIL_SPAN + 4.4, hz0 = (zn + zs) / 2, hw = zs - zn + 1.2;
  for (const zz of [zn, zs]) for (let t = 4; t <= 44; t += 8) {
    P(bx + t, H, zz, 0.5, 9.4, 0.5, 0x4a5058);
    data.colliders.push({ x: bx + t, z: zz, r: 0.3, h: 9.4 });
  }
  for (let t = 4; t <= 44; t += 8) P(bx + t, H + 9.2, hz0, 0.4, 0.45, hw - 0.4, 0x4a5058);
  const glass = { x: cx, y: H + 9.65, z: hz0 } as const;
  data.props.push({ x: glass.x, y: glass.y, z: glass.z, w: 41, h: 0.12, d: hw - 1.2, color: 0xa9c6d6, shape: 'glass' } as Prop);
  data.props.push({ x: glass.x, y: glass.y + 0.12, z: glass.z, w: 41, h: 0.35, d: 5, color: 0xa9c6d6, shape: 'glass' } as Prop); // Firstaufsatz
  for (const sz of [-1, 1]) P(cx, H + 9.2, hz0 + sz * (hw / 2 - 0.3), 41, 0.5, 0.35, 0x4a5058); // Traufen
  for (let t = 6; t <= 42; t += 12) data.glows.push({ x: bx + t, y: H + 9.1, z: hz0, w: 0.5, h: 0.08, d: 8, color: 0xdfe6ee });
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
      // Straßenhaltestellen neben dem Gleisfeld fallen weg: der Bus stünde sonst auf dem Bahnübergang
      data.busStops = data.busStops.filter((s) => s.dz === 0 || s.x < bx - ROAD || s.x > bx + BLOCK + ROAD || s.z < zc - STOP_LINE - 8 || s.z > zc + RAIL_SPAN + STOP_LINE + 8);
      for (const bl of data.blocks) if (Math.abs(bl.x - (bx + BLOCK / 2)) < 1 && Math.abs(bl.z - zc) < 1) bl.park = false;

      const tracks = TRACK_ZS.map((_, n) => zc + n * RAIL2_DZ);
      for (const zt of tracks) {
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
      for (const z2 of tracks.slice(1)) { // weitere Gleise: Fahrdraht, Masten auf der Südseite (nicht im Bahnhofsblock)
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

      // Gleiszaun beidseits des Gleisfelds (nicht im Bahnhofsblock): Maschendraht mit Pfosten, Querdraht oben und unten, lückenlose Hitbox
      // aus Kreisen im Abstand 1,2 m (Radius unter 1), Warnschild je Seite, Kabelkanal an der Nordseite
      if (!STATIONS.some((q) => q.i === i)) {
        const fx0 = bx + 2.5, fx1 = bx + BLOCK - 2.5;
        for (const [fz, face] of [[zc - 5.5, Math.PI], [zc + RAIL_SPAN + 4.5, 0]] as const) {
          P((fx0 + fx1) / 2, H + 0.12, fz, fx1 - fx0, 0.05, 0.04, 0x6a6f75); // unterer Draht
          P((fx0 + fx1) / 2, H + 1.55, fz, fx1 - fx0, 0.07, 0.07, 0x6a6f75); // Spannrohr oben
          P((fx0 + fx1) / 2, H + 0.85, fz, fx1 - fx0, 0.03, 0.03, 0x8a9096); // mittlerer Draht
          for (let t = fx0; t <= fx1 + 0.01; t += 3) P(t, H, fz, 0.1, 1.65, 0.1, 0x5e646b); // Pfosten
          for (let t = fx0; t <= fx1 + 0.01; t += 1.2) data.colliders.push({ x: t, z: fz, r: 0.62, h: 1.7 });
          data.labels.push({ x: (fx0 + fx1) / 2, y: H + 1.2, z: fz + (face === 0 ? 0.07 : -0.07), ry: face, w: 2.6, h: 0.55, text: 'GLEISE · LEBENSGEFAHR', style: 'poster' });
        }
        P(bx + BLOCK / 2, H, zc - 4.4, BLOCK - 8, 0.18, 0.5, 0x8a8e94); // Kabelkanal
        P(bx + BLOCK / 2, H + 0.18, zc - 4.4, BLOCK - 8, 0.04, 0.56, 0x6e7378);
      }

      // Weichenstraßen: Verbindungsgleis zwischen zwei Gleisen (S-Kurve aus kurzen Stücken), Zungen, Antrieb, Signal
      for (const cv of CROSSOVERS) {
        if (cv.i !== i) continue;
        const za = zc + cv.a * RAIL2_DZ, dz = (cv.b - cv.a) * RAIL2_DZ, len = cv.t1 - cv.t0, n = Math.ceil(len / 0.8);
        const zAt = (t: number) => { const u = (t - cv.t0) / len; return za + dz * (u * u * (3 - 2 * u)); };
        for (let q = 0; q < n; q++) {
          const t = cv.t0 + ((q + 0.5) * len) / n, z = zAt(t), seg = len / n + 0.15;
          P(bx + t, H + 0.12, z, seg, 0.08, 3.4, 0x6a655d);
          for (const s of [-0.72, 0.72]) { P(bx + t, H + 0.27, z + s, seg, 0.02, 0.15, 0x55595e); P(bx + t, H + 0.29, z + s, seg, 0.04, 0.05, 0x6e7378); P(bx + t, H + 0.33, z + s, seg, 0.03, 0.08, 0xc3c7cc); }
          if (q % 2 === 0) P(bx + t, H + 0.17, z, 0.28, 0.1, 2.6, 0x8e8b85);
        }
        const ax = bx + cv.t0 + 2.2, az = za - Math.sign(dz) * 2.4; // Weichenantrieb und Signal neben der Zunge
        P(ax, H, az, 0.6, 0.45, 0.4, 0x3a3f46); P(ax + 1.5, H, az, 0.08, 1.7, 0.08, 0x2a2e33);
        data.glows.push({ x: ax + 1.5, y: H + 1.55, z: az, w: 0.22, h: 0.22, d: 0.12, color: 0x2ee05a });
        data.colliders.push({ x: ax, z: az, r: 0.4, h: 0.9 });
      }

      // Bahnübergang über die Straße rechts des Blocks: Decke, Schienen, Warnkreuze an den Gehwegkanten
      if (i < RAIL_I1) {
        const gx = bx + BLOCK + ROAD / 2;
        P(gx, 0, zc + RAIL_SPAN / 2, ROAD, H + 0.08, 5.8 + RAIL_SPAN, 0x2a2c2f);
        for (const zt of tracks) {
          for (const s of [-1.6, 1.6]) P(gx, H + 0.08, zt + s, ROAD, 0.02, 0.5, 0x45484c); // Gummiplatten am Rand
          for (const s of [-0.72, 0.72]) { P(gx, H + 0.08, zt + s, ROAD, 0.25, 0.1, 0x6e7378); P(gx, H + 0.33, zt + s, ROAD, 0.03, 0.08, 0xc3c7cc); }
          P(gx, H + 5.5, zt, ROAD + 0.2, 0.05, 0.05, 0x22262a); // Fahrdraht über den Übergang
        }
        // Haltelinien (je Fahrspur vor der Schranke, Rechtsverkehr) und Sperrmarkierung: Zickzacklinie auf der Anfahrt
        for (const [lx, lz, dir] of [[gx - 3.5, zc - STOP_LINE - 0.4, -1], [gx + 3.5, zc + RAIL_SPAN + STOP_LINE + 0.4, 1]] as const) {
          P(lx, 0.02, lz, 6.2, 0.02, 0.5, 0xf0f0ec);
          for (let k = 1; k <= 5; k++) P(lx + (k % 2 ? -0.9 : 0.9), 0.02, lz + dir * (1.5 + k * 1.1), 0.18, 0.02, 1.4, 0xe8e4d0);
        }
        for (const [px, pz] of [[bx + BLOCK - 0.6, zc - STOP_LINE + 1.8], [bx + BLOCK + ROAD + 0.6, zc + RAIL_SPAN + STOP_LINE - 1.8]] as const) {
          P(px, H, pz, 0.12, 3.0, 0.12, 0xdddddd);
          data.colliders.push({ x: px, z: pz, r: 0.14, h: 3.0 });
          data.labels.push({ x: px, y: H + 2.6, z: pz, ry: pz < zc + RAIL_SPAN / 2 ? 0 : Math.PI, w: 0.95, h: 0.95, text: 'Zug', style: 'warn' });
          data.labels.push({ x: px, y: H + 1.5, z: pz, ry: pz < zc + RAIL_SPAN / 2 ? 0 : Math.PI, w: 0.95, h: 0.95, text: 'Kreuz', style: 'andreas' }); // Andreaskreuz unter dem Warnzeichen
        }
      } else { // Gleisende: Prellbock
        for (const zt of tracks) {
          P(bx + BLOCK - 1.6, H + 0.1, zt, 0.5, 0.9, 3.2, 0xc4281c);
          P(bx + BLOCK - 1.6, H + 0.9, zt, 0.6, 0.12, 3.4, 0xf4f0e4);
        }
      }
      if (i === RAIL_I0) for (const zt of tracks) P(bx + 1.6, H + 0.1, zt, 0.5, 0.9, 3.2, 0xc4281c);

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
          // Fahrkartenautomaten (Hitbox), Mülleimer und Bahnsteiguhr unter dem Dach
          for (const t of [17, 31]) {
            const ax = bx + t, az = zc + s * 5.3;
            P(ax, H, az, 0.9, 1.9, 0.5, 0x2c5f9a); P(ax, H + 1.9, az, 0.96, 0.06, 0.56, 0x1c1f23);
            data.glows.push({ x: ax, y: H + 1.45, z: az - s * 0.26, w: 0.5, h: 0.32, d: 0.03, color: 0x8ad0ff });
            data.colliders.push({ x: ax, z: az, r: 0.55, h: 1.9 });
          }
          data.props.push({ x: bx + 24.5, y: H, z: zc + s * 5.4, w: 0.45, h: 0.8, d: 0.45, color: 0x3a6a4a, shape: 'cyl' });
          data.colliders.push({ x: bx + 24.5, z: zc + s * 5.4, r: 0.3, h: 0.8 });
          P(bx + 20, H + 3.0, zc + s * 4.6, 0.08, 0.5, 0.08, 0x4a5058);
          // Zifferblatt: dunkler Rahmen (zwei gekreuzte Platten), hellere Scheibe davor, Zeiger (3 Uhr) auf allen vier Seiten
          const ux = bx + 20, uy = H + 2.55, uz = zc + s * 4.6;
          P(ux, uy - 0.07, uz, 0.7, 0.7, 0.1, 0x23272c); P(ux, uy - 0.07, uz, 0.1, 0.7, 0.7, 0x23272c); // Glühflächen und Props: y ist die Unterkante
          data.glows.push({ x: ux, y: uy, z: uz, w: 0.56, h: 0.56, d: 0.14, color: 0xcbc6b2 });
          data.glows.push({ x: ux, y: uy, z: uz, w: 0.14, h: 0.56, d: 0.56, color: 0xcbc6b2 });
          for (const n of [-1, 1]) { // Blickseite: n = +1/-1 entlang z (Zeiger zeigen von dort gesehen nach rechts) und entlang x
            P(ux + n * 0.1, uy + 0.25, uz + n * 0.075, 0.2, 0.06, 0.02, 0x15181b); P(ux - n * 0.02, uy + 0.25, uz + n * 0.075, 0.04, 0.26, 0.02, 0x15181b); // Zeiger Seite z
            P(ux + n * 0.075, uy + 0.25, uz - n * 0.1, 0.02, 0.06, 0.2, 0x15181b); P(ux + n * 0.075, uy + 0.25, uz + n * 0.02, 0.02, 0.26, 0.04, 0x15181b); // Zeiger Seite x
          }
        }
        { // zweiter Mittelbahnsteig zwischen Gleis 2 und 3
          const pz = platformZ(2) - RAIL_Z + zc, half = RAIL2_DZ / 2 - 2.3;
          P(bx + BLOCK / 2, H, pz, 44, 0.05, 2 * half, 0x9a968c);
          for (const s of [-1, 1]) P(bx + BLOCK / 2, H + 0.05, pz + s * half, 44, 0.01, 0.22, 0xe3c93a);
          P(bx + BLOCK / 2, H + 3.5, pz, 44, 0.16, 5.2, 0x555b62);
          for (const lz of [-1.4, 1.4]) data.glows.push({ x: bx + BLOCK / 2, y: H + 3.38, z: pz + lz, w: 40, h: 0.06, d: 0.35, color: 0xdfe6ee });
          for (let t = bx + 4; t < bx + BLOCK - 2; t += 9) { P(t, H, pz, 0.22, 3.5, 0.22, 0x4a5058); data.colliders.push({ x: t, z: pz, r: 0.22, h: 3.5 }); }
          for (const t of [10, 24, 38]) P(bx + t + 2, H + 0.42, pz, 1.7, 0.08, 0.45, 0x7a5a3a);
        }
        // Licht der Dachlampen auf den drei Bahnsteigen (nachts)
        for (const [z, d] of [[zc - 4.2, 4.4], [zc + RAIL2_DZ / 2, RAIL2_DZ - 4], [platformZ(2) - RAIL_Z + zc, RAIL2_DZ - 4]]) {
          for (let t = 4; t < BLOCK - 2; t += 9) (data.lit ??= []).push({ x: bx + t + 4, y: H + 0.08, z, w: 11, d: d + 1.5 });
        }
        if (st.name === 'Hauptbahnhof') grandStation(data, bx, zc, P);
        else {
          data.buildings.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34, d: 9, h: 7.5, color: 0xb8a58a });
          data.trims.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34.6, d: 9.6, y: H, h: 0.7, color: 0x6a5a48 });
          data.labels.push({ x: bx + BLOCK / 2, y: H + 5.6, z: zc - 17.5 + 4.7, ry: 0, w: 6.6, h: 0.9, text: st.name.toUpperCase(), style: 'shopdealer' });
          stationDoor(data, P, bx + BLOCK / 2, zc - 13, 1);
          data.labels.push({ x: bx + BLOCK / 2 + 9, y: H + 2.9, z: zc - 6.7, ry: 0, w: 1.0, h: 1.0, text: '1', style: 'track' });
        }
      }
    }
  }
  // Umsteigewege: in normalen Stadtblöcken zuerst den Streifen räumen, dann Belag und Schilder bauen
  const x0 = cx * CHUNK_CELLS * CELL, z0 = cz * CHUNK_CELLS * CELL, x1 = x0 + CHUNK_CELLS * CELL, z1 = z0 + CHUNK_CELLS * CELL;
  const near = (x: number, z: number, r: number) => TRANSFER_PATHS.some((tp) => tp.pts.some((p, k) => {
    if (!k) return false;
    const [ax, az] = tp.pts[k - 1], dx = p[0] - ax, dz = p[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < r;
  }));
  const plain = (x: number, z: number) => !onTrack(Math.floor(x / CELL), Math.floor(z / CELL));
  const dirty = (x: number, z: number, r: number) => plain(x, z) && near(x, z, r);
  data.buildings = data.buildings.filter((b) => !dirty(b.x, b.z, 3.5 + Math.hypot(b.w, b.d) / 2 - 2));
  data.trees = data.trees.filter((t) => !dirty(t.x, t.z, 3.5));
  data.colliders = data.colliders.filter((c) => !dirty(c.x, c.z, 3.5 + c.r));
  data.labels = data.labels.filter((l) => !dirty(l.x, l.z, 3));
  filterProps(data, (p) => !dirty(p.x, p.z, 3 + Math.max(p.w, p.d) / 2));
  addTransferPaths(data, x0, z0, x1, z1);

}
