import * as THREE from 'three';
import { Mesher } from '../render/mesher';
import type { LotSource } from './chunkManager';
import { CHUNK_SIZE } from './dims';
import { railMaterial } from './railScene';
import { buildRoofs } from './roofDetail';
import { buildSite } from './siteDetail';

/**
 * Ausstattung von Flachdächern (`roofDetail.ts`) und Sondergrundstücken (`siteDetail.ts`), nachgeladen: je Chunk ein Netz für die
 * Dächer (nur in der Nähe, aus der Höhe weiter) und eins für Baustellen, Schrottplätze, Parkplätze und kleine Plätze. Grundlage
 * sind die Chunk-Daten; Hindernisse stehen in `city.ts`, `civic.ts` und `footbridge.ts`.
 */
/** Sichtweite der Dachausstattung (Abstand zur Chunkfläche) auf Straßenhöhe. */
export const ROOF_REACH = 45;
/** Zuwachs der Sichtweite je Meter Kamerahöhe über 10 m, Obergrenze, Schattenwurf der Grundstücke. */
const ROOF_REACH_UP = 5, ROOF_REACH_MAX = 420, SITE_SHADOW = 110;
/** Kamerahöhe, ab der auch hohe Dächer gezeichnet werden. */
const HIGH_CAM = 11;

interface Entry { src: LotSource; roofs: THREE.Mesh | null; high: THREE.Mesh | null; sites: THREE.Mesh | null }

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

  /** Je Bild höchstens ein Netz bauen, entladene Chunks abräumen. (x, y, z) = Kamera. */
  update(lots: ReadonlyMap<string, LotSource>, x: number, y: number, z: number) {
    for (const [k, e] of this.entries) if (lots.get(k) !== e.src) { this.drop(e.roofs); this.drop(e.high); this.drop(e.sites); this.entries.delete(k); }
    const reach = Math.min(ROOF_REACH_MAX, ROOF_REACH + Math.max(0, y - 10) * ROOF_REACH_UP);
    let built = false;
    for (const [k, src] of lots) {
      if (src.wild) continue;
      let e = this.entries.get(k);
      if (!e) this.entries.set(k, (e = { src, roofs: null, high: null, sites: null }));
      const d = Math.hypot(Math.max(src.ox - x, 0, x - src.ox - CHUNK_SIZE), Math.max(src.oz - z, 0, z - src.oz - CHUNK_SIZE));
      if (!e.sites && src.sites.length && !built) { built = true; const m = new Mesher(); for (const s of src.sites) buildSite(m, s); e.sites = this.mesh('grundstuecke', m); }
      if (!e.roofs && d < reach && !built) { built = true; const m = new Mesher(); buildRoofs(m, src, false); e.roofs = this.mesh('daecher', m); }
      if (!e.high && d < reach && y > HIGH_CAM && !built) { built = true; const m = new Mesher(); buildRoofs(m, src, true); e.high = this.mesh('hochdaecher', m); }
      if (e.roofs) e.roofs.visible = d < reach;
      if (e.high) e.high.visible = d < reach && y > HIGH_CAM;
      if (e.sites) e.sites.castShadow = d < SITE_SHADOW;
    }
  }
}
