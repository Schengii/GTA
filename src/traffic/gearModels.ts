import * as THREE from 'three';
import { carModel, loadModels } from '../vehicles/carData';
import { modelKit } from '../world/modelKit';
import url from './gear.bin?url';
import itemsUrl from '../gameplay/items.bin?url';

/** Einsatzmittel (`scripts/blender/einsatz.py`) und Gegenstände der Aufträge (`gegenstaende.py`) aus Blender, einmal geladen; bis dahin (und nach einem Fehler) stehen die einfachen Teile. */
let loading: Promise<void> | null = null;
export const loadGear = () => loading ??= Promise.all([loadModels(url), loadModels(itemsUrl)]).then(() => {}).catch(() => { loading = null; });

export const gearMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const cache = new Map<string, THREE.BufferGeometry>();
/** Geteilte Geometrie eines Modells (nicht freigeben) oder null, solange es nicht geladen ist. `tint` färbt `stoff`. */
export function gearGeometry(name: string, tint = 0xffffff): THREE.BufferGeometry | null {
  const key = `${name}|${tint}`, hit = cache.get(key);
  if (hit) return hit;
  if (!carModel(name)) return null;
  const g = modelKit().put(name, 0, 0, 0, 0, tint).all()!;
  cache.set(key, g);
  return g;
}
/** Mesh aus dem Modell, sonst das einfache Teil. */
export const gearMesh = (name: string, simple: () => THREE.Mesh, tint?: number) => { const g = gearGeometry(name, tint); return g ? new THREE.Mesh(g, gearMat) : simple(); };
