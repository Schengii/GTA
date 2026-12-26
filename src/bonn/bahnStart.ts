/** Lädt Modelle und Netz der Bonner Bahnen (nachgeladen von `gate.ts`). */
import type * as THREE from 'three';
import { fetchBin } from '../binFile';
import { retryLoad } from '../faultGuard';
import { loadModels } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { BonnBahn } from './bahnen';
import { bahnMuster } from './bahnModell';
import { readBahn } from './bahnNetz';
import bahnUrl from './bahn.bin?url';
import schrankenUrl from './schranken.bin?url';
import zuegeUrl from './zuege.bin?url';

export async function ladeBahn(scene: THREE.Scene, _city: ChunkManager, warm: (o: THREE.Object3D) => void, url: string): Promise<BonnBahn> {
  const [b] = await Promise.all([retryLoad(() => fetchBin(url)), ...[bahnUrl, zuegeUrl, schrankenUrl].map((u) => loadModels(u))]); warm(bahnMuster());
  return new BonnBahn(scene, readBahn(new Uint8Array(b)));
}
