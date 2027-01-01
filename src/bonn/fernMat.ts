/**
 * Materialien der Fernfassung (`fern.ts`): ein Netz je Block für Gelände, Häuser und Brücken, Bäume als Bilder, die sich zur Kamera drehen, Laternen als
 * Punkte. Was die nahen Kacheln und Chunks schon zeigen, blendet der Vertex-Shader aus (`stand`: je Kachel, was steht).
 */
import * as THREE from 'three';
import { hourUniform, nightUniform, powerUniform } from '../render/daynight';
import { skyLook } from '../render/materials';
import { CHUNK_SIZE } from '../world/dims';
import { JAHR_GLSL, LAUB_GLSL, jahrUniform } from '../world/jahreszeit';
import { treeAtlas } from '../world/treeData';
import { FERN_E, FERN_X, FERN_Y } from './buildFern';

/** Je Kachel (cx & 127, cz & 127): rot = 0 fern, 128 Boden und Häuser stehen, 255 auch Bäume und Laternen; grün = Fernfassung geladen, der Horizont darunter taucht ab. */
export const standData = new Uint8Array(128 * 128 * 2);
const stand = new THREE.DataTexture(standData, 128, 128, THREE.RGFormat); stand.needsUpdate = true;
export const standNeu = () => { stand.needsUpdate = true; };
const uStand = { value: stand };

const KACHEL = /* glsl */ `
  uniform sampler2D uStand;
  vec2 fernStand(vec2 k) { return texelFetch(uStand, ivec2(k) & 127, 0).rg; }`;
