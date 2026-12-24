import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Waagrechte Entfernung der Kamera (m), ab der der Lichtstrahl erscheint und ab der er voll sichtbar ist; näher genügt der Ring. */
export const BEAM_FADE_NEAR = 22, BEAM_FADE_FAR = 70;
/** Ringradius in Ruhe (m); `scale.x/z` = Zielradius / MARKER_R. */
export const MARKER_R = 4;
const BEAM_H = 90, CURTAIN_H = 1.3;

/** Uhr aller Marker (s): dreht die Ringsegmente, `main.ts` zählt sie je Bild weiter. */
export const markerClock = { value: 0 };

/** Teile: 0 Bodenring, 1 Lichtsaum über dem Ring, 2 Strahl (Einheitsradius, Breite rechnet der Shader). */
let geo: THREE.BufferGeometry | null = null;
function markerGeometry(): THREE.BufferGeometry {
  if (geo) return geo;
  const part = (g: THREE.BufferGeometry, k: number) => {
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    return g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array<number>(g.getAttribute('position').count).fill(k), 1));
  };
  geo = mergeGeometries([
    part(new THREE.PlaneGeometry(MARKER_R * 2, MARKER_R * 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0), 0),
    part(new THREE.CylinderGeometry(MARKER_R * 0.97, MARKER_R * 0.97, CURTAIN_H + 1, 40, 1, true).translate(0, (CURTAIN_H - 1) / 2, 0), 1),
    part(new THREE.CylinderGeometry(1, 1, BEAM_H, 16, 1, true).translate(0, BEAM_H / 2, 0), 2),
  ])!;
  return geo;
}

/**
 * Zielmarker (ein Mesh): dünner Ring aus drei wandernden Segmenten am Boden, darüber ein niedriger Lichtsaum und ein
 * schmaler, weich auslaufender Strahl als Wegweiser. Der Strahl zeigt sich nur aus der Ferne und wird mit dem Abstand
 * breiter, damit er auffindbar bleibt; nah am Ziel verdeckt nichts die Straße. Ohne Nebel, damit er weit sichtbar ist.
 */
export function questMarker(color: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMarkerT = markerClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart;\nvarying float vPart;\nvarying vec3 vMk;\nvarying vec2 vToCam;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = aPart; vMk = position;
        vToCam = cameraPosition.xz - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
        if (aPart > 1.5) transformed.xz *= clamp(length(vToCam) * 0.0065, 0.35, 3.2) / length(modelMatrix[0].xyz);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMarkerT;\nvarying float vPart;\nvarying vec3 vMk;\nvarying vec2 vToCam;')
      .replace('#include <opaque_fragment>', `
        float mkA;
        if (vPart < 0.5) {
          float r = length(vMk.xz) / ${MARKER_R.toFixed(1)}, seg = fract(atan(vMk.z, vMk.x) / 6.2831853 * 3.0 + uMarkerT * 0.12);
          float arc = smoothstep(0.0, 0.03, seg) * (1.0 - smoothstep(0.80, 0.83, seg));
          float rim = smoothstep(0.925, 0.94, r) * (1.0 - smoothstep(0.975, 0.99, r));
          mkA = rim * (0.25 + 0.65 * arc) + 0.22 * pow(min(r, 1.0), 6.0) * (1.0 - smoothstep(0.93, 0.95, r));
        } else if (vPart < 1.5) {
          float h = clamp(1.0 - vMk.y / ${CURTAIN_H.toFixed(1)}, 0.0, 1.0);
          mkA = 0.3 * h * h;
        } else {
          if (!gl_FrontFacing) discard;
          float d = length(vToCam), face = max(dot(normalize(vMk.xz), vToCam / max(d, 0.01)), 0.0);
          mkA = 0.75 * face * face * (1.0 - 0.8 * vMk.y / ${BEAM_H.toFixed(1)}) * smoothstep(${BEAM_FADE_NEAR.toFixed(1)}, ${BEAM_FADE_FAR.toFixed(1)}, d);
        }
        diffuseColor.a *= mkA;
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gta-quest-marker';
  return new THREE.Mesh(markerGeometry(), mat);
}
