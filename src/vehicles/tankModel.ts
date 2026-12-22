import * as THREE from 'three';
import { type Geo, merge, paint } from '../render/vcGeo';
import { carModel } from './carData';

/**
 * Kampfpanzer aus Blender (`scripts/blender/autos.py`, `Panzer-wanne`/`Panzer-turm`): umlaufende Ketten, Seitenschürzen,
 * Keilturm, Rohr mit Rauchabsauger. Die Vertexfarben sind Faktoren auf die Lackfarbe (Weiß = Lack), damit Schaden und
 * Lack über das Material wirken. Nase nach +z, Ursprung am Boden. Die Geometrien werden je Maß zwischengespeichert
 * (geteilt, nie einzeln freigeben).
 */
export interface TankGeo { hull: Geo; turret: Geo; /** Turmdrehpunkt über dem Boden und Versatz nach hinten */ turretY: number; turretZ: number; /** Rohrhöhe und Mündung im Turm */ barrelY: number; barrelEnd: number }

const build = (name: string) => merge(carModel(name)!.parts.map((p) => paint(p.g.clone(), p.mat as unknown as number)));
const cache = new Map<string, TankGeo>();

export function tankGeometries(L: number, W: number): TankGeo {
  const key = `${L}|${W}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const hull = build('Panzer-wanne').scale(W / 3.2, 1, L / 6.6); // modelliert für 6,6 × 3,2 m
  const g: TankGeo = { hull, turret: build('Panzer-turm'), turretY: 1.08, turretZ: -0.35, barrelY: 0.4, barrelEnd: 6.25 };
  g.hull.computeBoundingSphere(); g.turret.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

/** Material-Hinweis: das Lackmaterial muss Vertexfarben nutzen (Faktor auf die Lackfarbe). */
export function useVertexPaint(m: THREE.MeshPhongMaterial) {
  m.vertexColors = true;
  m.needsUpdate = true;
}
