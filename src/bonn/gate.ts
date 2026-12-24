/** Tür zur Hauptstadt Bonn (Startcode, deshalb klein): lädt Gelände, Szene und Kacheln erst, wenn der Spieler in die Nähe kommt oder dorthin reist. */
import type * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import { fetchBin } from '../binFile';
import { retryLoad } from '../faultGuard';
import { forgetHeights } from '../world/terrain';
import { bonnDist, bonnReady, bonnTown, setBonnBase } from './region';
import type { BonnScene } from './bonnScene';

/** Ab hier (m) lädt alles nach; das Gelände ringsum (900 m) richtet sich schon nach Bonn. */
const NEAR = 3200;
export const bonnUrl = (name: string) => `${import.meta.env.BASE_URL}bonn/${name}.bin`;

/** `warm`: übersetzt die Shader der neuen Materialien im Hintergrund, bevor die erste Kachel steht. */
export function createBonnGate(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void) {
  let town: BonnScene | null = null, loading: Promise<void> | null = null, mapping: Promise<void> | null = null;
  /** Karte, Straßennamen und Navi. */
  const loadMap = () => (mapping ??= Promise.all([retryLoad(() => import('./town')), retryLoad(() => fetchBin(bonnUrl('karte')))]).then(([m, b]) => { const t = new m.BonnTown(new Uint8Array(b)); t.houses = (cx, cz) => town?.solids(cx, cz) ?? null; bonnTown.drive = m.bonnDrive; bonnTown.spawn = m.bonnSpawn; bonnTown.spot = m.bonnSpot; bonnTown.map = t; }).catch((e) => { mapping = null; if (import.meta.env.DEV) console.warn('Bonn-Karte:', e); }));
  const load = () => (void loadMap(), loading ??= Promise.all([retryLoad(() => import('./bonnScene')), bonnReady() ? null : retryLoad(() => fetchBin(bonnUrl('basis')))]).then(([m, base]) => {
    if (base) { setBonnBase(new Uint8Array(base)); forgetHeights(); }
    warm(m.sampleMeshes()); town = new m.BonnScene(scene, (cx, cz) => new URL(bonnUrl(`${cx}_${cz}`), document.baseURI).href); city.bonn = town;
  }).catch((e) => { loading = null; if (import.meta.env.DEV) console.warn('Bonn:', e); }));
  return {
    load, loadMap, get town() { return town; },
    update(x: number, z: number, builds = 1) { if (x > -2500) { if (town?.count) town.update(x, z); return; } if (!town) { if (bonnDist(x, z) < NEAR) void load(); return; } town.update(x, z, builds); town.near(x, z); },
    /** Wartet, bis die Umgebung einer Stelle steht (Schnellreise), höchstens `ms`. */
    async arrive(x: number, z: number, ms = 15000) { await load(); const end = performance.now() + ms; while (town && !town.ready(x, z) && performance.now() < end) { town.update(x, z, 2); await new Promise((ok) => setTimeout(ok, 30)); } },
  };
}
export type BonnGate = ReturnType<typeof createBonnGate>;
