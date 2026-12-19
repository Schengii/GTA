import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGloss } from '../render/materials';
import { DestSign, signPlane } from './destSign';
import { HeadBeam } from './headBeam';
import { CLEAR_AFTER, LOOK_AHEAD, blockerAhead, obstacleSpeed, type Blocker } from './obstacles';
import { ownGeometry } from '../render/autoDispose';
import { extrudeY, extrudeZ, merge, nosePlan, rod, roofProfile, taperZ, vbox, vcyl, type Geo } from '../render/vcGeo';
import { CELL, ROAD } from '../world/dims';
import type { Collider } from '../world/city';
import { CrossingGate } from './crossing';
/** Schranken entstehen im Umkreis `CROSSING_BUILD` (m) um den Spieler und fallen jenseits `CROSSING_KEEP` wieder weg (Draw-Calls: jeder Übergang kostet rund 14). */
const CROSSING_BUILD = 190, CROSSING_KEEP = 230;
import { laneAt, GATE_DZ, crossingTracks, RAIL_H, RAIL_I0, RAIL_I1, RAIL_TOP, RAIL_Z, RAIL2_DZ, SERVICES, STATIONS, nextOnService, serviceDest, type Service, gapX, mergeRailState, railState, stationX } from '../world/rail';
import type { Vehicle } from '../vehicles/vehicle';

/** Wagenlängen: Endwagen mit Führerstand, Mittelwagen. Zusammen 45 m, passt in einen Bahnsteigblock (48 m). */
const LENGTHS = [15, 14, 15];
const GAP = 0.6;
const HALF_SPAN = (LENGTHS.reduce((a, b) => a + b, 0) + GAP * 2) / 2;
const WIDTH = 3.0;
export const TRAIN_SPEED = 28;
const ACCEL = 1.1, BRAKE = 1.3, DWELL = 25;
/** Fern vom Spieler (kein Fahrgast, niemand am Bahnsteig) hält der Zug nur kurz; so sinken die Wartezeiten der Linie. */
export const QUICK_DWELL = 9, QUICK_FAR = 180;
/** Nachts hellt ein schwacher Eigenlicht-Anteil den Lack auf, sonst sind die Wagen bei Regen und Dunkelheit fast schwarz. */
export function nightLift(m: THREE.MeshLambertMaterial | THREE.MeshPhongMaterial, night: number) {
  const k = Math.max(0, Math.min(1, (night - 0.2) / 0.6));
  m.emissive.setRGB(0.07 * k, 0.08 * k, 0.1 * k);
}
/** Ruck (m/s³): Beschleunigung wird weich auf- und abgebaut, der Zug ruckt nicht mehr an und hält ohne Stoß. */
const JERK = 0.9;
/** Planverzögerung vor dem Halt: kleiner als BRAKE, damit der Ruck-Verzug nicht über den Bahnsteigpunkt hinausschießt. */
const PLAN_BRAKE = 0.95;
/** Sicherheitsabstand (m) zum Zug voraus und Spurtoleranz (m): Gleise liegen 9 m auseinander. */
export const SAFE_GAP = 30, LANE_TOL = 4;
/** Höchsttempo (m/s), mit dem ein Zug noch rechtzeitig `SAFE_GAP` vor einem Hindernis in `room` m zum Stehen kommt. */
export function safeSpeed(room: number): number { return Number.isFinite(room) ? Math.sqrt(2 * PLAN_BRAKE * Math.max(0, room - SAFE_GAP)) : Infinity; }
/** Sekunden vor der Abfahrt, in denen das Türschließsignal ertönt. */
const CLOSE_WARN = 4;

/** Alles, was die Kamera und das Mitfahren an einem Fahrzeug brauchen. */
export interface TrainCar {
  x: number; z: number; heading: number; speed: number; wrecked: false;
  /** Gleis (0 = erstes, 1 = zweites): zu welchem `TrainSystem` der Wagen gehört */
  track: number;
  group: THREE.Group;
  spec: { name: string; length: number; width: number; kind: 'train' };
  index: number;
  /** Fahrgast-Silhouetten an den Fenstern (je Halt zufällig besetzt) */
  /** Fahrgäste hinter den Fenstern (nur Wagen aus `buildCar`). */
  pax?: Seats;
}

/** Sitzplätze eines Wagens: ein Mesh für alle, `show` fragt je Platz und zeichnet nur die besetzten. */
export interface Seats { count: number; mesh: THREE.Mesh; show(taken: () => boolean): void }

/** Ecken je Platz (zwei Kästen zu je 36, ohne Index aus `merge`). */
const SEAT_VERTS = 72;
function seats(parts: Geo[]): Seats {
  const count = parts.length / 2, mesh = ownGeometry(new THREE.Mesh(merge(parts), paxMat));
  const index = new THREE.BufferAttribute(new Uint16Array(count * SEAT_VERTS), 1);
  mesh.geometry.setIndex(index);
  mesh.visible = false;
  return {
    count, mesh,
    show(taken) {
      let n = 0;
      for (let s = 0; s < count; s++) {
        if (!taken()) continue;
        for (let k = 0; k < SEAT_VERTS; k++) index.array[n++] = s * SEAT_VERTS + k;
      }
      index.needsUpdate = true;
      mesh.geometry.setDrawRange(0, n);
      mesh.visible = n > 0;
    },
  };
}

/** Scheiben: dunkel mit Himmelsspiegelung, nachts scheint das Wageninnere durch (`emissive`, siehe `TrainSystem.update`). */
const windowMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x1d2733, vertexColors: true, specular: 0x222222, shininess: 60 }), 0.1, 'zugglas', 0.4);
const lampEast = new THREE.MeshBasicMaterial({ color: 0xfff6cc, vertexColors: true }), lampWest = new THREE.MeshBasicMaterial({ color: 0xd01818, vertexColors: true });
const bodyMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack', 0.08);
const paxMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const SKIN = [0xd9a47c, 0xb97a56, 0xf0c8a0, 0x8a5a3a], CLOTH = [0x2d3a4a, 0x6a2f2f, 0x3d5a3a, 0x555555, 0xcfa32a, 0x2a5fa8];

