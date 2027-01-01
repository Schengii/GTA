import * as THREE from 'three';
import type { Box } from '../world/city';

/**
 * Darstellung eines Gebäudebrands (nachgeladen mit `gameplay/buildingFire.ts`):
 * - Flammenzungen an den Fenstern und auf dem Dach: aufrechte Karten mit Flammen-Shader (Rauschen, Verjüngung, Farbverlauf von
 *   dunkelrot über orange bis weißgelb, additiv gemischt, wiegen sich im Wind). Beim Löschen verlöschen sie nacheinander.
 * - Rauchsäule: weiche, dunkle Wolken, deren Lauf (Aufstieg, Abdrift, Wachstum, Aufhellen) komplett im Shader berechnet wird.
 * - Rußschicht: legt sich während des Brandes über die Fassade und das Dach und bleibt danach als Brandspur stehen.
 * Alles in zwei `InstancedMesh` (Flammen, Rauch) und je Haus einer Rußhülle; keine Partikel aus dem gemeinsamen Pool.
 */
export const FIRE_SLOTS = 3, FLAMES_PER_SITE = 56, PUFFS_PER_SITE = 36;
/** Sekunden bis die Rußschicht ganz dicht ist. */
export const CHAR_TIME = 100;
/** Höhe eines Stockwerks (m), nach dem die Flammen an den Fensterreihen sitzen. */
const FLOOR_H = 3.1;

/** Brennendes Haus. In Bonn mit echtem Umriss: `h` reicht dann vom Boden (`sohle`) bis zur Traufe, `first` ist die Dachhöhe darüber. */
export interface BrandHaus extends Box {
  /** Ecken x, z, x, z … (m) */ ring?: readonly number[]; /** Wand ab Ecke i ist frei (kein Nachbarhaus davor) */ waende?: readonly boolean[]; sohle?: number; first?: number;
  /** Wand zur Straße: Mitte und Richtung nach draußen (Löschpunkt, Eingang) */ front?: { x: number; z: number; nx: number; nz: number };
}
export interface FlameSpec { x: number; y: number; z: number; w: number; h: number; /** Schwelle 0..1: erlischt, wenn die Brandstärke darunter fällt */ at: number }
export interface PuffSpec { x: number; y: number; z: number; size: number }
export interface FirePlan { flames: FlameSpec[]; puffs: PuffSpec[] }

const hash = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/**
 * Wo brennt es? Wandflammen sitzen an den Fensterreihen aller vier Seiten (höhere Flammen oben), der Rest auf dem Dach; der
 * Rauch steigt über dem Dach auf. Rein und aus Haus und Startwert abgeleitet (kein Zufallsstrom).
 */
export function firePlan(b: Pick<BrandHaus, 'x' | 'z' | 'w' | 'd' | 'h' | 'ring' | 'waende' | 'first'>, y: number, seed: number): FirePlan {
  if (b.ring) return umrissPlan(b, b.ring, y, seed);
  const rnd = (i: number, k: number) => hash(seed * 7.13 + i * 3.7 + k, i * 1.9 + k * 5.3 + seed);
  const floors = Math.max(1, Math.floor((b.h - 0.6) / FLOOR_H)), per = 2 * (b.w + b.d), roofN = Math.round(FLAMES_PER_SITE * 0.3), wallN = FLAMES_PER_SITE - roofN;
  const flames: FlameSpec[] = [];
  for (let i = 0; i < wallN; i++) {
    let t = rnd(i, 1) * per, x: number, z: number;
    if (t < b.w) { x = b.x - b.w / 2 + t; z = b.z - b.d / 2 - 0.2; } else if ((t -= b.w) < b.d) { x = b.x + b.w / 2 + 0.2; z = b.z - b.d / 2 + t; }
    else if ((t -= b.d) < b.w) { x = b.x + b.w / 2 - t; z = b.z + b.d / 2 + 0.2; } else { t -= b.w; x = b.x - b.w / 2 - 0.2; z = b.z + b.d / 2 - t; }
    const f = Math.min(floors - 1, Math.floor(rnd(i, 2) * floors)), up = floors > 1 ? f / (floors - 1) : 0;
    flames.push({ x, y: y + 0.9 + f * FLOOR_H + rnd(i, 3) * 0.5, z, w: 1.4 + rnd(i, 4) * 0.9, h: 1.8 + rnd(i, 5) * 1.2 + up * 1.2, at: rnd(i, 6) });
  }
  for (let i = 0; i < roofN; i++) {
    flames.push({ x: b.x + (rnd(i, 7) - 0.5) * b.w * 0.8, y: y + b.h - 0.2, z: b.z + (rnd(i, 8) - 0.5) * b.d * 0.8, w: 2 + rnd(i, 9) * 1.6, h: 3 + rnd(i, 10) * 2.6, at: 0.3 * rnd(i, 11) });
  }
  const puffs: PuffSpec[] = [];
  for (let i = 0; i < PUFFS_PER_SITE; i++) puffs.push({ x: b.x + (rnd(i, 12) - 0.5) * b.w * 0.6, y: y + b.h + 0.5, z: b.z + (rnd(i, 13) - 0.5) * b.d * 0.6, size: 3 + rnd(i, 14) * 2.5 });
  return { flames, puffs };
}

