/** Lädt Modelle und Schulen für den Alltag in Bonn (nachgeladen von `gate.ts`, nach den Bahnen). */
import type * as THREE from 'three';
import { fetchBin } from '../binFile';
import { retryLoad } from '../faultGuard';
import { loadModels } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { CHUNK_SIZE } from '../world/dims';
import { Alltag, type Schule, alltagMuster } from './alltag';
import { AUE_TISCHE } from './aue';
import { FREIZEIT, readOrte, type OrteKachel } from './freizeit';
import { BonnOrtsklang } from './klang';
import alltagUrl from './alltag.bin?url';
import weihnachtUrl from './weihnacht.bin?url';

/** Schilder vor Schulen und Kitas aus `orte.bin`. */
export function schulen(orte: ReadonlyMap<string, OrteKachel>): Schule[] {
  return [...orte].flatMap(([key, k]) => { const [cx, cz] = key.split('_').map(Number); return k.orte.flatMap((o) => { const n = FREIZEIT[o.n].name; return n.startsWith('Schulschild-') ? [{ x: cx * CHUNK_SIZE + o.x / 100, z: cz * CHUNK_SIZE + o.z / 100, ry: (o.ry / 128) * Math.PI, kita: n.endsWith('Kita') }] : []; }); });
}
export async function ladeAlltag(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void, orteUrl: string): Promise<Alltag> {
  const [b] = await Promise.all([retryLoad(() => fetchBin(orteUrl)), loadModels(alltagUrl)]); warm(alltagMuster());
  const s = schulen(readOrte(new Uint8Array(b))), a = new Alltag(scene, city, s, AUE_TISCHE); a.klang = new BonnOrtsklang(s); a.holeWinter = () => retryLoad(() => Promise.all([import('./weihnachtsplan'), loadModels(weihnachtUrl)])).then(([m]) => m.WEIHNACHT); city.bonnStaende = (x, z, r) => a.staende(x, z, r); return a;
}