const WHITE = 0xe6e8ec, ROOF = 0x9aa0a6, UNDER = 0x2b2e33, DOOR = 0xc3c9d0, METAL = 0x7c8288, BLACK = 0x15181c;
/** Höhenbänder des Wagenkastens (Unterkante, Oberkante, halbe Breite). */
const BAND = { under: [0.5, 0.95, 1.38], low: [0.95, 1.3, 1.5], stripe: [1.3, 1.62, 1.505], mid: [1.62, 2.0, 1.5], glass: [2.0, 2.95, 1.48], up: [2.95, 3.35, 1.46], roof: [3.35, 3.78, 1.46] } as const;
/** Länge der Kopfform am Führerstand (in der Wagenlänge enthalten); Lage der Doppeltüren; Fahrdrahthöhe über dem Wagenboden. */
const NOSE = 2.4, DOOR_Z = 3.9, WIRE_LOCAL = 5.5 - RAIL_TOP;
const rect = (hw: number, y0: number, y1: number): [number, number][] => [[-hw, y0], [hw, y0], [hw, y1], [-hw, y1]];

/** Lackierung je Gleis: Wagenkasten, Streifen, Kopf (nur Gleis 1). */
export interface Livery { body: number; stripe: number; front: number }
const LIVERIES: Livery[] = [{ body: WHITE, stripe: 0xe07a1f, front: 0xe07a1f }];

/** Kopf für die Spitze in +z ab z = 0 (danach gedreht und an das Wagenende geschoben): farbige Front, schräge Scheibe. */
function headParts(cab: 1 | -1, e: number, L: Livery) {
  const body: Geo[] = [], glass: Geo[] = [], lamp: Geo[] = [];
  const place = (g: Geo) => { if (cab < 0) g.rotateY(Math.PI); g.translate(0, 0, e - cab * NOSE); return g; };
  const band = (b: readonly [number, number, number], depth: number, k1: number, color: number, tip = 0.62) =>
    place(taperZ(extrudeY(nosePlan(b[2], 0, depth, tip, 8), b[0], b[1], color), 0, b[0], b[1], k1));
  body.push(band(BAND.under, NOSE - 0.25, 1, UNDER), band(BAND.low, NOSE, 0.98, L.front), band(BAND.stripe, NOSE * 0.98, 0.99, L.stripe), band(BAND.mid, NOSE * 0.97, 0.93, L.front));
  glass.push(band(BAND.glass, NOSE * 0.9, 0.45, 0xffffff));
  body.push(band(BAND.up, NOSE * 0.4, 0.8, L.body), band([BAND.roof[0], BAND.roof[1] - 0.08, BAND.roof[2]], NOSE * 0.32, 0.35, ROOF));
  body.push(place(vbox(2.1, 0.34, 0.28, 0, 0.34, NOSE - 0.42, 0x3a3e44)), place(vbox(2.2, 0.08, 0.34, 0, 0.6, NOSE - 0.4, 0xd9b01c))); // Schienenräumer mit gelber Kante
  body.push(place(rod(0, 0.82, NOSE - 0.5, 0, 0.82, NOSE + 0.12, 0.09, 0x2a2d31, 8)), place(vbox(0.42, 0.4, 0.22, 0, 0.82, NOSE + 0.02, 0x4a4f55)), place(vbox(0.2, 0.2, 0.06, 0, 0.82, NOSE + 0.15, 0x8a9096))); // Mittelpufferkupplung
  for (const sx of [-1, 1]) body.push(place(rod(sx * 0.32, 0.72, NOSE - 0.15, sx * 0.42, 0.5, NOSE - 0.05, 0.025, sx < 0 ? 0xb02a20 : 0x23262a, 5))); // Bremsschläuche
  body.push(place(rod(0, 2.02, NOSE * 0.86 + 0.02, 0, 2.93, NOSE * 0.4 + 0.02, 0.03, BLACK, 4))); // Mittelholm
  for (const sx of [-1, 1]) body.push(place(rod(sx * 0.12, 2.03, NOSE * 0.86 + 0.05, sx * 0.62, 2.46, NOSE * 0.6 + 0.09, 0.016, BLACK, 3))); // Scheibenwischer
  for (const sx of [-1, 1]) { // Leuchteneinheit: schwarzes Gehäuse, zwei runde Optiken
    body.push(place(vbox(0.6, 0.3, 0.5, sx * 0.72, 1.46, NOSE * 0.83, BLACK)));
    for (const o of [-0.14, 0.14]) lamp.push(place(rod(sx * 0.72 + o, 1.46, NOSE * 0.83 + 0.2, sx * 0.72 + o, 1.46, NOSE * 0.83 + 0.275, 0.105, 0xffffff, 12)));
    body.push(place(vbox(0.05, 0.36, 0.1, sx * 1.56, 2.5, NOSE * 0.1, BLACK)), place(vbox(0.14, 0.04, 0.05, sx * 1.5, 2.66, NOSE * 0.1, BLACK))); // Rückspiegel
  }
  body.push(place(vbox(1.66, 0.37, 0.16, 0, 3.14, NOSE * 0.4 - 0.02, BLACK))); // Gehäuse der Zielanzeige
  lamp.push(place(rod(0, 3.43, NOSE * 0.2, 0, 3.43, NOSE * 0.42, 0.08, 0xffffff, 10))); // Spitzenlicht oben
  return { body, glass, lamp };
}

/** Scherenstromabnehmer bis an den Fahrdraht (bei z = zc auf dem Dach). */
function pantograph(zc: number): Geo[] {
  const out: Geo[] = [], y0 = BAND.roof[1] + 0.12, top = WIRE_LOCAL - 0.03, mid = (y0 + top) / 2;
  out.push(vbox(1.2, 0.1, 1.6, 0, y0 - 0.05, zc, UNDER));
  for (const [x, z] of [[-0.5, -0.65], [0.5, -0.65], [-0.5, 0.65], [0.5, 0.65]]) out.push(vcyl(0.06, 0.07, 0.14, x, BAND.roof[1] - 0.02, zc + z, 0x6b3b2a, 6));
  for (const sx of [-0.35, 0.35]) { // Raute aus vier Armen je Seite
    out.push(rod(sx, y0, zc - 0.7, sx * 0.6, mid, zc, 0.03, METAL), rod(sx, y0, zc + 0.7, sx * 0.6, mid, zc, 0.03, METAL));
    out.push(rod(sx * 0.6, mid, zc, sx * 0.3, top - 0.08, zc - 0.45, 0.03, METAL), rod(sx * 0.6, mid, zc, sx * 0.3, top - 0.08, zc + 0.45, 0.03, METAL));
  }
  for (const dz of [-0.45, 0.45]) out.push(rod(-0.85, top - 0.04, zc + dz * 0.5, 0.85, top - 0.04, zc + dz * 0.5, 0.035, BLACK)); // Schleifleisten
  for (const sx of [-1, 1]) out.push(rod(sx * 0.85, top - 0.04, zc, sx * 1.02, top - 0.25, zc, 0.03, BLACK));
  out.push(rod(-0.15, top - 0.08, zc - 0.45, -0.15, top - 0.08, zc + 0.45, 0.025, METAL), rod(0.15, top - 0.08, zc - 0.45, 0.15, top - 0.08, zc + 0.45, 0.025, METAL));
  return out;
}

