import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SceneAOPass } from './ssao';
import { warmQuads } from './drawCost';

/**
 * Nachbearbeitung (nachgeladen, nur mit Einstellung „Lichteffekte“): Szene in ein HDR-Ziel mit Kantenglättung,
 * Leuchten heller Lichter (Sonne, Glanzpunkte, nachts Fenster, Laternen, Scheinwerfer), dann Tonwertkurve und Farbkorrektur
 * mit leichter Vignette in einem Durchgang.
 */
export interface PostFx {
  render(): void;
  setSize(w: number, h: number, pixelRatio: number): void;
  /** Stimmung je Bild: Nacht 0..1, Regen 0..1. */
  mood(night: number, rain: number): void;
  /** Sonnenstrahlen (nur mit Umgebungsverdeckung): Richtung zur Sonne und ihre Farbe mal Helligkeit (schwarz = aus). */
  sun(dir: THREE.Vector3, color: THREE.Color): void;
  /** Ziel, in das die Szene gezeichnet wird (Shader hängen von dessen Farbraum ab, siehe `warmShaders` in main.ts). */
  readonly target: THREE.WebGLRenderTarget;
  /** Legt die eigenen Programme an, ohne zu zeichnen (sonst entstehen sie blockierend im ersten Bild). */
  warm(): void;
  /** Mit Umgebungsverdeckung erzeugt (Grafikstufe hoch). */
  readonly ao: boolean;
  dispose(): void;
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSat: { value: 1.08 },
    uContrast: { value: 1.06 },
    uWarm: { value: 0.0 },
    uVignette: { value: 0.28 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSat; uniform float uContrast; uniform float uWarm; uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // Tonwertkurve und Ausgabefarbraum des Renderers (ersetzt den OutputPass), danach die Korrektur im Anzeigeraum
      #ifdef TONE_MAPPING
        c = toneMapping(c);
      #endif
      c = linearToOutputTexel(vec4(c, 1.0)).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = clamp(c, 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), (uContrast - 1.0) * 2.0); // S-Kurve: Steigung uContrast in der Mitte, Schwarz und Weiß bleiben stehen
      // Teiltonung: Schatten leicht kühl, Lichter leicht warm (uWarm verstärkt am Abend)
      vec3 shadowTint = vec3(0.97, 1.0, 1.04), lightTint = vec3(1.03 + uWarm * 0.05, 1.0 + uWarm * 0.01, 0.96 - uWarm * 0.05);
      c *= mix(shadowTint, lightTint, smoothstep(0.15, 0.85, l));
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export function createPostFx(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, ao: boolean): PostFx {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  const scenePass = new SceneAOPass(scene, camera, ao);
  composer.addPass(scenePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.45, 1.6);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  const sunPt = new THREE.Vector3(), fwd = new THREE.Vector3(), sunDir = new THREE.Vector3(0, 1, 0), sunCol = new THREE.Color(0, 0, 0);
  return {
    ao, target: scenePass.sceneRT,
    sun(dir, color) { sunDir.copy(dir); sunCol.copy(color); },
    render() {
      // Sonnenstrahlen mit der Kamera dieses Bildes: nur wenn die Sonne vor der Kamera steht; tief stehende Sonne leuchtet stärker hindurch
      sunPt.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
      const facing = THREE.MathUtils.smoothstep(camera.getWorldDirection(fwd).dot(sunDir), 0.15, 0.6);
      const low = 1 - THREE.MathUtils.smoothstep(sunDir.y, 0.05, 0.6);
      scenePass.sunUv.set(sunPt.x * 0.5 + 0.5, sunPt.y * 0.5 + 0.5);
      scenePass.shaftColor.copy(sunCol).multiplyScalar(facing * (1.1 + 1.8 * low));
      composer.render();
    },
    warm() {
      const before = renderer.getRenderTarget(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = (scenePass.aoQuad as unknown as { _mesh: THREE.Mesh })._mesh;
      const { materialHighPassFilter, separableBlurMaterials, compositeMaterial, blendMaterial } = bloom as unknown as Record<string, THREE.Material> & { separableBlurMaterials: THREE.Material[] };
      renderer.setRenderTarget(scenePass.sceneRT); // alle Zwischenschritte zeichnen in lineare Ziele, nur die Farbkorrektur auf den Bildschirm
      warmQuads(renderer, cam, quad, [scenePass.aoMat, scenePass.mixMat, materialHighPassFilter, ...separableBlurMaterials, compositeMaterial, blendMaterial]);
      renderer.setRenderTarget(null);
      warmQuads(renderer, cam, quad, [grade.material]);
      renderer.setRenderTarget(before);
    },
    setSize(w, h, pixelRatio) { composer.setPixelRatio(pixelRatio); composer.setSize(w, h); },
    mood(night, rain) {
      // tagsüber leuchtet nur sehr Helles (Sonne, Glanz), nachts schon Fenster und Laternen
      bloom.threshold = 1.6 - 0.4 * night + 0.25 * rain * night; // nasse, helle Markierungen sollen nicht ausbrennen
      bloom.strength = 0.28 + 0.1 * night;
      bloom.radius = 0.45 + 0.05 * night;
      const dusk = Math.max(0, 1 - Math.abs(night - 0.5) * 2.5);
      grade.uniforms.uWarm.value = dusk;
      grade.uniforms.uSat.value = 1.17 - 0.12 * rain - 0.05 * night;
      grade.uniforms.uContrast.value = 1.1 + 0.02 * night;
      grade.uniforms.uVignette.value = 0.24 + 0.12 * night;
      scenePass.intensity = 1 - 0.55 * night - 0.25 * rain;
    },
    dispose() { composer.dispose(); scenePass.dispose(); bloom.dispose(); target.dispose(); },
  };
}