/** Freie Wandstücke eines Umrisses mit Richtung nach draußen. */
export function freieWaende(ring: readonly number[], waende?: readonly boolean[]) {
  let f = 0; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) f += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  const s = f > 0 ? 1 : -1, out: { ax: number; az: number; bx: number; bz: number; L: number; nx: number; nz: number }[] = [];
  for (let i = 0; i < ring.length; i += 2) { if (waende && !waende[i / 2]) continue; const ax = ring[i], az = ring[i + 1], bx = ring[(i + 2) % ring.length], bz = ring[(i + 3) % ring.length], L = Math.hypot(bx - ax, bz - az); if (L > 0.3) out.push({ ax, az, bx, bz, L, nx: (s * (bz - az)) / L, nz: (-s * (bx - ax)) / L }); }
  return out;
}
/** Abstand eines Punkts vom Umriss, außen negativ. */
function tiefe(ring: readonly number[], x: number, z: number) {
  let on = false, d = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * k, z - az - dz * k)); if (ring[i + 1] > z !== az > z && x < ((ax - ring[i]) * (z - ring[i + 1])) / (az - ring[i + 1]) + ring[i]) on = !on; }
  return on ? d : -d;
}
/** Dasselbe für einen beliebigen Umriss: Wandflammen nur an freien Wänden, Dachflammen auf der geschätzten Dachschräge. */
function umrissPlan(b: Pick<BrandHaus, 'x' | 'z' | 'w' | 'd' | 'h' | 'waende' | 'first'>, ring: readonly number[], y: number, seed: number): FirePlan {
  const rnd = (i: number, k: number) => hash(seed * 7.13 + i * 3.7 + k, i * 1.9 + k * 5.3 + seed), W = freieWaende(ring, b.waende), per = W.reduce((a, w) => a + w.L, 0), roofN = Math.round(FLAMES_PER_SITE * 0.3), wallN = per ? FLAMES_PER_SITE - roofN : 0;
  const floors = Math.max(1, Math.floor((b.h - 0.6) / FLOOR_H)), flames: FlameSpec[] = [], puffs: PuffSpec[] = [], first = b.first ?? 0, halb = Math.max(1, Math.min(b.w, b.d) / 2);
  for (let i = 0; i < wallN; i++) {
    let t = rnd(i, 1) * per, k = 0; while (k < W.length - 1 && t > W[k].L) t -= W[k++].L; const w = W[k], u = Math.min(w.L - 0.3, Math.max(0.3, t)) / w.L, f = Math.min(floors - 1, Math.floor(rnd(i, 2) * floors)), up = floors > 1 ? f / (floors - 1) : 0;
    flames.push({ x: w.ax + (w.bx - w.ax) * u + w.nx * 0.25, y: y + 0.9 + f * FLOOR_H + rnd(i, 3) * 0.5, z: w.az + (w.bz - w.az) * u + w.nz * 0.25, w: 1.4 + rnd(i, 4) * 0.9, h: 1.8 + rnd(i, 5) * 1.2 + up * 1.2, at: rnd(i, 6) });
  }
  const dach = (i: number, k: number) => { for (let q = 0; q < 12; q++) { const x = b.x + (rnd(i + q * 61, k) - 0.5) * b.w, z = b.z + (rnd(i + q * 61, k + 1) - 0.5) * b.d, d = tiefe(ring, x, z); if (d > 0.5) return { x, z, y: y + b.h + first * Math.min(1, d / halb) }; } return { x: b.x, z: b.z, y: y + b.h + first }; };
  for (let i = flames.length; i < FLAMES_PER_SITE; i++) { const p = dach(i, 7); flames.push({ x: p.x, y: p.y - 0.2, z: p.z, w: 2 + rnd(i, 9) * 1.6, h: 3 + rnd(i, 10) * 2.6, at: 0.3 * rnd(i, 11) }); }
  for (let i = 0; i < PUFFS_PER_SITE; i++) { const p = dach(i, 12); puffs.push({ x: p.x, y: p.y + 0.5, z: p.z, size: 3 + rnd(i, 14) * 2.5 }); }
  return { flames, puffs };
}

