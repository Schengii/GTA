import * as THREE from 'three';
import { createHuman, randomLook, type Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { driveTo, type DriveState } from '../traffic/autodrive';

/** Phasen des Autoverkaufs: kurz warten (Spieler steigt aus), Käufer läuft zur Fahrertür, steigt ein, fährt gemächlich weg. */
export const SALE_WAIT = 1.1, SALE_ENTER = 1.4, SALE_DRIVE = 9, SALE_SPEED = 9, BUYER_SPEED = 2.6;

type Phase = 'wait' | 'walk' | 'enter' | 'drive';
export interface Sale {
  v: Vehicle; buyer: Human; phase: Phase; t: number;
  bx: number; bz: number; door: { x: number; z: number }; goal: { x: number; z: number };
  st: DriveState;
}

/** Verkaufte Wagen: Der Käufer holt das Auto ab. Der Wagen bleibt in der Welt (stößt an andere), ist aber nicht mehr zu betreten. */
export class SoldCars {
  readonly list: Sale[] = [];
  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  has(v: Vehicle) { return this.list.some((s) => s.v === v); }

  /** `door` ist die Fahrertür (dort steht der Spieler), `shop` der Eingang des Ankäufers, von dem der Käufer kommt. */
  add(v: Vehicle, door: { x: number; z: number }, shop: { x: number; z: number }) {
    const buyer = createHuman(randomLook());
    buyer.group.position.set(shop.x, groundHeight(shop.x, shop.z), shop.z);
    this.scene.add(buyer.group);
    v.aiControlled = false; v.disposable = false;
    const sn = Math.sin(v.heading), cs = Math.cos(v.heading);
    // Käufer steigt etwas hinter dem Spieler ein, damit sich beide nicht überlappen
    const d = { x: door.x - sn * 1.3, z: door.z - cs * 1.3 };
    this.list.push({ v, buyer, phase: 'wait', t: 0, bx: shop.x, bz: shop.z, door: d, goal: { x: v.x + sn * 140, z: v.z + cs * 140 }, st: { side: 0, stuckT: 0, reverseT: 0 } });
  }

  private remove(i: number) {
    const s = this.list[i];
    this.scene.remove(s.buyer.group);
    this.scene.remove(s.v.group);
    const k = this.vehicles.indexOf(s.v);
    if (k >= 0) this.vehicles.splice(k, 1);
    this.list.splice(i, 1);
  }

  update(dt: number, world: ChunkManager | null, px: number, pz: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i], b = s.buyer, g = b.group;
      s.t += dt;
      if (s.phase === 'wait') {
        s.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        g.visible = s.t > SALE_WAIT * 0.5;
        if (s.t >= SALE_WAIT) { s.phase = 'walk'; s.t = 0; g.visible = true; }
      } else if (s.phase === 'walk') {
        s.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        const dx = s.door.x - s.bx, dz = s.door.z - s.bz, d = Math.hypot(dx, dz);
        if (d < 0.25) { s.phase = 'enter'; s.t = 0; b.animate(0, dt); continue; }
        const step = Math.min(d, BUYER_SPEED * dt);
        s.bx += (dx / d) * step; s.bz += (dz / d) * step;
        g.position.set(s.bx, groundHeight(s.bx, s.bz), s.bz);
        g.rotation.y = Math.atan2(dx, dz);
        b.animate(BUYER_SPEED, dt);
        if (s.t > 25) { s.bx = s.door.x; s.bz = s.door.z; } // zu weit: gilt als angekommen
      } else if (s.phase === 'enter') { // Tür auf, hineinbeugen, Tür zu
        s.v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        const k = Math.min(1, s.t / SALE_ENTER);
        s.v.setDoor(k < 0.5 ? k * 2 : 2 - k * 2);
        b.crouch(Math.min(0.8, k * 1.6));
        g.rotation.y = Math.atan2(s.v.x - s.bx, s.v.z - s.bz);
        if (k > 0.55) g.visible = false;
        if (s.t >= SALE_ENTER) { s.phase = 'drive'; s.t = 0; s.v.setDoor(0); s.v.aiControlled = true; s.st = { side: 0, stuckT: 0, reverseT: 0 }; }
      } else {
        driveTo(s.v, s.st, s.goal.x, s.goal.z, 3, dt, world);
        const sp = s.v.speed;
        if (sp > SALE_SPEED) { const f = SALE_SPEED / sp; s.v.vx *= f; s.v.vz *= f; } // gemächlich wegfahren, kein Raser
        if (s.t > SALE_DRIVE || Math.hypot(s.v.x - px, s.v.z - pz) > 90) this.remove(i);
      }
    }
  }

  clear() { for (let i = this.list.length - 1; i >= 0; i--) this.remove(i); }
}
