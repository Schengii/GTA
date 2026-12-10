import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { TUNE_MAX, type Tune } from '../gameplay/tuning';

/**
 * Sichtbares Tuning: je Stufe kommen Teile an die Karosserie (Motor: Auspuffendrohre, Lufthutze, Heckflügel;
 * Panzerung: Schweller, Rammbügel, Verstärkung; Reifen: Zierstreifen, breiter Streifen, Unterbodenlicht).
 * Reine Geometrie in Fahrzeug-Koordinaten (vorn +z), ohne Zustand; `Vehicle.setTune` hängt die Gruppe an.
 */
export const TUNE_LOOK_NAME = 'tuneLook';
/** Materialien erst beim ersten Gebrauch: Three.js zieht für jedes Material eine UUID aus `Math.random`, beim Import würde das den Zufallsstrom der Testläufe verschieben. */
let mats: { chrome: THREE.Material; dark: THREE.Material; red: THREE.Material; steel: THREE.Material; stripe: THREE.Material[]; glow: THREE.Material } | null = null;
const materials = () => mats ??= {
  chrome: new THREE.MeshLambertMaterial({ color: 0xc9ced6 }), dark: new THREE.MeshLambertMaterial({ color: 0x1b1d22 }),
  red: new THREE.MeshLambertMaterial({ color: 0xc4281c }), steel: new THREE.MeshLambertMaterial({ color: 0x55595f }),
  stripe: [new THREE.MeshBasicMaterial({ color: 0xe8e8e0 }), new THREE.MeshBasicMaterial({ color: 0xffd23a }), new THREE.MeshBasicMaterial({ color: 0xe8e8e0 })],
  glow: new THREE.MeshBasicMaterial({ color: 0x2ee6ff }),
};

/** Fahrzeugarten, die kein Anbauteil bekommen (andere Bauweise). */
export const noTuneLook = (kind?: string) => kind === 'bike' || kind === 'bus' || kind === 'tank' || kind === 'boat';

export function buildTuneLook(spec: { length: number; width: number; bodyH: number; kind?: string }, t: Tune): THREE.Group {
  const g = new THREE.Group();
  g.name = TUNE_LOOK_NAME;
  if (noTuneLook(spec.kind) || t.engine + t.armor + t.tires === 0) return g;
  const { chrome, dark, red, steel, stripe, glow } = materials();
  const L = spec.length, W = spec.width, top = 0.35 + spec.bodyH;
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = ownGeometry(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
    mesh.position.set(x, y, z); mesh.castShadow = false; g.add(mesh);
  };
  const pipe = (x: number) => {
    const mesh = ownGeometry(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.2, 10).rotateX(Math.PI / 2), chrome));
    mesh.position.set(x, 0.34, -L / 2 - 0.04); g.add(mesh);
  };
  const e = Math.min(TUNE_MAX, t.engine), a = Math.min(TUNE_MAX, t.armor), r = Math.min(TUNE_MAX, t.tires);
  if (e >= 1) { pipe(-W * 0.3); pipe(W * 0.3); }
  if (e >= 2) box(0.5, 0.1, 0.8, dark, 0, top + 0.04, L * 0.22);
  if (e >= 3) {
    box(W * 0.9, 0.06, 0.34, red, 0, top + 0.3, -L / 2 + 0.2);
    for (const sx of [-1, 1]) box(0.06, 0.26, 0.06, dark, sx * W * 0.35, top + 0.16, -L / 2 + 0.2);
  }
  if (a >= 1) for (const sx of [-1, 1]) box(0.07, 0.12, L * 0.5, steel, sx * (W / 2 + 0.02), 0.3, 0);
  if (a >= 2) {
    box(W * 0.85, 0.1, 0.1, steel, 0, 0.5, L / 2 + 0.06);
    for (const sx of [-1, 1]) box(0.08, 0.24, 0.08, steel, sx * W * 0.32, 0.45, L / 2 + 0.04);
  }
  if (a >= 3) box(W * 0.85, 0.1, 0.1, steel, 0, 0.5, -L / 2 - 0.06);
  if (r >= 1) for (const sx of [-1, 1]) box(0.015, 0.05 * r, L * 0.8, stripe[r - 1], sx * (W / 2 + 0.005), 0.35 + spec.bodyH * 0.55, 0);
  if (r >= 3) box(W * 0.9, 0.03, L * 0.75, glow, 0, 0.14, 0);
  return g;
}

/** Entfernt eine frühere Anbau-Gruppe samt eigener Geometrie und hängt die neue an. */
export function applyTuneLook(parent: THREE.Object3D, spec: { length: number; width: number; bodyH: number; kind?: string }, t: Tune) {
  const old = parent.getObjectByName(TUNE_LOOK_NAME);
  if (old) { parent.remove(old); old.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.ownGeo) o.geometry.dispose(); }); }
  const g = buildTuneLook(spec, t);
  if (g.children.length) parent.add(g);
}