/** Ziffer aus sieben Strichen an der Wagenseite `s` (Höhe y, Mitte z): Wagennummer ohne eigene Textur. */
const SEGMENTS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
function digit(d: string, s: number, y: number, z: number, color: number): Geo[] {
  const x = s * 1.507, w = 0.1, h = 0.1, r = -s; // `r`: rechts aus Sicht des Betrachters
  const at: Record<string, [number, number, number, number]> = { a: [0, h, w, 0.022], g: [0, 0, w, 0.022], d: [0, -h, w, 0.022], b: [r * w / 2, h / 2, 0.022, h], c: [r * w / 2, -h / 2, 0.022, h], f: [-r * w / 2, h / 2, 0.022, h], e: [-r * w / 2, -h / 2, 0.022, h] };
  return [...(SEGMENTS[d] ?? '')].map((k) => vbox(0.012, at[k][3], at[k][2], x, y + at[k][1], z + at[k][0], color));
}

/** Türblatt eines Wagens: Seite (local x) und Schieberichtung (local z). */
export interface DoorLeaf { mesh: THREE.Mesh; s: number; f: number }
/**
 * Türen eines Wagens öffnen: `k` 0 = zu, 1 = ganz offen. Die Blätter treten erst leicht aus der Wand, dann gleiten sie zur Seite.
 * `closedSide`: Wagenseite (local x = ±1), die geschlossen bleibt (kein Bahnsteig); 0 = beide.
 */
export function setDoorOpen(g: THREE.Group, k: number, closedSide = 0) {
  const leaves = g.userData.leaves as DoorLeaf[] | undefined;
  if (!leaves) return;
  for (const l of leaves) {
    const o = l.s === closedSide ? 0 : k;
    l.mesh.position.set(l.s * 0.09 * Math.min(1, o * 3), 0, l.f * 0.74 * o);
  }
}

