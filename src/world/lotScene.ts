import * as THREE from 'three';
import { Mesher } from '../render/mesher';
import type { LotSource } from './chunkManager';
import type { YardSpot } from './courtyards';
import type { SiteSpot } from './city';
import { CELL, CHUNK_SIZE } from './dims';
import { railMaterial } from './railScene';
import { buildRoofs } from './roofDetail';
import { STEG_NEAR, buildSite } from './siteDetail';
import { buildYard, hasModel } from './yardDetail';
import { NearSwap, type NearItem } from './nearSwap';
import { loadModels } from '../vehicles/carData';
import { loadDeck } from './deckModels';
import url from './yard.bin?url';
import sites from './sites.bin?url';

/** Feine Fassung von Höfen und Dächern (`scripts/blender/hof.py`) sowie Sondergrundstücken (`baustelle.py`), geladen vor der ersten `LotScene`. */
export const loadYard = () => Promise.all([loadModels(url), loadModels(sites), loadDeck()]);

/**
 * Ausstattung von Flachdächern (`roofDetail.ts`) und Sondergrundstücken (`siteDetail.ts`), nachgeladen: je Chunk ein Netz für die
 * Dächer (nur in der Nähe, aus der Höhe weiter) dazu je Viertelchunk eins für Baustellen, Schrottplätze, Parkplätze und kleine Plätze und je Block eins für den Innenhof. Grundlage
 * sind die Chunk-Daten; Hindernisse stehen in `city.ts`, `civic.ts` und `footbridge.ts`.
 */
/** Sichtweite der Dachausstattung (Abstand zur Chunkfläche) auf Straßenhöhe. */
export const ROOF_REACH = 45;
/** Zuwachs der Sichtweite je Meter Kamerahöhe über 10 m, Obergrenze, Schattenwurf der Grundstücke. */
const ROOF_REACH_UP = 5, ROOF_REACH_MAX = 420, SITE_SHADOW = 110;
/** Sichtweite und Schattenwurf der Innenhöfe (Abstand der Kamera zur Blockfläche). */
const YARD_REACH = 50, YARD_SHADOW = 1;
/** Ab diesem Abstand treten in Höfen und auf Dächern die Modelle an die Stelle der einfachen Teile. */
const YARD_NEAR = 15, ROOF_NEAR = 22, SITE_NEAR = 20;
const nearMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Kamerahöhe, ab der auch hohe Dächer gezeichnet werden. */
const HIGH_CAM = 11;

/** Teilnetz: Einträge eines Felds der Kantenlänge `size` (x, z = Feldmitte). Kleine Felder, damit außerhalb des Blickfelds nichts gezeichnet wird. */
interface Tile<T> { x: number; z: number; spots: T[]; mesh: THREE.Mesh | null; swap?: NearSwap }
function tiles<T extends { x: number; z: number }>(spots: readonly T[] = [], size: number): Tile<T>[] {
  const out = new Map<string, Tile<T>>();
  for (const s of spots) {
    const i = Math.floor(s.x / size), j = Math.floor(s.z / size), k = `${i},${j}`;
    let t = out.get(k);
    if (!t) out.set(k, (t = { x: (i + 0.5) * size, z: (j + 0.5) * size, spots: [], mesh: null }));
    t.spots.push(s);
  }
  return [...out.values()];
}
/** Abstand eines Punkts zur Feldfläche. */
const tileDist = (t: { x: number; z: number }, size: number, x: number, z: number) => Math.hypot(Math.max(Math.abs(x - t.x) - size / 2, 0), Math.max(Math.abs(z - t.z) - size / 2, 0));
/** Feld der Sondergrundstücke: Viertelchunk (Kräne sieht man weit, kleinere Felder kosten mehr Draw-Calls). */
const SITE_TILE = CHUNK_SIZE / 2;
interface Entry { src: LotSource; roofs: THREE.Mesh | null; high: THREE.Mesh | null; swaps: NearSwap[]; sites: Tile<SiteSpot>[]; yards: Tile<YardSpot>[] }

export class LotScene {
  readonly group = new THREE.Group();
  private entries = new Map<string, Entry>();

  constructor(scene: THREE.Scene) { this.group.name = 'lotScene'; scene.add(this.group); }

