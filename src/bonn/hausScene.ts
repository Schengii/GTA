/**
 * Zeichnet die Bausteine der Wohnhäuser (`hausteile.ts`): je Form ein `InstancedMesh`. Als Teile von `SpecialScene` wären es rund 700 einzelne
 * Zeichenaufrufe, und das noch einmal in jedem Schattendurchgang (gemessen 2 ms je Bild).
 */
import * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import { facadeGeometry, facadeMaterial } from '../world/facadeScene';
import { HAUSFORMEN, type HausForm, type HausTeil } from './hausteile';
import url from './hausteile.bin?url';

/** Flache oder kleine Teile: Ihr Schatten fiele kaum auf. */
const OHNE_SCHATTEN: ReadonlySet<HausForm> = new Set<HausForm>(['laeden', 'blumenRot', 'blumenLila', 'rohr', 'schuessel', 'platten', 'solar', 'metall', 'grill', 'sand']);
/** So weit (m) geht man, bis neu ausgewählt wird. */
const SCHRITT = 4;
let mat: THREE.Material | null = null;
const material = () => (mat ??= facadeMaterial(null));

export interface HausKachel { x: number; z: number; size: number; teile: readonly HausTeil[] }

/** Winziges Netz zum Vorbereiten des Shaders. */
export function hausMuster(b: THREE.BufferGeometry): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(b, material(), 1); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.receiveShadow = m.castShadow = true; m.frustumCulled = false; return m;
}

export class HausScene {
  readonly group = new THREE.Group();
  private netze = new Map<HausForm, THREE.InstancedMesh>();
  private x = Infinity; private z = 0; private neu = true; private laden: 'nein' | 'lädt' | 'da' = 'nein';
  constructor(scene: THREE.Object3D) { this.group.name = 'hausteile'; scene.add(this.group); }
  /** Kacheln sind dazugekommen oder weg. */
  auffrischen() { this.neu = true; }
  /** Gerade gezeichnete Teile (für Messungen). */
  get zahl() { let n = 0; for (const m of this.netze.values()) n += m.count; return n; }

  update(px: number, pz: number, kacheln: Iterable<HausKachel>) {
    if (!this.neu && Math.hypot(px - this.x, pz - this.z) < SCHRITT) return; const nah = [...kacheln].filter((k) => k.teile.length && Math.hypot(Math.max(k.x - px, 0, px - k.x - k.size), Math.max(k.z - pz, 0, pz - k.z - k.size)) < 240);
    if (nah.length && this.laden === 'nein') { this.laden = 'lädt'; loadModels(url).then(() => { this.laden = 'da'; }, (e) => { this.laden = 'nein'; if (import.meta.env.DEV) console.warn('Bonner Hausteile:', e); }); }
    if (nah.length && this.laden !== 'da') return; this.neu = false; this.x = px; this.z = pz;
    const je = new Map<HausForm, HausTeil[]>(); for (const k of nah) for (const q of k.teile) { const r = HAUSFORMEN[q.form][1]; if (Math.abs(q.x - px) < r && Math.hypot(q.x - px, q.z - pz) < r) { const l = je.get(q.form); if (l) l.push(q); else je.set(q.form, [q]); } }
    for (const [form, m] of this.netze) if (!je.has(form)) { m.count = 0; m.visible = false; }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    for (const [form, l] of je) {
      const m = this.netz(form, l.length); l.forEach((q, i) => { m.setMatrixAt(i, M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.tilt ?? 0, q.ry, 0, 'YXZ')), S.set(q.sx ?? 1, q.sy ?? 1, q.sz ?? 1))); m.setColorAt(i, C.set(q.color)); });
      m.count = l.length; m.visible = true; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
    }
  }
  /** Netz einer Form mit Platz für mindestens `n` Stück. */
  private netz(form: HausForm, n: number): THREE.InstancedMesh {
    const alt = this.netze.get(form); if (alt && alt.instanceMatrix.count >= n) return alt; const platz = Math.max(32, Math.ceil(n * 1.5)), m = new THREE.InstancedMesh(alt?.geometry ?? facadeGeometry(HAUSFORMEN[form][0]), material(), platz);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(platz * 3), 3); m.name = form; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = !OHNE_SCHATTEN.has(form); m.matrixAutoUpdate = false;
    if (alt) { this.group.remove(alt); alt.dispose(); } this.group.add(m); this.netze.set(form, m); return m;
  }
}
