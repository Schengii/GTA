import * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import { facadeGeometry, facadeMaterial } from './facadeScene';
import type { Special } from './specials';
import url from './special.bin?url';
import countryUrl from './country.bin?url';

export const loadSpecials = () => Promise.all([loadModels(url), loadModels(countryUrl)]);

/** Modell eines Sondergebäudes; gespiegelt mit umgekehrter Punktfolge, damit die Außenseiten außen bleiben. */
export function specialGeometry(model: string, mirror = false): THREE.BufferGeometry {
  const g = facadeGeometry(model);
  if (mirror) {
    for (const name of ['position', 'normal']) { const a = g.getAttribute(name) as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
    for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) { // Ecken 1 und 2 jedes Dreiecks tauschen
      const n = a.itemSize, v = a.array;
      for (let i = n; i < v.length; i += 3 * n) for (let k = 0; k < n; k++) { const t = v[i + k]; v[i + k] = v[i + n + k]; v[i + n + k] = t; }
    }
  }
  g.computeBoundingSphere();
  return g;
}

/** Reichweite (m) der Modelle bei mittlerer Grafikstufe; dahinter bleibt der einfache Bau. */
export const SPECIAL_REACH = 165;

/** Anfangsgröße des gemeinsamen Speichers (Gebäude, Punkte); wächst bei Bedarf auf das Doppelte. */
const START_COUNT = 48, START_POINTS = 120_000;

/**
 * Zeichnet die Sondergebäude, die `ChunkManager.nearSpecials` meldet (dort fallen im selben Bild die einfachen Teile weg).
 * Alle zusammen in einem Zeichenaufruf (`BatchedMesh`), jedes für sich mit Sichtprüfung. Einmal gebaute Modelle bleiben im Speicher.
 */
export class SpecialScene {
  readonly group = new THREE.Group();
  private mesh: THREE.BatchedMesh;
  private geos = new Map<string, number>();
  private ids = new Map<Special, number>();
  private points = START_POINTS; private used = 0; private count = START_COUNT;
  private shown: readonly Special[] = [];
  private spinning: Special[] = []; private turn = 0;

  constructor(scene: THREE.Object3D) {
    this.group.name = 'sonderbauten';
    const o = this.mesh = new THREE.BatchedMesh(START_COUNT, START_POINTS, 0, facadeMaterial(null, true));
    o.castShadow = o.receiveShadow = true; o.sortObjects = false; o.frustumCulled = false; o.visible = false; o.name = 'sonderbauten-alle';
    this.group.add(o); scene.add(this.group);
  }

  /** Gerade gezeichnete Gebäude (für Tests und Messungen). */
  get size() { return this.ids.size; }

  /** `dt` dreht, was sich dreht (`Special.spin`). */
  update(near: readonly Special[], dt = 0) {
    this.turn += dt;
    if (near === this.shown) { if (dt) for (const s of this.spinning) this.mesh.setMatrixAt(this.ids.get(s)!, this.pose(s)); return; }
    this.shown = near;
    const want = new Set(near);
    for (const [s, id] of this.ids) if (!want.delete(s)) { this.mesh.deleteInstance(id); this.ids.delete(s); }
    for (const s of want) this.add(s);
    this.spinning = [...this.ids.keys()].filter((s) => s.spin || s.drift || s.frei);
    this.mesh.visible = this.ids.size > 0;
  }

