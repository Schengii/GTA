import type * as THREE from 'three';
import type { FarSky } from '../render/farObject';
import { FreightTrain } from '../trains/freightTrain';
import type { Vehicle } from '../vehicles/vehicle';
import type { Collider } from '../world/city';
import { FreightScene } from '../world/freightScene';
import { HarborLife } from '../world/harborLife';
import { HarborScene } from '../world/harborScene';
import { siteCrews } from '../world/siteCrews';
import { SiteStaff } from './siteStaff';
import { TrainHeist, type TrainHeistEnv } from './trainHeist';

/** Hafen, Güterbahn und die Leute an den Orten im Umland, gebündelt und nachgeladen; `main.ts` ruft nur `update`, `draw` und `foes`. */
export interface OutskirtsEnv {
  scene: THREE.Scene; colliders: Collider[]; vehicles: Vehicle[];
  player: () => { x: number; y: number; z: number };
  /** Spieler zu Fuß draußen, sonst null (wird vom Zug verschoben). */
  foot: () => { x: number; z: number } | null;
  driving: () => Vehicle | null;
  horn: (gain: number) => void;
  /** Vom Güterzug erfasst (`deadly`: er fuhr). */
  struck: (deadly: boolean) => void;
  ranOver: (x: number, y: number, z: number, v: Vehicle) => void;
  killed: (x: number, z: number) => void;
  /** Überfall auf den Wertwaggon (`trainHeist.ts`). */
  heist: Omit<TrainHeistEnv, 'train' | 'player' | 'rnd'>;
}

export function createOutskirts(env: OutskirtsEnv) {
  const harbor = new HarborScene(env.scene), life = new HarborLife(harbor, env.scene, { colliders: env.colliders, vehicles: env.vehicles, player: env.player, horn: env.horn });
  const track = new FreightScene(env.scene, env.colliders), train = new FreightTrain({ scene: env.scene, vehicles: env.vehicles, horn: env.horn });
  const staff = new SiteStaff({ scene: env.scene, vehicles: env.vehicles, isPlayerCar: (v) => v === env.driving(), ranOver: env.ranOver, killed: env.killed }, siteCrews());
  const heist = new TrainHeist({ ...env.heist, clock: env.heist.clock, train, player: env.player, rnd: Math.random });
  let shown = true;
  return {
    harbor, life, track, train, staff, heist,
    /** Spieltakt; `inside` = Spieler in einem Innenraum. */
    update(dt: number, night: number, inside: boolean) {
      const p = env.player();
      shown = !inside;
      life.update(dt, night);
      train.update(dt, p.x, p.z, env.foot(), env.driving(), shown, env.struck);
      track.update(dt, p.x, p.z, shown);
      if (shown) staff.update(dt, p.x, p.z);
    },
    /** Nach der Steuerung zu Fuß (Hinweis „E halten“). */
    act(dt: number) { heist.update(dt); },
    /** Schuss (`shot`) oder Explosion bei (x, z). */
    noise(x: number, z: number, shot: boolean) { staff.alarm(x, z); if (!shot) heist.blast(x, z); },
    /** Vor dem Zeichnen, mit der endgültigen Kameralage. */
    draw(cam: THREE.Vector3, sky: FarSky) { harbor.update(cam, sky, shown); },
    foes: () => (shown ? staff.foes() : []),
  };
}
export type Outskirts = ReturnType<typeof createOutskirts>;
