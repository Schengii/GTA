/**
 * Beamte einer Verkehrskontrolle: Gerät in der rechten Hand, Haltung und Wege aus den in Blender animierten Abläufen (`kontrolle.bin`, `scripts/blender/bonn_kontrolle.py`).
 */
import * as THREE from 'three';
import { LOOKS } from '../npc/driverLook';
import { type Human, createHuman, uniformTraits } from '../npc/human';
import { ownRandom } from '../ownRandom';
import { ablauf } from '../traffic/towModels';
import { groundHeight } from '../world/city';
import { EINSATZ } from './einsatz';
import { greife, stueck } from './werkzeug';

export type Tat = 'warten' | 'anhalten' | 'weiter' | 'ansprechen' | 'reichen' | 'pruefen' | 'leuchten' | 'pusten' | 'messen';
/** Gerät je Ablauf; das Lasergerät steht auf dem Dreibein und hat zwei Griffe. */
const GERAET: Record<Tat, string | null> = { warten: 'VK-kelle', anhalten: 'VK-kelle', weiter: 'VK-kelle', ansprechen: null, reichen: 'VK-papiere', pruefen: 'VK-papiere', leuchten: 'VK-lampe', pusten: 'VK-tester', messen: 'VK-laser' };
export const kontrollClip = (t: Tat) => ablauf('Kontrolle-Ablauf', t);
const p = new THREE.Vector3(), drehe = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** So schnell geht ein Beamter (m/s). */
const GANG = 1.35;

export class Beamter {
  readonly h: Human; readonly hand = new THREE.Group(); private geraet = new Map<string, THREE.Mesh>(); private far = false;
  x = 0; z = 0; ry = 0; t = 0; tat: Tat = 'warten'; private ziel: { x: number; z: number; ry: number } | null = null;
  /** `kelle` = hält auch beim Warten die Kelle. */
  constructor(private scene: THREE.Object3D, saat: number, readonly kelle: boolean, /** Ordnungsamt: ohne Dienstmütze, Schutz- und Warnweste */ amt = false) {
    this.h = ownRandom(() => createHuman({ ...LOOKS.police, ...uniformTraits(saat), ...EINSATZ.Funkstreifenwagen.tracht, ...(amt ? { vest: undefined, shirt: 0x2a4470, hair: 0x4a3424, hairStyle: 1 } : { vest: 0xd4e81c }) })); this.hand.rotation.order = 'YXZ'; this.h.group.add(this.hand); this.t = (saat * 3.7) % 5; scene.add(this.h.group);
  }
  stell(x: number, z: number, ry: number) { this.x = x; this.z = z; this.ry = ry; this.ziel = null; }
  geh(x: number, z: number, ry: number) { this.ziel = { x, z, ry }; }
  get laeuft() { return !!this.ziel; }
  mach(t: Tat) { if (this.tat !== t) { this.tat = t; this.t = 0; } }
  update(dt: number, d: number) {
    const far = d > 26; if (far !== this.far) { this.far = far; this.h.setFar(far); } const { h, hand } = this, g = h.group; let tempo = 0;
    if (this.ziel) {
      const dx = this.ziel.x - this.x, dz = this.ziel.z - this.z, l = Math.hypot(dx, dz), s = GANG * dt;
      if (l > s + 0.02) { tempo = GANG; this.x += (dx / l) * s; this.z += (dz / l) * s; this.ry += drehe(this.ry, Math.atan2(dx, dz)) * Math.min(1, dt * 8); }
      else { this.x = this.ziel.x; this.z = this.ziel.z; const w = drehe(this.ry, this.ziel.ry); this.ry += w * Math.min(1, dt * 8); if (Math.abs(w) < 0.06) { this.ry = this.ziel.ry; this.ziel = null; } }
    }
    g.position.set(this.x, groundHeight(this.x, this.z), this.z); g.rotation.y = this.ry; this.t += dt;
    const c = kontrollClip(this.tat), k = (n: string) => c.at(n, this.t), name = this.tat === 'warten' && !this.kelle ? null : GERAET[this.tat]; h.crouch(tempo ? 0 : k('down')); h.animate(tempo, dt);
    for (const [n, m] of this.geraet) m.visible = n === name; if (name && !this.geraet.has(name)) { const m = stueck(name, name === 'VK-laser'); this.geraet.set(name, m); hand.add(m); }
    if (tempo || d > 70) { hand.visible = d <= 70 && name !== 'VK-laser'; if (hand.visible) { hand.position.set(-0.31, 0.8, 0.1); hand.rotation.set(2.75, 0, 0); if (name) { hand.updateWorldMatrix(true, false); greife(h, 'R', hand.getWorldPosition(p)); } } return; }
    const sp = g.getObjectByName('spine')!, kopf = g.getObjectByName('head')!; sp.rotation.x = k('lean'); sp.rotation.y = k('twist'); kopf.rotation.x = k('nick'); kopf.rotation.y = k('kopf');
    hand.visible = true; hand.position.set(k('x'), k('y'), k('z')); hand.rotation.set(k('kipp'), k('dreh'), k('roll')); g.updateWorldMatrix(true, true);
    if (name === 'VK-laser') { greife(h, 'R', hand.localToWorld(p.set(-0.13, 1.21, -0.11))); greife(h, 'L', hand.localToWorld(p.set(0.13, 1.21, -0.11))); return; }
    greife(h, 'R', hand.getWorldPosition(p)); hand.position.copy(g.worldToLocal(g.getObjectByName('elbowR')!.localToWorld(p.set(0, -0.3, 0)))); // reicht der Arm je nach Ruhehaltung nicht ganz hin, folgt das Gerät der Hand
    greife(h, 'L', g.localToWorld(p.set(k('lx'), k('ly'), k('lz'))));
  }
  weg() { this.scene.remove(this.h.group); }
}