/** Ein Wagen mit der Längsachse z; `sign`: Zielanzeige an Front und Seiten; `number`: Wagennummer an der Seite; cab: -1 Führerstand am -z-Ende, 1 am +z-Ende, 0 keiner. */
export function buildCar(len: number, cab: -1 | 0 | 1, L: Livery, headLamp?: THREE.Material, sign?: DestSign, number = ''): THREE.Group {
  const g = new THREE.Group();
  const pax: Geo[] = [];
  const body: Geo[] = [], glass: Geo[] = [], lamp: Geo[] = [];
  /** Türblätter je Seite und Schieberichtung getrennt, damit sie beim Halt aufgleiten (`setDoorOpen`). */
  const leaf: Record<string, Geo[]> = {};
  const hl = len / 2, z0 = cab < 0 ? -hl + NOSE : -hl + 0.15, z1 = cab > 0 ? hl - NOSE : hl - 0.15, B = BAND;
  body.push(extrudeZ(rect(B.under[2], B.under[0], B.under[1]), z0 + 0.3, z1 - 0.3, UNDER));
  body.push(extrudeZ(rect(B.low[2], B.low[0], B.low[1]), z0, z1, L.body));
  body.push(extrudeZ(rect(B.stripe[2], B.stripe[0], B.stripe[1]), z0, z1, L.stripe));
  body.push(extrudeZ(rect(B.mid[2], B.mid[0], B.mid[1]), z0, z1, L.body));
  glass.push(extrudeZ(rect(B.glass[2], B.glass[0], B.glass[1]), z0, z1, 0xffffff));
  body.push(extrudeZ(rect(B.up[2], B.up[0], B.up[1]), z0, z1, L.body));
  body.push(extrudeZ(roofProfile(B.roof[2], B.roof[0], B.roof[1], 0.42, 5), z0, z1, ROOF));
  // Fenster: 1,9 m breit, dazwischen weiße Holme; die Fahrgäste sitzen hinter den mittleren Fenstern
  const n = Math.floor((len - 5) / 2.6), wins: number[] = [];
  for (let k = 0; k < n; k++) wins.push((k - (n - 1) / 2) * 2.6);
  for (const t of [-1, 1]) { const wz = t * (DOOR_Z + 0.75 + 1.25); if (wz - 1 > z0 && wz + 1 < z1) wins.push(wz); }
  const gx = B.glass[2] + 0.006;
  for (const s of [-1, 1]) {
    // weiße Flächen zwischen den Fenstern (Fensterband ist durchgehend dunkel)
    const edges = [z0, ...wins.flatMap((w) => [w - 0.95, w + 0.95]).sort((a, b) => a - b), z1];
    for (let k = 0; k + 1 < edges.length; k += 2) {
      const a = edges[k], b = edges[k + 1];
      if (b - a > 0.05) body.push(vbox(0.02, 0.95, b - a, s * gx, 2.475, (a + b) / 2, L.body));
    }
    for (const w of wins) body.push(vbox(0.025, 0.06, 1.9, s * (gx + 0.002), 2.03, w, BLACK), vbox(0.025, 0.06, 1.9, s * (gx + 0.002), 2.92, w, BLACK)); // Fensterrahmen
    for (const t of [-1, 1]) { // Doppeltür mit Scheiben, Trittstufe, grüner Taster
      const dz = t * DOOR_Z;
      glass.push(vbox(0.03, 2.05, 1.5, s * 1.51, 1.98, dz, 0x9a9a9a)); // Türöffnung: nachts scheint das Licht heraus
      for (const f of [-1, 1]) (leaf[`${s}|${f}`] ??= []).push(vbox(0.04, 2.0, 0.72, s * 1.525, 1.98, dz + f * 0.37, DOOR), vbox(0.045, 0.85, 0.46, s * 1.53, 2.45, dz + f * 0.37, 0x1d2733));
      body.push(vbox(0.06, 0.1, 0.1, s * 1.54, 1.7, dz + 0.85, 0x3aa84a), vbox(0.04, 0.16, 0.16, s * 1.53, 1.7, dz + 0.85, 0x2a2d31)); // Türtaster
      for (const f of [-1, 1]) body.push(vbox(0.05, 2.06, 0.06, s * 1.515, 1.98, dz + f * 0.77, 0x2f343a)); // Türrahmen
      body.push(vbox(0.06, 0.07, 1.56, s * 1.515, 3.03, dz, 0x2f343a), vbox(0.06, 0.06, 0.34, s * 1.53, 3.11, dz, 0xd9641c)); // Sturz mit Warnleuchte
      body.push(vbox(0.25, 0.06, 1.5, s * 1.55, 0.92, dz, METAL), vbox(0.04, 0.065, 1.5, s * 1.665, 0.92, dz, 0xe8c52a)); // Trittstufe mit gelber Kante
      for (const f of [-1, 1]) (leaf[`${s}|${f}`]).push(vbox(0.045, 1.9, 0.03, s * 1.532, 1.98, dz + f * 0.03, 0xe8c52a)); // gelbe Schließkante
    }
    for (const wz of wins.slice(0, n)) { // Fahrgäste vor dem Fensterband
      pax.push(vbox(0.04, 0.3, 0.32, s * (gx + 0.03), 2.75, wz, SKIN[Math.abs(Math.round(wz + len)) % SKIN.length]), vbox(0.04, 0.42, 0.62, s * (gx + 0.03), 2.3, wz, CLOTH[Math.abs(Math.round(wz * 3 + len)) % CLOTH.length]));
    }
  }
  // Feine Kanten: Regenrinne, Schürzenkante, Fugen der Schürze, Zierlinie unter dem Streifen
  for (const s of [-1, 1]) {
    body.push(vbox(0.05, 0.05, z1 - z0, s * 1.475, 3.36, (z0 + z1) / 2, 0x7d848a), vbox(0.03, 0.04, z1 - z0, s * 1.5, 0.965, (z0 + z1) / 2, 0x5a6066), vbox(0.02, 0.03, z1 - z0, s * 1.505, 1.25, (z0 + z1) / 2, L.stripe));
    for (let z = z0 + 1.2; z < z1 - 0.6; z += 2.4) body.push(vbox(0.02, 0.42, 0.025, s * 1.385, 0.72, z, 0x15181b));
  }
  // Drehgestelle: Rahmen, Räder, Federn; Unterflurkästen dazwischen
  for (const t of [-1, 1]) {
    const bz = t * len * 0.33;
    body.push(vbox(2.2, 0.25, 3.0, 0, 0.62, bz, UNDER));
    for (const s of [-1, 1]) {
      body.push(vbox(0.16, 0.4, 3.2, s * 1.05, 0.5, bz, 0x24272b));
      for (const az of [-1.1, 1.1]) {
        body.push(rod(s * 0.65, 0.46, bz + az, s * 0.8, 0.46, bz + az, 0.46, 0x16181b, 14));
        body.push(rod(s * 0.83, 0.46, bz + az, s * 0.88, 0.46, bz + az, 0.16, METAL, 8)); // Radlagerdeckel
        body.push(vcyl(0.11, 0.11, 0.3, s * 1.05, 0.72, bz + az * 0.55, 0x8a2a20, 6)); // Feder
      }
    }
  }
  for (const [z, w] of [[0, 3.2], [len * 0.17, 1.4], [-len * 0.17, 1.4]] as const) body.push(vbox(2.2, 0.45, w, 0, 0.62, z, 0x3a3e44));
  // Dach: Klimageräte, bei Führerstandswagen der Stromabnehmer
  for (const t of [-1, 1]) if (!(cab && t === cab)) body.push(extrudeZ(roofProfile(0.75, B.roof[1] - 0.05, B.roof[1] + 0.3, 0.14), t * len * 0.2 - 1.0, t * len * 0.2 + 1.0, 0xb4b9be));
  if (cab !== 0) {
    const e = cab * hl;
    const h = headParts(cab, e, L); body.push(...h.body); glass.push(...h.glass); lamp.push(...h.lamp);
    body.push(...pantograph(e - cab * 4.4));
  }
  for (const s of [-1, 1]) { // Übergang zum Nachbarwagen: Faltenbalg (je Wagen die halbe Lücke), Kupplung
    if (cab === s) continue;
    const e0 = s * (hl - 0.15);
    for (let k = 0; k < 4; k++) { const a = e0 + s * k * 0.1, b = e0 + s * (k + 1) * 0.1; body.push(extrudeZ(roofProfile(1.2 - (k % 2) * 0.08, 0.95, 3.45, 0.3), Math.min(a, b), Math.max(a, b), k % 2 ? 0x24272b : 0x3a3e44)); }
    body.push(vbox(0.8, 0.22, 0.4, 0, 0.8, s * (hl - 0.05), BLACK));
  }
  // Innenraum (nur beim Fensterblick sichtbar, `userData.interior`): Boden, Sitzbänke zwischen den Türen, Haltestangen, Deckenband
  const inner: Geo[] = [vbox(2.9, 0.05, len - 0.4, 0, 1.0, 0, 0x5a5f66), vbox(1.2, 0.05, len - 0.4, 0, 3.3, 0, 0xd8dbe0)];
  for (const s of [-1, 1]) {
    const bays: [number, number][] = [[-hl + 1.0, -DOOR_Z - 1.2], [-DOOR_Z + 1.2, DOOR_Z - 1.2], [DOOR_Z + 1.2, hl - 1.0]];
    for (const [a, b] of bays) {
      if (b - a < 1) continue;
      const mid = (a + b) / 2, w = b - a - 0.2, seatCol = cab && Math.abs(mid) > hl - 4 ? 0x2c4a7a : 0x3a5c8e;
      inner.push(vbox(0.6, 0.1, w, s * 1.1, 1.45, mid, seatCol), vbox(0.1, 0.3, w, s * 1.42, 1.65, mid, seatCol), vbox(0.5, 0.3, w, s * 1.1, 1.22, mid, 0x24272b));
    }
    for (const t of [-1, 1]) inner.push(vbox(0.05, 2.0, 0.05, s * 0.95, 2.3, t * (DOOR_Z + 0.9), METAL), vbox(0.05, 2.0, 0.05, s * 0.95, 2.3, t * (DOOR_Z - 0.9), METAL));
    inner.push(vbox(0.04, 0.04, len - 1, s * 0.55, 3.15, 0, METAL)); // Haltegriff-Stange längs unter der Decke
  }
  const im = ownGeometry(new THREE.Mesh(merge(inner), bodyMat)); im.visible = false; g.add(im); g.userData.interior = im;
  for (const s of [-1, 1]) [...number].forEach((d, i) => body.push(...digit(d, s, 1.12, s * (-(number.length - 1) / 2 + i) * -0.17 + (cab || 1) * (hl - 4.2), 0x2a2f35)));
  const bm = new THREE.Mesh(merge(body), bodyMat); bm.castShadow = true;
  g.add(ownGeometry(bm), ownGeometry(new THREE.Mesh(merge(glass), windowMat)));
  const leaves: DoorLeaf[] = [];
  for (const key of Object.keys(leaf)) {
    const [s, f] = key.split('|').map(Number);
    const m = ownGeometry(new THREE.Mesh(merge(leaf[key]), bodyMat));
    g.add(m); leaves.push({ mesh: m, s, f });
  }
  g.userData.leaves = leaves;
  if (pax.length) { const p = seats(pax); g.add(p.mesh); g.userData.pax = p; }
  if (sign) { // Zielanzeigen: an der Front über der Scheibe, seitlich in Wagenmitte unter der Dachkante
    const faces: THREE.BufferGeometry[] = [];
    if (cab) faces.push(signPlane(0, 3.14, cab * (hl - NOSE + NOSE * 0.4 + 0.065), 1.56, 0.3, cab > 0 ? 0 : Math.PI, 0));
    for (const s of [-1, 1]) faces.push(signPlane(s * 1.478, 3.16, 0, 1.9, 0.27, (s * Math.PI) / 2, 1));
    g.add(ownGeometry(new THREE.Mesh(mergeGeometries(faces)!, sign.material)));
  }
  if (lamp.length) g.add(ownGeometry(new THREE.Mesh(merge(lamp), headLamp ?? (cab > 0 ? lampEast : lampWest))));
  return g;
}

