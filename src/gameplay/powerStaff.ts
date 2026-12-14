/**
 * Personal des E-Werks (nachgeladen): Arbeiter auf Rundgang und ein Wachmann am Tor, der nur sieht, was vor ihm liegt.
 * Alle lassen sich treffen und überfahren.
 */
import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from '../npc/underWheels';
import type { Vehicle } from '../vehicles/vehicle';
import { CABINET, COAL, CONTROL, HALL, TRANSFORMERS } from '../world/powerPlant';
import { PLANT, plantY } from '../world/terrain';
import type { Foe } from './businessWiring';

const WALK = 1.3, PAUSE = 4, STAFF_HP = 60, GUARD_HP = 90;
/** Sichtweite des Wachmanns und Öffnung seines Blickfelds (Skalarprodukt). */
export const GUARD_SIGHT = 24, GUARD_FOV = 0.35;
/** Tote sind erst wieder da, wenn der Spieler so weit weg war. */
const RESPAWN_DIST = 200;

interface Waypoint { x: number; z: number; /** Blickrichtung während der Pause. */ look: number }
const way = (x: number, z: number, look = 0): Waypoint => ({ x: PLANT.x0 + x, z: PLANT.z0 + z, look });
const rel = (p: { x: number; z: number }, dx: number, dz: number, look = 0): Waypoint => ({ x: p.x + dx, z: p.z + dz, look });
/** Sammelplatz bei Stromausfall. */
const MUSTER = way(36, 74);

const ROUTES: Waypoint[][] = [
  // Wachmann: am Tor Blick zur Schaltanlage (Osten), am westlichen Ende Blick nach Westen
  [way(44, 104, Math.PI / 2), way(34, 104, -Math.PI / 2)],
  [rel(HALL, -16, 15, Math.PI), rel(HALL, 16, 15, Math.PI)],
  [rel(TRANSFORMERS[0], -3, -7, 0), rel(TRANSFORMERS[2], 3, -7, 0)],
  [rel(COAL, 8, 2, -Math.PI / 2), rel(CONTROL, 2, -8, 0)],
];
const LOOKS = [
  { shirt: 0x1d2f4a, pants: 0x14202f, skin: 0xd9a577, hair: 0x15100c, shoes: 0x0a0a0a },
  { shirt: 0xff7a1a, pants: 0x2b3440, skin: 0xf0c8a0, hair: 0xf2c230, shoes: 0x3a2a1a },
  { shirt: 0xc8e42a, pants: 0x2b3440, skin: 0x8d5a34, hair: 0xe9ecef, shoes: 0x3a2a1a },
  { shirt: 0xff7a1a, pants: 0x3a4048, skin: 0xd9a577, hair: 0xe9ecef, shoes: 0x3a2a1a },
];

interface Person { h: Human; route: Waypoint[]; guard: boolean; x: number; z: number; hp: number; i: number; wait: number; down: number; stun: number }

export interface StaffEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  player: () => { x: number; z: number };
  isPlayerCar: (v: Vehicle) => boolean;
  ranOver: (x: number, y: number, z: number, v: Vehicle) => void;
  /** Der Spieler hat jemanden vom Personal getötet. */
  killed: (x: number, z: number) => void;
}

export function createPowerStaff(env: StaffEnv) {
  const y = plantY();
  const people: Person[] = ROUTES.map((route, i) => ({ h: createHuman(LOOKS[i]), route, guard: i === 0, x: route[0].x, z: route[0].z, hp: i === 0 ? GUARD_HP : STAFF_HP, i: 1, wait: i, down: 0, stun: 0 }));
  for (const p of people) { p.h.group.position.set(p.x, y, p.z); env.scene.add(p.h.group); }
  let shown = true;

  function reset(p: Person) {
    p.hp = p.guard ? GUARD_HP : STAFF_HP; p.down = 0; p.stun = 0; p.x = p.route[0].x; p.z = p.route[0].z; p.i = 1; p.h.fall(0);
  }

  function wound(p: Person, dmg: number, mine = true): 'hit' | 'killed' {
    if (p.hp <= 0) return 'killed';
    p.hp -= dmg;
    if (p.hp > 0) return 'hit';
    p.down = 0;
    if (mine) env.killed(p.x, p.z);
    return 'killed';
  }

  function walk(p: Person, to: { x: number; z: number }, dt: number): boolean {
    const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.2) return true;
    const st = Math.min(d, WALK * dt);
    p.x += (dx / d) * st; p.z += (dz / d) * st;
    p.h.group.rotation.y = Math.atan2(dx, dz);
    p.h.animate(WALK, dt);
    return false;
  }

  function update(dt: number, near: boolean, powerOut: boolean) {
    const pl = env.player();
    if (near !== shown) { shown = near; for (const p of people) p.h.group.visible = near; }
    for (const p of people) {
      if (p.hp <= 0 && Math.hypot(pl.x - CABINET.x, pl.z - CABINET.z) > RESPAWN_DIST) reset(p);
      if (!near) continue;
      if (p.hp > 0 && !p.stun) {
        const v = underWheels(env.vehicles, p.x, y, p.z);
        if (v) {
          const push = thrown(v);
          env.ranOver(p.x, y, p.z, v);
          p.x += push.x; p.z += push.z; p.stun = KNOCK_TIME; p.down = 0;
          wound(p, Math.abs(v.speed) * RUN_OVER_DAMAGE, env.isPlayerCar(v));
        }
      }
      p.h.group.position.set(p.x, y, p.z);
      if (p.hp <= 0 || p.stun) {
        p.down += dt; p.h.fall(Math.min(1, p.down / 0.35)); p.h.animate(0, dt);
        if (p.hp > 0 && (p.stun -= dt) <= 0) { p.stun = 0; p.down = 0; p.h.fall(0); }
        continue;
      }
      if (powerOut && !p.guard) { // Ausfall: zum Sammelplatz und ratlos telefonieren
        const spot = { x: MUSTER.x + (people.indexOf(p) - 2) * 1.6, z: MUSTER.z };
        if (walk(p, spot, dt)) { p.h.group.rotation.y = 0; p.h.phone(true); p.h.animate(0, dt); }
        continue;
      }
      p.h.phone(false);
      if (p.wait > 0) { p.wait -= dt; p.h.group.rotation.y = p.route[(p.i + p.route.length - 1) % p.route.length].look; p.h.animate(0, dt); continue; }
      if (walk(p, p.route[p.i], dt)) { p.i = (p.i + 1) % p.route.length; p.wait = PAUSE; }
    }
  }

  /** Sieht der Wachmann den Punkt (x, z)? */
  function guardSees(x: number, z: number): boolean {
    const g = people[0];
    if (g.hp <= 0 || g.stun || !g.h.group.visible) return false;
    const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
    if (d > GUARD_SIGHT) return false;
    const a = g.h.group.rotation.y;
    return d < 2.5 || (dx * Math.sin(a) + dz * Math.cos(a)) / d > GUARD_FOV;
  }

  const foes = (): Foe[] => people.filter((p) => p.hp > 0 && p.h.group.visible).map((p) => ({ x: p.x, z: p.z, feetY: y, threat: false, hit: (dmg: number) => wound(p, dmg) }));

  return { people, update, foes, guardSees };
}
