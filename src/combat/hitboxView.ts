import { HUMAN, vehicleTop } from './hitbox';
import { groundHeight } from '../world/city';
import type { HitboxDebug } from './debug';
import type { Vehicle } from '../vehicles/vehicle';
import type { Ped } from '../npc/pedestrians';
import type { PoliceManager } from '../npc/police';
import type { ChunkManager } from '../world/chunkManager';
import type * as THREE from 'three';

export interface HitboxScene {
  vehicles: Vehicle[];
  peds: Ped[];
  police: PoliceManager;
  owned: { v: Vehicle }[];
  city: ChunkManager;
  player: THREE.Object3D;
  driving: Vehicle | null;
  interior: boolean;
}

/** F4-Anzeige: zeichnet Trefferkörper (Fahrzeuge, Passanten, Polizisten, Spieler, Hindernisse) in der Nähe des Spielers. */
export function drawHitboxes(hitDebug: HitboxDebug, c: HitboxScene) {
  const { vehicles, police, owned, city, player } = c;
  const px = player.position.x, pz = player.position.z;
  hitDebug.begin();
  for (const v of vehicles) {
    if (Math.hypot(v.x - px, v.z - pz) > 90) continue;
    const col = police.isCop(v) ? 0xff4040 : owned.some((o) => o.v === v) ? 0x4cff8a : 0x4aa3ff;
    hitDebug.box(v.x, v.z, v.heading, v.spec.width / 2, v.spec.length / 2, 0.25, vehicleTop(v.spec), col);
  }
  for (const p of c.peds) {
    if (p.state !== 'walk' || Math.hypot(p.x - px, p.z - pz) > 70) continue;
    const g = groundHeight(p.x, p.z);
    hitDebug.cylinder(p.x, p.z, HUMAN.radius, g, g + HUMAN.height, 0xffe14d, g + HUMAN.headY);
  }
  for (const o of police.officers) {
    if (o.state !== 'run') continue;
    const g = groundHeight(o.x, o.z);
    hitDebug.cylinder(o.x, o.z, HUMAN.radius, g, g + HUMAN.height, 0xff4040, g + HUMAN.headY);
  }
  if (!c.driving && !c.interior) hitDebug.cylinder(px, pz, HUMAN.radius, player.position.y, player.position.y + HUMAN.height, 0x3fe0ff, player.position.y + HUMAN.headY);
  for (const o of city.collidersNear(px, pz, 45)) hitDebug.cylinder(o.x, o.z, o.r, 0.25, 0.25 + o.h, 0xff9f1a);
  for (const b of city.boxesNear(px, pz, 35)) hitDebug.aabb(b.x, b.z, b.w / 2, b.d / 2, 0.25, 0.25 + b.h, 0x8f9aa8);
  hitDebug.end();
}