/**
 * Zug auf der Bahnstrecke (Reihe RAIL_J): fährt zwischen den Bahnhöfen hin und her, hält 25 s am Bahnsteig, schließt die
 * Schranken an den Bahnübergängen und trennt Fahrzeuge und Spieler vom Gleis.
 */
export class TrainSystem {
  readonly group = new THREE.Group();
  readonly cars: TrainCar[] = [];
  private readonly beam = new HeadBeam();
  readonly sign = new DestSign();
  /** Mitte des Zuges (x), Fahrtrichtung (+1 Osten, -1 Westen), Tempo (m/s, vorzeichenlos). */
  x: number;
  dir: 1 | -1 = 1;
  speed = 0;
  /** Index in STATIONS, zu dem der Zug fährt (oder an dem er steht). */
  target = 1;
  dwell = 8;
  /** z der Gleismitte dieses Zuges und Gleisnummer. */
  readonly trackZ: number;
  readonly track: number;
  /** Linie dieses Gleises (Halte, Ziele). */
  readonly service: Service;
  /** Zugführer-Modus: der Spieler fährt selbst (Gas/Bremse über `input` -1..1). */
  manual = false;
  input = 0;
  /** Durchsagen (Abfahrt, nächster Halt, Ankunft). */
  onAnnounce: ((text: string) => void) | null = null;
  /** Türsignal am Halt: `open` bei Ankunft, sonst kurz vor der Abfahrt (für den Ton). */
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  /** Beschleunigung (m/s², mit Vorzeichen), Türsignal zum Schließen schon gegeben. */
  private acc = 0;
  private swayT = Math.random() * 100;
  /** Türstellung 0..1 (zu..offen). */
  private doorK = 0;
  private closeWarned = true;
  private announcedNear = false;
  private crossings = new Map<number, CrossingGate>();
  private blink = 0;
  /** Beim Anfahren eines Bahnübergangs: Hupe (vom Spiel verdrahtet). */
  /** Hupe vor einem Übergang, mit der Lage der Zugspitze (für die Lautstärke). */
  onHorn: ((x: number, z: number) => void) | null = null;
  private hornCd = 0;

  /**
   * @param track 0 = erstes Gleis (RAIL_Z), jedes weitere RAIL2_DZ weiter südlich
   * @param start Bahnhof, an dem der Zug anfängt (Zug 2 startet am anderen Ende und fährt entgegen)
   */
  constructor(private scene: THREE.Scene, track = 0, start = 1, private extra: Collider[] = []) {
    this.track = track; this.trackZ = RAIL_Z + track * RAIL2_DZ;
    this.service = SERVICES[track] ?? SERVICES[0];
    const stops = this.service.stops;
    if (!stops.includes(start)) start = stops.reduce((a, b) => (Math.abs(b - start) < Math.abs(a - start) ? b : a));
    this.target = start; this.dir = start === stops[stops.length - 1] ? -1 : 1;
    this.x = stationX(STATIONS[start]);
    LENGTHS.forEach((len, index) => {
      const g = buildCar(len, index === 0 ? -1 : index === LENGTHS.length - 1 ? 1 : 0, LIVERIES[track], undefined, this.sign, `42${track + 1}0${index + 1}`);
      g.position.y = RAIL_H + RAIL_TOP; // Räder auf den Schienenköpfen
      g.rotation.y = Math.PI / 2;
      g.rotation.order = 'YXZ'; // z = Wiegen um die Längsachse, x = Nicken (für `sway`)
      this.group.add(g);
      this.cars.push({ track: this.track, x: 0, z: this.trackZ, heading: Math.PI / 2, speed: 0, wrecked: false, group: g, spec: { name: 'Zug', length: len, width: WIDTH, kind: 'train' }, index, pax: g.userData.pax as Seats | undefined });
    });
    scene.add(this.group);
    this.placeCars();
  }

