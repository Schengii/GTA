/** Lädt Blitzer und Verkehrskontrollen in Bonn (nachgeladen von `gate.ts`, nach den Baustellen, deren Handgriffe sie mitbenutzen). */
import * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { type BlitzerEnv, type BlitzerLage, Blitzer, blitzerMuster } from './blitzer';
import kontrolleUrl from './kontrolle.bin?url';
import { type KontrollEnv, type KontrollLage, Kontrollen } from './kontrolle';
import type { BonnTraffic } from './traffic';
import { werkMuster } from './werkzeug';

export async function ladeKontrolle(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void, traffic: BonnTraffic) {
  await loadModels(kontrolleUrl); const m = new THREE.Group(); m.add(werkMuster(), blitzerMuster()); warm(m);
  return {
    blitzer: null as Blitzer | null, stellen: null as Kontrollen | null,
    /** Verbindung zum Spiel (Geld, Fahndung, Töne), einmal von `main.ts`. */
    verbinde(e: BlitzerEnv & KontrollEnv) { this.blitzer = new Blitzer(scene, city, traffic.roads, e); this.stellen = new Kontrollen(scene, city, traffic.roads, e); },
    update(dt: number, u: Omit<BlitzerLage & KontrollLage, 'fahrer'>) { this.blitzer?.update(dt, u); this.stellen?.update(dt, { ...u, fahrer: traffic.drivers }); },
    schreck(x: number, z: number, r?: number) { this.stellen?.schreck(x, z, r); }, neu() { this.blitzer?.neu(traffic.vehicles); this.stellen?.neu(traffic.vehicles); },
  };
}
export type BonnKontrolle = Awaited<ReturnType<typeof ladeKontrolle>>;