/** Rußgrad 0..1 nach der Zeit seit dem Ausbruch. */
export const charAt = (elapsed: number) => Math.max(0, Math.min(1, elapsed / CHAR_TIME));

const NOISE = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return 0.5 * vn(p) + 0.25 * vn(p * 2.03 + 7.1) + 0.125 * vn(p * 4.1 + 13.7); }`;

const flameMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    attribute float aInt; uniform float uTime; varying vec2 vUv; varying float vInt; varying float vSeed;
    void main() {
      vec3 c = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
      vSeed = fract(sin(dot(c.xz, vec2(12.9898, 78.233))) * 43758.5453);
      float fl = 1.0 + 0.16 * sin(uTime * 7.0 + vSeed * 40.0) + 0.09 * sin(uTime * 13.0 + vSeed * 17.0);
      vec3 toCam = cameraPosition - c; toCam.y = 0.0; toCam = normalize(toCam + vec3(1e-4, 0.0, 0.0));
      vec3 right = vec3(toCam.z, 0.0, -toCam.x);
      vec3 pos = c + right * (position.x * sx * (0.55 + 0.45 * aInt)) + vec3(0.0, 1.0, 0.0) * ((position.y + 0.5) * sy * fl * aInt);
      vUv = uv; vInt = aInt;
      gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime; varying vec2 vUv; varying float vInt; varying float vSeed;
    ${NOISE}
    void main() {
      float h = vUv.y;
      vec2 q = vec2(vUv.x * 2.2 + vSeed * 10.0, h * 1.8 - uTime * (1.5 + vSeed));
      float n = fbm(q);
      float wx = abs(vUv.x - 0.5 + (n - 0.5) * 0.55 * h) * 2.0;
      float f = (1.0 - wx * (0.62 + 0.75 * h)) * 1.15 - h * 0.95 + (n - 0.5) * 0.95 + 0.12;
      float a = smoothstep(0.0, 0.3, f) * smoothstep(0.0, 0.16, h + (n - 0.5) * 0.12);
      if (a < 0.01) discard;
      vec3 col = mix(vec3(0.5, 0.05, 0.0), vec3(1.0, 0.42, 0.04), smoothstep(0.0, 0.35, f));
      col = mix(col, vec3(1.0, 0.82, 0.3), smoothstep(0.35, 0.7, f));
      col = mix(col, vec3(1.0, 0.96, 0.78), smoothstep(0.75, 1.0, f));
      gl_FragColor = vec4(col * 1.25, a * vInt);
    }`,
});

const smokeMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false,
  uniforms: { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.7, 0, 0.35) } },
  vertexShader: `
    attribute float aInt; uniform float uTime; uniform vec3 uWind; varying vec2 vP; varying float vProg; varying float vA;
    void main() {
      vec3 base = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float size0 = length(instanceMatrix[0].xyz);
      float s = fract(sin(dot(base.xz + base.y, vec2(12.9898, 78.233))) * 43758.5453);
      float prog = fract(uTime * 0.07 + s * 7.31);
      vec3 pos = base + vec3(0.0, prog * 28.0 * (0.55 + 0.5 * aInt), 0.0) + uWind * prog * prog * 22.0
        + vec3(sin(s * 30.0 + prog * 5.0), 0.0, cos(s * 20.0 + prog * 4.0)) * prog * 3.5;
      float size = size0 * (1.0 + prog * 3.4) * (0.45 + 0.55 * aInt);
      vec4 mv = viewMatrix * vec4(pos, 1.0);
      mv.xy += position.xy * size;
      gl_Position = projectionMatrix * mv;
      vP = position.xy * 2.0; vProg = prog;
      vA = aInt * smoothstep(0.0, 0.06, prog) * pow(1.0 - prog, 1.4);
    }`,
  fragmentShader: `
    varying vec2 vP; varying float vProg; varying float vA;
    void main() {
      float r = length(vP), ang = atan(vP.y, vP.x);
      r *= 1.0 + 0.15 * sin(ang * 5.0 + vProg * 6.0) + 0.1 * sin(ang * 3.0 + 1.7);
      float a = (1.0 - smoothstep(0.3, 1.0, r)) * vA * 0.8;
      if (a < 0.004) discard;
      vec3 col = mix(vec3(0.045, 0.04, 0.036), vec3(0.3, 0.29, 0.28), smoothstep(0.15, 1.0, vProg));
      col += vec3(0.4, 0.15, 0.03) * (1.0 - smoothstep(0.0, 0.18, vProg)) * 0.7;
      col *= 0.78 + 0.45 * (vP.y * 0.5 + 0.5);
      gl_FragColor = vec4(col, a);
    }`,
});

const charMat = (size: THREE.Vector3) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: { uChar: { value: 0 }, uSize: { value: size } },
  vertexShader: `varying vec3 vL; varying vec3 vN; void main() { vL = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uChar; uniform vec3 uSize; varying vec3 vL; varying vec3 vN;
    ${NOISE}
    void main() {
      if (vN.y < -0.5) discard;
      vec3 m = (vL + 0.5) * uSize;
      float a, tint;
      if (vN.y > 0.5) {
        float n = fbm(m.xz * 0.45);
        a = uChar * smoothstep(0.2, 0.55, n + 0.25);
        tint = fbm(m.xz * 1.3 + 4.0);
      } else {
        float u = abs(vN.x) > 0.5 ? m.z : m.x;
        float v = m.y;
        float rows = 0.5 + 0.5 * sin((v - 0.6) / ${FLOOR_H.toFixed(1)} * 6.2832 - 1.2);
        float streak = fbm(vec2(u * 0.75, v * 0.07 - 3.0));
        float top = smoothstep(0.0, uSize.y, v);
        float s = streak * 1.15 + 0.3 * rows * (0.4 + 0.6 * top) + 0.25 * top - 0.12;
        a = uChar * smoothstep(0.25, 0.6, s) * 0.88;
        tint = fbm(vec2(u * 1.7, v * 0.3) + 9.0);
      }
      vec3 col = mix(vec3(0.02, 0.018, 0.016), vec3(0.12, 0.075, 0.045), smoothstep(0.55, 0.9, tint) * 0.8);
      if (a < 0.01) discard;
      gl_FragColor = vec4(col, a);
    }`,
});