  /** Wagenmitten entlang x. */
  /** Fahrtrichtung der letzten Fahrt (bestimmt, welche Weiche S1 nimmt); ändert sich erst, wenn der Zug rollt. */
  private routeDir: 1 | -1 = 1;
  private placeCars() {
    if (this.speed > 0.3) this.routeDir = this.dir;
    let cursor = this.x - HALF_SPAN;
    for (const car of this.cars) {
      const len = car.spec.length;
      car.x = cursor + len / 2;
      const lane = laneAt(this.track, car.x, this.routeDir);
      car.z = lane.z;
      car.heading = (this.dir > 0 ? Math.PI / 2 : -Math.PI / 2) - Math.atan(lane.slope) * this.dir;
      car.speed = this.speed;
      car.group.position.x = car.x;
      car.group.position.z = lane.z;
      car.group.rotation.y = Math.PI / 2 - Math.atan(lane.slope);
      cursor += len + GAP;
    }
  }

  /** Richtung der nächsten Abfahrt (am Linienende kehrt der Zug um), unterwegs die Fahrtrichtung. */
  get departDir(): 1 | -1 {
    if (this.manual || this.dwell <= 0) return this.dir;
    return (Math.sign(stationX(STATIONS[nextOnService(this.service, this.target, this.dir).next]) - this.x) || 1) as 1 | -1;
  }
  /** Spitze des Zuges in Richtung `d` (x). */
  front(d: 1 | -1 = this.dir) { return this.x + d * HALF_SPAN; }

  /** Steht am Bahnsteig (Türen offen), sonst null. */
  get atStation() {
    if (this.manual) return this.speed < 0.3 ? STATIONS.find((s) => Math.abs(stationX(s) - this.x) < 6) ?? null : null;
    return this.speed < 0.3 && this.dwell > 0 ? STATIONS[this.target] : null;
  }

  /** Nächster Halt und Entfernung dorthin. */
  get nextStop() {
    if (this.manual) { // nächster Bahnhof in Fahrtrichtung
      const ahead = STATIONS.filter((s) => (stationX(s) - this.x) * this.dir > -6).sort((a, b) => Math.abs(stationX(a) - this.x) - Math.abs(stationX(b) - this.x))[0] ?? STATIONS[this.target];
      return { name: ahead.name, dist: Math.abs(stationX(ahead) - this.x) };
    }
    const s = STATIONS[this.target];
    return { name: s.name, dist: Math.abs(stationX(s) - this.x) };
  }

  /** Wiegen und Nicken: Fahrtwind und Gleislage lassen die Wagen leicht schwanken, Bremsen senkt die Nase, Anfahren hebt sie. */
  private sway(dt: number) {
    this.swayT += dt;
    const k = Math.min(1, this.speed / 18), t = this.swayT;
    const pitch = (Math.max(0, -this.acc) * 0.004 - Math.max(0, this.acc) * 0.0022) * this.dir;
    this.cars.forEach((c, i) => {
      c.group.rotation.z = k * (Math.sin(t * 2.3 + i * 2.1) * 0.0045 + Math.sin(t * 5.1 + i * 0.7) * 0.0018);
      c.group.rotation.x = pitch + k * Math.sin(t * 1.3 + i * 1.7) * 0.0012;
    });
  }

  /** Türen: gehen kurz nach der Ankunft auf und kurz nach dem Warnsignal zu; am dritten Gleis ist nur die Bahnsteigseite (Norden) offen. */
  private updateDoors(dt: number) {
    const open = !this.manual && this.speed === 0 && this.dwell > CLOSE_WARN - 0.8 && this.dwell < DWELL - 0.8;
    const k = Math.max(0, Math.min(1, this.doorK + (open ? 1 : -1) * dt * 0.65));
    if (k === this.doorK) return;
    this.doorK = k;
    for (const c of this.cars) setDoorOpen(c.group, k, this.track === 2 ? -1 : 0);
  }

  /** Besetzung der Fenster neu würfeln (nach jedem Halt). */
  private shuffleOccupants() {
    for (const c of this.cars) c.pax?.show(() => Math.random() < 0.4);
  }

  /** Fahrtrichtung wechseln (nur im Stand, Zugführer-Modus). */
  reverse() { if (this.speed < 0.3) this.dir = (this.dir * -1) as 1 | -1; }

  /** Zugführer-Modus beenden: der Zug folgt wieder dem Fahrplan (am nächsten Bahnhof). */
  releaseManual() {
    this.manual = false;
    let best = this.service.stops[0];
    for (const i of this.service.stops) if (Math.abs(stationX(STATIONS[i]) - this.x) < Math.abs(stationX(STATIONS[best]) - this.x)) best = i;
    this.target = best;
    if (Math.abs(stationX(STATIONS[best]) - this.x) < 6) { this.x = stationX(STATIONS[best]); this.speed = 0; this.acc = 0; this.dwell = 10; this.closeWarned = false; }
    else { this.dwell = 0; this.dir = (Math.sign(stationX(STATIONS[best]) - this.x) || 1) as 1 | -1; }
  }

