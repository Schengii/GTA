import * as THREE from 'three';
import { KIND, Mesher } from '../render/mesher';
import { BLOCK, CELL } from './dims';
import { RAIL_J, RAIL_Z } from './rail';
import { BRIDGE_INSET, RIVER_I, RIVER_J0, RIVER_J1, RIVER_W, STEP_HALF, STEP_LEN, STEP_SLOPE, riverBridge } from './river';
import { modelKit } from './modelKit';
import { carModel, loadModels } from '../vehicles/carData';
import { railMaterial } from './railScene';
import { SEA_LEVEL } from './terrain';
import url from './shore.bin?url';

/** Modelle für Boote und Ufer (`scripts/blender/ufer.py`), vor der ersten `RiverScene` laden. */
export const loadShore = () => loadModels(url);

/**
 * Sichtbares Bauwerk des Stadtflusses (nachgeladen): Flussbett, Kaimauern, Treppen, Geländer, Bogenbrücken und Boote.
 * Das Wasser ist die Meeresfläche (`sceneSetup.ts`), Asphalt und Gehweg sind im Shader ausgespart. Maße kommen aus `river.ts`.
 * Ortskoordinaten: x ab Flussmitte, z ab Nordkante des Blocks.
 */
const W = RIVER_W / 2, H = 0.25, BED = -2, Z0 = BRIDGE_INSET, Z1 = BLOCK - BRIDGE_INSET;
/** Dunkle Fläche knapp unter dem Wasserspiegel: Das Wasser schreibt keine Tiefe, die Umgebungsverdeckung (SSAO) sähe sonst das tiefe Bett. */
const MUD_Y = SEA_LEVEL - 0.14;
const STONE = 0x9a958a, COPING = 0xb9b4a8, STEP = 0xa7a297, IRON = 0x2f363c, MUD = 0x2c3328, SOFFIT = 0x6f6b62, DARK = 0x0d0f10;
/** Reichweite der Kleinteile (Geländer, Treppen) in m. */
export const RIVER_DETAIL = 210;
/** So nah (m) am Block steht das feine Geländer, so nah liegen die feinen Boote. */
const RAIL_NEAR = 30, ROW_NEAR = 45, TOUR_NEAR = 90;
const fineMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const MID_X = RIVER_I * CELL + BLOCK / 2;

/** Mauern, Bett und Abdeckung eines Wasserabschnitts von z0 bis z1. */
export function quay(m: Mesher, z0: number, z1: number, oz = 0) {
  const a = oz + z0, b = oz + z1, zm = (a + b) / 2, S = KIND.stone;
  m.quad([-W, MUD_Y, b], [W, MUD_Y, b], [W, MUD_Y, a], [-W, MUD_Y, a], MUD);
  m.quad([-W, BED, b], [-W, BED, a], [-W, H, a], [-W, H, b], STONE, S);
  m.quad([W, BED, a], [W, BED, b], [W, H, b], [W, H, a], STONE, S);
  for (const sg of [-1, 1]) for (const [u, v] of [[a - 0.7, zm - STEP_HALF], [zm + STEP_HALF, b + 0.7]]) m.box(sg * (W + 0.3), H, (u + v) / 2, 0.8, 0.16, v - u, COPING, KIND.concrete);
}

/** Geländerabschnitte zu beiden Seiten der Treppe mit Zahl der Felder. */
const railRuns = (a: number, b: number) => { const zm = (a + b) / 2; return [[a, zm - STEP_HALF - 0.1], [zm + STEP_HALF + 0.1, b]].map(([u, v]) => ({ u, v, n: Math.max(1, Math.round((v - u) / 2.2)) })); };

/** Feine Fassung von `quayRail` aus Modellen. */
export function quayRailNear(z0: number, z1: number) {
  const kit = modelKit(), top = H + 0.16;
  for (const sg of [-1, 1]) {
    const x = sg * (W + 0.35);
    for (const { u, v, n } of railRuns(z0, z1)) {
      const d = (v - u) / (n * 2);
      for (let k = 0; k <= n; k++) kit.put('Kaipfosten', x, top, u + ((v - u) * k) / n);
      for (let k = 0; k < n * 2; k++) kit.put('Kaigelaender', x, top, u + (k + 0.5) * d, 0, undefined, [1, 1, d]);
    }
    kit.put('Rettungsring', x + sg * 0.07, top, (z0 + z1) / 2 + sg * (STEP_HALF + 1.4), sg > 0 ? 0 : Math.PI); // zum Gehweg hin
  }
  return kit.all()!;
}

