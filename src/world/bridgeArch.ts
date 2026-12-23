import * as THREE from 'three';
import { BRIDGE_DECK, BRIDGE_HALF, ROAD_OFFSET, WILD_ROAD_SPACING, bridgeNear } from './terrain';
import type { Special } from './specials';
import { merge, rod, vbox, type Geo } from '../render/vcGeo';

/**
 * Stahl-Bogenbrücken über den Fluss im Norden: Zu jeder Flussbrücke (Deck, Geländer und Pfeiler kommen aus wild.ts) zwei rote
 * Bögen neben dem Deck, Hänger zur Fahrbahn, Windverbände über der Fahrbahn, Randträger und Widerlager. Die Bögen sind schräg
 * und gekrümmt, passen also nicht in die achsparallelen Straßenmöbel; `BridgeArches` baut sie als eigene Meshes nur in der
 * Nähe des Spielers. Rein bis auf die Szene, die Geometrie (`archGeometry`) ist in Node testbar.
 */
export const ARCH = {
  /** halbe Spannweite (Kämpfer an den Deckenden), Stich über dem Deck, Abstand der Bogenebenen von der Brückenachse. */
  half: BRIDGE_HALF - 2, rise: 13, side: 5.9,
  /** lichte Höhe über der Fahrbahn, ab der Windverbände quer über die Straße laufen dürfen. */
  clear: 6.2,
} as const;
const STEEL = 0xb53a2c, DARK = 0x3b3f45, CONCRETE = 0x8c8f93;

/** Höhe des Bogens über dem Deck im Abstand t von der Brückenmitte (Parabel, 0 an den Kämpfern). */
export const archHeight = (t: number) => Math.max(0, ARCH.rise * (1 - (t / ARCH.half) ** 2));

/** Bögen, Hänger, Windverbände, Randträger und Widerlager einer Brücke mit Mitte (xc, zr) und Deckhöhe D. */
export function archGeometry(xc: number, zr: number, D = BRIDGE_DECK): Geo {
  const parts: Geo[] = [], n = 28, y0 = D + 0.15;
  for (const sd of [-1, 1]) {
    const z = zr + sd * ARCH.side;
    for (let k = 0; k < n; k++) { // Bogen in n Stücken
      const a = -ARCH.half + (2 * ARCH.half * k) / n, b = -ARCH.half + (2 * ARCH.half * (k + 1)) / n;
      parts.push(rod(xc + a, y0 + archHeight(a), z, xc + b, y0 + archHeight(b), z, 0.42, STEEL, 6));
    }
    for (let t = -ARCH.half + 4; t <= ARCH.half - 4 + 1e-6; t += 4) parts.push(rod(xc + t, y0 + archHeight(t) - 0.3, z, xc + t, D + 0.05, z, 0.06, DARK, 4)); // Hänger
    parts.push(vbox(BRIDGE_HALF * 2, 1.0, 0.45, xc, D - 0.45, z - sd * 0.1, STEEL)); // Randträger
    for (const ex of [-1, 1]) parts.push(vbox(2.4, 1.8, 1.6, xc + ex * (ARCH.half + 0.6), D - 0.9, z, CONCRETE)); // Widerlager am Kämpfer
  }
  // Windverbände: Querriegel zwischen den Bögen, wo die lichte Höhe reicht, und Kreuzstreben zwischen benachbarten Riegeln
  const ties: number[] = [];
  for (let t = -ARCH.half; t <= ARCH.half + 1e-6; t += 6) if (archHeight(t) >= ARCH.clear) ties.push(t);
  for (const t of ties) parts.push(rod(xc + t, y0 + archHeight(t), zr - ARCH.side, xc + t, y0 + archHeight(t), zr + ARCH.side, 0.22, STEEL, 6));
  for (let k = 0; k + 1 < ties.length; k++) {
    const a = ties[k], b = ties[k + 1], ya = y0 + archHeight(a), yb = y0 + archHeight(b);
    parts.push(rod(xc + a, ya, zr - ARCH.side, xc + b, yb, zr + ARCH.side, 0.12, STEEL, 4), rod(xc + a, ya, zr + ARCH.side, xc + b, yb, zr - ARCH.side, 0.12, STEEL, 4));
  }
  return merge(parts);
}

/** Lage aller Flussbrücken zwischen z0 und z1 (je Landstraße höchstens eine). */
export function bridgesBetween(z0: number, z1: number): { xc: number; zr: number }[] {
  const out: { xc: number; zr: number }[] = [];
  for (let m = Math.ceil((z0 - ROAD_OFFSET) / WILD_ROAD_SPACING); ROAD_OFFSET + m * WILD_ROAD_SPACING <= z1; m++) {
    const b = bridgeNear(ROAD_OFFSET + m * WILD_ROAD_SPACING, 0.1);
    if (b) out.push({ xc: b.xc, zr: b.zr });
  }
  return out;
}

/** Hält die Bogen-Meshes der Brücken im Umkreis `reach` um den Spieler in der Szene. */
export class BridgeArches {
  private live = new Map<number, THREE.Mesh>();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  constructor(private scene: THREE.Scene, private reach = 900) {}

  update(px: number, pz: number) {
    const want = new Set<number>();
    for (const b of bridgesBetween(pz - this.reach, pz + this.reach)) {
      if (Math.abs(b.xc - px) > this.reach) continue;
      want.add(b.zr);
      if (this.live.has(b.zr)) continue;
      const mesh = new THREE.Mesh(archGeometry(b.xc, b.zr), this.mat);
      mesh.castShadow = true; mesh.name = 'bridge-arch';
      this.scene.add(mesh);
      this.live.set(b.zr, mesh); this.near = null;
    }
    for (const [zr, mesh] of this.live) if (!want.has(zr)) { this.scene.remove(mesh); mesh.geometry.dispose(); this.live.delete(zr); }
  }
  private near: readonly Special[] | null = null;
  /** Wo das Modell `Bogenbruecke` steht (`ChunkManager.nearSpecials`), entfallen die einfachen Bögen. */
  showNear(near: readonly Special[]) {
    if (near === this.near) return;
    this.near = near;
    for (const [zr, mesh] of this.live) mesh.visible = !near.some((s) => s.model === 'Bogenbruecke' && s.z === zr);
  }
  /** Anzahl geladener Brücken (für Tests). */
  get count() { return this.live.size; }
}
