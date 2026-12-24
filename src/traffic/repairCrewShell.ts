/** Hülle um den nachgeladenen Bautrupp: Meldungen davor warten in einer Warteschlange (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import type { FallenMast, RepairCrew, RepairJob } from './repairCrew';
import type { ChunkManager } from '../world/chunkManager';
import type { Vehicle } from '../vehicles/vehicle';

export interface RepairCrewShellEnv {
  scene: THREE.Scene;
  vehicles: Vehicle[];
  hooks: ConstructorParameters<typeof RepairCrew>[2];
}

export function createRepairCrewShell(env: RepairCrewShellEnv) {
  let svc: RepairCrew | null = null, loading: Promise<void> | null = null;
  const queue: RepairJob[] = [];
  function load() {
    return loading ??= import('./repairCrew').then((m) => {
      const crew = new m.RepairCrew(env.scene, env.vehicles, env.hooks);
      svc = crew;
      for (const j of queue.splice(0)) crew.report(j.x, j.z, j.restore, j.mast);
    }).catch((e: unknown) => { loading = null; throw e; });
  }
  const crew = {
    report: (x: number, z: number, restore: () => void, mast?: FallenMast) => { if (svc) svc.report(x, z, restore, mast); else { queue.push({ x, z, restore, age: 0, mast }); void load().catch(() => {}); } },
    get jobs(): readonly RepairJob[] { return svc?.jobs ?? queue; },
    get active(): RepairCrew['active'] { return svc?.active ?? null; },
    update: (dt: number, px: number, pz: number, world: ChunkManager | null) => { svc?.update(dt, px, pz, world); },
  };
  return { crew, load };
}
