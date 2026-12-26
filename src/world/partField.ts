/**
 * Bauteile an Hauswänden (Fenstergewände, Balkone, Gesimse) als Instanzen: ein `InstancedMesh` je Modell, gefüllt mit den Wänden, die zur Kamera zeigen und
 * im Blick liegen. Am Rand ihrer Sichtweite wachsen die Teile aus der Wand (Shader). Benutzt von `facadeScene.ts` (Stadt) und `bonn/fassadenScene.ts`.
 */
import * as THREE from 'three';

export type Ring = 'fine' | 'mid' | 'wide';
/** Teile eines Modells an einer Wand: Matrizen und Farben (linear) hintereinander. */
export interface Batch<M> { model: M; ring: Ring; n: number; m: Float32Array; c: Float32Array }
/** Wand mit Mitte, Umkreis und Außenrichtung (0, 0 = von allen Seiten zu sehen). */
export interface Panel<M> { x: number; y: number; z: number; r: number; nx: number; nz: number; batches: Batch<M>[] }
/** Kameraweg (m), nach dem die Auswahl neu entsteht; so viel weiter wird ausgewählt. */
const STEP = 2;

export class PartField<M extends string> {
  readonly group = new THREE.Group();
  private meshes = new Map<M, THREE.InstancedMesh>();
  protected reach = { fine: { value: 0 }, mid: { value: 0 }, wide: { value: 0 } };
  private mats: Record<Ring, THREE.Material>;
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  private at = new THREE.Vector3(Infinity, 0, 0); private sig = ''; private shown: Panel<M>[] = [];

  /** `reaches`: Sichtweiten (m); `casts`: Modelle, die Schatten werfen (Vorbauten mit sichtbarer Tiefe). */
  constructor(name: string, private rings: Record<M, Ring>, private reaches: Record<Ring, number>, private casts: ReadonlySet<M>, geometry: (m: M) => THREE.BufferGeometry, material: (reach: { value: number }) => THREE.Material) {
    this.group.name = name;
    this.mats = { fine: material(this.reach.fine), mid: material(this.reach.mid), wide: material(this.reach.wide) };
    for (const model of Object.keys(rings) as M[]) this.meshes.set(model, this.pool(model, 64, geometry(model)));
  }

  private pool(model: M, cap: number, geo: THREE.BufferGeometry) {
    const o = new THREE.InstancedMesh(geo, this.mats[this.rings[model]], cap);
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    o.name = model; o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = this.casts.has(model); o.matrixAutoUpdate = false;
    this.group.add(o);
    return o;
  }

  /** Je Bild vor dem Zeichnen: wählt aus `lists` die sichtbaren Wände; `fresh` = Wände haben sich geändert, `scale` streckt die Sichtweiten. */
  protected show(lists: Iterable<readonly Panel<M>[]>, camera: THREE.PerspectiveCamera, scale: number, fresh: boolean) {
    const p = camera.position;
    for (const r of Object.keys(this.reaches) as Ring[]) this.reach[r].value = this.reaches[r] * scale;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const shown: Panel<M>[] = [], far = this.reaches.wide * scale;
    let sig = 0, id = 0;
    for (const list of lists) for (const w of list) {
      id++;
      const dx = p.x - w.x, dz = p.z - w.z;
      if ((w.nx || w.nz) && dx * w.nx + dz * w.nz < 0.05) continue; // von hinten
      if (Math.hypot(dx, dz) - w.r > far) continue;
      this.ball.center.set(w.x, w.y, w.z); this.ball.radius = w.r;
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      shown.push(w); sig = (Math.imul(sig, 31) + id) | 0;
    }
    const key = sig + ',' + shown.length + ',' + scale;
    if (!fresh && key === this.sig && p.distanceToSquared(this.at) < STEP * STEP) return;
    this.sig = key; this.at.copy(p); this.shown = shown;
    this.fill(scale);
  }

  /** Instanzpuffer aus den sichtbaren Wänden füllen. */
  private fill(scale: number) {
    const count = new Map<M, number>(), p = this.at, need = new Map<M, number>();
    for (const w of this.shown) for (const b of w.batches) need.set(b.model, (need.get(b.model) ?? 0) + b.n);
    for (const [model, n] of need) {
      const o = this.meshes.get(model)!;
      if (o.instanceMatrix.count >= n) continue;
      this.group.remove(o); o.dispose();
      this.meshes.set(model, this.pool(model, Math.ceil(n * 1.4), o.geometry));
    }
    for (const w of this.shown) {
      const dist = Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z) - w.r;
      for (const b of w.batches) {
        const lim = this.reaches[b.ring] * scale + STEP;
        if (dist > lim) continue;
        const o = this.meshes.get(b.model)!, M = o.instanceMatrix.array as Float32Array, C = o.instanceColor!.array as Float32Array;
        let at = count.get(b.model) ?? 0;
        for (let i = 0; i < b.n; i++) {
          const k = i * 16, dx = b.m[k + 12] - p.x, dy = b.m[k + 13] - p.y, dz = b.m[k + 14] - p.z;
          if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
          for (let q = 0; q < 16; q++) M[at * 16 + q] = b.m[k + q];
          C[at * 3] = b.c[i * 3]; C[at * 3 + 1] = b.c[i * 3 + 1]; C[at * 3 + 2] = b.c[i * 3 + 2];
          at++;
        }
        count.set(b.model, at);
      }
    }
    for (const [model, o] of this.meshes) {
      o.count = count.get(model) ?? 0; o.visible = o.count > 0;
      if (o.count) { o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; }
    }
  }
}

/** Aufrechtes Teil als Instanzmatrix: Drehung um y (Außenrichtung `s`, `k`), Streckung, Lage. */
export function partMatrix(m: Float32Array, at: number, s: number, k: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  m.set([k * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, k * sz, 0, x, y, z, 1], at);
}
