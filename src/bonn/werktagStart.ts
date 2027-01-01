/** Lädt Modelle und Abläufe der Baustellen und der Stadtreinigung in Bonn (nachgeladen von `gate.ts`, nach dem Alltag). */
import type * as THREE from 'three';
import { Baulaerm } from '../audio/baulaerm';
import { loadModels } from '../vehicles/carData';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { GEBIET } from './gebiet';
import { bonnTown } from './region';
import { Raeumdienst, raeumMuster } from './raeumdienst';
import { Stadtreinigung } from './stadtreinigung';
import type { BonnTraffic } from './traffic';
import { Werktag } from './werktag';
import werktagUrl from './werktag.bin?url';
import { werkMuster } from './werkzeug';
import { Winterdienst } from './winterdienst';

export async function ladeWerktag(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void, traffic: BonnTraffic, vehicles: Vehicle[]) {
  await loadModels(werktagUrl); warm(werkMuster()); warm(raeumMuster()); const bau = new Werktag(scene, city, traffic.roads, bonnTown.map!.data.rails, GEBIET.cx0 * 248, GEBIET.cz0 * 248), rein = new Stadtreinigung(scene, city, traffic.roads), klang = new Baulaerm(), raeum = new Raeumdienst(scene, vehicles), winter = new Winterdienst(scene, city, traffic);
  return {
    bau, rein, raeum, winter,
    update(dt: number, u: { px: number; pz: number; stunde: number; fahrzeuge: import('../vehicles/vehicle').Vehicle[]; eigener: import('../vehicles/vehicle').Vehicle | null; audio: { ctx: AudioContext; out: AudioNode } | null; dumpf: boolean; regen: number }) {
      bau.update(dt, u); rein.update(dt, { ...u, fahrer: traffic.drivers }); raeum.update(dt, u.px, u.pz, city); winter.update(dt, { ...u, fall: u.regen }); klang.update(dt, u.audio, u.px, u.pz, bau.laerm(), u.dumpf);
    },
    schreck(x: number, z: number, r?: number) { bau.schreck(x, z, r); winter.schreck(x, z, r); }, neu() { bau.neu(); rein.neu(); raeum.neu(); winter.neu(); },
  };
}
export type BonnWerktag = Awaited<ReturnType<typeof ladeWerktag>>;