/** Geländer, Treppen und Rettungsringe eines Abschnitts. */
export function quayDetail(m: Mesher, z0: number, z1: number, oz = 0) { quayRail(m, z0, z1, oz); quaySteps(m, z0, z1, oz); }
/** Geländer und Rettungsringe (einfache Fassung für die Ferne). */
function quayRail(m: Mesher, z0: number, z1: number, oz = 0) {
  const a = oz + z0, b = oz + z1, zm = (a + b) / 2, top = H + 0.16;
  for (const sg of [-1, 1]) {
    const x = sg * (W + 0.35);
    for (const { u, v, n } of railRuns(a, b)) {
      for (let k = 0; k <= n; k++) { const z = u + ((v - u) * k) / n; m.box(x, top, z, 0.09, 1.0, 0.09, IRON); }
      for (const [y, r] of [[1.02, 0.045], [0.7, 0.02], [0.42, 0.02], [0.14, 0.02]]) m.rod([x, top + y, u], [x, top + y, v], r, IRON, 4);
    }
    const rz = zm + sg * (STEP_HALF + 1.4); // Rettungsring am Geländer
    for (let k = 0; k < 8; k++) {
      const t0 = (k / 8) * Math.PI * 2, t1 = ((k + 1) / 8) * Math.PI * 2, R = 0.32;
      m.rod([x - sg * 0.1, top + 0.62 + Math.sin(t0) * R, rz + Math.cos(t0) * R], [x - sg * 0.1, top + 0.62 + Math.sin(t1) * R, rz + Math.cos(t1) * R], 0.07, k % 2 ? 0xf0efe8 : 0xd23a2a, 4);
    }
  }
}
/** Treppen ins Wasser mit Wangen. */
function quaySteps(m: Mesher, z0: number, z1: number, oz = 0) {
  const zm = oz + (z0 + z1) / 2;
  for (const sg of [-1, 1]) {
    const n = 8, run = STEP_LEN / n; // Treppe ins Wasser, davor je eine Wange
    for (let k = 0; k < n; k++) { const y = H - k * run * STEP_SLOPE - 0.02; m.box(sg * (W - (k + 0.5) * run), y - 0.5, zm, run, 0.5, STEP_HALF * 2, STEP, KIND.concrete); }
    for (const c of [-1, 1]) {
      const z = zm + c * (STEP_HALF + 0.15), xa = sg * W, xb = sg * (W - STEP_LEN), ya = H + 0.3, yb = H - STEP_LEN * STEP_SLOPE + 0.35;
      for (const o of [-0.15, 0.15]) {
        const zz = z + o;
        if (sg * o > 0) m.quad([xa, BED, zz], [xa, ya, zz], [xb, yb, zz], [xb, BED, zz], STONE, KIND.stone);
        else m.quad([xb, BED, zz], [xb, yb, zz], [xa, ya, zz], [xa, BED, zz], STONE, KIND.stone);
      }
      if (sg > 0) m.quad([xb, yb, z + 0.15], [xa, ya, z + 0.15], [xa, ya, z - 0.15], [xb, yb, z - 0.15], COPING, KIND.concrete);
      else m.quad([xa, ya, z + 0.15], [xb, yb, z + 0.15], [xb, yb, z - 0.15], [xa, ya, z - 0.15], COPING, KIND.concrete);
      m.quad([xb, BED, z - sg * 0.15], [xb, yb, z - sg * 0.15], [xb, yb, z + sg * 0.15], [xb, BED, z + sg * 0.15], STONE, KIND.stone, true);
    }
  }
}

const PIERS = [-5, 5], SPRING = -1.3, CROWN = -0.32, SEG = 8;
/** Öffnungen der drei Bögen (x von, bis). */
export const ARCHES: [number, number][] = [[-W + 0.6, PIERS[0] - 0.5], [PIERS[0] + 0.5, PIERS[1] - 0.5], [PIERS[1] + 0.5, W - 0.6]];
const archY = (t: number) => SPRING + (CROWN - SPRING) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));