  private mesh(name: string, m: Mesher) {
    const o = new THREE.Mesh(m.build(), railMaterial());
    o.name = name; o.receiveShadow = true; o.matrixAutoUpdate = false;
    this.group.add(o);
    return o;
  }
  private drop(o: THREE.Mesh | null) { if (o) { this.group.remove(o); o.geometry.dispose(); } }
  private roofs(name: string, src: LotSource, high: boolean, swaps: NearSwap[]) {
    const m = new Mesher(), items: NearItem[] = [];
    buildRoofs(m, src, high, items);
    const o = this.mesh(name, m);
    swaps.push(new NearSwap(o, items, ROOF_NEAR, nearMat, glowMat));
    return o;
  }
  /** Hof eines Blocks: Jeder Gegenstand tauscht für sich, sonst stünde beim Näherkommen gleich der ganze Hof fein da (bis 39.000 Dreiecke). */
  private yard(q: Tile<YardSpot>) {
    const m = new Mesher(), items: NearItem[] = [];
    for (const s of q.spots) {
      const from = m.tris * 3, near = buildYard(m, s);
      if (hasModel(s)) items.push({ x: s.x, z: s.z, r: 1.2, from, to: m.tris * 3, near });
    }
    q.mesh = this.mesh('hof', m);
    if (items.length) q.swap = new NearSwap(q.mesh, items, YARD_NEAR, nearMat);
  }

  /** Je Bild höchstens ein Netz bauen, entladene Chunks abräumen. (x, y, z) = Kamera. */
  update(lots: ReadonlyMap<string, LotSource>, x: number, y: number, z: number) {
    for (const [k, e] of this.entries) if (lots.get(k) !== e.src) { this.drop(e.roofs); this.drop(e.high); for (const w of e.swaps) w.dispose(); for (const q of e.sites) { this.drop(q.mesh); q.swap?.dispose(); } for (const q of e.yards) { this.drop(q.mesh); q.swap?.dispose(); } this.entries.delete(k); }
    const reach = Math.min(ROOF_REACH_MAX, ROOF_REACH + Math.max(0, y - 10) * ROOF_REACH_UP);
    let built = false;
    for (const [k, src] of lots) {
      if (src.wild) continue;
      let e = this.entries.get(k);
      if (!e) this.entries.set(k, (e = { src, roofs: null, high: null, swaps: [], sites: tiles(src.sites, SITE_TILE), yards: tiles(src.yards, CELL) }));
      const d = Math.hypot(Math.max(src.ox - x, 0, x - src.ox - CHUNK_SIZE), Math.max(src.oz - z, 0, z - src.oz - CHUNK_SIZE));
      for (const q of e.sites) {
        if (!q.mesh && !built) {
          built = true;
          const m = new Mesher(), items: NearItem[] = [];
          for (const s of q.spots) buildSite(m, s, items);
          q.mesh = this.mesh('grundstuecke', m);
          if (items.length) q.swap = new NearSwap(q.mesh, items, SITE_NEAR, nearMat, glowMat);
        }
        if (q.mesh) { const far = tileDist(q, SITE_TILE, x, z); q.mesh.castShadow = far < SITE_SHADOW; if (far < STEG_NEAR + 20) q.swap?.update(x, z); }
      }
      if (!e.roofs && d < reach && !built) { built = true; e.roofs = this.roofs('daecher', src, false, e.swaps); }
      if (!e.high && d < reach && y > HIGH_CAM && !built) { built = true; e.high = this.roofs('hochdaecher', src, true, e.swaps); }
      for (const q of e.yards) { // Innenhöfe: ein Netz je Block, nur in der Nähe
        const dy = Math.hypot(tileDist(q, CELL, x, z), Math.max(0, y - 12));
        if (!q.mesh && dy < YARD_REACH && !built) { built = true; this.yard(q); }
        if (q.mesh && dy > YARD_REACH + 40) { this.drop(q.mesh); q.mesh = null; q.swap?.dispose(); q.swap = undefined; }
        if (q.mesh) { q.mesh.visible = dy < YARD_REACH; q.mesh.castShadow = dy < YARD_SHADOW; if (q.mesh.visible) q.swap?.update(x, z); }
      }
      if (d < reach) for (const w of e.swaps) w.update(x, z, y);
      if (e.roofs) e.roofs.visible = d < reach;
      if (e.high) e.high.visible = d < reach && y > HIGH_CAM;
    }
  }
}