  /** Nächster Wagen im Umkreis von r um den Punkt (Tür-Reichweite) oder null. */
  carNear(px: number, pz: number, r: number): TrainCar | null {
    let best: TrainCar | null = null, bd = r;
    for (const c of this.cars) {
      const dx = Math.max(0, Math.abs(px - c.x) - c.spec.length / 2), dz = Math.max(0, Math.abs(pz - c.z) - WIDTH / 2);
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Andere Züge, die dieser beachten muss (Hauptbahn: beide Systeme); leer, solange niemand sie setzt. */
  peers: readonly TrainSystem[] = [];
  /** Freie Strecke (m) von der Spitze bis zum nächsten Wagen eines anderen Zuges voraus auf derselben Spur, sonst unendlich. */
  roomAhead(): number {
    const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0], front = lead.x + this.dir * lead.spec.length / 2;
    let room = Infinity;
    for (const o of this.peers) {
      if (o === this) continue;
      for (const c of o.cars) {
        if (Math.abs(c.z - lead.z) > LANE_TOL) continue;
        const d = (c.x - this.dir * c.spec.length / 2 - front) * this.dir; // Abstand zur nahen Wagenkante
        if (d > -1 && d < room) room = d;
      }
    }
    return room;
  }

  /** Freie Strecke bis zum nächsten Hindernis im Fahrschlauch (Auto, Spielfigur) und wie lange der Zug schon davor wartet. */
  blockRoom = Infinity;
  private waited = 0;
  private blocker: Vehicle | null = null;
  /** Fahrzeug, vor dem der Zug seit `CLEAR_AFTER` s steht: das Spiel räumt es von den Gleisen. */
  get stuckBlocker(): Vehicle | null { return this.waited > CLEAR_AFTER ? this.blocker : null; }
  private blockHornCd = 0;
  /** Je Bild vor `update`: Fahrzeuge und Spielfigur zu Fuß im Schlauch voraus suchen. */
  watch(vehicles: readonly Vehicle[], foot: { x: number; z: number } | null) {
    this.seen = vehicles;
    const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0], front = lead.x + this.dir * lead.spec.length / 2;
    const items: Blocker[] = [];
    for (const v of vehicles) if (!v.staged && Math.abs(v.z - this.trackZ) < 12 && Math.abs(v.x - front) < LOOK_AHEAD + 20) items.push({ x: v.x, z: v.z, hl: v.spec.length / 2, hw: v.spec.width / 2, speed: Math.abs(v.speed), ref: v });
    if (foot) items.push({ x: foot.x, z: foot.z, hl: 0.3, hw: 0.3, speed: Infinity });
    const ahead = blockerAhead(front, this.dir, this.trackZ, items, WIDTH / 2);
    this.blockRoom = ahead.room;
    this.blocker = (ahead.item?.ref as Vehicle | undefined) ?? null;
  }

  private seen: readonly Vehicle[] = [];
  /** Steht ein Fahrzeug im Übergang (zwischen den Schranken)? Dann bleiben die Ausfahrt-Schranken offen. */
  private vehiclesIn(k: number): boolean {
    const xc = gapX(k), ts = crossingTracks(k);
    if (!ts.length) return false;
    return this.seen.some((v) => !v.staged && Math.abs(v.x - xc) < ROAD / 2 + v.spec.width && v.z > ts[0] - GATE_DZ - v.spec.length / 2 && v.z < ts[ts.length - 1] + GATE_DZ + v.spec.length / 2);
  }

  private closedFor(k: number): boolean {
    const xc = gapX(k), front = this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN, rear = this.dir > 0 ? this.x - HALF_SPAN : this.x + HALF_SPAN;
    const ahead = (xc - front) * this.dir, behind = (xc - rear) * this.dir;
    if (!this.manual && this.dwell > 0 && this.speed === 0) { // am Bahnsteig: der Übergang in Abfahrtsrichtung schließt kurz vor der Abfahrt
      const d = this.departDir, gap = d > 0 ? xc - this.x - HALF_SPAN : this.x - HALF_SPAN - xc;
      return this.dwell < CLOSE_WARN + 1 && gap > -4 && gap < 24;
    }
    return ahead < 6 + this.speed * 5 && behind > -4;
  }

