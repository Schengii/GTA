import * as THREE from 'three';

/** Ab dieser waagrechten Entfernung der Kamera zur Achse (m) ist die Säule voll sichtbar, darunter blendet sie aus. */
export const BEAM_FADE_NEAR = 4, BEAM_FADE_FAR = 11;

/**
 * Lichtsäule eines Markers (offener Zylinder, 3 m Radius, 90 m hoch, Fuß bei y = 0). Kommt die Kamera nahe an die Achse,
 * blendet sie im Shader aus: sonst schneidet die Kamera beim Hingehen die Wand an und das halbe Bild wird farbig.
 * Der Ring am Boden bleibt als Ziel sichtbar.
 */
export function markerBeam(color: number, opacity: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBeamAxis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeamAxis = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBeamAxis;')
      .replace('#include <opaque_fragment>', `diffuseColor.a *= smoothstep(${BEAM_FADE_NEAR.toFixed(1)}, ${BEAM_FADE_FAR.toFixed(1)}, length(cameraPosition.xz - vBeamAxis));\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gta-marker-beam';
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 90, 20, 1, true), mat);
  mesh.position.y = 45;
  return mesh;
}
