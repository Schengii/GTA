/**
 * Ferne Stadt und fernes Gelände für den Blick aus der Luft (nachgeladen beim ersten Aufstieg): Häuser, Blöcke und Asphalt aller
 * Stadt-Chunks, die der `ChunkManager` gerade nicht geladen hat, in wenigen zusammengelegten Netzen mit denselben Materialien;
 * im Umland ein grobes Geländenetz je Chunk. Die Stadt-Chunks rechnet ein Web Worker (`farCity.worker.ts`). Keine Schatten, keine Kleinteile, keine Hindernisse.
 */
import * as THREE from 'three';
import { CHUNK_SIZE, generateChunk } from './city';
import { asphaltMat, blockMeshes, buildTerrainMesh, buildingMesh } from './chunkManager';
import { farData, type FarData } from './farData';
import { isCityChunk } from './terrain';

/** Zellen je Seite des groben Geländenetzes (nah: `TERRAIN_N` = 32). */
const COARSE_N = 8;
/** So viele Umland-Kacheln bleiben höchstens im Speicher. */
const MAX_WILD = 220;
interface Tile { cx: number; cz: number; terrain: THREE.Mesh | null; parts: THREE.InstancedMesh[] }

/** Rechnet einen Stadt-Chunk und liefert ihn später über den Rückruf. */
export type ChunkSource = (cx: number, cz: number, done: (d: FarData) => void) => void;
/** Web Worker; fällt er aus (alter Browser, gesperrt), rechnet das Hauptprogramm, ein Chunk je halbe Sekunde. */
export function workerSource(): ChunkSource {
  const waiting = new Map<string, (d: FarData) => void>();
  const local: ChunkSource = (cx, cz, done) => { setTimeout(() => done(farData(generateChunk(cx, cz))), 500); };
  let worker: Worker | null = null;
  const fail = () => { worker?.terminate(); worker = null; for (const [k, done] of waiting) { const [cx, cz] = k.split(',').map(Number); local(cx, cz, done); } waiting.clear(); };
  try {
    worker = new Worker(new URL('./farCity.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<FarData>) => { const k = e.data.cx + ',' + e.data.cz, done = waiting.get(k); waiting.delete(k); done?.(e.data); };
    worker.onerror = fail;
  } catch { worker = null; }
  return (cx, cz, done) => { if (!worker) return local(cx, cz, done); waiting.set(cx + ',' + cz, done); worker.postMessage([cx, cz]); };
}

/** Abstand eines Punkts zur Fläche eines Chunks (0 darin). */
export function tileDist(cx: number, cz: number, x: number, z: number): number {
  const dx = Math.max(cx * CHUNK_SIZE - x, 0, x - (cx + 1) * CHUNK_SIZE), dz = Math.max(cz * CHUNK_SIZE - z, 0, z - (cz + 1) * CHUNK_SIZE);
  return Math.hypot(dx, dz);
}

export class FarCity {
  readonly group = new THREE.Group();
  readonly tiles = new Map<string, Tile>();
  private merged: THREE.InstancedMesh[] = [];
  private asphalt: THREE.Mesh | null = null;
  private sig = '';
  /** Beim Worker bestellter Stadt-Chunk (immer nur einer, damit die Reihenfolge der Lage folgt). */
  private ordered = '';

  /** `loaded`: Chunk steht schon in voller Ausstattung. */
  constructor(scene: THREE.Scene, private loaded: (key: string) => boolean, private source: ChunkSource = workerSource()) { this.group.visible = false; scene.add(this.group); }

  /** Je Bild vor dem Zeichnen: `reach` = Sichtweite in m, 0 = am Boden (nichts zu zeichnen). Baut höchstens `builds` Umland-Kacheln und bestellt den nächsten Stadt-Chunk. */
  update(x: number, z: number, reach: number, builds = 1) {
    this.group.visible = reach > 0;
    if (reach <= 0) return;
    const ccx = Math.floor(x / CHUNK_SIZE), ccz = Math.floor(z / CHUNK_SIZE), n = Math.ceil(reach / CHUNK_SIZE);
    const todo: { cx: number; cz: number; d: number }[] = [], city: Tile[] = [];
    for (const t of this.tiles.values()) if (t.terrain) t.terrain.visible = false;
    let sig = '';
    for (let cx = ccx - n; cx <= ccx + n; cx++) for (let cz = ccz - n; cz <= ccz + n; cz++) {
      const d = tileDist(cx, cz, x, z), key = cx + ',' + cz;
      if (d > reach || this.loaded(key)) continue;
      const t = this.tiles.get(key);
      if (!t) todo.push({ cx, cz, d });
      else if (t.terrain) t.terrain.visible = true;
      else { city.push(t); sig += key + ';'; }
    }
    if (sig !== this.sig) { this.sig = sig; this.merge(city); }
    todo.sort((a, b) => a.d - b.d);
    const town = this.ordered ? undefined : todo.find((t) => isCityChunk(t.cx, t.cz));
    if (town) {
      this.ordered = town.cx + ',' + town.cz;
      this.source(town.cx, town.cz, (d) => { this.ordered = ''; this.tiles.set(d.cx + ',' + d.cz, { cx: d.cx, cz: d.cz, terrain: null, parts: [buildingMesh(d), ...blockMeshes(d)] }); });
    }
    for (const t of todo.filter((t) => !isCityChunk(t.cx, t.cz)).slice(0, builds)) this.buildWild(t.cx, t.cz);
    if (this.tiles.size > MAX_WILD) this.trim(ccx, ccz);
  }

  private buildWild(cx: number, cz: number) {
    const terrain = buildTerrainMesh(cx, cz, COARSE_N);
    terrain.visible = false; this.group.add(terrain);
    this.tiles.set(cx + ',' + cz, { cx, cz, terrain, parts: [] });
  }

  /** Häuser, Gehwegblöcke und Parks der sichtbaren Kacheln zu je einem Netz, der Asphalt zu einer Geometrie. */
  private merge(city: Tile[]) {
    for (let k = 0; k < 3; k++) {
      const total = city.reduce((s, t) => s + t.parts[k].count, 0);
      let m = this.merged[k];
      if (!total) { if (m) m.count = 0; continue; }
      if (!m || m.instanceMatrix.count < total) {
        const src = city[0].parts[k];
        if (m) { this.group.remove(m); m.dispose(); }
        m = this.merged[k] = new THREE.InstancedMesh(src.geometry, src.material, Math.ceil(total * 1.3));
        m.receiveShadow = true; m.frustumCulled = false;
        if (src.instanceColor) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
        this.group.add(m);
      }
      let at = 0;
      for (const t of city) {
        const p = t.parts[k];
        m.instanceMatrix.array.set(p.instanceMatrix.array.subarray(0, p.count * 16), at * 16);
        if (m.instanceColor && p.instanceColor) m.instanceColor.array.set(p.instanceColor.array.subarray(0, p.count * 3), at * 3);
        at += p.count;
      }
      m.count = total; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (this.asphalt) { this.group.remove(this.asphalt); this.asphalt.geometry.dispose(); this.asphalt = null; }
    if (!city.length) return;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const t of city) {
      const x0 = t.cx * CHUNK_SIZE, z0 = t.cz * CHUNK_SIZE, x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE, i = pos.length / 3;
      pos.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0); uv.push(0, 1, 0, 0, 1, 0, 1, 1);
      for (let k = 0; k < 4; k++) nor.push(0, 1, 0);
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.asphalt = new THREE.Mesh(g, asphaltMat); this.asphalt.receiveShadow = true;
    this.group.add(this.asphalt);
  }

  /** Entfernteste Umland-Kacheln verwerfen (die Stadt bleibt, sie ist teuer zu bauen und klein). */
  private trim(ccx: number, ccz: number) {
    const wild = [...this.tiles].filter(([, t]) => t.terrain).sort((a, b) => Math.hypot(b[1].cx - ccx, b[1].cz - ccz) - Math.hypot(a[1].cx - ccx, a[1].cz - ccz));
    for (const [key, t] of wild.slice(0, 40)) { this.group.remove(t.terrain!); t.terrain!.geometry.dispose(); this.tiles.delete(key); }
  }
}