  update(dt: number, px: number, pz: number, night: number) {
    // Fahrplan: Halt, dann zum nächsten Bahnhof; an den Endbahnhöfen wenden
    const tx = stationX(STATIONS[this.target]);
    const remaining = (tx - this.x) * this.dir;
    this.sign.set(this.service.code, serviceDest(this.service, this.departDir), STATIONS[this.target].name === serviceDest(this.service, this.departDir) || this.dwell > 0 ? '' : `über ${STATIONS[this.target].name}`);
    if (this.manual) {
      if (this.input > 0) this.speed = Math.min(TRAIN_SPEED, this.speed + ACCEL * dt);
      else if (this.input < 0) this.speed = Math.max(0, this.speed - BRAKE * 1.4 * dt);
      else this.speed = Math.max(0, this.speed - 0.15 * dt);
      this.x += this.dir * this.speed * dt;
      const lo = RAIL_I0 * CELL + HALF_SPAN + 3, hi = stationX(STATIONS[STATIONS.length - 1]) + 0.5;
      if (this.x < lo || this.x > hi) { this.x = Math.min(hi, Math.max(lo, this.x)); this.speed = 0; } // Prellbock
    } else if (this.dwell > 0) {
      this.speed = Math.max(0, this.speed - BRAKE * dt);
      if (this.speed < 0.3) { this.speed = 0; this.dwell -= dt; }
      if (this.dwell < CLOSE_WARN && !this.closeWarned) { this.closeWarned = true; this.onDoors?.(false, this.x, this.trackZ); }
      if (this.dwell <= 0) {
        const { next } = nextOnService(this.service, this.target, this.dir);
        this.target = next;
        this.dir = Math.sign(stationX(STATIONS[next]) - this.x) as 1 | -1 || 1;
        this.hornCd = 0;
        this.announcedNear = false;
        this.shuffleOccupants();
        this.onAnnounce?.(`${this.service.code} → ${serviceDest(this.service, this.dir).toUpperCase()} · ABFAHRT – NÄCHSTER HALT ${STATIONS[next].name.toUpperCase()}`);
      }
    } else {
      // Wunschtempo aus der Reststrecke (Bremsparabel), Beschleunigung folgt ihm mit begrenztem Ruck
      // (der Verzug beim Aufbauen der Bremsung kostet Strecke: halbe Anlaufzeit mal Tempo), die letzten Meter rollt er langsam heran
      const lag = 0.7 * this.speed * PLAN_BRAKE / JERK;
      const brakeCurve = Math.sqrt(Math.max(0, 2 * PLAN_BRAKE * (remaining - lag - 0.05)));
      // Blocksicherung: nie schneller, als der Bremsweg bis `SAFE_GAP` vor dem nächsten Zug auf demselben Gleis reicht
      this.waited = this.speed < 0.3 && this.blockRoom < 30 ? this.waited + dt : 0;
      const desired = Math.min(safeSpeed(this.roomAhead()), obstacleSpeed(this.blockRoom, this.waited), TRAIN_SPEED, Math.max(brakeCurve, Math.min(0.4, 0.8 * Math.max(0, remaining))));
      const want = Math.max(-BRAKE, Math.min(ACCEL, (desired - this.speed) / 0.8));
      this.acc += Math.max(-JERK * dt, Math.min(JERK * dt, want - this.acc));
      this.speed = Math.max(0, this.speed + this.acc * dt);
      this.x += this.dir * this.speed * dt;
      if (!this.announcedNear && remaining < 400) { this.announcedNear = true; this.onAnnounce?.(`NÄCHSTER HALT ${STATIONS[this.target].name.toUpperCase()}`); }
      if (Math.abs(remaining) < 0.8 && this.speed < 0.01) { this.speed = 0; this.acc = 0; this.dwell = Math.hypot(this.x - px, this.trackZ - pz) > QUICK_FAR ? QUICK_DWELL : DWELL; this.closeWarned = false; this.onDoors?.(true, this.x, this.trackZ); this.onAnnounce?.(`ANKUNFT ${STATIONS[this.target].name.toUpperCase()}`); }
    }
    this.placeCars();
    this.updateDoors(dt);
    this.sway(dt);
    railState.parts[this.track] = { cars: this.cars.map((c) => ({ x: c.x, z: c.z, hl: c.spec.length / 2, speed: this.speed, dir: this.dir })), speed: this.speed, dir: this.dir, closed: new Set<number>() };
    if (night > 0.35) windowMat.emissive.setHex(0xffe0a0); else windowMat.emissive.setHex(0);
    nightLift(bodyMat, night);
    { const lead = this.cars[this.dir > 0 ? this.cars.length - 1 : 0]; this.beam.update(lead.group, lead.spec.length, this.dir, night); }
    lampEast.color.setHex(this.dir > 0 ? 0xfff6cc : 0xd01818);
    lampWest.color.setHex(this.dir > 0 ? 0xd01818 : 0xfff6cc);

    // Bahnübergänge: geschlossen, solange der Zug nah ist; Bauteile nur in der Nähe des Spielers
    for (let k = RAIL_I0; k < RAIL_I1; k++) if (this.closedFor(k)) railState.parts[this.track].closed.add(k);
    mergeRailState();
    this.blink += dt;
    for (const [k, c] of this.crossings) {
      if (Math.abs(gapX(k) - px) > CROSSING_KEEP || Math.abs(RAIL_Z - pz) > CROSSING_KEEP) { c.dispose(); this.crossings.delete(k); }
    }
    const k0 = Math.round((px - gapX(0)) / CELL);
    for (let k = k0 - 4; k <= k0 + 4; k++) {
      if (this.track !== 0 || k < RAIL_I0 || k > RAIL_I1 || this.crossings.has(k) || Math.abs(RAIL_Z - pz) > CROSSING_BUILD || Math.abs(gapX(k) - px) > CROSSING_BUILD) continue;
      this.crossings.set(k, new CrossingGate(k, this.scene, this.extra)); // Index RAIL_I1: dort quert nur noch die Ringbahn (Gleis 2)
    }
    for (const c of this.crossings.values()) c.update(dt, railState.closed.has(c.k), this.blink, this.vehiclesIn(c.k));
    // Hinderniswarnung: Dauerton, solange ein Hindernis voraus den Zug bremst oder festhält
    this.blockHornCd -= dt;
    if (this.blockRoom < 140 && this.speed > 0.5 && this.blockHornCd <= 0) { this.onHorn?.(this.x + this.dir * HALF_SPAN, this.trackZ); this.blockHornCd = 3.5; }
    // Hupe vor dem nächsten Übergang
    this.hornCd -= dt;
    if (this.speed > 8 && this.hornCd <= 0) {
      for (let k = RAIL_I0; k < RAIL_I1; k++) {
        const d = (gapX(k) - (this.dir > 0 ? this.x + HALF_SPAN : this.x - HALF_SPAN)) * this.dir;
        if (d > 60 && d < 110 && Math.hypot(gapX(k) - px, RAIL_Z - pz) < 250) { this.onHorn?.(this.x + this.dir * HALF_SPAN, this.trackZ); this.hornCd = 12; break; }
      }
    }
  }

  /**
   * Fahrzeuge und Figuren vom Zug fernhalten: wer in den Wagenkasten gerät, wird zur Seite geschoben, Fahrzeuge bekommen Aufprallstärke.
   * `onPlayer(deadly)`: die Spielfigur zu Fuß wurde getroffen.
   */
  collide(vehicles: Vehicle[], foot: { x: number; z: number } | null, onPlayer: (deadly: boolean) => void) {
    const trainV = this.speed * this.dir;
    for (const v of vehicles) {
      if (Math.abs(v.z - this.trackZ) > 17 || Math.abs(v.x - this.x) > HALF_SPAN + 8) continue;
      const hw = WIDTH / 2 + v.spec.width / 2 * 0.9;
      for (const c of this.cars) {
        if (Math.abs(v.x - c.x) < c.spec.length / 2 + v.spec.length / 2 * 0.5 && Math.abs(v.z - c.z) < hw) {
          const side = v.z >= c.z ? 1 : -1;
          v.z = c.z + side * (hw + 0.05);
          const rel = Math.hypot(v.vx - trainV, v.vz);
          if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (this.speed > 2 ? 8 : 0));
          v.vz = side * Math.abs(v.vz) * 0.2;
          v.vx += (trainV - v.vx) * 0.3;
          break;
        }
      }
    }
    if (foot) {
      for (const c of this.cars) {
        if (Math.abs(foot.x - c.x) < c.spec.length / 2 + 0.3 && Math.abs(foot.z - c.z) < WIDTH / 2 + 0.3) {
          const side = foot.z >= c.z ? 1 : -1;
          foot.z = c.z + side * (WIDTH / 2 + 0.4);
          onPlayer(this.speed > 2);
          break;
        }
      }
    }
  }
}

/** Wagen zum Einsteigen: der nächste in Türreichweite über alle haltenden Züge (am Mittelbahnsteig stehen zwei zur Wahl). */
export function boardableCar(trains: readonly TrainSystem[], px: number, pz: number): TrainCar | null {
  let best: TrainCar | null = null;
  for (const t of trains) {
    const c = t.atStation ? t.carNear(px, pz, 5) : null;
    if (c && (!best || Math.abs(pz - c.z) < Math.abs(pz - best.z))) best = c;
  }
  return best;
}
