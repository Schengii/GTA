/** Lädt Modelle und Netz der Bonner Bahnen (nachgeladen von `gate.ts`). */
import type * as THREE from 'three';
import { fetchBin } from '../binFile';
import { retryLoad } from '../faultGuard';
import { loadModels } from '../vehicles/carData';
import type { ChunkManager } from '../world/chunkManager';
import { BonnBahn } from './bahnen';
import { bahnMuster } from './bahnModell';
import { readBahn } from './bahnNetz';
import { BonnPax } from './bahnPax';
import { bonnTown } from './region';
import { Stationen, stationsMuster } from './station';
import { Uebergaenge, abseits } from './uebergang';
import bahnUrl from './bahn.bin?url';
import schrankenUrl from './schranken.bin?url';
import zuegeUrl from './zuege.bin?url';

export async function ladeBahn(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void, url: string): Promise<BonnBahn> {
  const [b] = await Promise.all([retryLoad(() => fetchBin(url)), ...[bahnUrl, zuegeUrl, schrankenUrl].map((u) => loadModels(u))]); warm(bahnMuster()); warm(stationsMuster());
  const daten = readBahn(new Uint8Array(b)), stationen = new Stationen(scene, daten.kurse), bahn = new BonnBahn(scene, daten, Math.random, stationen), map = bonnTown.map; if (map) bahn.linien = [...map.crossings.linien()];
  bahn.pax = new BonnPax(scene, bahn.plaetze); bahn.blockiert = (x, z, r, y) => !!city.pushOutCircle(x, z, r, y);
  bonnTown.unten = stationen; bahn.uebergaenge = bonnTown.bahn = new Uebergaenge(scene, city, daten.uebergaenge, bahn.betrieb, map?.crossings ?? null, map ? abseits([(x, z) => map.drive.snap(x, z, 9), (x, z) => map.foot.snap(x, z, 9)]) : undefined); return bahn;
}
