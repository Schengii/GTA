import * as THREE from 'three';
import { carModel, loadModels } from '../vehicles/carData';
import { farGeometry } from '../vehicles/farGeo';
import type { Geo } from '../render/vcGeo';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { modelKit, type ModelKit } from './modelKit';
import url from './apron.bin?url';

let loading: Promise<void> | null = null;
/** Modelle für Vorfeld und Basis (`scripts/blender/vorfeld.py`), geladen vor dem ersten `SiteDecor`. */
export const loadApron = () => loading ??= loadModels(url).catch((e: unknown) => { loading = null; throw e; });

/** Ab diesem Abstand (m, vom Rand der Gruppe) ersetzt das feine Modell die einfachen Teile; zurück geht es 8 m später. */
const NEAR = 45, SLACK = 8;

interface Item { x: number; z: number; r: number; from: number; to: number; near: (k: ModelKit) => void; mesh: THREE.Mesh | null; on: boolean }

/**
 * Ausstattung mit zwei Fassungen: Die einfachen Teile aller Gruppen liegen in einem Mesh (ein Zeichenaufruf), das feine Modell
 * einer Gruppe entsteht erst beim Näherkommen. Solange es zu sehen ist, liegen ihre einfachen Teile hinten im Index außerhalb des
 * Zeichenbereichs; im Schattendurchgang zählen sie weiter mit, das feine Modell wirft dafür keinen Schatten (halbe Dreieckszahl).
 */
export class Gear {
  private parts: Geo[] = [];
  private items: Item[] = [];
  private full: number[] = [];
  private count = 0;
  private index!: THREE.BufferAttribute;
  private far!: THREE.Mesh;

  /** Teile ohne feine Fassung. */
  get p() { return this.parts; }

  /** Gruppe um (x, z) mit Radius r: `far` legt die einfachen Teile ab, `near` stellt die Modelle auf. */
  add(x: number, z: number, r: number, far: (p: Geo[]) => void, near: (k: ModelKit) => void) {
    const from = this.parts.length;
    far(this.parts);
    this.items.push({ x, z, r, from, to: this.parts.length, near, mesh: null, on: false });
  }

  build(mat: THREE.Material): THREE.Mesh {
    const start = [0];
    for (const g of this.parts) start.push(start[start.length - 1] + (g.index?.count ?? g.attributes.position.count));
    const geo = mergeGeometries(this.parts)!;
    for (const g of this.parts) g.dispose();
    this.parts = [];
    this.full = geo.index ? Array.from(geo.index.array) : Array.from({ length: geo.attributes.position.count }, (_, i) => i);
    for (const it of this.items) { it.from = start[it.from]; it.to = start[it.to]; }
    this.index = new THREE.BufferAttribute(Uint32Array.from(this.full), 1);
    geo.setIndex(this.index);
    this.far = new THREE.Mesh(geo, mat);
    this.far.castShadow = true;
    this.far.onBeforeShadow = () => geo.setDrawRange(0, Infinity);
    this.far.onAfterShadow = () => geo.setDrawRange(0, this.count);
    this.count = this.full.length;
    return this.far;
  }

  update(px: number, pz: number) {
    let changed = false;
    for (const it of this.items) {
      const on = Math.hypot(px - it.x, pz - it.z) - it.r < NEAR + (it.on ? SLACK : 0);
      if (on === it.on) continue;
      it.on = on; changed = true;
      if (on && !it.mesh) {
        const kit = modelKit();
        it.near(kit);
        it.mesh = new THREE.Mesh(kit.all()!, this.far.material);
        this.far.add(it.mesh);
      }
      if (it.mesh) it.mesh.visible = on;
    }
    if (!changed) return;
    const arr = this.index.array as Uint32Array, hidden = this.items.filter((it) => it.on).sort((a, b) => a.from - b.from);
    let n = 0, at = 0;
    for (const it of [...hidden, { from: this.full.length, to: this.full.length }]) { while (at < it.from) arr[n++] = this.full[at++]; at = it.to; }
    this.count = n;
    for (const it of hidden) for (let i = it.from; i < it.to; i++) arr[n++] = this.full[i];
    this.far.geometry.setDrawRange(0, this.count);
    this.index.needsUpdate = true;
  }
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
