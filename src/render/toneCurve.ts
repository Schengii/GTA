import * as THREE from 'three';

/**
 * Tonwertkurve: wie `NeutralToneMapping` von Three.js (Lichter laufen weich aus), aber mit kleinerem Abzug in den Tiefen.
 * Das Original zieht bis 0,04 vom kleinsten Farbkanal ab: Nachts blieb von dunklen Flächen nur gesättigtes Blau oder Schwarz übrig.
 */
export const TONE_GLSL = /* glsl */ `vec3 CustomToneMapping(vec3 color) {
  const float START = 0.76; // 0.8 - 0.04
  const float TOE = 0.42;   // Anteil des Abzugs in den Tiefen (1 = Original)
  color = max(color, 0.0) * toneMappingExposure; // negative Werte (Wasser) ergäben beim Umrechnen in sRGB schwarze Pixel
  float x = min(color.r, min(color.g, color.b));
  color -= TOE * (x < 0.08 ? x - 6.25 * x * x : 0.04);
  float peak = max(color.r, max(color.g, color.b));
  if (peak < START) return color;
  float d = 1.0 - START;
  float top = 1.0 - d * d / (peak + d - START);
  color *= top / peak;
  return mix(color, vec3(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
}`;

const STUB = 'vec3 CustomToneMapping( vec3 color ) { return color; }';

/** Kurve in Three.js einsetzen; muss vor dem ersten Übersetzen eines Shaders laufen. */
export function installToneCurve(renderer: THREE.WebGLRenderer) {
  THREE.ShaderChunk.tonemapping_pars_fragment = withToneCurve(THREE.ShaderChunk.tonemapping_pars_fragment);
  renderer.toneMapping = THREE.CustomToneMapping;
}

export function withToneCurve(chunk: string) {
  if (chunk.includes(TONE_GLSL)) return chunk;
  if (!chunk.includes(STUB)) throw new Error('Three.js: Platzhalter CustomToneMapping fehlt');
  return chunk.replace(STUB, TONE_GLSL);
}
