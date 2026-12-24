import * as THREE from 'three';

/**
 * Rechenzeit beim Zeichnen sparen, ohne dass sich am Bild etwas ändert (gemessen mit einem CPU-Profil, Stand 2026-12-24).
 */

/**
 * Three.js zeichnet alle Schatten mit einem einzigen Tiefenmaterial. Instanzen, Figuren und Bündel brauchen je ein anderes Programm, und in
 * Szenenreihenfolge wechselt das rund zwanzigmal je Bild; jeder Wechsel stellt die Programmbeschreibung neu zusammen. Mit einem eigenen
 * Tiefenmaterial je Mesh-Art bleibt das Programm stehen. Ausgestanztes (`alphaTest`) behält den Weg von Three.js (eigene Kopie je Material).
 */
export function splitShadowMaterials() {
  for (const kind of [THREE.InstancedMesh, THREE.SkinnedMesh, THREE.BatchedMesh]) {
    if (Object.getOwnPropertyDescriptor(kind.prototype, 'customDepthMaterial')) continue;
    const depth = new THREE.MeshDepthMaterial({ side: THREE.BackSide }), tinted = depth.clone(); // Instanzen mit Farbe brauchen wieder ein eigenes Programm
    Object.defineProperty(kind.prototype, 'customDepthMaterial', {
      configurable: true,
      get(this: THREE.Mesh) { const m = this.material as THREE.Material & { alphaMap?: unknown }; return !m || Array.isArray(m) || m.alphaTest > 0 || m.alphaMap ? undefined : (this as THREE.InstancedMesh).instanceColor ? tinted : depth; },
      set(this: THREE.Mesh, v: THREE.Material | undefined) { if (v) Object.defineProperty(this, 'customDepthMaterial', { value: v, writable: true, configurable: true }); }, // `Object3D` setzt im Konstruktor undefined
    });
  }
}

/**
 * Unsichtbare Gruppen direkt unter der Szene (Vorratsteile, ferne Wagen und Passanten) bekommen keine neuen Weltmatrizen. Wird eine sichtbar,
 * rechnet dasselbe Bild sie wieder mit. Wer die Weltmatrix einer unsichtbaren Gruppe liest, ruft vorher selbst `updateMatrixWorld()` auf.
 */
export function skipHidden(scene: THREE.Scene) {
  scene.updateMatrixWorld = (force) => { for (const c of scene.children) if (c.visible) c.updateMatrixWorld(force); };
}

/** Minimaler Ersatz für eine Szene: `renderer.compile` ruft nur `traverse` und `traverseVisible` auf. */
const holder = (all: readonly THREE.Object3D[], lights?: THREE.Scene) => ({
  traverse: (cb: (o: THREE.Object3D) => void) => all.forEach(cb), traverseVisible: (cb: (o: THREE.Object3D) => void) => (lights ? lights.traverseVisible(cb) : all.forEach(cb)),
}) as unknown as THREE.Scene;
/** Dasselbe Objekt mit anderem Material, nur zum Übersetzen. */
const withMaterial = (o: THREE.Object3D, material: THREE.Material) => Object.create(o, { material: { value: material } }) as THREE.Object3D;

/** Programme für Vollbild-Durchgänge anlegen (`mesh` = Dreieck des Durchgangs); das Ziel muss gesetzt sein, sein Farbraum gehört zum Programm. */
export const warmQuads = (renderer: THREE.WebGLRenderer, camera: THREE.Camera, mesh: THREE.Object3D, materials: readonly THREE.Material[]) => { renderer.compile(holder(materials.map((m) => withMaterial(mesh, m))), camera); };

let depthTarget: THREE.WebGLRenderTarget | null = null;
const plainDepth = new THREE.MeshDepthMaterial({ side: THREE.BackSide });
/**
 * Programme des Schattendurchgangs vorab anlegen (`renderer.compile` lässt sie aus): je Mesh-Art eines und je ausgestanztem Material eine Kopie,
 * wie Three.js sie selbst anlegt. Ohne Nebel, aber mit den Lichtern der Szene, sonst gilt ein anderes Programm. Die Materialien bleiben bestehen,
 * sonst gibt Three.js die Programme wieder frei.
 */
export function warmDepth(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const seen = new Set<unknown>(), list: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.MeshLambertMaterial;
    if (!m.isMesh || !m.castShadow || Array.isArray(mat)) return;
    const cut = mat.alphaTest > 0, own = m.customDepthMaterial, key = cut ? mat : own ?? plainDepth;
    if (seen.has(key)) return;
    seen.add(key);
    list.push(withMaterial(m, cut ? new THREE.MeshDepthMaterial({ map: mat.map, alphaTest: mat.alphaTest, side: mat.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.BackSide }) : own ?? plainDepth));
  });
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(depthTarget ??= new THREE.WebGLRenderTarget(4, 4)); // Schattenkarte: linearer Farbraum
  renderer.compile(holder(list), camera, holder([], scene));
  renderer.setRenderTarget(before);
}
