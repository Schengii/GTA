import * as THREE from 'three';
import { createHuman, randomLook, type Human } from './human';
import { CELL } from '../world/dims';
import { OP, OP_REACH, overpassAxis, overpassCenter, profileAt } from '../world/overpass';

interface Walker { human: Human; axis: 'z' | 'x'; cx: number; cz: number; lat: number; s: number; dir: 1 | -1; speed: number }

/**
 * Fußgänger auf den Gehwegen der Überführungen: Sie gehen die Brücke hoch, drüber und wieder zurück.
 * Reine Kulisse (kein Schaden, kein Ausweichen); entstehen nur in der Nähe des Spielers.
 */
export class BridgeWalkers {
  private walkers = new Map<string, Walker[]>();

  constructor(private scene: THREE.Scene) {}

  get count() { let n = 0; for (const l of this.walkers.values()) n += l.length; return n; }

  update(dt: number, px: number, pz: number) {
    // Überführungen in Reichweite anlegen
    const ci = Math.round((px - 55) / CELL), cj = Math.round((pz - 55) / CELL);
    for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
      const key = `${i},${j}`;
      if (this.walkers.has(key)) continue;
      const axis = overpassAxis(i, j);
      if (!axis) continue;
      const c = overpassCenter(i, j);
      if (Math.hypot(c.x - px, c.z - pz) > 170) continue;
      const list: Walker[] = [];
      const n = 2 + (Math.abs(i * 7 + j * 3) % 3);
      for (let k = 0; k < n; k++) {
        const human = createHuman(randomLook());
        this.scene.add(human.group);
        list.push({ human, axis, cx: c.x, cz: c.z, lat: (k % 2 ? 1 : -1) * (OP.half - 1.65), s: -OP_REACH + 6 + ((k * 37 + Math.abs(i * 13 + j)) % (2 * OP_REACH - 12)), dir: k % 3 === 0 ? 1 : -1, speed: 1.1 + (k % 3) * 0.25 });
      }
      this.walkers.set(key, list);
    }
    for (const [key, list] of this.walkers) {
      const [ki, kj] = key.split(',').map(Number);
      const c = overpassCenter(ki, kj);
      if (Math.hypot(c.x - px, c.z - pz) > 280) { for (const w of list) this.scene.remove(w.human.group); this.walkers.delete(key); continue; }
      for (const w of list) {
        w.s += w.dir * w.speed * dt;
        if (Math.abs(w.s) > OP_REACH - 4) { w.s = Math.sign(w.s) * (OP_REACH - 4); w.dir = (w.dir === 1 ? -1 : 1); }
        const x = w.axis === 'z' ? w.cx + w.lat : w.cx + w.s, z = w.axis === 'z' ? w.cz + w.s : w.cz + w.lat;
        w.human.group.position.set(x, Math.max(0.25, profileAt(w.s)) + 0.1, z);
        w.human.group.rotation.y = w.axis === 'z' ? (w.dir === 1 ? 0 : Math.PI) : (w.dir === 1 ? Math.PI / 2 : -Math.PI / 2);
        w.human.setFar(Math.hypot(x - px, z - pz) > 25);
        w.human.animate(w.speed, dt);
      }
    }
  }
}