/** Bogenfront bei z, Blick nach `face` (-1 = Norden); darüber ein Gesims. */
function facade(m: Mesher, z: number, face: 1 | -1) {
  const S = KIND.stone;
  const wall = (x0: number, y0: number, x1: number, y1: number, top = H) => {
    if (face > 0) m.quad([x0, y0, z], [x1, y1, z], [x1, top, z], [x0, top, z], STONE, S);
    else m.quad([x1, y1, z], [x0, y0, z], [x0, top, z], [x1, top, z], STONE, S);
  };
  for (const [a, b] of [[-W, ARCHES[0][0]], [ARCHES[0][1], ARCHES[1][0]], [ARCHES[1][1], ARCHES[2][0]], [ARCHES[2][1], W]]) wall(a, BED, b, BED);
  for (const [a, b] of ARCHES) {
    for (let k = 0; k < SEG; k++) wall(a + ((b - a) * k) / SEG, archY(k / SEG), a + ((b - a) * (k + 1)) / SEG, archY((k + 1) / SEG));
    m.box((a + b) / 2, CROWN, z + face * 0.04, 0.42, 0.42, 0.16, COPING, KIND.concrete); // Schlussstein
  }
  m.box(0, H - 0.14, z + face * 0.06, RIVER_W, 0.14, 0.2, COPING, KIND.concrete);
  for (const p of PIERS) m.box(p, BED, z + face * 0.3, 0.9, SPRING + 0.25 - BED, 0.7, STONE, S); // Pfeilervorlage
}
/** Gewölbe und Pfeilerwände zwischen z0 und z1 (Unterseite, vom Wasser aus gesehen). */
function vault(m: Mesher, z0: number, z1: number) {
  const C = KIND.concrete;
  for (const [a, b] of ARCHES) {
    for (let k = 0; k < SEG; k++) {
      const xa = a + ((b - a) * k) / SEG, xb = a + ((b - a) * (k + 1)) / SEG, ya = archY(k / SEG), yb = archY((k + 1) / SEG);
      m.quad([xa, ya, z0], [xb, yb, z0], [xb, yb, z1], [xa, ya, z1], SOFFIT, C);
    }
    m.quad([a, BED, z1], [a, BED, z0], [a, SPRING, z0], [a, SPRING, z1], STONE, KIND.stone);
    m.quad([b, BED, z0], [b, BED, z1], [b, SPRING, z1], [b, SPRING, z0], STONE, KIND.stone);
  }
}
/** Bogenbrücke vom Ende eines Blocks zum nächsten: das Wasser läuft darunter durch. */
export function bridge(m: Mesher) {
  const z1 = CELL + BRIDGE_INSET;
  m.quad([-W, MUD_Y, z1], [W, MUD_Y, z1], [W, MUD_Y, Z1], [-W, MUD_Y, Z1], MUD);
  facade(m, Z1, -1); facade(m, z1, 1); vault(m, Z1, z1);
}
/** Geschlossenes Ende (Flussende, Gleisdamm): gleiche Bögen, dahinter dunkle Durchlässe. `face` = Blickrichtung zum Wasser. */
export function closedEnd(m: Mesher, z: number, face: 1 | -1) {
  const back = z - face * 2.2;
  facade(m, z, face); vault(m, Math.min(z, back), Math.max(z, back));
  for (const [a, b] of ARCHES) {
    if (face > 0) m.quad([a, BED, back], [b, BED, back], [b, H, back], [a, H, back], DARK); else m.quad([b, BED, back], [a, BED, back], [a, H, back], [b, H, back], DARK);
  }
  m.quad([-W, SEA_LEVEL - 0.4, Math.max(z, back)], [W, SEA_LEVEL - 0.4, Math.max(z, back)], [W, SEA_LEVEL - 0.4, Math.min(z, back)], [-W, SEA_LEVEL - 0.4, Math.min(z, back)], DARK);
}

