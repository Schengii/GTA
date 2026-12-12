import * as THREE from 'three';

/** Markiert ein Mesh, dessen Geometrie ihm allein gehört: sie wird beim Entfernen aus der Szene freigegeben (sonst bleibt sie im Renderer hängen). */
export function ownGeometry<T extends THREE.Mesh>(mesh: T): T {
  mesh.userData.ownGeo = true;
  return mesh;
}

/** `scene.remove` gibt die eigenen Geometrien (bei Figuren auch das Skelett) (siehe `ownGeometry`) der entfernten Objekte frei. Geteilte Geometrien bleiben unangetastet. */
export function installAutoDispose(scene: THREE.Scene) {
  const orig = scene.remove.bind(scene) as (...o: THREE.Object3D[]) => THREE.Scene;
  scene.remove = (...objs: THREE.Object3D[]) => {
    for (const o of objs) o.traverse((m) => {
      if (m.userData.ownGeo && (m as THREE.Mesh).geometry) (m as THREE.Mesh).geometry.dispose();
      if (m.userData.altGeo) (m.userData.altGeo as THREE.BufferGeometry).dispose(); // zweite Detailstufe (Figuren)
      if (m.userData.ownGeo && (m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).skeleton.dispose(); // Knochentextur der Figur
    });
    return orig(...objs);
  };
}
