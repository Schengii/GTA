/**
 * E-Werk im Spiel (nachgeladen): Gebäude und Rauch, Sabotage an der Schaltanlage (E) und die Handwerker, die anrücken und
 * den Strom wieder einschalten.
 */
import * as THREE from 'three';
import { merge, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import { RepairCrew, type CrewHooks } from '../traffic/repairCrew';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CABINET, CHIMNEY, FENCE, HALL, PYLONS, TOWERS, TRANSFORMERS } from '../world/powerPlant';
import { PLANT, plantY } from '../world/terrain';
import type { BlackoutState } from './blackout';

/** Dauer der Sabotage, Anfahrt der Handwerker (Wartezeit), Arbeitszeit und Notfrist, nach der der Strom sicher wiederkommt. */
export const SABOTAGE_TIME = 2.5, REPAIR_DELAY = 45, REPAIR_WORK = 30, REPAIR_LIMIT = 180;
/** Reichweite der Schaltanlage. */
const REACH = 3, SHOW = 1100;

export interface PowerEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  blackout: BlackoutState;
  hooks: CrewHooks;
  steam: (x: number, y: number, z: number) => void;
  /** Spielfigur, wenn sie zu Fuß unterwegs ist und handeln kann, sonst null. */
  foot: () => { x: number; z: number } | null;
  player: () => { x: number; z: number };
  pressed: () => boolean;
  hint: (text: string) => void;
  banner: (text: string) => void;
  /** Die Tat: kann von Zeugen gemeldet werden. */
  offense: (x: number, z: number) => void;
}

const CONCRETE = 0xb6b9bd, BRICK = 0x9a5a44, DARK = 0x3d4148, STEEL = 0x70767e, RED = 0xc0392b, WHITE = 0xe9ecef, COPPER = 0xb87333, YELLOW = 0xf2c230;

function buildPlant(): Geo[] {
  const y = plantY(), out: Geo[] = [];
  const block = (w: number, h: number, d: number, x: number, z: number, color: number, lift = 0) => out.push(vbox(w, h, d, x, y + lift + h / 2, z, color));
  block(PLANT.x1 - PLANT.x0, 0.15, PLANT.z1 - PLANT.z0, (PLANT.x0 + PLANT.x1) / 2, (PLANT.z0 + PLANT.z1) / 2, 0x8d8f86, -0.1);
  for (const [x0, z0, x1, z1] of FENCE) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 4);
    for (let i = 0; i <= n; i++) block(0.12, 2.2, 0.12, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, DARK);
    for (const h of [0.6, 1.3, 2]) out.push(rod(x0, y + h, z0, x1, y + h, z1, 0.04, STEEL));
  }
  block(HALL.w, HALL.h, HALL.d, HALL.x, HALL.z, BRICK);
  block(HALL.w + 1, 1, HALL.d + 1, HALL.x, HALL.z, DARK, HALL.h);
  for (let k = -3; k <= 3; k++) block(2.4, 5, 0.2, HALL.x + k * 5.4, HALL.z + HALL.d / 2, 0x9fd0e8, 3);
  for (const t of TOWERS) { // Kühltürme: unten weit, in der Mitte eng, oben wieder etwas weiter
    const waist = y + t.h * 0.7;
    out.push(vcyl(t.r * 0.58, t.r, t.h * 0.7, t.x, y, t.z, CONCRETE, 18), vcyl(t.r * 0.68, t.r * 0.58, t.h * 0.3, t.x, waist, t.z, CONCRETE, 18));
    out.push(vcyl(t.r * 0.6, t.r * 0.6, 0.2, t.x, y + t.h, t.z, DARK, 18));
  }
  for (let k = 0; k < 6; k++) out.push(vcyl(CHIMNEY.r * (1 - (k + 1) * 0.05), CHIMNEY.r * (1 - k * 0.05), CHIMNEY.h / 6, CHIMNEY.x, y + (k * CHIMNEY.h) / 6, CHIMNEY.z, k % 2 ? WHITE : RED, 12));
  for (const t of TRANSFORMERS) {
    block(t.w, 2.6, t.d, t.x, t.z, STEEL);
    for (const dz of [-1.8, 0, 1.8]) { block(0.3, 1.4, 0.3, t.x, t.z + dz, COPPER, 2.6); block(0.6, 0.15, 0.6, t.x, t.z + dz, WHITE, 3.4); }
  }
  // Schaltanlage mit gelbem Warnfeld
  block(1.6, 2.1, 0.8, CABINET.x, CABINET.z, 0x55606b);
  block(0.7, 0.6, 0.05, CABINET.x, CABINET.z + 0.42, YELLOW, 1.1);
  block(0.12, 0.3, 0.06, CABINET.x, CABINET.z + 0.45, DARK, 1.22);
  // Strommasten mit Leitungen bis zum Stadtrand
  const top = y + 22;
  for (const p of PYLONS) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(rod(p.x + sx * 1.6, y - 1, p.z + sz * 1.6, p.x + sx * 0.3, top, p.z + sz * 0.3, 0.14, STEEL));
    for (const h of [8, 15]) out.push(vbox(3.2 - h * 0.12, 0.15, 3.2 - h * 0.12, p.x, y + h, p.z, STEEL));
    out.push(vbox(0.3, 0.3, 9, p.x, top, p.z, STEEL));
  }
  const ends = [{ x: PYLONS[1].x - 55, z: PYLONS[1].z, y: y + 14 }, ...[...PYLONS].reverse().map((p) => ({ x: p.x, z: p.z, y: top })), { x: PLANT.x0 + 68, z: PLANT.z1 - 15, y: y + 3.5 }];
  for (let i = 0; i < ends.length - 1; i++) for (const dz of [-4, 0, 4]) {
    const a = ends[i], b = ends[i + 1], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 1.2, mz = (a.z + b.z) / 2 + dz;
    out.push(rod(a.x, a.y, a.z + dz, mx, my, mz, 0.05, DARK, 4), rod(mx, my, mz, b.x, b.y, b.z + dz, 0.05, DARK, 4));
  }
  return out;
}