/** Ruderboot: spitzer Bug, zwei Bänke, Riemen; Mitte im Ursprung, Wasserlinie bei y = 0. */
export function rowboat(): Mesher {
  const m = new Mesher(), hull = 0x7c4630, inner = 0xb48a5c, B = 0.72;
  const out: [number, number][] = [[-B, -1.7], [B, -1.7], [B, 0.7], [0, 2.1], [-B, 0.7]]; // Grundriss (x, z)
  for (let k = 0; k < out.length; k++) {
    const [ax, az] = out[(k + 1) % out.length], [bx, bz] = out[k], k2 = 0.78;
    m.quad([ax * k2, -0.2, az * k2], [bx * k2, -0.2, bz * k2], [bx, 0.38, bz], [ax, 0.38, az], hull);
    m.quad([bx * k2, 0.02, bz * k2], [ax * k2, 0.02, az * k2], [ax * 0.93, 0.38, az * 0.93], [bx * 0.93, 0.38, bz * 0.93], inner);
    m.quad([ax, 0.38, az], [bx, 0.38, bz], [bx * 0.93, 0.385, bz * 0.93], [ax * 0.93, 0.385, az * 0.93], 0xd8c6a0);
  }
  m.quad([-B * 0.78, 0.03, 0.6], [B * 0.78, 0.03, 0.6], [B * 0.78, 0.03, -1.3], [-B * 0.78, 0.03, -1.3], inner);
  m.quad([-B * 0.78, 0.03, 0.6], [0, 0.03, 1.6], [0, 0.03, 1.6], [B * 0.78, 0.03, 0.6], inner);
  for (const z of [-1.0, 0.2]) m.box(0, 0.2, z, 1.28, 0.05, 0.26, inner);
  for (const sg of [-1, 1]) m.rod([sg * 0.3, 0.3, -1.4], [sg * 0.42, 0.33, 1.1], 0.03, 0xd8c6a0, 4);
  return m;
}

/** Ausflugsschiff am Kai: Rumpf mit Streifen, Fahrgastraum mit Fensterband, Oberdeck mit Reling und Steuerhaus. */
export function tourBoat(): Mesher {
  const m = new Mesher(), out: [number, number][] = [[-2.1, -8], [2.1, -8], [2.1, 5.5], [1.2, 8.2], [0, 9.2], [-1.2, 8.2], [-2.1, 5.5]];
  for (let k = 0; k < out.length; k++) {
    const [ax, az] = out[(k + 1) % out.length], [bx, bz] = out[k];
    m.quad([ax * 0.92, -0.4, az * 0.97], [bx * 0.92, -0.4, bz * 0.97], [bx, 0.55, bz], [ax, 0.55, az], 0x1f4468);
    m.quad([ax, 0.55, az], [bx, 0.55, bz], [bx, 0.9, bz], [ax, 0.9, az], 0xf1efe8, 0, true);
    m.quad([ax, 0.6, az], [bx, 0.6, bz], [0, 0.6, 0], [0, 0.6, 0], 0x9a7a52);
  }
  m.box(0, 0.6, -1.2, 3.4, 0.5, 11.6, 0xf1efe8); m.box(0, 1.1, -1.2, 3.3, 0.85, 11.5, 0x24313a);
  for (let z = -6.9; z < 4.7; z += 1.64) m.box(0, 1.1, z, 3.42, 0.85, 0.14, 0xf1efe8);
  m.box(0, 1.95, -1.2, 3.7, 0.14, 12, 0xf1efe8, 0, 0, true);
  m.box(0, 2.09, 2.6, 2.2, 0.6, 2.2, 0xf1efe8); m.box(0, 2.69, 2.6, 2.1, 0.6, 2.1, 0x24313a); m.box(0, 3.29, 2.6, 2.5, 0.1, 2.5, 0x1f4468);
  for (const sg of [-1, 1]) {
    m.rod([sg * 1.75, 2.75, -7.1], [sg * 1.75, 2.75, 1.4], 0.03, 0xc9ced2); m.rod([sg * 1.75, 2.42, -7.1], [sg * 1.75, 2.42, 1.4], 0.02, 0xc9ced2);
    for (let z = -7.1; z < 1.5; z += 1.7) m.rod([sg * 1.75, 2.09, z], [sg * 1.75, 2.75, z], 0.025, 0xc9ced2);
    for (const z of [-5.6, -3.6, -1.6]) { m.box(sg * 0.8, 2.09, z, 1.1, 0.42, 0.4, 0xb4552f); m.box(sg * 0.8, 2.5, z - 0.17, 1.1, 0.36, 0.07, 0xb4552f); }
    for (const z of [-5, 0, 4.4]) m.box(sg * 2.16, 0.05, z, 0.14, 0.55, 0.34, 0x17181a); // Fender
  }
  return m;
}

