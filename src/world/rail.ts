import { special } from './specials';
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
 * Linien der Hauptbahn: Halte als Indizes in STATIONS (aufsteigend), Farbe. Der erste und letzte Halt sind die
 * Endpunkte; dort wendet der Zug. Es gibt nur noch Gleis 1 mit der Linie S1 (Gleis 2 und 3 samt S2 und Regionallinien sind entfallen).
 */
export interface Service { code: string; name: string; color: number; stops: number[] }
export const SERVICES: Service[] = [
  { code: 'S1', name: 'S-Bahn', color: 0xe07a1f, stops: [0, 1, 2, 3, 4] },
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
export const TRANSFER_PATHS: { name: string; codes: string; pts: [number, number][] }[] = []; // seit dem Fernverkehr leer: alle Regionallinien beginnen im Hauptbahnhof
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

/** Mitte des Bahnsteigblocks (x). */
export const stationX = (s: { i: number }) => s.i * CELL + BLOCK / 2;
/** Zweites Gleis: Abstand zum ersten (m). Zwischen beiden liegt am Bahnhof der Mittelbahnsteig. */
export const RAIL2_DZ = 9;
/** Gleismitten aller Gleise, Abstand erstes bis letztes Gleis und Mitte des letzten. Gleis 1: S1, Gleis 2: Abzweig der Ringbahn. */
export const TRACK_ZS = [RAIL_Z, RAIL_Z + RAIL2_DZ] as const;
/** Gleis 2 (nur Ringbahn) liegt ab dem Hauptbahnhof nach Osten; westlich davon gibt es nur Gleis 1. */
export const RING_TRACK = 1;
export const RAIL_SPAN = (TRACK_ZS.length - 1) * RAIL2_DZ;
export const RAIL_Z_LAST = RAIL_Z + RAIL_SPAN;
/** Seite (z) des Bahnsteigs, an der die S1 ihre Türen öffnet: Hauptbahnhof am Mittelbahnsteig (Umstieg zur Ringbahn), sonst am Bahnhofsgebäude im Norden. */
export const boardSide = (station: number): 1 | -1 => (station === HUB ? 1 : -1);
/** Bahnsteigmitte an Bahnhof `station` (Index in STATIONS), an der man ein- und aussteigt. */
export const platformZ = (station = HUB) => RAIL_Z + (boardSide(station) * RAIL2_DZ) / 2;
/** So viele Sekunden vor dem Zug beginnt ein Bahnübergang zu schließen: 2 s Blinklicht, knapp 3 s Schranke, danach mindestens 3 s freies Gleis. */
export const CLOSE_LEAD = 9;
/** Sekunden bis zur Zugspitze an einem Punkt `d` m voraus bei Tempo `v` und Beschleunigung `a` (Grenze `top`). */
export function arrivalTime(d: number, v: number, a: number, top: number): number {
  if (d <= 0) return 0;
  if (a > 0.1 && v < top) {
    const tTop = (top - v) / a, dTop = v * tTop + (a * tTop * tTop) / 2;
    return d < dTop ? (Math.sqrt(v * v + 2 * a * d) - v) / a : tTop + (d - dTop) / top;
  }
  return v > 0.05 ? d / v : Infinity;
}
/** Seitenlage (z) und Neigung eines Wagens: es gibt nur noch ein Gleis, also immer gerade. */
export function laneAt(_track: number, _x: number, _dir: 1 | -1 = 1): { z: number; slope: number } {
  return { z: RAIL_Z, slope: 0 };
}
/** Gleisnummer (immer 0), auf der ein Zug am Ort `x` steht. */
export const laneTrack = (_home: number, _x: number, _dir: 1 | -1) => 0;
/** Gleis liegt auf Gehwegniveau. */
export const RAIL_H = 0.25;
/** Schrankenstandort: Abstand der Haltelinie von der Gleismitte (m). */
export const STOP_LINE = 6.5;
/** Schienenoberkante und Schwellenoberkante über dem Gleisbett-Grund `RAIL_H` (m). */
export const RAIL_TOP = 0.3, SLEEPER_TOP = 0.17;
/** Bahnsteig: Höhe über `RAIL_H`, Kante zum Gleis, Breite bis Außenkante (Hbf: Mittelbahnsteig bis Gleis 2), halbe Länge, Länge der Treppen. */
export const PLAT_H = 0.95, PLAT_EDGE = 1.75, PLAT_BACK = 5.9, PLAT_ISLAND = RAIL2_DZ - PLAT_EDGE, PLAT_HALF = 20.2, PLAT_STEPS = 1.6, PLAT_STAIR = 2.4;
/** Schranke: Abstand von der äußeren Gleismitte und von der Straßenmitte (m). */
export const GATE_DZ = STOP_LINE - 1.4, GATE_X = ROAD / 2 + 0.28;
/** Bahnübergang: halbe Breite des ebenen Belags neben der äußeren Gleismitte, Länge der Anrampung auf der Straße bzw. auf dem Gehweg, Belag über den Gehweg. */
export const DECK_HALF = 1.9, DECK_RAMP = 7, DECK_WALK = 2.5, DECK_SIDE = 2.3;

/** Gleismitten (z), die die Straße rechts von Block `k` queren: westlich des Hauptbahnhofs Gleis 1, danach beide, am Stadtrand nur noch Gleis 2. */
export function crossingTracks(k: number): number[] {
  if (k < RAIL_I0 || k > RAIL_I1) return [];
  return k === RAIL_I1 ? [RAIL_Z_LAST] : k >= STATIONS[HUB].i ? [RAIL_Z, RAIL_Z_LAST] : [RAIL_Z];
}
/** Gleismitten (z) im Block `i`: Gleis 2 beginnt im Hauptbahnhof. */
export function blockTracks(i: number): number[] {
  if (i < RAIL_I0 || i > RAIL_I1) return [];
  return i >= STATIONS[HUB].i ? [RAIL_Z, RAIL_Z_LAST] : [RAIL_Z];
}
/** Höhe des Übergangsbelags im Abstand `d` vor dem äußeren Gleis: auf der Straße bzw. auf dem Gehweg. */
export function deckHeight(d: number, road: boolean): number {
  const top = RAIL_H + RAIL_TOP, base = road ? 0 : RAIL_H, len = road ? DECK_RAMP : DECK_WALK;
  return d <= DECK_HALF ? top : d >= DECK_HALF + len ? 0 : base + (top - base) * (1 - (d - DECK_HALF) / len);
}
/**
 * Tragende Fläche der Bahnanlage (für `groundHeight`): angerampte Bahnübergänge, erhöhte Bahnsteige mit Treppen an den Enden
 * und an der Rückseite, Schotterbett. 0 = nichts.
 */
export function railGround(x: number, z: number): number {
  const dz = z - RAIL_Z;
  if (dz < -12 || dz > RAIL_SPAN + 10) return 0;
  const i = Math.floor(x / CELL), t = x - i * CELL, k = t < DECK_SIDE ? i - 1 : i;
  if (t < DECK_SIDE || t > BLOCK - DECK_SIDE) {
    const ts = crossingTracks(k);
    if (!ts.length) return 0;
    return deckHeight(Math.max(0, ts[0] - z, z - ts[ts.length - 1]), t > BLOCK);
  }
  if (i < RAIL_I0 || i > RAIL_I1) return 0;
  const st = STATIONS.find((s) => s.i === i);
  if (st) {
    const along = Math.min(1, Math.max(0, (PLAT_HALF + PLAT_STEPS - Math.abs(t - BLOCK / 2)) / PLAT_STEPS));
    if (along > 0) {
      const hub = i === STATIONS[HUB].i, a = Math.abs(dz), out = dz > 0 && hub ? PLAT_ISLAND : PLAT_BACK;
      if (a >= PLAT_EDGE && a <= out) return RAIL_H + PLAT_H * along;
      if (a > out && a < out + PLAT_STAIR && platformStairs(i, dz > 0 ? 1 : -1)) return RAIL_H + PLAT_H * Math.min(along, 1 - (a - out) / PLAT_STAIR);
    }
  }
  for (const tz of blockTracks(i)) {
    const d = Math.abs(z - tz);
    if (d < 2.7) return RAIL_H + Math.min(SLEEPER_TOP, ((2.7 - d) / 0.95) * 0.14);
  }
  return 0;
}
/** Hat der Bahnsteig an Seite `s` (z) eine Treppe auf ganzer Länge? Nicht am Mittelbahnsteig und nicht dort, wo Gleis 2 dahinter liegt. */
export const platformStairs = (i: number, s: 1 | -1) => s < 0 || i < STATIONS[HUB].i;

/** Ausstattung eines Bahnsteigs, Lage in Weltkoordinaten; `carveRail` macht daraus Hindernisse, `world/railGeo.ts` die Modelle. */
export interface PlatformItem { kind: 'column' | 'bench' | 'machine' | 'bin' | 'case' | 'clock'; x: number; z: number; s: 1 | -1; r: number; h: number }
/** Mittellinie (z) der Stützen und Möbel eines Bahnsteigs. */
export const platformAxis = (i: number, s: 1 | -1) => RAIL_Z + (s < 0 ? -4.3 : i === STATIONS[HUB].i ? RAIL2_DZ / 2 : 4.3);
export function platformItems(i: number): PlatformItem[] {
  const cx = i * CELL + BLOCK / 2, out: PlatformItem[] = [];
  for (const s of [-1, 1] as const) {
    const z = platformAxis(i, s), add = (kind: PlatformItem['kind'], dx: number, r: number, h: number) => out.push({ kind, x: cx + dx, z, s, r, h });
    for (const dx of [-18, -9, 0, 9, 18]) add('column', dx, 0.2, 3.4);
    for (const dx of [-12.5, 5.5, 14]) add('bench', dx, 0.5, 0.9);
    add('machine', -4.6, 0.45, 1.9); add('case', -6.4, 0.3, 2.0); add('case', 11.4, 0.3, 2.0);
    add('bin', -10.6, 0.3, 1.0); add('bin', 7.4, 0.3, 1.0);
    add('clock', 2.6, 0, 0);
  }
  return out;
}

/** Stützpunkte der Oberleitung eines Gleises von West nach Ost: Mast an Seite `side` (z) oder Aufhängung am Hallendach. */
export interface WireSupport { x: number; side: 1 | -1; hall: boolean }
/** Abstand der Masten von der Gleismitte (m). */
export const MAST_DZ = 3.6;
export function wireSupports(track: number): WireSupport[] {
  const out: WireSupport[] = [], hub = STATIONS[HUB].i;
  for (let i = track ? hub : RAIL_I0; i <= RAIL_I1; i++) {
    const bx = i * CELL;
    if (i === hub) out.push({ x: bx + 12, side: 1, hall: true }, { x: bx + 36, side: -1, hall: true });
    else if (track) out.push({ x: bx + 20, side: 1, hall: false }, { x: bx + 44, side: 1, hall: false });
    else out.push({ x: bx + 8, side: -1, hall: false }, { x: bx + 32, side: 1, hall: false });
  }
  return out;
}

/**
 * Überleitstelle zwischen Gleis 1 und 2 im Osten des Hauptbahnhofs: Weiche im Block `XOVER_I`, Gegenweiche im nächsten Block, dazwischen
 * führt das Verbindungsgleis schräg über den Bahnübergang. Der Verlauf ist eine S-Kurve aus zwei gleichen Bögen (Halbmesser rund 230 m).
 */
export const XOVER_I = 1, XOVER_X0 = XOVER_I * CELL + 11, XOVER_X1 = (XOVER_I + 1) * CELL + 40;
/** Seitenlage des Verbindungsgleises (0 = Gleis 1, `RAIL2_DZ` = Gleis 2) am Ort `x` und Neigung dz/dx. */
export function xoverAt(x: number): { dz: number; slope: number } {
  const u = Math.max(0, Math.min(1, (x - XOVER_X0) / (XOVER_X1 - XOVER_X0))), L = XOVER_X1 - XOVER_X0;
  return u < 0.5 ? { dz: 2 * RAIL2_DZ * u * u, slope: (4 * RAIL2_DZ * u) / L } : { dz: RAIL2_DZ * (1 - 2 * (1 - u) ** 2), slope: (4 * RAIL2_DZ * (1 - u)) / L };
}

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
export function railStopDistance(x: number, z: number, _dx: number, dz: number, halfLen = 0): number | null {
  if (dz === 0 || railState.closed.size === 0) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (Math.abs(x - gapX(k)) > ROAD / 2 + 1 || !railState.closed.has(k)) return null;
  const ts = crossingTracks(k);
  const d = (dz > 0 ? ts[0] - z : z - ts[ts.length - 1]) - STOP_LINE - halfLen; // vor dem ersten Gleis in Fahrtrichtung; `halfLen`: die Front (nicht die Mitte) hält an der Linie
  return d > 0 && d < 70 ? d : null;
}

/** Index des Bahnübergangs (rechts von Block k), falls (x, z) im Übergangsbereich liegt. */
export function crossingAt(x: number, z: number): number | null {
  if (z < RAIL_Z - STOP_LINE || z > RAIL_Z_LAST + STOP_LINE) return null;
  const k = Math.round((x - gapX(0)) / CELL);
  if (k < RAIL_I0 || k > RAIL_I1 || Math.abs(x - gapX(k)) > ROAD / 2) return null;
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
  for (const k of ['stalls', 'pumps', 'lit'] as const) if (data[k]) (data[k] as { x: number; z: number }[]) = data[k]!.filter((o: { x: number; z: number }) => !inside(o.x, o.z)); // Händler, Tanken und Lichtflecken gehen mit
}


/**
 * Eingang in die Bahnhofshalle (begehbar, `kind: 'station'`): Portal mit Rahmen, vier Glasflügeln, Vordach auf zwei Pfeilern, Stufe,
 * Uhr, Schild, Leuchten, Gepäckwagen, Fahrradständer und Bank. `s` = Blickrichtung nach außen in z (+1 Süden zu den Gleisen, -1 Norden zum Platz).
 */
function stationDoor(data: ChunkData, P: (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void, x: number, wz: number, s: 1 | -1) {
  const H = RAIL_H, ry = s > 0 ? 0 : Math.PI, o = (d: number) => wz + s * d;
  // Modell `Bahnhofsportal`; alles in diesem Block ist die einfache Fassung für die Ferne
  special(data, { model: 'Bahnhofsportal', x, y: H, z: wz, ry, mirror: s < 0, color: 0xe9e4d8 }, () => {
    data.trims.push({ x, z: o(0.06), w: 4.2, d: 0.14, y: H, h: 3.5, color: 0xe9e4d8 }); // Rahmen
    P(x, H + 0.1, o(0.16), 3.6, 3.1, 0.06, 0x2a3a4c); // dunkle Türfläche
    for (let k = 0; k < 4; k++) P(x - 1.35 + k * 0.9, H + 0.12, o(0.22), 0.8, 2.95, 0.04, 0x5a8aa8); // Glasflügel
    P(x, H + 0.12, o(0.25), 0.07, 2.95, 0.06, 0xe9e4d8); P(x - 0.9, H + 0.12, o(0.25), 0.05, 2.95, 0.05, 0xc8ccd0); P(x + 0.9, H + 0.12, o(0.25), 0.05, 2.95, 0.05, 0xc8ccd0);
    for (const g of [-0.35, 0.35]) P(x + g, H + 1.0, o(0.3), 0.05, 0.9, 0.05, 0xc8ccd0); // Griffstangen
    P(x, H, o(1.0), 5.0, 0.12, 2.0, 0xb7b2a6); // Stufe
    P(x, H + 3.55, o(1.0), 5.2, 0.2, 2.2, 0x1f4e8c); P(x, H + 3.75, o(1.0), 5.3, 0.08, 2.3, 0xf2f2f2); // Vordach
    for (const px of [-2.3, 2.3]) { P(x + px, H, o(1.8), 0.32, 3.55, 0.32, 0xe9e4d8); }
    data.glows.push({ x, y: H + 3.5, z: o(1.2), w: 3.4, h: 0.06, d: 0.3, color: 0xfff1d6 });
    for (const px of [-2.3, 2.3]) data.glows.push({ x: x + px, y: H + 2.6, z: o(2.0), w: 0.14, h: 0.4, d: 0.14, color: 0xfff1d6 });
    P(x - 2.9, H + 2.4, o(0.2), 0.9, 0.9, 0.06, 0xf2f2f2); P(x - 2.9, H + 2.43, o(0.24), 0.04, 0.8, 0.04, 0x111111); P(x - 2.9, H + 2.8, o(0.24), 0.8, 0.04, 0.04, 0x111111); // Wanduhr
    for (let k = 0; k < 4; k++) { P(x + 4.4 + k * 0.5, H, o(1.3), 0.06, 1.1, 0.5, 0x9aa0a6); P(x + 4.4 + k * 0.5, H + 0.9, o(1.3), 0.3, 0.05, 0.55, 0x9aa0a6); } // Fahrradständer
    P(x - 5.0, H, o(1.6), 1.8, 0.5, 0.5, 0x8a6a48); P(x - 5.0, H + 0.5, o(1.85), 1.8, 0.5, 0.08, 0x8a6a48); // Bank
    for (const k of [0, 1]) { P(x + 3.6 + k * 0.6, H, o(2.6), 0.6, 1.0, 0.9, 0x7a808a); P(x + 3.6 + k * 0.6, H + 1.0, o(2.6), 0.6, 0.06, 0.95, 0xc8ccd0); } // Gepäckwagen
    data.props.push({ x: x - 3.4, y: H, z: o(2.4), w: 0.22, h: 0.9, d: 0.22, color: 0x1f4e8c, shape: 'cyl' }, { x: x + 3.4, y: H, z: o(2.4), w: 0.22, h: 0.9, d: 0.22, color: 0x1f4e8c, shape: 'cyl' });
  });
  for (const px of [-2.3, 2.3]) data.colliders.push({ x: x + px, z: o(1.8), r: 0.3, h: 3.55 });
  data.colliders.push({ x: x - 5.0, z: o(1.6), r: 0.9, h: 0.6 });
  data.colliders.push({ x: x + 3.9, z: o(2.6), r: 0.8, h: 1.1 });
  data.colliders.push({ x: x - 3.4, z: o(2.4), r: 0.2, h: 0.9 }, { x: x + 3.4, z: o(2.4), r: 0.2, h: 0.9 });
  data.labels.push({ x, y: H + 3.95, z: o(0.09), ry, w: 3.6, h: 0.55, text: 'BAHNHOFSHALLE', style: 'poster' });
  data.labels.push({ x: x + 2.9, y: H + 2.4, z: o(0.09), ry, w: 0.8, h: 0.8, text: 'i', style: 'poster' });
  data.shops.push({ x, z: o(1.2), nx: 0, nz: s, kind: 'station', sp: data.specials.at(-1) }); // nahe zeigt das Modell die Tür
}

/**
 * Hauptbahnhof (Block -1 der Bahnreihe, südlich des Bahnhofsplatzes): Empfangsgebäude mit Uhrenturm zum Bahnhofsplatz (Norden), Gleishalle mit Glasdach,
 * Gleisschilder. Hotel und Post stehen am Busbahnhof (world/busStation.ts). Nur Lage und Maße, kein Zufall.
 */
function grandStation(data: ChunkData, bx: number, zc: number, P: (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void) {
  const H = RAIL_H, cx = bx + BLOCK / 2;
  // Empfangsgebäude (Nordseite): langer Riegel, zwei Seitenflügel, Mittelturm mit Uhr
  special(data, { model: 'Hauptbahnhof', x: cx, y: H, z: zc - 18, ry: Math.PI, color: 0xc2ad8e }, () => {
    data.buildings.push({ x: cx, z: zc - 18, w: 44, d: 10, h: 11, color: 0xc2ad8e });
    data.buildings.push({ x: bx + 6.5, z: zc - 17, w: 11, d: 12, h: 8.5, color: 0xb59f80 });
    data.buildings.push({ x: bx + BLOCK - 6.5, z: zc - 17, w: 11, d: 12, h: 8.5, color: 0xb59f80 });
    data.towers.push({ x: cx, z: zc - 18.5, w: 9, d: 9, h: 9, y: H + 11, color: 0xa8957a, sp: data.specials.at(-1) });
    data.trims.push({ x: cx, z: zc - 18, w: 44.6, d: 10.6, y: H, h: 0.8, color: 0x6a5a48 });
    data.trims.push({ x: cx, z: zc - 18, w: 44.6, d: 10.6, y: H + 10.6, h: 0.5, color: 0x6a5a48 });
    data.trims.push({ x: cx, z: zc - 18.5, w: 9.6, d: 9.6, y: H + 19.6, h: 0.5, color: 0x6a5a48 });
  });
  const back = zc - 18 - 5.05; // Nordfront (Platz)
  data.labels.push({ x: cx, y: H + 14.4, z: back - 0.05, ry: Math.PI, w: 7.4, h: 1.0, text: 'HAUPTBAHNHOF', style: 'shopdealer' });
  data.labels.push({ x: cx, y: H + 14.4, z: zc - 18.5 + 4.55, ry: 0, w: 7.4, h: 1.0, text: 'HAUPTBAHNHOF', style: 'shopdealer' });
  for (const dx of [-12, 12]) data.labels.push({ x: cx + dx, y: H + 7.4, z: back, ry: Math.PI, w: 4.4, h: 0.8, text: dx < 0 ? 'REISEZENTRUM' : 'GEPÄCK', style: 'poster' });
  stationDoor(data, P, cx, zc - 13, 1); stationDoor(data, P, cx + 14, back, -1);
  // Gleishalle: Stahlstützen und Glasdach über allen Bahnsteigen, Stahlbinder alle 8 m (die Südstützen bleiben im Block)
  const zn = zc - 9.4, zs = zc + RAIL_SPAN + 4.4, hz0 = (zn + zs) / 2, hw = zs - zn + 1.2;
  for (const zz of [zn, zs]) for (let t = 4; t <= 44; t += 8) data.colliders.push({ x: bx + t, z: zz, r: 0.3, h: 9.4 });
  special(data, { model: 'Gleishalle', x: cx, y: H, z: hz0, ry: 0, color: 0x4a5058 }, () => { // Stahlwerk; das Glas bleibt, weil es durchsichtig ist
    for (const zz of [zn, zs]) for (let t = 4; t <= 44; t += 8) P(bx + t, H, zz, 0.5, 9.4, 0.5, 0x4a5058);
    for (let t = 4; t <= 44; t += 8) P(bx + t, H + 9.2, hz0, 0.4, 0.45, hw - 0.4, 0x4a5058);
    for (const sz of [-1, 1]) P(cx, H + 9.2, hz0 + sz * (hw / 2 - 0.3), 41, 0.5, 0.35, 0x4a5058); // Traufen
  });
  const glass = { x: cx, y: H + 9.65, z: hz0 } as const;
  data.props.push({ x: glass.x, y: glass.y, z: glass.z, w: 41, h: 0.12, d: hw - 1.2, color: 0xa9c6d6, shape: 'glass' } as Prop);
  data.props.push({ x: glass.x, y: glass.y + 0.12, z: glass.z, w: 41, h: 0.35, d: 5, color: 0xa9c6d6, shape: 'glass' } as Prop); // Firstaufsatz
  for (let t = 6; t <= 42; t += 12) data.glows.push({ x: bx + t, y: H + 9.1, z: hz0, w: 0.5, h: 0.08, d: 8, color: 0xdfe6ee });
}

const onTrack = (i: number, j: number) => j === RAIL_J && i >= RAIL_I0 && i <= RAIL_I1;

/** Bäume, die spätere Schritte (Bahnhofsplatz, Fußgängerbrücken, Straßenbahn) in den Fahrschlauch gesetzt haben, wieder entfernen. */
export function clearRailTrees(data: ChunkData) {
  const x0 = RAIL_I0 * CELL - ROAD, x1 = (RAIL_I1 + 1) * CELL + ROAD, hubX = STATIONS[HUB].i * CELL - 2 * ROAD;
  data.trees = data.trees.filter((t) => !(t.x > x0 && t.x < x1 && (Math.abs(t.z - RAIL_Z) < 2.2 || (t.x > hubX && Math.abs(t.z - RAIL_Z - RAIL2_DZ) < 2.2))));
}

/** Unterkante der Bahnsteigdächer (Welthöhe): Zug und Fahrdraht passen darunter bzw. daneben durch. */
export const ROOF_Y = RAIL_H + 4.4;
/** Block, in dem der Stadtfluss die Bahnreihe quert (`RIVER_I` in world/river.ts, dort würde der Import im Kreis laufen). */
const RIVER_BLOCK = 6;
/** Zaunlinien eines Blocks: z und Blickrichtung der Schilder (nach außen). Südlich folgt der Zaun dem äußersten Gleis. */
export function fenceLines(i: number): [number, number][] {
  const ts = blockTracks(i);
  return [[RAIL_Z - 5.5, Math.PI], [ts[ts.length - 1] + 5.3, 0]];
}
/** Ist (x, z) im Bereich eines Bahnübergangs (Straße samt Gehwegstreifen, Anrampung und Stauraum vor der Schranke)? */
export function inCrossing(x: number, z: number): boolean {
  const k = Math.round((x - gapX(0)) / CELL), ts = crossingTracks(k);
  return ts.length > 0 && Math.abs(x - gapX(k)) < ROAD / 2 + DECK_SIDE + 0.4 && z > ts[0] - DECK_HALF - DECK_RAMP - 0.6 && z < ts[ts.length - 1] + DECK_HALF + DECK_RAMP + 0.6;
}
/** Räumt die Bahnübergänge links und rechts von Block `i`: keine Kegel, Wartehäuschen, Hydranten, Bänke, Bäume, Schilder oder Parkplätze auf den Gleisen und davor. */
function clearCrossings(data: ChunkData, i: number) {
  const x0 = i * CELL - ROAD - DECK_SIDE, x1 = i * CELL + CELL + DECK_SIDE, busy = (o: { x: number; z: number }) => o.x > x0 && o.x < x1 && inCrossing(o.x, o.z), free = (o: { x: number; z: number }) => !busy(o);
  filterProps(data, free);
  data.trees = data.trees.filter(free); data.glows = data.glows.filter(free); data.labels = data.labels.filter(free);
  data.parking = data.parking.filter(free); data.dashes = data.dashes.filter(free);
  data.colliders = data.colliders.filter((o) => o.r < 0 || free(o));
  if (data.seats) data.seats = data.seats.filter(free);
  if (data.stalls) data.stalls = data.stalls.filter(free);
}

/**
 * Macht aus den Blöcken der Bahnreihe Bahngelände: räumt Häuser, Läden und Bäume ab, hält die Bahnübergänge frei und setzt Hindernisse,
 * Lichter, Schilder und Bahnhofsgebäude (kein Zufallsstrom, alles aus der Lage). Läuft nach der normalen Erzeugung, damit die übrige
 * Stadt unverändert bleibt. Die sichtbare Bahnanlage baut `world/railScene.ts`.
 */
export function carveRail(data: ChunkData, cx: number, cz: number) {
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color } as Prop);
  const H = RAIL_H, hubI = STATIONS[HUB].i;
  if (Math.floor(RAIL_J / CHUNK_CELLS) === cz) for (let i = cx * CHUNK_CELLS; i < (cx + 1) * CHUNK_CELLS; i++) clearCrossings(data, i); // zuerst räumen, dann die eigenen Hindernisse setzen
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

      // Gleise, Oberleitung, Zäune, Übergänge und Bahnsteige zeichnet world/railScene.ts (nachgeladen); hier stehen Hindernisse, Schilder und Lichter
      const st = STATIONS.find((s) => s.i === i);
      for (const [track, zt] of blockTracks(i).entries()) for (const w of wireSupports(track)) {
        if (!w.hall && w.x >= bx && w.x < bx + BLOCK) data.colliders.push({ x: w.x, z: zt + w.side * MAST_DZ, r: 0.35, h: 7 });
      }
      // Gleiszaun beidseits des Gleisfelds (nicht im Bahnhofsblock): lückenlose Hitbox aus Kreisen im Abstand 1,2 m (Radius unter 1), Warnschild je Seite
      if (!st) {
        const fx0 = bx + 2.5, fx1 = bx + BLOCK - 2.5;
        for (const [fz, face] of fenceLines(i)) {
          for (let t = fx0; t <= fx1 + 0.01; t += 1.2) data.colliders.push({ x: t, z: fz, r: 0.62, h: 1.7 });
          data.labels.push({ x: (fx0 + fx1) / 2, y: H + 1.2, z: fz + (face === 0 ? 0.09 : -0.09), ry: face, w: 2.6, h: 0.55, text: 'GLEISE · LEBENSGEFAHR', style: 'poster' });
        }
        // Grünstreifen hinter dem Zaun: ein paar Bäume in fester Lage statt einer leeren Pflasterfläche
        for (const [t, dz, sc] of [[9, -13.5, 0.95], [22, -17.5, 1.1], [36, -12.5, 0.85], [14, 1, 0.9], [31, -2.5, 1.05], [42, 2, 0.85]] as const) {
          const z = dz < -5 ? zc + dz : fenceLines(i)[1][0] + 5.5 + dz, q = ((i * 7 + t) % 5) * 0.7;
          if (z < zc + BLOCK / 2 - 3.5 && i !== RIVER_BLOCK && (i + t) % 3 !== 0) data.trees.push({ x: bx + t + q, z, s: sc, kind: ((i + t) & 1) as 0 | 1 });
        }
      }
      const ts = crossingTracks(i);
      if (ts.length) for (const s of [-1, 1]) for (const l of [-1, 1]) { // Schrankenantrieb und Andreaskreuz-Mast, je Seite beider Fahrspuren (trains/crossing.ts)
        const px = gapX(i) + l * GATE_X, pz = (s < 0 ? ts[0] : ts[ts.length - 1]) + s * GATE_DZ;
        data.colliders.push({ x: px, z: pz, r: 0.3, h: 1.2 }, { x: px, z: pz + s * 0.75, r: 0.12, h: 3.3 });
      }
      if (i === RAIL_I0 || i === RAIL_I1) data.glows.push({ x: bx + (i === RAIL_I0 ? 1.75 : BLOCK - 1.75), y: H + 1.5, z: zc, w: 0.24, h: 0.24, d: 0.24, color: 0xff3a24 }); // Warnlicht am Prellbock
      if (i === hubI) data.glows.push({ x: bx + 1.75, y: H + 1.5, z: zc + RAIL2_DZ, w: 0.24, h: 0.24, d: 0.24, color: 0xff3a24 }); // Gleis 2 endet im Hauptbahnhof

      if (st) {
        const top = H + PLAT_H;
        for (const it of platformItems(i)) if (it.r > 0) {
          if (it.kind === 'bench') for (const o of [-0.6, 0.6]) data.colliders.push({ x: it.x + o, z: it.z, r: it.r, h: top + it.h });
          else data.colliders.push({ x: it.x, z: it.z, r: it.r, h: top + it.h });
        }
        for (const s of [-1, 1] as const) {
          const az = platformAxis(i, s);
          for (const dz of [-1.15, 1.15]) data.glows.push({ x: bx + BLOCK / 2, y: ROOF_Y - 0.07, z: az + dz, w: PLAT_HALF * 2 - 2, h: 0.05, d: 0.16, color: 0xe8eef4 }); // Lichtbänder unter dem Dach
          for (let t = 4; t < BLOCK - 5; t += 9) (data.lit ??= []).push({ x: bx + t + 2, y: top + 0.03, z: az, w: 11, d: 3.9 }); // Licht auf dem Bahnsteig (nachts)
        }
        if (i === hubI) grandStation(data, bx, zc, P);
        else {
          const brick = STATIONS.indexOf(st) % 2 === 0;
          special(data, { model: brick ? 'Vorortbahnhof-A' : 'Vorortbahnhof-B', x: bx + BLOCK / 2, y: H, z: zc - 17.5, ry: 0, color: brick ? 0xa9553d : 0xe6d9bd }, () => {
            data.buildings.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34, d: 9, h: 7.5, color: 0xb8a58a });
            data.trims.push({ x: bx + BLOCK / 2, z: zc - 17.5, w: 34.6, d: 9.6, y: H, h: 0.7, color: 0x6a5a48 });
          });
          data.labels.push({ x: bx + BLOCK / 2, y: H + 5.6, z: zc - 17.5 + 4.7, ry: 0, w: 6.6, h: 0.9, text: st.name.toUpperCase(), style: 'shopdealer' });
          stationDoor(data, P, bx + BLOCK / 2, zc - 13, 1);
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