export function createPowerWorks(env: PowerEnv) {
  const mesh = new THREE.Mesh(merge(buildPlant()), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'e-werk';
  mesh.castShadow = true;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0x35d04a }));
  lamp.position.set(CABINET.x, plantY() + 2.35, CABINET.z);
  env.scene.add(mesh, lamp);
  const crew = new RepairCrew(env.scene, env.vehicles, env.hooks, { delay: REPAIR_DELAY, work: REPAIR_WORK, stale: REPAIR_LIMIT, height: 1.4 });
  let working = 0, outFor = 0, steamT = 0;

  const repair = () => { if (env.blackout.sabotaged) { env.blackout.repair(); env.banner('E-WERK REPARIERT · STROM WIEDER DA'); } };

  return {
    crew,
    update(dt: number, world: ChunkManager | null) {
      const p = env.player(), near = Math.hypot(p.x - CABINET.x, p.z - CABINET.z) < SHOW;
      mesh.visible = lamp.visible = near;
      const sabotaged = env.blackout.sabotaged;
      (lamp.material as THREE.MeshBasicMaterial).color.setHex(env.blackout.out ? 0xff2a1a : 0x35d04a);
      // Dampf aus den Kühltürmen und Rauch aus dem Schornstein, solange das Werk läuft
      if (near && !env.blackout.out && (steamT -= dt) <= 0) {
        steamT = 0.25;
        for (const t of [...TOWERS, CHIMNEY]) env.steam(t.x + (Math.random() - 0.5) * t.r, plantY() + t.h + 1, t.z + (Math.random() - 0.5) * t.r);
      }
      const foot = env.foot();
      const atCabinet = !!foot && !sabotaged && Math.hypot(foot.x - CABINET.x, foot.z - CABINET.z) < REACH;
      if (!atCabinet) working = 0;
      else if (working > 0) {
        working += dt;
        env.hint(`Schaltanlage wird manipuliert … ${Math.min(100, Math.round((working / SABOTAGE_TIME) * 100))} %  (nicht wegbewegen)`);
        if (Math.random() < 0.15) env.hooks.spark(CABINET.x, plantY() + 1.3, CABINET.z + 0.5);
        if (working >= SABOTAGE_TIME) {
          working = 0; outFor = 0;
          env.blackout.sabotage();
          for (let i = 0; i < 4; i++) env.hooks.spark(CABINET.x, plantY() + 1 + i * 0.4, CABINET.z + 0.5);
          env.banner('STROMAUSFALL IN DER STADT');
          env.offense(CABINET.x, CABINET.z);
          crew.report(CABINET.x, CABINET.z + 2, repair);
        }
      } else {
        env.hint('E: Schaltanlage manipulieren');
        if (env.pressed()) working = 1e-3;
      }
      if (env.blackout.sabotaged) { outFor += dt; if (outFor > REPAIR_LIMIT) repair(); } // Sicherheitsnetz, falls der Wagen nie ankommt
      else if (crew.jobs.length || crew.active) crew.clear(); // Strom anderweitig zurück (neues Spiel): Trupp abräumen
      crew.update(dt, p.x, p.z, world);
    },
  };
}
export type PowerWorks = ReturnType<typeof createPowerWorks>;
