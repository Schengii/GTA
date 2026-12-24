/** Felsformationen, Schiffe und Fahrrinnentonnen (nachgeladen). Lagen: `umlandSpots.ts`; Fernsicht: `render/farObject.ts`. */
import * as THREE from 'three';
import { FarObjects, type FarPart, type FarSky } from '../render/farObject';
import { extrudeY, extrudeZ, merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import { loadModels } from '../vehicles/carData';
import type { Collider } from './city';
import { modelKit } from './modelKit';
import shipsUrl from './ships.bin?url';
import { makeRng } from './rng';
import { REST_LIGHTS, REST_WALLS } from './restStopBuild';
import { SEA_LEVEL, restY } from './terrain';
import { BUOYS, LANES, laneAt, laneStep, rockSpots, type Lane, type RockSpot } from './umlandSpots';

const STRATA = [0xb5663c, 0xc98553, 0xa2522f, 0xd9a06a, 0xb8734a, 0x93492c];
const SAND = 0xcfae78;
type V = [number, number, number];

/** Felskörper aus Ringen: waagerechte Gesteinsschichten als Farbbänder, kantige Flächen. */
function strataGeo(rings: V[][], bandH: number, seed: number, sandTo: number): Geo {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(), sand = new THREE.Color(SAND);
  const tri = (a: V, b: V, d: V) => {
    const y = (a[1] + b[1] + d[1]) / 3, k = Math.floor(y / bandH + 40);
    c.setHex(STRATA[(k * 7 + seed) % STRATA.length]).multiplyScalar(0.92 + 0.12 * Math.abs(Math.sin(a[0] * 3.1 + y * 1.7 + a[2] * 2.3)));
    if (y < sandTo) c.lerp(sand, 0.75 * Math.min(1, 1 - y / sandTo));
    for (const v of [a, b, d]) { pos.push(...v); col.push(c.r, c.g, c.b); }
  };
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0, n = rings[j].length; i < n; i++) {
    const a = rings[j][i], b = rings[j][(i + 1) % n], d = rings[j + 1][i], e = rings[j + 1][(i + 1) % n];
    tri(a, d, b); tri(b, d, e);
  }
  const top = rings[rings.length - 1], m: V = [0, 0, 0];
  for (const v of top) for (let q = 0; q < 3; q++) m[q] += v[q] / top.length;
  for (let i = 0; i < top.length; i++) tri(top[i], m, top[(i + 1) % top.length]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Säule oder Tafelberg: Profil aus [Höhe, Radiusfaktor], Umriss unregelmäßig mit senkrechten Rinnen. */
function butte(cx: number, cz: number, r: number, h: number, seed: number, seg: number, profile: readonly (readonly [number, number])[]): Geo {
  const rng = makeRng(seed), p1 = rng() * 6, p2 = rng() * 6, p3 = rng() * 6;
  const edge = Array.from({ length: seg }, () => rng());
  const rings = profile.map(([y, f], j) => Array.from({ length: seg }, (_, i): V => {
    const a = (i / seg) * Math.PI * 2, wob = 1 + 0.13 * Math.sin(a * 2 + p1) + 0.08 * Math.sin(a * 3 + p2) + 0.05 * Math.sin(a * 7 + p3) - 0.12 * edge[i] * (j > 1 ? 1 : 0.3);
    return [cx + Math.cos(a) * r * f * wob, y * h + (y > 0.05 && y < 0.98 ? (edge[(i + j * 3) % seg] - 0.5) * h * 0.03 : 0), cz + Math.sin(a) * r * f * wob];
  }));
  return strataGeo(rings, Math.max(1.6, h / 14), seed % 97, h * 0.2);
}
const MESA = [[-0.2, 1.5], [0.02, 1.28], [0.16, 1.1], [0.3, 0.99], [0.31, 0.93], [0.52, 0.91], [0.54, 0.86], [0.76, 0.85], [0.78, 0.89], [0.93, 0.87], [1, 0.8]] as const;
const NEEDLE = [[-0.15, 1.5], [0.03, 1.2], [0.14, 0.86], [0.34, 0.68], [0.5, 0.74], [0.66, 0.52], [0.8, 0.6], [0.93, 0.5], [1, 0.3]] as const;

/** Fernstufe ab `ROCK_FAR` m: jeder zweite Ring, weniger Ecken. */
const ROCK_FAR = 420;
const coarse = (p: readonly (readonly [number, number])[]) => p.filter((_, i) => i % 2 === 0);

function archGeo(s: RockSpot, far: boolean): Geo {
  const rng = makeRng(s.seed), n = far ? 8 : 15, seg = far ? 5 : 9, rings: V[][] = [];
  for (let j = 0; j <= n; j++) {
    const a = Math.PI * (1.08 - (j / n) * 1.16), foot = Math.abs(Math.cos(a)) ** 3, rad = 2.5 + 2.6 * foot + rng() * 0.7;
    rings.push(Array.from({ length: seg }, (_, i): V => {
      const b = -(i / seg) * Math.PI * 2, rr = rad * (0.86 + rng() * 0.28);
      return [Math.cos(a) * (s.r * 0.8 + Math.cos(b) * rr), Math.sin(a) * (s.h - 3 + Math.cos(b) * rr * 0.8), Math.sin(b) * rr * 1.15];
    }));
  }
  return strataGeo(rings, 1.7, s.seed % 97, 3);
}

/** Geometrie (Ursprung am Fuß) und Hindernisse einer Felsformation. */
export function buildRock(s: RockSpot, far = false): { geo: Geo; cols: Collider[] } {
  const cols: Collider[] = [], y = s.y - 3, parts: Geo[] = [];
  if (s.kind === 'mesa') { parts.push(butte(0, 0, s.r, s.h, s.seed, far ? 13 : 30, far ? coarse(MESA) : MESA)); cols.push({ x: s.x, z: s.z, r: s.r * 1.08, h: s.h + 3, y }); }
  else if (s.kind === 'nadeln') {
    const rng = makeRng(s.seed);
    for (let k = 0; k < 4; k++) {
      const a = s.ry + k * 1.75, d = k ? s.r * (0.5 + 0.12 * k) : 0, r = k ? 2.6 + rng() * 1.8 : 5, h = k ? s.h * (0.45 + rng() * 0.35) : s.h, x = Math.cos(a) * d, z = Math.sin(a) * d;
      parts.push(butte(x, z, r, h, s.seed + k * 13, far ? 6 : 11, far ? coarse(NEEDLE) : NEEDLE)); cols.push({ x: s.x + x, z: s.z + z, r: r * 1.1, h: h + 3, y });
    }
  } else {
    parts.push(archGeo(s, far).rotateY(s.ry));
    for (const e of [-1, 1]) cols.push({ x: s.x + Math.cos(s.ry) * e * s.r * 0.8, z: s.z - Math.sin(s.ry) * e * s.r * 0.8, r: 5, h: s.h * 0.6, y });
  }
  return { geo: parts.length > 1 ? merge(parts) : parts[0], cols };
}

const WHITE = 0xece9e0;
function freighter(): Geo {
  const rng = makeRng(77), p: Geo[] = [], plan = (w: number, l: number): [number, number][] => [[-w, -l], [w, -l], [w, l * 0.62], [w * 0.55, l * 0.88], [0, l], [-w * 0.55, l * 0.88], [-w, l * 0.62]];
  p.push(extrudeY(plan(8.6, 58), -2, 1.2, 0x7d2f26), extrudeY(plan(9, 59), 1.2, 8.5, 0x22303c), extrudeY(plan(8.7, 58.6), 8.5, 8.9, 0x8a8f94));
  const cols = [0xb5432f, 0x2f6f9a, 0x3f8a5a, 0xd9a52a, 0x8a8f94, 0x7a4a8a, 0xd8d4c8];
  for (let b = 0; b < 5; b++) for (let i = 0; i < 6; i++) { const n = 2 + Math.floor(rng() * 3.4); for (let k = 0; k < n; k++) p.push(vbox(2.5, 2.5, 11.8, -6.6 + i * 2.64, 10.2 + k * 2.6, -27 + b * 13, cols[Math.floor(rng() * cols.length)])); }
  p.push(vbox(15, 15, 8, 0, 16.4, -44, WHITE), vbox(18.4, 2.6, 5, 0, 25, -43, WHITE), vbox(18.5, 1.1, 5.1, 0, 25.3, -43, 0x1f2c36), vcyl(1.5, 1.8, 7, 0, 21, -52, 0xc2482c, 10), vbox(6, 13, 6, 0, 15, -52, WHITE));
  for (let k = 0; k < 4; k++) p.push(vbox(13, 0.8, 0.1, 0, 12 + k * 3, -39.95, 0x1f2c36));
  p.push(rod(0, 26, -43, 0, 33, -43, 0.2, WHITE), rod(0, 8.9, 50, 0, 17, 50, 0.25, WHITE));
  for (const z of [-20.5, 5.5]) p.push(rod(-8, 8.9, z, -8, 23.4, z, 0.9, 0xe0ac2a, 6), rod(-8, 22.8, z, -8, 24.6, z + 21, 0.4, 0xe0ac2a, 4)); // Ladekräne
  return merge(p);
}
function sailboat(hull: number): Geo {
  const h = extrudeY([[-1, -4.2], [1, -4.2], [1.35, -0.5], [0.9, 2.4], [0, 4.6], [-0.9, 2.4], [-1.35, -0.5]], -0.4, 0.85, hull);
  const sail = (pts: [number, number][]) => extrudeZ(pts, -0.04, 0.04, 0xf6f3ea).rotateY(Math.PI / 2 + 0.16);
  return merge([h, extrudeY([[-0.9, -4], [0.9, -4], [1.2, -0.5], [0.8, 2.2], [0, 4.2], [-0.8, 2.2], [-1.2, -0.5]], 0.85, 0.95, 0xb98a55), vbox(1.5, 0.6, 2.6, 0, 1.25, 0.2, WHITE), rod(0, 0.9, 0.9, 0, 12, 0.9, 0.07, 0xb0b4b8), rod(0, 1.9, 0.9, 0, 1.9, -3.4, 0.05, 0xb0b4b8),
    sail([[0, 2], [4.1, 2], [0, 11.6]]).translate(0, 0, 0.8), sail([[0, 1.6], [3.1, 1.8], [3, 10.4]]).translate(0.3, 0, 4.2)]);
}
const cutter = (): Geo => merge([
  extrudeY([[-2.2, -7.5], [2.2, -7.5], [2.4, 2], [1.4, 6], [0, 8.2], [-1.4, 6], [-2.4, 2]], -0.6, 1.8, 0x2f5f7a), extrudeY([[-2, -7.3], [2, -7.3], [2.2, 2], [1.2, 5.8], [0, 7.8], [-1.2, 5.8], [-2.2, 2]], 1.8, 1.9, 0x8a6a48),
  vbox(2.8, 2.6, 3, 0, 3.2, 2.2, WHITE), vbox(2.86, 0.8, 3.06, 0, 3.7, 2.2, 0x1f2c36), vbox(3.2, 0.16, 3.4, 0, 4.6, 2.2, 0xc2482c), rod(0, 1.9, -1.5, 0, 8.5, -1.5, 0.12, 0xd9a52a), rod(0, 7.5, -1.5, -3.6, 5, -5, 0.08, 0xd9a52a), rod(0, 7.5, -1.5, 3.6, 5, -5, 0.08, 0xd9a52a), vbox(1.6, 0.7, 1.6, 0, 2.2, -5, 0x3a6a4a),
]);
const buoyGeo = (): Geo => merge([vcyl(0.75, 0.85, 1.1, 0, -0.5, 0, 0xffffff, 12), vcyl(0.22, 0.6, 1.9, 0, 0.6, 0, 0xffffff, 8), vcyl(0.3, 0.3, 0.12, 0, 2.5, 0, 0x555555, 8)]);

/** Nachtlicht der Raststätte: weiche Lichtflecken am Boden und angestrahlte Flächen, additiv, ein Zeichenaufruf. */
function restGlow(): Geo {
  const pos: number[] = [], col: number[] = [], y = restY() + 0.12, warm = [1, 0.78, 0.5];
  const v = (x: number, yy: number, z: number, k: number) => { pos.push(x, yy, z); col.push(warm[0] * k, warm[1] * k, warm[2] * k); };
  for (const [x, z, r, k] of REST_LIGHTS) for (let j = 0; j < 4; j++) for (let i = 0; i < 20; i++) {
    const f = [0, 0.3, 0.6, 1, 1][j], g = [0, 0.3, 0.6, 1][j + 1 > 3 ? 3 : j + 1], a = (i / 20) * Math.PI * 2, b = ((i + 1) / 20) * Math.PI * 2, ka = k * (1 - f) ** 1.6, kb = k * (1 - g) ** 1.6;
    if (g <= f) continue;
    const P = (q: number, t: number, kk: number) => v(x + Math.cos(q) * r * t, y, z + Math.sin(q) * r * t, kk);
    P(a, f, ka); P(b, f, ka); P(a, g, kb); P(b, f, ka); P(b, g, kb); P(a, g, kb);
  }
  for (const [x, yb, z, w, h, , k] of REST_WALLS) {
    const y0 = restY() + yb, q = [[-1, 0], [1, 0], [-1, 1], [1, 0], [1, 1], [-1, 1]];
    for (const [sx, t] of q) v(x + (sx * w) / 2, y0 + t * h, z, k * (0.55 + 0.45 * t));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Feine Modelle (`scripts/blender/schiffe.py`) und der Abstand (m), ab dem sie die einfachen Rümpfe ersetzen. */
const FINE = { frachter: ['Containerfrachter', 420], segler: ['Segelyacht', 170], kutter: ['Fischkutter', 190] } as const;
const SAILS = [0xf0eee6, 0x2f5f8a, 0xa8382c];
interface Ship { lane: Lane; a: number; part: FarPart; lights: THREE.MeshBasicMaterial; cols: Collider[]; simple: THREE.Mesh; fine: THREE.Mesh | null }
export interface UmlandSky extends FarSky { night: number }

export class Umland {
  private far: FarObjects;
  private ships: Ship[] = [];
  private rocks: { part: FarPart; mesh: THREE.Mesh; r: number; near: Geo; far: Geo }[] = [];
  private buoys: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Feine Schiffe und Tonnen geladen; ohne Datei bleiben die einfachen. */
  readonly ready: Promise<void>;
  private clock = 0;
  private glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Scene, colliders: Collider[]) {
    const far = this.far = new FarObjects(scene);
    const solid = (p: FarPart) => far.hazy(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), p);
    for (const s of rockSpots()) {
      const p = far.add(s.x, s.y, s.z, 1700, 1), { geo, cols } = buildRock(s), m = new THREE.Mesh(geo, solid(p));
      m.receiveShadow = true;
      this.rocks.push({ part: p, mesh: m, r: s.r, near: geo, far: buildRock(s, true).geo });
      p.root.add(m); colliders.push(...cols);
    }
    LANES.forEach((lane, k) => {
      const at = laneAt(lane, lane.at), big = lane.kind === 'frachter', fish = lane.kind === 'kutter', p = far.add(at.x, SEA_LEVEL, at.z, big ? 2300 : 900, 1);
      const simple = new THREE.Mesh(big ? freighter() : fish ? cutter() : sailboat(SAILS[k % 3]), solid(p));
      p.root.add(simple);
      const lights = far.hazy(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), p), W = 0xffe6b0, R = 0xff3020, GR = 0x30ff60;
      // Blick voraus (+z): Backbord (rot) liegt bei +x
      const geo = big ? [vbox(17, 0.7, 0.1, 0, 25.3, -40.4, W), ...[0, 1, 2].map((i) => vbox(11, 0.6, 0.1, 0, 12 + i * 3, -39.85, W)), ...[0, 1, 2].flatMap((i) => [-7.55, 7.55].map((x) => vbox(0.1, 0.7, 6, x, 12 + i * 3.4, -44, W))), vbox(1.6, 1.6, 1.6, 0, 33, -43, 0xffffff), vbox(1.6, 1.6, 1.6, 0, 17, 50, 0xffffff), vbox(0.5, 0.8, 0.8, 9.4, 24, -43, R), vbox(0.5, 0.8, 0.8, -9.4, 24, -43, GR)]
        : [vbox(0.2, 0.2, 0.2, 0, fish ? 8.6 : 12.1, fish ? -1.5 : 0.9, 0xffffff), vbox(0.16, 0.16, 0.16, 1.2, 1.1, 2, R), vbox(0.16, 0.16, 0.16, -1.2, 1.1, 2, GR)];
      p.root.add(new THREE.Mesh(merge(geo), lights));
      const cols = Array.from({ length: big ? 8 : fish ? 3 : 1 }, (): Collider => ({ x: at.x, z: at.z, r: big ? 9 : fish ? 2.6 : 2.4, h: big ? 22 : 4, y: SEA_LEVEL - 2 }));
      colliders.push(...cols);
      this.ships.push({ lane, a: lane.at, part: p, lights, cols, simple, fine: null });
    });
    this.buoys = new THREE.InstancedMesh(buoyGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), BUOYS.length);
    this.lamps = new THREE.InstancedMesh(vcyl(0.26, 0.3, 0.5, 0, 2.6, 0, 0xffffff, 8), new THREE.MeshBasicMaterial(), BUOYS.length);
    const c = new THREE.Color(), m = new THREE.Matrix4();
    BUOYS.forEach((b, k) => {
      this.buoys.setColorAt(k, c.setHex(b.red ? 0xc8281e : 0x1f8a4a)); this.lamps.setColorAt(k, c.setHex(b.red ? 0xff4030 : 0x40ff80));
      m.makeTranslation(b.x, SEA_LEVEL, b.z); this.buoys.setMatrixAt(k, m); this.lamps.setMatrixAt(k, m);
      colliders.push({ x: b.x, z: b.z, r: 0.9, h: 3, y: SEA_LEVEL - 1 });
    });
    this.buoys.computeBoundingSphere(); this.lamps.computeBoundingSphere();
    this.glow = new THREE.Mesh(restGlow(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));
    scene.add(this.buoys, this.lamps, this.glow);
    this.ready = loadModels(shipsUrl).then(() => {
      this.ships.forEach((s, k) => {
        const m = s.fine = new THREE.Mesh(modelKit().put(FINE[s.lane.kind][0], 0, 0, 0, 0, SAILS[k % 3]).solid()!, s.simple.material);
        m.visible = false; s.part.root.add(m);
      });
      this.buoys.geometry = modelKit().put('Fahrwassertonne', 0, 0, 0).solid()!;
    }).catch(() => {});
  }

  /** Je Bild unmittelbar vor dem Zeichnen, mit der endgültigen Kameralage. */
  update(dt: number, cam: THREE.Vector3, sky: UmlandSky, visible: boolean) {
    this.clock += dt;
    const low = Math.max(sky.night, sky.rain * 0.8);
    for (const s of this.ships) {
      s.a = laneStep(s.lane, s.a, dt);
      const p = laneAt(s.lane, s.a), big = s.lane.kind === 'frachter', t = this.clock + s.lane.at * 3, n = s.cols.length;
      s.part.x = p.x; s.part.z = p.z;
      s.part.root.rotation.set(big ? 0 : Math.sin(t * 0.9) * 0.03, p.heading, big ? 0 : s.lane.kind === 'segler' ? 0.12 + Math.sin(t * 0.7) * 0.04 : Math.sin(t * 0.8) * 0.05, 'YXZ');
      s.lights.color.setScalar(0.25 + 1.6 * low);
      s.cols.forEach((c, k) => { const d = n < 2 ? 0 : (k / (n - 1) - 0.5) * (s.lane.len - 2 * c.r); c.x = p.x + Math.sin(p.heading) * d; c.z = p.z + Math.cos(p.heading) * d; });
    }
    this.far.update(cam, sky, visible);
    for (const s of this.ships) if (s.fine) { s.fine.visible = s.part.dist < FINE[s.lane.kind][1]; s.simple.visible = !s.fine.visible; }
    for (const k of this.rocks) {
      k.mesh.castShadow = k.part.dist < k.r + 110; // die Schattenkarte reicht nur rund 70 m
      k.mesh.geometry = k.part.dist > ROCK_FAR ? k.far : k.near;
    }
    const rd = Math.hypot(cam.x - 1967, cam.z - 302), lit = low * (1 - THREE.MathUtils.smoothstep(rd, 260, 420)) * (1 - 0.6 * sky.rain);
    this.glow.visible = visible && lit > 0.02;
    this.glow.material.color.setScalar(lit);
    const near = visible && Math.hypot(cam.x - (BUOYS[0].x + 27), cam.z - 1245) < 520;
    this.buoys.visible = this.lamps.visible = near;
    if (!near) return;
    const m = new THREE.Matrix4(), e = new THREE.Euler();
    BUOYS.forEach((b, k) => {
      const t = this.clock + k * 1.7;
      m.makeRotationFromEuler(e.set(Math.sin(t * 1.1) * 0.09, 0, Math.cos(t * 0.9) * 0.09)).setPosition(b.x, SEA_LEVEL + Math.sin(t * 1.3) * 0.12, b.z);
      this.buoys.setMatrixAt(k, m); this.lamps.setMatrixAt(k, m);
    });
    this.buoys.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
    this.lamps.material.color.setScalar(this.clock % 3 < 0.7 ? 0.6 + 2.2 * low : 0.2);
  }
}