/** Gelände, Häuser, Brücken und Horizont. */
export const fernMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
fernMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { uJahr: jahrUniform, uStand, uNight: nightUniform, uPower: powerUniform, uHour: hourUniform, uHimmel: skyLook.horizon });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aArt; attribute vec4 aWand; attribute vec4 aDach; attribute vec2 aHaus;
    varying vec3 vOrt; varying vec3 vWand; varying vec3 vDach; flat varying vec2 vArt; flat varying vec2 vHaus;${KACHEL}`)
    .replace('#include <project_vertex>', /* glsl */ `
      vWand = pow(aWand.rgb, vec3(2.2)); vDach = pow(aDach.rgb, vec3(2.2)); vArt = aArt.zw; vHaus = aHaus / ${FERN_E}.0 - ${FERN_Y}.0;
      vec4 ort = modelMatrix * vec4(transformed, 1.0); vec2 kachel = floor((modelMatrix[3].xz + 124.0) / ${CHUNK_SIZE}.0) + aArt.xy, da = fernStand(kachel);
      bool weg = da.r > 0.25;
      if (aArt.z > 8.5) { // Horizont: taucht ab, wo ringsum schon Genaueres steht
        weg = false; float zu = 1.0;
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec2 o = vec2(mod(aArt.w, 2.0) > 0.5 ? 0.0 : float(-i), aArt.w > 1.5 ? 0.0 : float(-j)), q = fernStand(kachel + o); zu = min(zu, max(q.r, q.g) > 0.25 ? 1.0 : 0.0); }
        ort.y -= zu * 45.0;
      }
      float weite = distance(ort.xz, cameraPosition.xz); if (ort.y < -1.9) ort.y -= weite * 0.004; // Flussbett: in der Ferne tiefer, sonst flimmert es mit dem Wasser
      vOrt = ort.xyz; vec4 mvPosition = viewMatrix * ort; gl_Position = weg ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mvPosition;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vOrt; varying vec3 vWand; varying vec3 vDach; flat varying vec2 vArt; flat varying vec2 vHaus; uniform float uNight; uniform float uPower; uniform float uHour; uniform vec3 uHimmel;${JAHR_GLSL}
    float fhash(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
    float frausch(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x), mix(fhash(i + vec2(0.0, 1.0)), fhash(i + 1.0), f.x), f.y); }`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vArt.x < 7.5) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));')
    .replace('#include <emissivemap_fragment>', /* glsl */ `
      if (vArt.x > 7.5) diffuseColor.rgb = jahrGruen(vWand) * (0.82 + 0.24 * frausch(vOrt.xz * 0.11) + 0.12 * frausch(vOrt.xz * 0.45));
      else {
        vec3 wn = inverseTransformDirection(normal, viewMatrix); float zufall = vArt.y / 255.0; vec3 c = vWand * (0.9 + 0.14 * zufall);
        if (wn.y > 0.28) c = mix(vDach * (0.88 + 0.24 * zufall), SCHNEE, schneeDecke() * 0.9);
        else if (vArt.x > 0.5 && vHaus.y > vHaus.x + 2.0) { // Fensterraster; wird es feiner als ein Pixel, bleibt der Mittelwert
          float hoch = vHaus.y - vHaus.x, reihen = max(1.0, floor(hoch / 3.15 + 0.35)); vec2 g = vec2((abs(wn.x) > abs(wn.z) ? vOrt.z : vOrt.x) / 2.6 + zufall * 7.0, (vOrt.y - vHaus.x) / hoch * reihen), f = fract(g), w = vec2(fwidth(g.x), fwidth(g.y)) * 0.5 + 0.02;
          vec2 mass = vArt.x < 1.5 ? vec2(0.22, 0.24) : vArt.x < 2.5 ? vec2(0.46, 0.27) : vec2(0.47, 0.42), r = smoothstep(mass + w, mass - w, abs(f - vec2(0.5, 0.54)));
          float grob = smoothstep(0.2, 0.46, max(w.x, w.y)), glas = mix(r.x * r.y, 4.0 * mass.x * mass.y, grob) * step(vOrt.y, vHaus.y - 0.1) * step(0.0, g.y);
          c = mix(c, mix(vec3(0.055, 0.062, 0.07), uHimmel, 0.16), glas * 0.9);
          float spaet = uHour < 12.0 ? uHour + 24.0 : uHour, an = vArt.x > 1.5 ? (spaet > 22.0 ? 0.1 : 0.32) : spaet > 23.5 ? 0.12 : spaet > 22.0 ? 0.32 : 0.52;
          vec2 k = floor(g); float licht = mix(step(fhash(k + zufall * 311.0), an), an * (0.6 + 0.6 * step(0.5, fhash(floor(g / 5.0) + zufall * 97.0))), grob);
          totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.4), vec3(0.85, 0.92, 1.0), step(0.72, fhash(k.yx + 7.0)) * (1.0 - grob)) * licht * glas * uNight * uPower * 0.55;
        }
        diffuseColor.rgb = c;
      }`);
};
fernMat.customProgramCacheKey = () => 'bonn-fern';

/** Krone (Bild aus dem Baumatlas, dreht sich zur Kamera) und Stamm. Je Form halbe Breite, Unter- und Oberkante in m bei Maßstab 1 und Ausschnitt im Atlas (Zeilen `KRONE` aus `baeume.py`). */
export const waldMat = new THREE.MeshLambertMaterial({ map: treeAtlas, side: THREE.DoubleSide, alphaTest: 0.42 });
waldMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { uStand, uJahr: jahrUniform });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aOrt; attribute vec4 aWuchs; attribute vec4 aTon; varying vec3 vTon; varying float vLaub; flat varying vec2 vBaum;${KACHEL}
    const vec4 KRONE[9] = vec4[9](vec4(1.943, 0.6, 6.15, 0.0), vec4(2.3, 2.074, 6.146, 0.0), vec4(1.977, 1.829, 6.332, 0.0), vec4(1.66, 1.115, 6.19, 0.0), vec4(2.3, 1.577, 6.077, 0.0), vec4(2.3, 1.823, 6.312, 0.0), vec4(1.174, 0.757, 6.189, 0.0), vec4(1.945, 1.692, 6.001, 0.0), vec4(2.016, 0.6, 6.15, 0.0));
    const vec4 BILD[9] = vec4[9](vec4(0.5412, 0.25, 0.7088, 0.4892), vec4(0.7759, 0.3135, 0.9741, 0.489), vec4(0.5398, 0.053, 0.7102, 0.2471), vec4(0.8035, 0.0222, 0.9465, 0.2409), vec4(0.7759, 0.5421, 0.9741, 0.7361), vec4(0.0259, 0.8027, 0.2241, 0.9962), vec4(0.3244, 0.7568, 0.4256, 0.9909), vec4(0.5412, 0.7971, 0.7088, 0.9828), vec4(0.7881, 0.75, 0.9619, 0.9892));`)
    .replace('#include <beginnormal_vertex>', /* glsl */ `
      int form = int(mod(aOrt.w, 16.0)); float feld = floor(aOrt.w / 16.0); vec2 mass = aWuchs.xy / 40.0; vec4 kr = KRONE[form], bi = BILD[form];
      vec3 fuss = vec3(modelMatrix[3].x, -${FERN_Y}.0, modelMatrix[3].z) + aOrt.xyz / ${FERN_E}.0, blick = cameraPosition - fuss; float flach = length(blick.xz); vec3 rechts = vec3(blick.z, 0.0, -blick.x) / max(flach, 0.01);
      vec3 auf = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(cross(blick, rechts)), smoothstep(0.25, 0.8, blick.y / max(length(blick), 0.01)))); if (auf.y < 0.0) auf = -auf;
      vLaub = uv.x; vTon = aTon.rgb / 512.0; vBaum = vec2(fract(sin(dot(fuss.xz, vec2(12.9898, 78.233))) * 43758.5453), form == 0 || form == 8 ? 1.0 : 0.0); vec3 stelle;
      if (vLaub > 0.5) stelle = fuss + vec3(0.0, (kr.y + kr.z) * 0.5 * mass.y, 0.0) + rechts * position.x * kr.x * mass.x + auf * position.y * (kr.z - kr.y) * 0.5 * mass.y; else stelle = fuss + rechts * position.x * 0.11 * min(mass.x, 1.7) + vec3(0.0, (position.y * 0.5 + 0.5) * (kr.y + 0.6) * mass.y, 0.0);
      vec3 objectNormal = normalize(rechts * position.x * 0.8 + vec3(0.0, 0.45 + 0.32 * position.y, 0.0) + blick / max(length(blick), 0.01) * 0.35);`)
    .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = mat3(viewMatrix) * objectNormal;')
    .replace('#include <project_vertex>', /* glsl */ `
      vMapUv = mix(bi.xy, bi.zw, position.xy * 0.5 + 0.5); vec4 mvPosition = viewMatrix * vec4(stelle, 1.0); vec2 kachel = floor((modelMatrix[3].xz + 124.0) / ${CHUNK_SIZE}.0) + vec2(mod(feld, 4.0), floor(feld / 4.0));
      gl_Position = fernStand(kachel).r > 0.75 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mvPosition;`);
  // Laub wie in `patchTreeMaterial`
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTon; varying float vLaub; flat varying vec2 vBaum;' + LAUB_GLSL)
    .replace('#include <map_fragment>', /* glsl */ `
      if (vLaub > 0.5) {
        vec4 blatt = texture2D(map, vMapUv); blatt.rgb = pow(blatt.rgb / max(blatt.a, 0.02), vec3(2.2));
        vec2 lx = dFdx(vMapUv) * 2048.0, ly = dFdy(vMapUv) * 2048.0; diffuseColor.a = blatt.a * (1.0 + 0.28 * max(0.0, 0.5 * log2(max(max(dot(lx, lx), dot(ly, ly)), 1.0))));
        diffuseColor.rgb = jahrLaub(vTon, vBaum.x, vBaum.y > 0.5) * blatt.rgb * 2.37;
      } else diffuseColor.rgb = vec3(0.085, 0.066, 0.048);`)
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
};
waldMat.customProgramCacheKey = () => 'bonn-fernwald';