  /** Gerade herausgenommene Torblätter: Geometrie, Eckennummern ab ihrem Anfang, alte Punkte. */
  private gates = new Map<string, { geo: number; at: number[]; pos: number[] }>();
  /**
   * Torblatt der Wache, deren Tor bei (x, z) in der Fassade liegt, ausblenden (`on`) oder zurückgeben (`traffic/stationGate.ts`): Die Dreiecke
   * im Rahmen fallen auf einen Punkt zusammen. False, wenn dort kein feines Modell mit Tor steht.
   */
  openGate(x: number, z: number, on: boolean): boolean {
    const key = `${Math.round(x)},${Math.round(z)}`, pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, have = this.gates.get(key);
    const write = (geo: number, at: number[], put: (k: number, i: number) => void) => {
      const from = this.mesh.getGeometryRangeAt(geo)!.vertexStart;
      at.forEach((v, k) => put(k, from + v));
      pos.addUpdateRange((from + at[0]) * 3, (at[at.length - 1] - at[0] + 1) * 3); pos.needsUpdate = true;
    };
    if (!on) { if (have) { write(have.geo, have.at, (k, i) => pos.setXYZ(i, have.pos[k * 3], have.pos[k * 3 + 1], have.pos[k * 3 + 2])); this.gates.delete(key); } return !!have; }
    if (have) return true;
    for (const s of this.ids.keys()) {
      if (s.model !== 'Feuerwache' && s.model !== 'Rettungswache' || Math.hypot(s.x - x, s.z - z) > 14) continue;
      const c = Math.cos(s.ry), n = Math.sin(s.ry), gx = (x - s.x) * c - (z - s.z) * n, front = (x - s.x) * n + (z - s.z) * c; // Tor in Koordinaten des Modells
      const geo = this.geometry(s.model, !!s.mirror), r = this.mesh.getGeometryRangeAt(geo)!, at: number[] = [], old: number[] = [];
      const inside = (i: number) => Math.abs(pos.getX(i) - gx) < 2.52 && pos.getY(i) < 3.75 && pos.getZ(i) < front - 0.12 && pos.getZ(i) > front - 0.7;
      for (let v = 0; v < r.vertexCount; v += 3) if (inside(r.vertexStart + v) && inside(r.vertexStart + v + 1) && inside(r.vertexStart + v + 2)) for (const q of [v, v + 1, v + 2]) { at.push(q); const i = r.vertexStart + q; old.push(pos.getX(i), pos.getY(i), pos.getZ(i)); }
      if (!at.length) return false;
      write(geo, at, (_k, i) => pos.setXYZ(i, gx, 0, front - 1));
      this.gates.set(key, { geo, at, pos: old });
      return true;
    }
    return false;
  }

  private pose(s: Special) {
    if (s.drift) { // Bug in Fahrtrichtung, leichtes Schaukeln
      const { r, v, a } = s.drift, w = a + (this.turn * v) / r, k = s.sx ?? 1;
      return new THREE.Matrix4().compose(new THREE.Vector3(s.x + r * Math.cos(w), s.y + 0.012 * Math.sin(this.turn * 1.7 + a * 5), s.z + r * Math.sin(w)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (v < 0 ? Math.PI : 0) - w, 0.03 * Math.sin(this.turn * 1.3 + a * 3))), new THREE.Vector3(k, k, k));
    }
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tilt ?? 0, s.ry, s.spin ? (this.turn * s.spin + s.x) % (Math.PI * 2) : s.roll ?? 0, 'YXZ'));
    return new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), turn, new THREE.Vector3(s.sx ?? 1, s.sy ?? 1, s.sz ?? 1));
  }

  private add(s: Special) {
    if (this.ids.size >= this.count) this.mesh.setInstanceCount(this.count *= 2);
    const id = this.mesh.addInstance(this.geometry(s.model, !!s.mirror));
    this.mesh.setMatrixAt(id, this.pose(s));
    this.mesh.setColorAt(id, new THREE.Color(s.color));
    this.ids.set(s, id);
  }

  private geometry(model: string, mirror: boolean): number {
    const key = model + (mirror ? '|' : '');
    let id = this.geos.get(key);
    if (id === undefined) {
      const geo = specialGeometry(model, mirror), n = geo.getAttribute('position').count;
      if (this.used + n > this.points) { while (this.used + n > this.points) this.points *= 2; this.mesh.setGeometrySize(this.points, 0); }
      this.geos.set(key, id = this.mesh.addGeometry(geo));
      this.used += n;
      geo.dispose();
    }
    return id;
  }
}
