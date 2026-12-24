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
    const depth = new THREE.MeshDepthMaterial(), tinted = new THREE.MeshDepthMaterial(); // Instanzen mit Farbe brauchen wieder ein eigenes Programm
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