/** Freie Wände eines Umrisses als Hülle im Einheitswürfel (wie der Kasten), 6 cm vor der Mauer. */
function wandhuelle(b: Pick<BrandHaus, 'x' | 'z' | 'w' | 'd' | 'waende'>, ring: readonly number[]) {
  const pos: number[] = [], nor: number[] = [];
  for (const w of freieWaende(ring, b.waende)) {
    const P = (x: number, z: number, h: number) => [(x + w.nx * 0.06 - b.x) / (b.w + 0.16), h, (z + w.nz * 0.06 - b.z) / (b.d + 0.16)], a = P(w.ax, w.az, -0.5), c = P(w.bx, w.bz, -0.5), d = P(w.bx, w.bz, 0.5), e = P(w.ax, w.az, 0.5);
    const vorn = (w.bz - w.az) * w.nx - (w.bx - w.ax) * w.nz < 0; pos.push(...(vorn ? [a, c, d, a, d, e] : [a, d, c, a, e, d]).flat()); for (let i = 0; i < 6; i++) nor.push(w.nx, 0, w.nz);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
/** Eine Rußhülle um ein Gebäude; `char` 0..1. */
export class Scorch {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, b: Pick<BrandHaus, 'x' | 'z' | 'w' | 'd' | 'h' | 'ring' | 'waende'>, y: number) {
    const size = new THREE.Vector3(b.w + 0.16, b.h + 0.04, b.d + 0.16);
    this.mat = charMat(size);
    this.mesh = new THREE.Mesh(b.ring ? wandhuelle(b, b.ring) : new THREE.BoxGeometry(1, 1, 1), this.mat);
    this.mesh.scale.copy(size);
    this.mesh.position.set(b.x, y + size.y / 2 - 0.01, b.z);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = true;
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    scene.add(this.mesh);
  }
  get char() { return this.mat.uniforms.uChar.value as number; }
  set char(v: number) { this.mat.uniforms.uChar.value = Math.max(this.char, Math.min(1, v)); } // wird nur dichter
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** Flammen und Rauch aller laufenden Gebäudebrände (höchstens `FIRE_SLOTS`). */
export class BuildingFireFx {
  private flames: THREE.InstancedMesh;
  private smoke: THREE.InstancedMesh;
  private fInt: THREE.InstancedBufferAttribute;
  private sInt: THREE.InstancedBufferAttribute;
  private used: (FirePlan | null)[] = Array.from({ length: FIRE_SLOTS }, () => null);
  private clock = 0;

  constructor(scene: THREE.Scene) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const nf = FIRE_SLOTS * FLAMES_PER_SITE, ns = FIRE_SLOTS * PUFFS_PER_SITE;
    this.flames = new THREE.InstancedMesh(quad, flameMat(), nf);
    this.smoke = new THREE.InstancedMesh(quad.clone(), smokeMat(), ns);
    this.fInt = new THREE.InstancedBufferAttribute(new Float32Array(nf), 1); this.fInt.setUsage(THREE.DynamicDrawUsage);
    this.sInt = new THREE.InstancedBufferAttribute(new Float32Array(ns), 1); this.sInt.setUsage(THREE.DynamicDrawUsage);
    this.flames.geometry.setAttribute('aInt', this.fInt);
    this.smoke.geometry.setAttribute('aInt', this.sInt);
    for (const m of [this.flames, this.smoke]) { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 3; scene.add(m); }
    this.smoke.renderOrder = 4;
  }

  /** Freien Platz für einen Brand belegen und seine Instanzen setzen; null, wenn alle drei belegt sind. */
  allocate(plan: FirePlan): number | null {
    const slot = this.used.indexOf(null);
    if (slot < 0) return null;
    this.used[slot] = plan;
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion();
    plan.flames.forEach((f, i) => { m.compose(p.set(f.x, f.y, f.z), q, s.set(f.w, f.h, 1)); this.flames.setMatrixAt(slot * FLAMES_PER_SITE + i, m); });
    plan.puffs.forEach((f, i) => { m.compose(p.set(f.x, f.y, f.z), q, s.set(f.size, f.size, 1)); this.smoke.setMatrixAt(slot * PUFFS_PER_SITE + i, m); });
    this.flames.instanceMatrix.needsUpdate = true; this.smoke.instanceMatrix.needsUpdate = true;
    this.setIntensity(slot, 1, 1);
    return slot;
  }

  /** Brandstärke `k` (0..1; Flammen erlöschen nacheinander) und Rauchstärke `smoke` (0..1). */
  setIntensity(slot: number, k: number, smoke: number) {
    const plan = this.used[slot];
    if (!plan) return;
    plan.flames.forEach((f, i) => { const t = f.at * 0.8; this.fInt.setX(slot * FLAMES_PER_SITE + i, Math.max(0, Math.min(1, (k - t) / 0.2))); });
    for (let i = 0; i < PUFFS_PER_SITE; i++) this.sInt.setX(slot * PUFFS_PER_SITE + i, smoke);
    this.fInt.needsUpdate = true; this.sInt.needsUpdate = true;
  }

  release(slot: number) {
    if (!this.used[slot]) return;
    this.setIntensity(slot, 0, 0);
    this.used[slot] = null;
  }

  update(dt: number) {
    this.clock += dt;
    (this.flames.material as THREE.ShaderMaterial).uniforms.uTime.value = this.clock;
    (this.smoke.material as THREE.ShaderMaterial).uniforms.uTime.value = this.clock;
  }

  dispose() {
    for (const m of [this.flames, this.smoke]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
  }
}