/** Liegeplätze: Ruderboote neben den Treppen, zwei Ausflugsschiffe am Kai (Weltkoordinaten; `j` ohne Gleisblock). */
export function moorings() {
  const row: { x: number; z: number; ry: number }[] = [], tour: { x: number; z: number; ry: number }[] = [];
  for (let j = RIVER_J0; j <= RIVER_J1; j++) {
    if (j === RAIL_J) continue;
    const z = j * CELL, k = j - RIVER_J0;
    if (k % 9 === 7) { tour.push({ x: MID_X - W + 2.7, z: z + 11.8, ry: 0 }); continue; }
    if (k % 2 === 0) row.push({ x: MID_X + W - 1.1, z: z + 30.5, ry: 0.06 }, { x: MID_X + W - 1.2, z: z + 35.2, ry: 3.0 });
    if (k % 3 === 1) row.push({ x: MID_X - W + 1.1, z: z + 17, ry: 3.2 });
  }
  return { row, tour };
}

export class RiverScene {
  readonly group = new THREE.Group();
  private detail: THREE.InstancedMesh;
  private steps: THREE.InstancedMesh;
  private boats: THREE.InstancedMesh;
  private tours: THREE.InstancedMesh;
  /** Feine Fassungen aus Blender, nur in der Nähe (fehlen, wenn die Modelle nicht geladen sind). */
  private fine: { rail: THREE.InstancedMesh; bollards: THREE.InstancedMesh; boats: THREE.InstancedMesh; tours: THREE.InstancedMesh } | null = null;
  private spots = moorings();
  private at = '';

  constructor(scene: THREE.Scene) {
    this.group.name = 'riverScene';
    const std: number[] = [], bridges: number[] = [];
    for (let j = RIVER_J0; j <= RIVER_J1; j++) { if (j !== RAIL_J) std.push(j); if (riverBridge(j)) bridges.push(j); }
    const of = (f: (m: Mesher) => void) => { const m = new Mesher(); f(m); return m.build(); };
    this.place('kai', of((m) => quay(m, Z0, Z1)), std);
    this.place('bruecken', of(bridge), bridges);
    this.detail = this.place('gelaender', of((m) => quayRail(m, Z0, Z1)), std);
    this.steps = this.place('treppen', of((m) => quaySteps(m, Z0, Z1)), std);
    const railEnd = RAIL_Z - 3.4 - RAIL_J * CELL;
    this.place('enden', of((m) => { // Einzelstücke in Weltlage von z
      closedEnd(m, RIVER_J0 * CELL + Z0, 1); closedEnd(m, RIVER_J1 * CELL + Z1, -1);
      quay(m, Z0, railEnd, RAIL_J * CELL); quayDetail(m, Z0, railEnd, RAIL_J * CELL);
      closedEnd(m, RAIL_J * CELL + railEnd, -1); closedEnd(m, (RAIL_J + 1) * CELL + Z0, 1);
    }), [0]);
    this.boats = this.place('boote', rowboat().build(), this.spots.row.map(() => 0));
    this.tours = this.place('ausflugsschiffe', tourBoat().build(), this.spots.tour.map(() => 0));
    if (carModel('Ruderboot')) {
      const near = (name: string, geo: THREE.BufferGeometry, n: number) => { const o = this.place(name, geo, Array.from({ length: n }, () => 0), fineMat); o.count = 0; return o; };
      const one = (model: string) => modelKit().put(model, 0, 0, 0).all()!;
      this.fine = { rail: near('gelaender-nah', quayRailNear(Z0, Z1), std.length), bollards: near('poller', one('Poller'), this.bollards.length), boats: near('boote-nah', one('Ruderboot'), this.spots.row.length), tours: near('ausflugsschiffe-nah', one('Ausflugsschiff'), this.spots.tour.length) };
      this.fine.boats.castShadow = this.fine.tours.castShadow = true;
    }
    this.boats.castShadow = this.tours.castShadow = true;
    scene.add(this.group);
  }

  /** Poller auf der Mauerkrone vor jedem Boot. */
  private bollards = [...this.spots.row.map((s) => ({ s, dz: 0 })), ...this.spots.tour.flatMap((s) => [-6.5, 6].map((dz) => ({ s, dz })))].map(({ s, dz }) => ({ x: MID_X + Math.sign(s.x - MID_X) * (W + 0.1), z: s.z + dz }));

