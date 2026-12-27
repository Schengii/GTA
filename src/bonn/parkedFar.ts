/**
 * Abgestellte Autos in Bonn aus der Ferne (nachgeladen mit dem Verkehr): Die nächsten sind richtige Fahrzeuge (`vehicles/parkedCars.ts`), alle weiteren
 * zeichnet je Modell ein InstancedMesh aus einer stark vereinfachten Karosserie. Modell, Farbe und Lage kommen aus demselben Stellplatz, der Wechsel fällt nicht auf.
 */
import * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { farGeometry } from '../vehicles/farGeo';
import { type ParkedCars, townLook } from '../vehicles/parkedCars';
import { Vehicle, type VehicleSpec } from '../vehicles/vehicle';

/** Sichtweite (m), Rasterweite der Karosserie (m), Wagen je Modell und so weit (m) darf der Spieler laufen, bis die Auswahl erneuert wird. */
const REACH = 280, GRID = 0.24, CAP = 160, MOVE = 10;
const GLASS = new THREE.Color(0x18222b), ONE = new THREE.Vector3(1, 1, 1);

/** Alle Teile eines Wagens in einem groben Netz: Vertexfarben, `paint` = 1 am Lack (nur dort wirkt die Farbe des Wagens). */
export function bakeCar(spec: VehicleSpec): THREE.BufferGeometry {
  const v = new Vehicle({ ...spec, color: 0xffffff }, 0, 0, 0); v.group.updateMatrixWorld(true); const inv = v.group.matrixWorld.clone().invert(), body = v['bodyMat'], pos: number[] = [], nor: number[] = [], col: number[] = [], p = new THREE.Vector3(), m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3();
  v.setFar(true); v.group.traverse((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.MeshPhongMaterial; if (!m.isMesh || !mat?.color || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return; const wheel = m.parent !== v.group && m.geometry.attributes.uv, g = wheel ? farGeometry(m.geometry) : m.geometry; if (!g.attributes.normal || (!m.visible && !wheel)) return;
    m4.multiplyMatrices(inv, m.matrixWorld); m3.getNormalMatrix(m4); const a = g.attributes, n = g.index?.count ?? a.position.count, painted = mat === body, glass = mat.transparent;
    for (let i = 0; i < n; i++) { const k = g.index ? g.index.getX(i) : i; p.fromBufferAttribute(a.position, k).applyMatrix4(m4); pos.push(p.x, p.y, p.z); p.fromBufferAttribute(a.normal, k).applyMatrix3(m3).normalize(); nor.push(p.x, p.y, p.z); const c = glass ? GLASS : mat.color, f = a.color && !glass ? [a.color.getX(k), a.color.getY(k), a.color.getZ(k)] : [1, 1, 1]; col.push(...(painted ? f : [c.r * f[0], c.g * f[1], c.b * f[2]]), painted ? 1 : 0); }
  });
  const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); src.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); src.setAttribute('tint', new THREE.Float32BufferAttribute(col, 4)); return farGeometry(src, 0, GRID);
}

function material(): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ specular: 0x3a3d40, shininess: 45 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint;').replace('#include <color_vertex>', '#ifdef USE_INSTANCING_COLOR\nvColor = vec4(tint.xyz * mix(vec3(1.0), instanceColor.xyz, tint.w), 1.0);\n#endif');
  };
  m.customProgramCacheKey = () => 'parkedFar'; return m;
}

export class ParkedFar {
  readonly group = new THREE.Group();
  private mat = material();
  private kinds = new Map<string, { spec: VehicleSpec; mesh: THREE.InstancedMesh | null }>();
  /** Lage je Stellplatz (Höhe und Neigung aus dem Gelände), einmal berechnet. */
  private at = new Map<string, THREE.Matrix4>();
  private x = Infinity; private z = 0; private seen = -1; private chunks = -1; private want: { spec: VehicleSpec; key: string }[] = [];
  count = 0;

  constructor(scene: THREE.Scene) { this.group.name = 'Abgestellte Autos'; scene.add(this.group); }
  /** Ein Netz mit dem Material, um den Shader vorab zu übersetzen. */
  sample(): THREE.InstancedMesh { const g = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['tint', 4]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(new Array(3 * s).fill(0), s)); return this.instanced(g, 1); }
  private instanced(g: THREE.BufferGeometry, n: number) { const m = new THREE.InstancedMesh(g, this.mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.frustumCulled = false; m.count = 0; return m; }

  update(px: number, pz: number, world: ChunkManager, near: ParkedCars) {
    const next = this.want.pop(); if (next) { const k = this.kinds.get(next.key)!; k.mesh = this.instanced(bakeCar(next.spec), CAP); this.group.add(k.mesh); this.x = Infinity; } // je Bild höchstens ein Modell vorbereiten
    if (Math.hypot(px - this.x, pz - this.z) < MOVE && near.version === this.seen && world.chunkCount === this.chunks) return; this.x = px; this.z = pz; this.seen = near.version; this.chunks = world.chunkCount;
    for (const k of this.kinds.values()) if (k.mesh) k.mesh.count = 0; this.count = 0; const color = new THREE.Color(); if (this.at.size > 4000) this.at.clear();
    for (const p of world.parkingNear(px, pz, REACH)) {
      if (!p.id.startsWith('bonn:')) continue; // die Plätze der alten Stadt füllt allein `vehicles/parkedCars.ts`
      if (p.model || near.covers(p.id)) continue; const look = p.spec ? { spec: p.spec, color: p.spec.color } : townLook(p.seed, p.len), key = look.spec.name; let k = this.kinds.get(key); if (!k) { this.kinds.set(key, k = { spec: look.spec, mesh: null }); this.want.push({ spec: look.spec, key }); }
      const m = k.mesh; if (!m || m.count >= CAP) continue; m.setMatrixAt(m.count, this.place(p, look.spec)); m.setColorAt(m.count, color.set(look.color)); m.count++; this.count++;
    }
    for (const k of this.kinds.values()) if (k.mesh?.count) { k.mesh.instanceMatrix.needsUpdate = true; k.mesh.instanceColor!.needsUpdate = true; }
  }
  /** Wie `Vehicle.sync`: Neigung aus den Höhen unter Front, Heck und beiden Seiten. */
  private place(p: { id: string; x: number; z: number; heading: number; y?: number }, spec: VehicleSpec): THREE.Matrix4 {
    let m = this.at.get(p.id); if (m) return m; const s = Math.sin(p.heading), c = Math.cos(p.heading), L = spec.length / 2, W = spec.width / 2, y = p.y ?? 0, h = (a: number, b: number) => groundHeight(p.x + s * a + c * b, p.z + c * a - s * b, y + 0.4), f = h(L, 0), b = h(-L, 0), r = h(0, W), l = h(0, -W);
    m = new THREE.Matrix4().compose(new THREE.Vector3(p.x, (f + b + r + l) / 4, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(f - b, spec.length), p.heading, Math.atan2(r - l, spec.width), 'YXZ')), ONE); this.at.set(p.id, m); return m;
  }
}