/** Gehört in die Ferne (`nahGrenze` in render/atmosphere.ts). */
fernMat.userData.weit = waldMat.userData.weit = true;

/** Laternen als Lichtpunkte, nur nachts. */
export const lampenMat = new THREE.ShaderMaterial({
  uniforms: { uStand, uNight: nightUniform, uPower: powerUniform, uDunst: { value: 4500 }, uBild: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: /* glsl */ `
    attribute vec4 aOrt; varying float vHell; uniform float uDunst; uniform float uBild; uniform float uNight; uniform float uPower;${KACHEL}
    void main() {
      vec4 p = viewMatrix * vec4(vec3(modelMatrix[3].x, -${FERN_Y}.0, modelMatrix[3].z) + aOrt.xyz / ${FERN_E}.0, 1.0); float d = length(p.xyz), g = 1.5 * uBild / d;
      vec2 kachel = floor((modelMatrix[3].xz + 124.0) / ${CHUNK_SIZE}.0) + vec2(mod(aOrt.w, 4.0), floor(aOrt.w / 4.0)); gl_PointSize = max(2.0, g); vHell = min(1.0, g / 2.0) * exp(-d / uDunst) * uNight * uPower;
      gl_Position = fernStand(kachel).r > 0.75 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * p;
    }`,
  fragmentShader: /* glsl */ `
    varying float vHell;
    void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * vHell * pow(max(0.0, 1.0 - r), 1.5) * 1.6, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
export const fernMaterials = [fernMat, waldMat] as const;
/** Lage eines Blocks: Ursprung der Punktlisten. */
export const fernLage = (b: number) => b * CHUNK_SIZE * 4 - FERN_X;
lampenMat.userData.weit = true;