  private place(name: string, geo: THREE.BufferGeometry, js: number[], mat: THREE.Material = railMaterial()) {
    const m = new THREE.InstancedMesh(geo, mat, js.length);
    m.name = name; m.receiveShadow = true;
    js.forEach((j, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(MID_X, 0, j * CELL)));
    m.computeBoundingSphere();
    this.group.add(m);
    return m;
  }

  /** Kleinteile nur in der Nähe, Boote schaukeln sacht. */
  update(px: number, pz: number, time: number) {
    this.group.visible = Math.abs(px - MID_X) < 700;
    if (!this.group.visible) return;
    const near: number[] = [], close: number[] = [], beside = this.fine && Math.abs(px - MID_X) < W + RAIL_NEAR;
    for (let k = RIVER_J0; k <= RIVER_J1; k++) {
      if (k === RAIL_J) continue;
      if (beside && Math.max(k * CELL + Z0 - pz, pz - k * CELL - Z1) < RAIL_NEAR) close.push(k);
      if (Math.abs((k + 0.4) * CELL - pz) < RIVER_DETAIL) near.push(k);
    }
    const key = `${near}|${close}`;
    if (key !== this.at) {
      this.at = key;
      this.put(this.steps, near.map((k) => ({ x: MID_X, y: 0, z: k * CELL })));
      this.put(this.detail, near.filter((k) => !close.includes(k)).map((k) => ({ x: MID_X, y: 0, z: k * CELL })));
      if (this.fine) {
        this.put(this.fine.rail, close.map((k) => ({ x: MID_X, y: 0, z: k * CELL })));
        this.put(this.fine.bollards, this.bollards.filter((b) => close.includes(Math.floor(b.z / CELL))).map((b) => ({ x: b.x, y: H + 0.16, z: b.z })));
      }
    }
    const inReach = Math.abs(px - MID_X) < RIVER_DETAIL;
    this.detail.visible = this.detail.count > 0 && inReach; this.steps.visible = this.steps.count > 0 && inReach;
    const seen = Math.abs(px - MID_X) < 400;
    this.boats.visible = this.tours.visible = seen;
    if (this.fine) this.fine.boats.visible = this.fine.tours.visible = seen;
    if (seen) { this.rock(this.boats, this.fine?.boats, this.spots.row, time, 1, px, pz, ROW_NEAR); this.rock(this.tours, this.fine?.tours, this.spots.tour, time * 0.6, 0.35, px, pz, TOUR_NEAR); }
  }
  private put(mesh: THREE.InstancedMesh, at: { x: number; y: number; z: number }[]) {
    at.forEach((p, i) => mesh.setMatrixAt(i, this.m.makeTranslation(p.x, p.y, p.z)));
    mesh.count = at.length; mesh.visible = at.length > 0; mesh.instanceMatrix.needsUpdate = true;
    if (at.length) mesh.computeBoundingSphere();
  }

  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private m = new THREE.Matrix4(); private one = new THREE.Vector3(1, 1, 1);
  /** Schaukelt die Boote; wer näher als `reach` liegt, kommt in das feine Mesh. */
  private rock(far: THREE.InstancedMesh, fine: THREE.InstancedMesh | undefined, spots: { x: number; z: number; ry: number }[], t: number, k: number, px: number, pz: number, reach: number) {
    let nf = 0, nn = 0;
    spots.forEach((s, i) => {
      this.q.setFromEuler(this.e.set(Math.sin(t * 1.1 + i * 2.1) * 0.025 * k, s.ry, Math.sin(t * 1.5 + i * 1.3) * 0.045 * k));
      this.m.compose(this.p.set(s.x, SEA_LEVEL + 0.05 + Math.sin(t * 0.9 + i) * 0.03, s.z), this.q, this.one);
      if (fine && Math.hypot(s.x - px, s.z - pz) < reach) fine.setMatrixAt(nn++, this.m); else far.setMatrixAt(nf++, this.m);
    });
    for (const [mesh, n] of [[far, nf], [fine, nn]] as const) {
      if (!mesh) continue;
      const changed = mesh.count !== n || !mesh.userData.sphere;
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      if (changed && n) { mesh.computeBoundingSphere(); mesh.userData.sphere = true; }
    }
  }
}
