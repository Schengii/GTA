import * as THREE from 'three';
import { carModel, loadModels } from '../vehicles/carData';
import { farGeometry } from '../vehicles/farGeo';
import type { Geo } from '../render/vcGeo';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelKit } from './modelKit';
import { NearSwap, type NearItem } from './nearSwap';
import url from './apron.bin?url';

let loading: Promise<void> | null = null;
/** Modelle für Vorfeld und Basis (`scripts/blender/vorfeld.py`), geladen vor dem ersten `SiteDecor`. */
export const loadApron = () => loading ??= loadModels(url).catch((e: unknown) => { loading = null; throw e; });

/** Ab diesem Abstand (m, vom Rand der Gruppe) ersetzt das feine Modell die einfachen Teile. */
const NEAR = 45;

/** Ausstattung eines Geländes: sammelt einfache Teile, `add` meldet Gruppen mit feiner Fassung an (`nearSwap.ts`). */
export class Gear {
  private parts: Geo[] = [];
  private items: NearItem[] = [];
  private swap: NearSwap | null = null;

  /** Teile ohne feine Fassung. */
  get p() { return this.parts; }

  /** Gruppe um (x, z) mit Radius r: `far` legt die einfachen Teile ab, `near` stellt die Modelle auf. */
  add(x: number, z: number, r: number, far: (p: Geo[]) => void, near: (k: ModelKit) => void) {
    const from = this.parts.length;
    far(this.parts);
    this.items.push({ x, z, r, from, to: this.parts.length, near });
  }

  build(mat: THREE.Material): THREE.Mesh {
    const start = [0];
    for (const g of this.parts) start.push(start[start.length - 1] + (g.index?.count ?? g.attributes.position.count));
    const mesh = new THREE.Mesh(mergeGeometries(this.parts)!, mat);
    for (const g of this.parts) g.dispose();
    this.parts = [];
    mesh.castShadow = true;
    this.swap = new NearSwap(mesh, this.items.map((it) => ({ ...it, from: start[it.from], to: start[it.to] })), NEAR, mat);
    return mesh;
  }

  update(px: number, pz: number) { this.swap?.update(px, pz); }
}

const CAR_COLORS: Record<string, number> = { glass: 0x1c2a38, dark: 0x17181a, head: 0xf0f0e8, tail: 0xa01818, amber: 0xe08a20 };
const slim = new Map<string, { g: THREE.BufferGeometry; mat: string | number }[]>();
/** Teile eines Automodells mit weniger Dreiecken: abgestellt und nie von Nahem im Weg. */
function slimParts(name: string) {
  let l = slim.get(name);
  if (!l) slim.set(name, l = carModel(name)!.parts.map((p) => ({ g: farGeometry(p.g.clone(), 0, 0.09), mat: p.mat as string | number })));
  return l;
}
const CARS = [['Limousine', 4.4, 1.85], ['Kleinwagen', 3.6, 1.7], ['Geländewagen', 4.6, 2.0], ['Kombi', 4.8, 1.85]] as const;
/** Geparktes Auto auf dem Parkplatz des Flughafens, Länge entlang z; `kind` wählt die Karosserie. */
export function putCar(k: ModelKit, x: number, y: number, z: number, color: number, kind: number) {
  const [name, L, W] = CARS[kind % CARS.length], turn = kind % 3 === 0 ? Math.PI : 0;
  const place = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number) => k.add(g.clone().applyMatrix4(m), c);
  const at = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  for (const p of slimParts(name)) place(p.g, at, typeof p.mat === 'number' ? p.mat : CAR_COLORS[p.mat] ?? color);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = at.clone().multiply(new THREE.Matrix4().makeRotationY(sx > 0 ? 0 : Math.PI).setPosition(sx * (W / 2 - 0.12), 0.35, sz * L * 0.305));
    for (const p of slimParts('Rad')) place(p.g, w, p.mat as number);
  }
}
