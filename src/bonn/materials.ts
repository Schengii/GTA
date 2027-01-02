/** Materialien der Hauptstadt Bonn: Beläge, Markierungen, Fassaden, Dächer und Bauteile. Grundlage ist `patch` aus `render/materials.ts` (Tageszeit, Nässe, Nebel, Himmel). */
import * as THREE from 'three';
import { patch } from '../render/materials';
import { CHUNK_SIZE } from '../world/dims';
import { LN } from './buildLight';
import { bildAtlas } from '../render/wares';
import auslagenUrl from './auslagen.webp?url';
import { BAY, FENSTER, SHOPS, STOREY } from './format';
import { BRUESTUNG, KENNFARBE, LADEN, OBERLICHT, RAHMEN, feldHinten, feldVorn, kennfarbe } from './laden';
import { PER_KIND, SIGN_COLS, SIGN_ROWS, signTexture } from './names';
import { RAEUM_GLSL, raeumUniforms } from './raeumkarte';

/** Lichtkarten aller geladenen Kacheln: 6 × 6 Schichten, Kachel (cx, cz) liegt in `lightLayer`. */
const LAYERS = 36;
export const lightLayer = (cx: number, cz: number) => (((cx % 6) + 6) % 6) * 6 + (((cz % 6) + 6) % 6);
const lightMap = (() => {
  const t = new THREE.DataArrayTexture(new Uint8Array(LN * LN * 2 * LAYERS), LN, LN, LAYERS);
  t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
export function setLight(cx: number, cz: number, d: Uint8Array) { const l = lightLayer(cx, cz); (lightMap.image.data as Uint8Array).set(d, l * LN * LN * 2); lightMap.addLayerUpdate(l); lightMap.needsUpdate = true; }

/** Zufallswert zu einem Feld; anders als `hash21` auch bei Kennungen weit über 10 000 genau (sonst Streifen im Kies). Steht vor allem anderen, auch die Auslagen brauchen ihn. */
const HASH = /* glsl */ `
  float bhash(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }`;
const HELP = /* glsl */ `
  uniform sampler2DArray uLight; float gOben = 1.0;
  // Schein der Laternen (0 bis 2) und Schattierung am Hausfuß (0 bis 1)
  vec2 bonnLight(vec2 p) { vec2 c = floor(p / ${CHUNK_SIZE}.0), m = mod(c, 6.0); return texture(uLight, vec3(p / ${CHUNK_SIZE}.0 - c, m.x * 6.0 + m.y)).rg * vec2(2.0, 1.0); }
  // Rechtecke im Verband: Abstand zur Fuge (m) und Kennung
  vec3 laid(vec2 p, vec2 s, float shift) { float r = floor(p.y / s.y); p.x += mod(r, 2.0) * shift * s.x; vec2 c = vec2(floor(p.x / s.x), r), f = p - c * s, e = min(f, s - f); return vec3(min(e.x, e.y), c); }
  // Fischgrät aus Steinen 1 × 2 Felder
  vec3 herring(vec2 p, float s) {
    p /= s; vec2 c = floor(p), f = p - c; float k = mod(c.x - c.y, 4.0); vec2 b = c, z = vec2(1.0); 
    if (k < 1.5) { b.x -= k; z.x = 2.0; } else { b.y -= 3.0 - k; z.y = 2.0; }
    vec2 g = p - b, e = min(g, z - g); return vec3(min(e.x, e.y) * s, b);
  }
  // Risse und Kiesel: Abstand zum nächsten Zufallspunkt (x) und zur Zellgrenze (y)
  vec3 cells(vec2 p) {
    vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(bhash(i + g), bhash(i + g + 57.0)) * 0.7 + 0.15; float d = length(g + o - f); if (d < a) { b = a; a = d; id = bhash(i + g + 11.0); } else if (d < b) b = d; }
    return vec3(a, b - a, id);
  }`;

/** Öffnung in Wand und Gelände für die nächste befahrbare Garage (`garage.ts`): zwei Kästen (Tor, Innenraum) im Maß der Anlage, `a` = x, z, sin, cos der Außenrichtung. */
export const loch = { a: { value: new THREE.Vector4() }, lo: { value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3(1, 1, 1)] }, hi: { value: [new THREE.Vector3(), new THREE.Vector3()] } };
const LOCH = /* glsl */ `
  if (uLochHi[0].x > uLochLo[0].x) { vec2 ld = vWPos.xz - uLochA.xy; vec3 lp = vec3(ld.x * uLochA.w - ld.y * uLochA.z, vWPos.y, -(ld.x * uLochA.z + ld.y * uLochA.w)); for (int i = 0; i < 2; i++) if (all(greaterThan(lp, uLochLo[i])) && all(lessThan(lp, uLochHi[i]))) discard; }`;
interface Extra { vert: string; assign: string; frag: string; uniforms?: Record<string, THREE.IUniform> }
function bonnMat(key: string, extra: Extra, code: string, opt: THREE.MeshLambertMaterialParameters = {}) {
  const mat = patch(new THREE.MeshLambertMaterial(opt), key, LOCH + code) as THREE.MeshLambertMaterial, prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${extra.vert}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${extra.assign}`);
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('vec3 gRefl = vec3(0.0);', `vec3 gRefl = vec3(0.0);\nuniform vec4 uLochA; uniform vec3 uLochLo[2]; uniform vec3 uLochHi[2];\n${HASH}\n${RAEUM_GLSL}\n${extra.frag}\n${HELP}`);
    shader.uniforms.uLight = { value: lightMap }; shader.uniforms.uLochA = loch.a; shader.uniforms.uLochLo = loch.lo; shader.uniforms.uLochHi = loch.hi; Object.assign(shader.uniforms, raeumUniforms, extra.uniforms);
  };
  return mat;
}

/** Laternenschein und Nässe auf Böden: `b` = Helligkeit des Belags. */
/** Unter der Decke einer Unterführung (`gLampe` = 1 + 8 je Meter ab dem Portal): Tageslicht nimmt nach innen ab, dafür brennen Leuchten. */
const UNTEN = /* glsl */ `
  if (gLampe > 0.5) { gOben = 0.0; float tag = exp(-(gLampe - 1.0) / 52.0); gRefl += c * vec3(1.0, 0.93, 0.8) * mix(0.5, 0.12, tag * (1.0 - uNight)) * (0.92 + 0.16 * vnoise(vWPos.xz * 0.35)); c *= mix(0.06, 0.8, tag); }`;
const LIT = /* glsl */ `
  vec2 lm = bonnLight(vWPos.xz) * gOben; slick *= gOben;
  c *= 1.0 - 0.45 * lm.y * lm.y;
  float pud = smoothstep(0.6, 0.72, vnoise(p * 0.21)) * slick;
  c *= mix(1.0, 0.7, uWet); c = mix(c, vec3(0.2, 0.25, 0.31), uWet * pud * 0.5);
  gGlow += vec3(1.0, 0.85, 0.66) * lm.x * (c * 2.4 + uWet * slick * (0.12 + pud * 0.7));
  if (uWet > 0.02) {
    gWet += wetSheen(vWPos, uWet * slick * (0.06 + pud * 0.22) * (1.0 - 0.6 * uNight), HORIZON_C);
    if (pud > 0.01) { vec3 pV = normalize(cameraPosition - vWPos); gRefl += skyReflect(reflect(-pV, vec3(0.0, 1.0, 0.0))) * (0.03 + 0.97 * pow(1.0 - clamp(pV.y, 0.0, 1.0), 5.0)) * uWet * pud * 0.5; }
  }`;

export const groundMat = bonnMat('bonn-ground', {
  vert: 'attribute vec4 aKind;\nflat varying vec2 vKind;\nvarying vec3 vEdge;', assign: 'vKind = aKind.xy;\nvEdge = aKind.yzw;', frag: 'flat varying vec2 vKind;\nvarying vec3 vEdge;',
}, /* glsl */ `
  {
    vec2 p = vWPos.xz + vec2(10000.0, 0.0);
    float d = length(cameraPosition - vWPos), k1 = 1.0 - smoothstep(12.0, 34.0, d), k2 = 1.0 - smoothstep(40.0, 120.0, d), slick = 0.5;
    int kind = int(vKind.x + 0.5);
    float an = vKind.y * 0.05235988, ca = cos(an), sa = sin(an);
    vec2 q = vec2(ca * p.x + sa * p.y, ca * p.y - sa * p.x); // entlang der nächsten Straße
    // Boden unter einem Pixel (m), lange Achse: Flach gesehen ist er viel länger als ein Stein, das ergäbe Ringe (Moiré)
    vec2 pa = dFdx(p), pb = dFdy(p), pm = dot(pa, pa) > dot(pb, pb) ? pa : pb; float px = length(pm), kp = 1.0 - smoothstep(0.05, 0.14, px);
    float big = vnoise(p * 0.06), mid = vnoise(p * 0.41 + 11.0), fine = k1 > 0.0 ? vnoise(p * 23.0) * 0.5 + vnoise(p * 51.0) * 0.5 : 0.5;
    vec3 c = vec3(0.2);
    if (kind == 0 || kind == 1 || kind == 2 || kind == 16 || kind == 21) { // Gras
      c = kind == 1 ? vec3(0.17, 0.205, 0.066) : kind == 21 ? vec3(0.07, 0.105, 0.036) : kind == 16 ? vec3(0.105, 0.2, 0.05) : vec3(0.125, 0.195, 0.052);
      c = mix(c, c * vec3(1.35, 1.12, 0.8), smoothstep(0.45, 0.85, mid) * (kind == 16 ? 0.25 : 0.6));
      c *= 0.82 + 0.36 * big;
      if (kind == 16) c *= 1.0 + 0.1 * sign(sin(q.x * 0.62)) * (1.0 - smoothstep(120.0, 300.0, d));
      if (kind == 1) c = mix(c, vec3(0.3, 0.28, 0.12), smoothstep(0.55, 0.9, vnoise(p * 1.3)) * 0.35);
      if (kind == 0 && k2 > 0.0) { // satte Kleeflecken, Büschel und ausgetretene Stellen
        float tuff = vnoise(p * 2.6), kahl = smoothstep(0.74, 0.9, vnoise(p * 0.17 + 31.0) + (tuff - 0.5) * 0.25); c *= 1.0 + (tuff - 0.5) * 0.3 * k2; c = mix(c, vec3(0.075, 0.16, 0.05), smoothstep(0.6, 0.8, vnoise(p * 0.55 + 3.0)) * 0.45 * k2); c = mix(c, vec3(0.235, 0.18, 0.11), kahl * 0.6 * k2);
      }
      if (k1 > 0.0) { float h = vnoise(p * vec2(31.0, 17.0)) * 0.6 + vnoise(p.yx * vec2(43.0, 19.0)) * 0.4; c *= 1.0 + (h - 0.5) * 0.75 * k1; vec2 fl = floor(p / 0.16); if (kind < 3 && bhash(fl) > (kind == 1 ? 0.982 : 0.994)) c = mix(c, bhash(fl + 5.0) < 0.6 ? vec3(0.75, 0.74, 0.68) : vec3(0.75, 0.6, 0.06), k1 * (1.0 - smoothstep(0.016, 0.028, length(fract(p / 0.16) - 0.5) * 0.16))); }
      c = jahrGruen(c); if (uJahr > 1.5) c = leafLitter(c, mod(p, 220.0), smoothstep(0.35, 0.8, vnoise(p * 0.13 + 5.0)) * (uJahr < 2.5 ? 0.6 : 0.12), k1);
      slick = 0.12;
    } else if (kind == 45) { // Efeu: dichte glänzende Blätter, dazwischen Schatten, ältere Triebe rötlich, einzelne trockene Ahornblätter
      vec3 v = cells(p / 0.085); c = mix(vec3(0.052, 0.088, 0.03), vec3(0.135, 0.18, 0.062), v.z); c = mix(c, vec3(0.17, 0.105, 0.05), smoothstep(0.5, 0.85, vnoise(p * 0.9 + 5.0) + (v.z - 0.5) * 0.3) * 0.45);
      c = mix(vec3(0.088, 0.122, 0.045), c * mix(0.35, 1.15, smoothstep(0.0, 0.3, v.y)), 0.25 + 0.75 * k1) * (0.8 + 0.25 * big + 0.2 * mid); c = leafLitter(c, mod(p, 220.0), 0.35, k1); slick = 0.2;
    } else if (kind == 3) { // Waldboden
      c = mix(vec3(0.115, 0.085, 0.05), vec3(0.09, 0.12, 0.04), smoothstep(0.4, 0.7, mid)) * (0.8 + 0.4 * big); c *= 1.0 + (fine - 0.5) * 0.7 * k1; c = jahrGruen(c); c = leafLitter(c, mod(p, 220.0), uJahr > 1.5 && uJahr < 2.5 ? 0.95 : 0.75, k1); slick = 0.1;
    } else if (kind == 4) { // Feld
      float f = bhash(floor(p / 140.0)); c = f < 0.4 ? vec3(0.2, 0.135, 0.085) : f < 0.7 ? vec3(0.15, 0.23, 0.07) : vec3(0.5, 0.39, 0.16); c *= (0.85 + 0.3 * big) * (1.0 + 0.3 * sin(q.y * 8.4) * k2); slick = 0.1;
    } else if (kind == 5) { // Beet mit Blumen in Tuffs
      c = vec3(0.095, 0.066, 0.045) * (0.8 + 0.4 * mid) * (1.0 + (fine - 0.5) * 0.6 * k1); vec3 v = cells(p / 0.34);
      float t = 1.0 - smoothstep(0.3, 0.5, v.x); c = mix(c, vec3(0.08, 0.15, 0.04), t * 0.9); float w = vnoise(floor(p / 1.6) + 3.0); vec3 fc = w < 0.35 ? vec3(0.62, 0.05, 0.06) : w < 0.5 ? vec3(0.75, 0.55, 0.04) : w < 0.68 ? vec3(0.4, 0.09, 0.42) : vec3(0.74, 0.7, 0.66); c = mix(c, fc, (1.0 - smoothstep(0.1, 0.24, v.x)) * step(0.25, v.z) * mix(0.4, 0.95, k2)); slick = 0.1;
    } else if (kind == 6 || kind == 7 || kind == 8 || kind == 18) { // Kies, Erde, Sand, Asche
      c = kind == 6 ? vec3(0.4, 0.34, 0.25) : kind == 7 ? vec3(0.22, 0.165, 0.11) : kind == 8 ? vec3(0.55, 0.45, 0.31) : vec3(0.33, 0.145, 0.085);
      c *= (0.84 + 0.2 * big + 0.14 * mid); if (k1 > 0.0 && kind != 8) { vec3 v = cells(p / (kind == 6 ? 0.045 : 0.07)); c *= 1.0 + ((0.72 + 0.5 * v.z) * (0.75 + 0.35 * smoothstep(0.0, 0.25, v.y)) - 1.0) * k1; } else c *= 1.0 + (fine - 0.5) * 0.3 * k1; slick = 0.25;
    } else if (kind == 9 || kind == 10 || kind == 17 || kind == 34 || kind == 43 || kind == 44) { // Asphalt, Gehweg-Asphalt, Tartan, rot beschichteter Radstreifen
      c = kind == 9 ? vec3(0.098, 0.102, 0.11) : kind == 10 ? vec3(0.135, 0.134, 0.134) : kind == 34 ? mix(vec3(0.225, 0.105, 0.088), vec3(0.15, 0.115, 0.108), smoothstep(0.45, 0.8, vnoise(p * vec2(1.9, 1.3) + 23.0)) * 0.7) : kind == 43 ? vec3(0.03, 0.14, 0.42) : kind == 44 ? vec3(0.42, 0.43, 0.43) : vec3(0.34, 0.085, 0.05);
      c *= 0.86 + 0.18 * big + 0.12 * mid; c *= 1.0 + (fine - 0.5) * 0.45 * k1;
      if (kind != 17 && kind < 43) {
        c = mix(c, c * vec3(1.07, 1.02, 0.94), smoothstep(0.5, 0.8, mid));
        vec2 pc = floor(p / vec2(13.0, 11.0)), pf = (fract(p / vec2(13.0, 11.0)) - 0.5) * vec2(13.0, 11.0); float h3 = bhash(pc + 14.0); // Flickstellen
        if (h3 > 0.5 && k2 > 0.0) { float h1 = bhash(pc + 5.0), h2 = bhash(pc + 9.0); vec2 r = abs(mat2(cos(h1 * 3.0), sin(h1 * 3.0), -sin(h1 * 3.0), cos(h1 * 3.0)) * pf) - vec2(0.5 + 2.2 * h1, 0.4 + 1.1 * h2); float sd = max(r.x, r.y) + (vnoise(p * 2.6) - 0.5) * 0.12; c *= 1.0 - (1.0 - smoothstep(-0.04, 0.08, sd)) * (h2 > 0.75 ? -0.12 : 0.1 + 0.14 * h1) * k2; c *= 1.0 - (1.0 - smoothstep(0.02, 0.07, abs(sd))) * 0.3 * k2; }
        if (k2 > 0.0) { vec2 w = p + (vec2(vnoise(p * 2.7 + 3.0), vnoise(p * 2.7 + 40.0)) - 0.5) * 0.7; c *= 1.0 - (1.0 - smoothstep(0.0015, 0.009, abs(vnoise(w * 0.45) - 0.5))) * 0.45 * k2 * smoothstep(0.42, 0.62, big); }
      }
      slick = 1.0;
    } else if (kind == 11 || kind == 14) { // Gehwegplatten 30 cm im Verband; große Natursteinplatten
      vec3 v = kind == 11 ? laid(q, vec2(0.3, 0.3), 0.5) : laid(q, vec2(0.62 + 0.0, 0.4), 0.37); float h = bhash(v.yz);
      c = kind == 11 ? vec3(0.31, 0.3, 0.28) : mix(vec3(0.27, 0.255, 0.23), vec3(0.35, 0.31, 0.25), h); c *= mix(1.0, 0.8 + 0.4 * h, k2) * (0.86 + 0.18 * big + 0.1 * mid);
      c *= 1.0 - (1.0 - smoothstep(0.003, 0.009, v.x)) * 0.5 * k1; c *= 1.0 + (fine - 0.5) * 0.22 * k1; c *= 1.0 - 0.22 * smoothstep(0.62, 0.8, vnoise(p * 1.7 + 9.0)) * k2; slick = 0.8;
    } else if (kind == 35) { // Radweg aus rotem Betonpflaster, quer verlegt
      vec3 v = laid(q.yx, vec2(0.2, 0.1), 0.5); float h = bhash(v.yz); c = mix(vec3(0.2, 0.115, 0.095), mix(vec3(0.165, 0.1, 0.086), vec3(0.25, 0.145, 0.118), h), 0.3 + 0.7 * k2) * (0.84 + 0.2 * big + 0.12 * mid); c *= 1.0 - (1.0 - smoothstep(0.002, 0.008, v.x)) * 0.45 * k1; c *= 1.0 + (fine - 0.5) * 0.25 * k1; slick = 0.8;
    } else if (kind == 36 || kind == 37 || kind == 38) { // Zufahrten: graues und rotbraunes Rechteckpflaster, mal längs, mal im Fischgrät; Terrassen: helle Platten
      float w = bhash(floor(p / 31.0) + 7.0); vec3 v = kind == 38 ? laid(q, vec2(0.6, 0.4), 0.5) : w < 0.45 ? herring(q, 0.1) : laid(q, vec2(0.2, 0.1), 0.5); float h = bhash(v.yz);
      c = kind == 36 ? vec3(0.205, 0.203, 0.2) : kind == 37 ? mix(vec3(0.19, 0.125, 0.105), vec3(0.235, 0.16, 0.128), h) : mix(vec3(0.3, 0.282, 0.25), vec3(0.345, 0.322, 0.282), h);
      c *= mix(1.0, 0.82 + 0.36 * h, k2 * 0.8) * (0.82 + 0.2 * big + 0.16 * mid); c *= 1.0 - (1.0 - smoothstep(0.002, kind == 38 ? 0.007 : 0.008, v.x)) * 0.5 * k1; c = mix(c, vec3(0.1, 0.13, 0.055), (1.0 - smoothstep(0.0, 0.014, v.x)) * smoothstep(0.5, 0.75, mid) * 0.7 * k1); c *= 1.0 + (fine - 0.5) * 0.25 * k1; slick = 0.7;
    } else if (kind == 12 || kind == 22 || kind == 23 || kind == 19) { // Betonpflaster im Fischgrät oder Läufer; Höfe gemischt
      float z = kind == 19 ? bhash(floor(p / 26.0)) : kind == 23 ? 0.3 : 0.6;
      if (kind == 19 && z < 0.35) { c = vec3(0.15, 0.148, 0.146) * (0.84 + 0.3 * mid) * (1.0 + (fine - 0.5) * 0.4 * k1); slick = 0.9; }
      else { vec3 v = kind == 12 || kind == 22 ? herring(q, 0.1) : laid(q, vec2(0.2, 0.1), 0.5); float h = bhash(v.yz); c = kind == 22 ? vec3(0.21, 0.175, 0.16) : kind == 23 ? vec3(0.2, 0.198, 0.194) : kind == 19 && z > 0.72 ? vec3(0.26, 0.19, 0.165) : vec3(0.265, 0.255, 0.24); c *= mix(1.0, 0.76 + 0.48 * h, k2 * 0.8) * (0.84 + 0.2 * big + 0.12 * mid); c *= 1.0 - (1.0 - smoothstep(0.002, 0.008, v.x)) * 0.5 * k1; c = mix(c, vec3(0.12, 0.15, 0.06), (1.0 - smoothstep(0.0, 0.012, v.x)) * smoothstep(0.6, 0.8, mid) * 0.6 * k1); slick = 0.75; }
    } else if (kind == 13 || kind == 24 || kind == 28) { // Kopfstein: gewölbte Basaltsteine; heller Granit auf Plätzen; Kleinpflaster
      vec2 w = q + (vec2(vnoise(q * 3.0), vnoise(q * 3.0 + 19.0)) - 0.5) * 0.05; vec2 m = vec2(ca * pm.x + sa * pm.y, ca * pm.y - sa * pm.x), g = kind == 28 ? vec2(0.1, 0.095) : vec2(0.13, 0.11); float h = 0.0, dome = 0.0; int n = px > 0.025 ? 5 : 1; // mehrere Proben entlang des Pixels mitteln, weiter weg ganz glätten
      for (int i = 0; i < n; i++) { vec3 v = laid(w + m * ((float(i) + 0.5) / float(n) - 0.5), g, 0.5); h += bhash(v.yz); dome += smoothstep(0.0, 0.04, v.x); } float kw = 1.0 - smoothstep(0.1, 0.26, px); h = mix(0.5, h / float(n), kw); dome = mix(0.58, dome / float(n), kw);
      c = (kind == 24 ? mix(vec3(0.3, 0.3, 0.295), vec3(0.42, 0.405, 0.38), h) : mix(vec3(0.15, 0.148, 0.15), vec3(0.225, 0.2, 0.18), h)) * (0.82 + 0.24 * big + 0.12 * mid); c *= mix(0.8, mix(0.35, 1.12, dome), k1); slick = 0.85;
    } else if (kind == 29 || kind == 30) { // Segmentbogenpflaster: Reihen aus Kleinpflaster in Bögen quer zur Gasse; auf den Plätzen jede neunte Reihe rötlich
      float B = kind == 29 ? 1.3 : 1.9, R = B * 0.72, col = floor(q.y / B), u = q.y - (col + 0.5) * B, w = (q.x - sqrt(R * R - u * u)) / 0.105, r = floor(w), t = asin(clamp(u / R, -1.0, 1.0)) * R / 0.1 + 0.5 * mod(r, 2.0); vec2 f = vec2(fract(t), w - r), e = min(f, 1.0 - f); float rand = min(e.x * 0.1, e.y * 0.105), h = mix(0.5, bhash(vec2(floor(t) + col * 37.0, r)), 0.25 + 0.75 * kp), reihe = mod(r, 9.0);
      c = kind == 29 ? mix(vec3(0.13, 0.132, 0.14), vec3(0.215, 0.205, 0.195), h) : mix(vec3(0.14, 0.136, 0.132), vec3(0.225, 0.212, 0.196), h); if (kind == 30 && (reihe < 1.0 || abs(u) > B * 0.5 - 0.06)) c = mix(vec3(0.17, 0.125, 0.108), vec3(0.24, 0.18, 0.155), h);
      c *= 0.84 + 0.22 * big + 0.12 * mid; c *= mix(0.85, mix(0.52, 1.06, smoothstep(0.0, 0.03, rand)), k1 * kp); c *= 1.0 + (fine - 0.5) * 0.25 * k1; slick = 0.85;
    } else if (kind == 31) { // roter Klinker im Läuferverband quer zur Gasse
      vec3 v = laid(q.yx, vec2(0.21, 0.105), 0.5); float h = bhash(v.yz); c = mix(vec3(0.19, 0.105, 0.08), vec3(0.3, 0.18, 0.138), h); c = mix(vec3(0.245, 0.142, 0.109), c, 0.35 + 0.65 * k2) * (0.84 + 0.2 * big + 0.12 * mid); c *= 1.0 - (1.0 - smoothstep(0.002, 0.008, v.x)) * 0.5 * k1; c *= 1.0 + (fine - 0.5) * 0.25 * k1; slick = 0.75;
    } else if (kind == 32 || kind == 33) { // Betonplatten der Innenstadt, 30 × 20 cm: rote Mittelbahn, sonst dunkelgrau
      vec3 v = laid(q.yx, vec2(0.3, 0.2), 0.5); float h = bhash(v.yz); c = kind == 32 ? mix(vec3(0.158, 0.1, 0.086), vec3(0.226, 0.15, 0.129), h) : mix(vec3(0.158, 0.157, 0.16), vec3(0.232, 0.226, 0.22), h); c = mix(kind == 32 ? vec3(0.192, 0.125, 0.107) : vec3(0.195, 0.191, 0.19), c, 0.3 + 0.7 * k2) * (0.84 + 0.2 * big + 0.12 * mid);
      c *= 1.0 - (1.0 - smoothstep(0.003, 0.009, v.x)) * 0.5 * k1; c *= 1.0 + (fine - 0.5) * 0.22 * k1; c *= 1.0 - 0.18 * smoothstep(0.62, 0.8, vnoise(p * 1.7 + 9.0)) * k2; slick = 0.85;
    } else if (kind == 26) { // Wildpflaster: gewölbte helle Kiesel und Bruchsteine in dunklen Fugen
      vec3 v = cells(p / 0.17); c = mix(vec3(0.33, 0.32, 0.295), vec3(0.47, 0.455, 0.42), v.z) * (0.84 + 0.2 * big + 0.12 * mid); c *= mix(0.84, mix(0.3, 1.1, smoothstep(0.02, 0.24, v.y)) * (1.08 - 0.3 * v.x * v.x), k1); c = mix(c, vec3(0.13, 0.15, 0.07), smoothstep(0.62, 0.85, vnoise(p * 0.9 + 5.0)) * 0.35); slick = 0.7;
    } else if (kind == 27) { // Rheinufer: helle Schüttsteine auf der Böschung, auf flachen Stücken Kies, am Wasser nass und bemoost
      float steil = smoothstep(18.0, 70.0, vEdge.x); vec3 v = cells(p / 0.62), w = cells(p / 0.055 + 7.0);
      vec3 a = mix(vec3(0.27, 0.255, 0.225), vec3(0.44, 0.415, 0.365), v.z) * (0.84 + 0.2 * big + 0.12 * mid) * mix(0.8, mix(0.24, 1.12, smoothstep(0.02, 0.2, v.y)) * (1.1 - 0.35 * v.x * v.x), k2) * (1.0 + (fine - 0.5) * 0.35 * k1);
      vec3 b = vec3(0.36, 0.32, 0.25) * (0.82 + 0.2 * big + 0.16 * mid) * mix(0.95, (0.7 + 0.55 * w.z) * (0.7 + 0.4 * smoothstep(0.0, 0.25, w.y)), k1);
      c = mix(b, a, steil); float nass = 1.0 - smoothstep(-1.45, -0.7, vWPos.y + (mid - 0.5) * 0.5); c = mix(c, c * vec3(0.5, 0.52, 0.42), nass); c = mix(c, vec3(0.12, 0.15, 0.06), smoothstep(0.6, 0.85, vnoise(p * 0.7 + 3.0)) * 0.45 * steil * smoothstep(1.0, 3.0, vWPos.y)); slick = 0.3 + 0.5 * nass;
    } else if (kind == 39) { // Fliesen im Freibecken
      c = vec3(0.2, 0.5, 0.58) * (0.9 + 0.14 * bhash(floor(p / 0.25))); slick = 0.6;
    } else if (kind == 25) { // Schlamm unter Teichen
      c = vec3(0.1, 0.092, 0.06) * (0.7 + 0.5 * mid + 0.2 * fine); slick = 0.4;
    } else if (kind == 15) { // Gleisschotter
      c = vec3(0.23, 0.205, 0.18) * (0.8 + 0.4 * mid); vec3 v = cells(p / 0.09); c *= mix(0.9, (0.6 + 0.75 * v.z) * (0.55 + 0.5 * smoothstep(0.0, 0.3, v.y)), k1); c = mix(c, vec3(0.2, 0.13, 0.08), smoothstep(0.5, 0.9, big) * 0.35); slick = 0.2;
    } else if (kind == 20) { // Beton in Feldern
      vec3 v = laid(q, vec2(2.5, 2.5), 0.0); c = vec3(0.32, 0.315, 0.3) * (0.84 + 0.2 * big + 0.12 * mid) * (0.94 + 0.12 * bhash(v.yz)); c *= 1.0 - (1.0 - smoothstep(0.006, 0.02, v.x)) * 0.45 * k2; c *= 1.0 + (fine - 0.5) * 0.2 * k1; slick = 0.9;
    } else if (kind == 40) { // Bordstein aus Basaltlava, Stoß je Meter
      float u = vEdge.x / 80.0; c = vec3(0.3, 0.295, 0.285) * (0.86 + 0.28 * bhash(floor(vWPos.xz * 1.0 + 0.5))) * (1.0 + (fine - 0.5) * 0.3 * k1); c *= 1.0 - 0.45 * (1.0 - smoothstep(0.004, 0.014, min(fract(u), 1.0 - fract(u)))) * k1; c *= 0.72 + 0.28 * smoothstep(0.0, 110.0, vEdge.y); slick = 0.7;
    } else if (kind == 41) { // Rinne: zwei Reihen Kleinpflaster
      float u = vEdge.x / 80.0, w = vEdge.y / 255.0; float a = abs(fract(w * 2.0) - 0.5), b = abs(fract(u / 0.16 + floor(w * 2.0) * 0.5) - 0.5); c = vec3(0.17, 0.165, 0.16) * (0.75 + 0.5 * bhash(vec2(floor(u / 0.16 + floor(w * 2.0) * 0.5), floor(w * 2.0) + floor(p.x * 0.3)))); c *= 1.0 - 0.5 * max(smoothstep(0.4, 0.47, a), smoothstep(0.42, 0.48, b)) * k1; c = mix(c, vec3(0.07, 0.06, 0.05), 0.3 * mid); slick = 0.9;
    } else c = vec3(0.13, 0.115, 0.095);
    // Steht ein befestigter Belag steiler als rund 35 Grad, ist es in Wirklichkeit eine Ufer- oder Stützmauer: Bruchstein in Lagen statt Platten, unten feucht, in den Fugen Moos
    vec3 gN = normalize(cross(dFdx(vWPos), dFdy(vWPos))); float wand = 1.0 - smoothstep(0.76, 0.84, abs(gN.y));
    if (wand > 0.0 && vEdge.z < 0.5 && kind > 8 && kind < 39 && kind != 15 && kind != 16 && kind != 17 && kind != 18 && kind != 21 && kind != 25 && kind != 26 && kind != 27 && kind != 34) {
      vec2 w = vec2(abs(gN.x) > abs(gN.z) ? p.y : p.x, vWPos.y); w += (vec2(vnoise(w * 2.1), vnoise(w * 2.1 + 17.0)) - 0.5) * 0.08; vec3 v = laid(w, vec2(0.58, 0.27), 0.42); float h = bhash(v.yz);
      vec3 m = mix(vec3(0.2, 0.185, 0.165), vec3(0.34, 0.31, 0.265), h) * (0.8 + 0.3 * mid) * (1.0 + (fine - 0.5) * 0.4 * k1); m *= 1.0 - (1.0 - smoothstep(0.008, 0.026, v.x)) * 0.55 * k2;
      m = mix(m, vec3(0.1, 0.125, 0.05), smoothstep(0.58, 0.85, vnoise(w * 0.9 + 5.0)) * 0.5); c = mix(c, m, wand); slick = mix(slick, 0.2, wand);
    }
    if (uJahr > 1.5 && uJahr < 2.5 && kind > 8 && kind != 25 && kind != 39) c = leafLitter(c, mod(p, 220.0), smoothstep(0.55, 0.9, vnoise(p * 0.16 + 9.0)) * (kind == 9 ? 0.12 : 0.4), k1); // Herbstlaub auf Wegen und Höfen
    if (uJahr > 3.0 && vEdge.z < 0.5 && kind != 25 && kind != 39) { // Schnee: Wiesen und Beete voll, Plätze und Gehwege geräumt, Fahrbahnen gestreut
      float m = kind == 9 || kind == 34 || kind == 35 || kind == 43 || kind == 44 ? raeumMenge(vWPos.xz, 0.34) : kind == 41 ? 0.6 : kind < 6 || kind == 16 || kind == 21 || kind == 45 || kind == 17 ? 1.0 : kind == 6 || kind == 7 || kind == 8 || kind == 18 || kind == 15 || kind == 27 ? 0.85 : 0.5;
      vec3 alt = c; c = schneeAuf(c, p, m); slick *= 1.0 - 0.8 * clamp(length(c - alt) * 2.5, 0.0, 1.0);
    }
    float gLampe = vEdge.z; ${UNTEN}
    ${LIT}
    diffuseColor.rgb = c;
  }`);

export const markMat = bonnMat('bonn-marks', { vert: 'attribute vec2 aMark;\nvarying vec2 vMark;', assign: 'vMark = aMark;', frag: 'varying vec2 vMark;' }, /* glsl */ `
  {
    vec2 p = vWPos.xz + vec2(10000.0, 0.0); float d = length(cameraPosition - vWPos), kg = 1.0 - smoothstep(10.0, 28.0, d), slick = 0.8;
    float wear = d < 80.0 ? vnoise(p * 1.1) * 0.5 + vnoise(p * 6.3) * 0.5 : 0.5;
    vec3 c = vMark.y > 0.5 ? vec3(0.8, 0.52, 0.05) : vec3(0.8); c *= 0.74 + 0.26 * wear;
    if (d < 80.0) { float grain = bhash(floor(p * 85.0)) * 0.6 + bhash(floor(p * 31.0)) * 0.4, bare = smoothstep(0.16, -0.12, wear - 0.3 + (grain - 0.5) * 0.3 * kg); bare = max(bare, (1.0 - smoothstep(0.0, 0.03, abs(vnoise(p * 2.3 + 17.0) - 0.5))) * 0.5 * kg); c = mix(c * (1.0 - 0.2 * grain * kg), vec3(0.1, 0.105, 0.115), bare * 0.8); }
    if (uJahr > 3.0) c = schneeAuf(c, p, raeumMenge(vWPos.xz, 0.34));
    ${LIT}
    diffuseColor.rgb = c;
  }`, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

const auslagen = bildAtlas(auslagenUrl);
const pickNum = (v: string, l: readonly number[]) => l.reduceRight<string>((a, n, i) => (i === l.length - 1 ? n.toFixed(2) : `${v} == ${i} ? ${n.toFixed(2)} : ${a}`), '');
const F = (l: readonly number[]) => pickNum('st', l);

/**
 * Blick in einen Laden (`k` = Nummer in `SHOPS` + 1) durch die Scheibe an der Stelle `p` (m: ab der Ladenmitte, Höhe): Raum mit Rückwand, Seitenwänden,
 * Boden und Decke, davor die Auslage. Bilder aus `auslagen.webp` (Felder 2,4 m für Auslagen, 3,2 m für Rückwände, 8 von 512 Pixeln Rand, siehe
 * `scripts/blender/bonn_auslagen.py`). `e` = Versatz je Meter Tiefe, `D` = Abstand des Auges von der Wand; a = Anteil, der selbst leuchtet.
 */
const nums = (l: readonly number[]) => `float[${l.length}](${l.map((v) => v.toFixed(1)).join(', ')})`, ARTEN = SHOPS.map((_, i) => i + 1), f2 = (v: number) => v.toFixed(3);
const vec = (l: readonly number[]) => `vec3(${l.map((v) => v.toFixed(3)).join(', ')})`, waehle = (v: string, l: readonly (readonly number[])[]) => l.reduceRight<string>((a, c, i) => (i === l.length - 1 ? vec(c) : `${v} < ${i}.5 ? ${vec(c)} : ${a}`), '');
const LADENBLICK = /* glsl */ `
  uniform sampler2D uAuslagen;
  const float VORN[20] = ${nums(ARTEN.map(feldVorn))}, HINTEN[20] = ${nums(ARTEN.map(feldHinten))};
  vec4 bonnFeld(vec2 p, float size, float cell, vec2 gx, vec2 gy) {
    vec2 k = vec2(0.25, 0.2) * 0.96875 / size, t = vec2(fract(p.x / size), clamp(p.y / size, 0.0, 1.0));
    return textureGrad(uAuslagen, (vec2(mod(cell, 4.0), floor(cell * 0.25)) + 0.015625 + 0.96875 * t) * vec2(0.25, 0.2), gx * k, gy * k);
  }
  vec4 bonnLaden(float k, vec2 p, vec2 e, float D, float hw, float hd, float id, bool tuer, vec2 gx, vec2 gy) {
    int i = int(k + 0.5) - 1; float hin = HINTEN[i], vor = VORN[i], T = 3.4 + 2.0 * bhash(vec2(id, 3.0)), decke = hd + 0.25, ofs = 9.0 * bhash(vec2(id, 7.0)); e += vec2(lessThan(abs(e), vec2(1e-4))) * 2e-4;
    float tx = ((e.x > 0.0 ? hw : -hw) - p.x) / e.x, ty = ((e.y > 0.0 ? decke : 0.0) - p.y) / e.y, t = min(min(tx, ty), T), far = (D + t) / D, lamp = 0.0; vec2 q = p + e * t; vec3 c;
    if (ty < min(tx, T)) {
      if (e.y > 0.0) { vec2 g = abs(fract(vec2(q.x / 1.7, t / 1.3)) - 0.5); lamp = step(g.x, 0.34) * step(g.y, 0.07); c = mix(vec3(0.5, 0.49, 0.46), vec3(1.0, 0.95, 0.85), lamp); }
      else if (hin < 0.5 || hin > 2.5 && mod(hin, 2.0) < 0.5 || hin == 3.0) c = vec3(0.2, 0.125, 0.07) * (0.75 + 0.5 * bhash(vec2(floor(q.x / 0.14), floor(t / 1.1 + bhash(vec2(floor(q.x / 0.14), 1.0)))))); // Dielen
      else { vec2 g = abs(fract(vec2(q.x, t) / 0.6) - 0.5); c = vec3(0.36, 0.35, 0.33) * (max(g.x, g.y) > 0.485 ? 0.7 : 1.0); }
    } else if (tx < T) c = bonnFeld(vec2(t + ofs, q.y), 3.2, hin, gx * far * 2.0, gy * far * 2.0).rgb * 0.7;
    else c = bonnFeld(vec2(q.x + ofs, q.y), 3.2, hin, gx * far, gy * far).rgb;
    c *= 0.9 - 0.35 * t / T;
    if (!tuer) { vec2 a = p + e * 0.5; a.y -= 0.35; far = (D + 0.5) / D; vec4 v = bonnFeld(vec2(a.x + ofs, a.y), 2.4, vor, gx * far, gy * far); if (a.y < 2.4 && abs(a.x) < hw) { c = mix(c, v.rgb * (a.y < 0.0 ? 0.6 : 1.0), v.a); lamp *= 1.0 - v.a; } }
    return vec4(c, lamp);
  }`;

/**
 * Fassade: Maße je Wand als Eigenschaften, daraus Geschosse, Achsen und Fenster nach Bauweise (0 Schuppen, 1 Gründerzeit, 2 Altbau, 3 Nachkrieg,
 * 4 modern, 5 Büro, 6 Halle, 7 Kirche, 8 Prunk, 9 Glas, 10 Einfamilienhaus, 12 Gewächshaus). Alles in Metern.
 */
export const wallMat = bonnMat('bonn-walls', {
  vert: 'attribute vec4 aWall;\nattribute vec4 aLook;\nattribute vec4 aMore;\nvarying vec2 vAt;\nflat varying vec2 vDim;\nflat varying vec4 vLook;\nflat varying vec4 vMore;',
  assign: 'vColor.rgb = pow(vColor.rgb, vec3(2.2)); vAt = aWall.xy; vDim = aWall.zw; vLook = aLook; vMore = aMore;', frag: 'varying vec2 vAt;\nflat varying vec2 vDim;\nflat varying vec4 vLook;\nflat varying vec4 vMore;\nuniform sampler2D uSigns;' + LADENBLICK,
  uniforms: { uSigns: { get value() { return signTexture(); } }, uAuslagen: { get value() { return auslagen(); } } },
}, /* glsl */ `
  {
    int st = int(vLook.x + 0.5), side = int(vLook.y + 0.5);
    float seed = vLook.w / 255.0, s = vAt.x, y = vAt.y, L = vDim.x, H = vDim.y, low = vMore.x * 0.25, shopK = mod(vMore.y, 128.0), pk = vMore.w * 0.25;
    bool door = vMore.y > 127.5, street = side == 1;
    vec3 n = normalize(vWN), I = vWPos - cameraPosition, T = vec3(n.z, 0.0, -n.x);
    float d = length(I), k1 = 1.0 - smoothstep(14.0, 40.0, d), k2 = 1.0 - smoothstep(60.0, 170.0, d);
    vec2 sx1 = vec2(dFdx(s), dFdx(y)), sy1 = vec2(dFdy(s), dFdy(y)), fw2 = vec2(length(vec2(dFdx(s), dFdy(s))), length(vec2(dFdx(y), dFdy(y))));
    vec3 base = diffuseColor.rgb, c = base; float lum = dot(base, vec3(0.3, 0.6, 0.1));
    vec2 wp = vec2(s + seed * 91.0, y);
    // Geschosse und Achsen
    float fh = ${F(STOREY)}, bay = ${F(BAY)};
    float cnt = max(1.0, vLook.z); if (H / cnt < fh * 0.72 || H / cnt > fh * 1.45) cnt = max(1.0, floor((H - 0.4) / fh + 0.5));
    bool shop = shopK > 0.5 && street && H > 3.2;
    float gh = min(H - 0.2, shop ? max(3.7, H / cnt * 1.12) : cnt < 1.5 ? H - 0.35 : H / cnt * 1.04 + 0.15), up = cnt > 1.5 ? (H - gh - 0.3) / (cnt - 1.0) : fh;
    float row = y < gh ? 0.0 : 1.0 + floor((y - gh) / up), fy = y < gh ? y : y - gh - (row - 1.0) * up, rh = y < gh ? gh : up;
    float mg = st == 5 || st == 9 ? 0.25 : 0.55, nb = max(1.0, floor((L - 2.0 * mg) / bay + 0.3)), bw = (L - 2.0 * mg) / nb, a = (s - mg) / bw, col = clamp(floor(a), 0.0, nb - 1.0), px = (a - col - 0.5) * bw;
    bool has = side > 0 && st != 0 && st != 12 && L > 1.7 && rh > 2.0 && s > mg && s < L - mg;
    if (y > H) has = has && pk > 2.2 && abs((col + 0.5) * bw + mg - L * 0.5) < L * 0.5 * (1.0 - (gh + row * up - H - 0.3) / pk) - 0.7; // im Giebel nur, wo es passt
    if (low > 0.1 && (y < gh ? 0.0 : gh + (row - 1.0) * up) < low - 0.4) has = false;
    // Putz, Klinker, Naturstein
    float stain = vnoise(wp * vec2(0.13, 0.09)), grit = k1 > 0.0 ? vnoise(wp * 27.0) * 0.6 + vnoise(wp * 61.0) * 0.4 : 0.5;
    bool brick = base.r > base.g * (st == 1 ? 1.5 : 1.75) && base.r < (st == 1 ? 0.6 : 0.5) && st != 7, stone = st == 7;
    vec3 trim = st == 1 || st == 8 || st == 2 ? (brick ? vec3(0.76, 0.735, 0.68) : mix(base, vec3(0.72, 0.69, 0.62), lum > 0.6 ? 0.35 : 0.72)) : base * 0.92; // Stuckfarbe wie stuckfarbe() in fassaden.ts
    float dcol = (st == 1 || st == 2) && nb > 2.5 ? (mod(floor(vLook.w + 0.5), 2.0) > 0.5 ? 0.0 : nb - 1.0) : floor(nb * 0.5); // Achse der Haustür wie tuerAchse() dort
    if (brick && st == 1 && street && y < gh) { brick = false; c = trim * 0.94; } // Erdgeschoss in Putzquadern
    if (brick) { vec3 v = laid(wp, vec2(0.25, 0.077), 0.5); float h = bhash(v.yz); c *= mix(1.0, 0.72 + 0.56 * h, k2); c = mix(c, vec3(0.36, 0.33, 0.29), (1.0 - smoothstep(0.004, 0.01, v.x)) * 0.75 * k1); }
    else if (stone) { vec3 v = laid(wp, vec2(0.62, 0.33), 0.41); float h = bhash(v.yz); c *= mix(1.0, 0.76 + 0.48 * h, k2); c *= 1.0 - (1.0 - smoothstep(0.006, 0.018, v.x)) * 0.35 * k2; }
    else c *= 1.0 + (grit - 0.5) * 0.12 * k1;
    c *= 0.88 + 0.2 * stain;
    float wash = smoothstep(0.55, 0.9, vnoise(vec2(wp.x * 1.1, 3.0))) * vnoise(vec2(wp.x * 3.0, y * 0.35));
    c *= 1.0 - 0.16 * wash * k2;
    if (st == 13 && y > 0.36 && !(shop && y < gh) && !(seed > 0.38 && seed < 0.52 && y < gh && cnt > 1.5)) { // Fachwerk: Schwellen, Riegel, Stiele neben den Fenstern, Streben an den Ecken; mancher Erdgeschossputz verdeckt es
      vec3 holz = seed < 0.62 ? vec3(0.03, 0.028, 0.027) : seed < 0.86 ? vec3(0.075, 0.048, 0.03) : vec3(0.15, 0.04, 0.03);
      float ux = min(s, L - s), dF = 0.53, sF = (row < 0.5 ? 0.2 : 0.0) + 0.86, w1 = mg + bw * 0.5 - (has ? dF : 0.0), y0 = row < 0.5 ? 0.36 : 0.0, feld = bhash(vec2(floor(seed * 255.0 + 0.5) + col, row * 3.0 + 1.0));
      float b = min(min(abs(abs(px) - bw * 0.5) - 0.07, ux - 0.17), min(has ? abs(abs(px) - dF) - 0.07 : abs(px) - 0.07, 9.0)); // Stiele
      b = min(b, min(fy - y0, rh - fy) - 0.13); // Schwelle und Rähm
      b = min(b, has ? min(abs(fy - sF + 0.08), abs(fy - sF - 1.24)) - 0.06 : abs(fy - y0 - (rh - y0) * 0.52) - 0.06); // Brust- und Sturzriegel
      if (ux < w1 && w1 > 0.45) { vec2 dir = normalize(vec2(-(w1 - 0.2), (rh - y0) * 0.86)); vec2 v = vec2(ux - w1, fy - y0 - 0.1); b = min(b, abs(v.x * dir.y - v.y * dir.x) - 0.065); } // Strebe vom Fuß der Wand zur Ecke
      if (has && feld > 0.62 && row > 0.5 && fy < sF - 0.08 && abs(px) < dF) { float hh = (sF - 0.21) * 0.5; vec2 v = vec2(abs(px) / (dF - 0.05), abs(fy - 0.13 - hh) / hh); b = min(b, abs(v.x - v.y) * hh * 0.75 - 0.05); } // Andreaskreuz in der Brüstung
      if (pk > 0.8 && y > H - 0.4) b = min(b, (H + pk * (1.0 - abs(s - L * 0.5) / (L * 0.5)) - y) * 0.75 - 0.2); // Ortgang
      float af = max(fw2.x, fw2.y) * 0.8 + 0.004, m = 1.0 - smoothstep(-af, af, b);
      c = mix(c * (1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.05, b)) * k1), holz * (0.75 + 0.5 * vnoise(wp * vec2(9.0, 7.0))) * (1.0 + 0.6 * smoothstep(-0.02, 0.0, b) * k1), m);
    }
    bool ornate = (st == 1 || st == 8) && street;
    if (ornate) { // Gurtgesimse, Putzquader im Erdgeschoss, Ecklisenen
      if (row < 0.5 && !brick) c *= 1.0 - (1.0 - smoothstep(0.012, 0.03, abs(fract(y / 0.42) - 0.5) * 0.42)) * 0.32 * k2;
      float g0 = min(abs(y - gh), abs(y - gh - floor((y - gh) / up + 0.5) * up)); float band = row > 0.5 && y < H - 0.2 && (st == 8 || row < 1.5 || seed > 0.5) ? g0 : abs(y - gh);
      if (band < 0.13) c = trim * (0.92 + 0.2 * smoothstep(-0.13, 0.13, y - gh)); else if (y < gh && gh - y < 0.24) c *= 0.72;
      if (min(s, L - s) < 0.4 && y > 0.6) { c = trim * (1.0 - (1.0 - smoothstep(0.01, 0.025, abs(fract(y / 0.38) - 0.5) * 0.38)) * 0.28 * k2); }
    }
    if (st == 5 && !brick) c *= 1.0 - (1.0 - smoothstep(0.006, 0.02, min(abs(fract(s / (bw * 2.0)) - 0.5) * bw * 2.0, abs(fy - 0.05)))) * 0.3 * k2;
    if (st == 6) { c *= 1.0 + 0.16 * sin(s * 24.0) * (1.0 - smoothstep(0.08, 0.2, fw2.x)); }
    if (st == 0) { vec3 v = vec3(abs(fract(s / 0.16) - 0.5) * 0.16, floor(s / 0.16), 0.0); if (seed > 0.55) c = mix(c, vec3(0.19, 0.125, 0.075) * (0.75 + 0.5 * bhash(v.yy)), 0.8) * (1.0 - (1.0 - smoothstep(0.004, 0.012, 0.08 - v.x)) * 0.0); }
    float plinth = st == 0 || st == 6 || st == 9 ? 0.0 : st == 1 || st == 8 ? 0.62 : 0.36; // Sockel
    if (y < plinth && !shop) c = brick ? c * 0.75 : mix(vec3(0.2, 0.19, 0.18), base, 0.22) * (0.9 + 0.2 * stain);

    float wet = 0.0, id = bhash(vec2(col + seed * 57.0, row * 7.0 + floor(vWPos.x * 0.02))), glass = 0.0; vec3 inner = vec3(0.0), glow = vec3(0.0); vec2 rc = vec2(0.0);
    float eve = uHour < 12.0 ? uHour + 24.0 : uHour, home = eve > 23.5 ? 0.12 : eve > 22.0 ? 0.35 : 0.58;
    vec2 eye = vec2(dot(I, T), I.y) / max(dot(I, -n), 0.04);
    float R = ${f2(LADEN.rand)}, E = ${f2(LADEN.eingang)}, mz = floor(vMore.z + 0.5), un = max(1.0, mod(mz, 16.0)), va = floor(mz / 16.0), ein = shop && door && (L - 2.0 * R - E) / un > 3.6 ? (mod(floor(vLook.w + 0.5), 2.0) > 0.5 ? -1.0 : 1.0) : 0.0, la = R + (ein < 0.0 ? E : 0.0), lb = L - R - (ein > 0.0 ? E : 0.0); // Einteilung wie laeden(), scheiben() und gestalt() in laden.ts
    if (shop && y < gh && ein != 0.0 && s > R && s < L - R && (s < la || s > lb)) { // Eingang zu den Wohnungen
      float ds = s - (ein < 0.0 ? R : lb) - E * 0.5, ho = min(2.3, gh - 0.5); c = mix(c, trim, 0.25);
      if (abs(ds) < 0.62 && y < ho + 0.1) { c = trim * 0.8; if (abs(ds) < 0.52 && y < ho) { vec3 blatt = seed < 0.3 ? vec3(0.09, 0.045, 0.022) : seed < 0.55 ? vec3(0.05, 0.055, 0.06) : seed < 0.8 ? vec3(0.5, 0.49, 0.46) : vec3(0.04, 0.09, 0.07); c = blatt; float f = min(min(0.52 - abs(ds), ho - y), y); if (f < 0.07) c *= 0.75; else if (y > 1.05 && abs(ds) < 0.36 && y < ho - 0.16) { glass = 1.0; inner = vec3(0.035); glow += vec3(0.5, 0.4, 0.26) * 0.35; } } }
    } else if (shop && y < gh && s > la && s < lb) { // Laden: Sockel, Schaufenster zwischen Pfeilern, Schild
      float uw = (lb - la) / un, ui = clamp(floor((s - la) / uw), 0.0, un - 1.0), us = s - la - (ui + 0.5) * uw, iw = uw - 2.0 * ${f2(LADEN.pfeiler)}, pn = max(uw < 3.0 ? 1.0 : 2.0, floor(iw / ${f2(LADEN.scheibe)} + 0.5)), pw = iw / pn, pc = clamp(floor(us / pw + pn * 0.5), 0.0, pn - 1.0), qx = us + iw * 0.5 - (pc + 0.5) * pw;
      float kenn = mod(va * 3.0 + shopK * 5.0, 8.0), sart = mod(va * 7.0 + shopK, 4.0), rahm = mod(va * 5.0 + shopK * 3.0, 4.0), id = va + ui * 3.0 + seed * 41.0;
      vec3 sig = shopK == 7.0 ? ${vec(kennfarbe(7, 0))} : shopK == 9.0 ? ${vec(kennfarbe(9, 0))} : shopK == 14.0 ? ${vec(kennfarbe(14, 0))} : ${waehle('kenn', KENNFARBE)}, fr = ${waehle('rahm', RAHMEN)};
      float band0 = gh - ${f2(LADEN.band)}, hd = min(band0 - 0.12, ${f2(LADEN.hoch)}), sill = hd * ${f2(BRUESTUNG)}; bool dr = pc == floor(pn * 0.5), nische = dr && mod(va * 3.0 + shopK, 5.0) < 1.5; if (dr) sill = 0.04;
      vec3 putz = mix(c, trim, 0.35); bool offen = eve < (shopK == 4.0 || shopK == 20.0 ? 25.0 : 21.0);
      if (y > band0 && y < gh - ${f2(LADEN.bandOben)}) {
        float tw = min(uw - 0.7, ${f2(LADEN.schrift)}), cell = (shopK - 1.0) * ${PER_KIND}.0 + mod(va, 8.0), an = eve < 23.0 ? 1.0 : 0.35; bool feld = sart < 0.5 || sart > 2.5 || sart > 1.5 && abs(us) < tw * 0.5 + 0.2; if (sart > 2.5) sig = shopK == 7.0 ? sig : vec3(0.028, 0.03, 0.034);
        c = feld && abs(us) < uw * 0.5 - 0.02 ? sig * (0.9 + 0.2 * smoothstep(band0, gh, y)) : putz; if (feld) glow += sig * 0.4 * an;
        vec3 ink = shopK == 7.0 ? vec3(0.55, 0.02, 0.02) : dot(feld ? sig : putz, vec3(0.33)) > 0.3 ? (feld ? vec3(0.04) : min(sig * 0.8, vec3(0.3))) : vec3(0.85, 0.82, 0.74);
        vec2 sc = vec2(1.0 / (tw * ${SIGN_COLS}.0), -8.0 / (tw * ${SIGN_ROWS}.0)), ab = vec2(1.0) / vec2(${SIGN_COLS}.0, ${SIGN_ROWS}.0), eck = vec2(mod(cell, ${SIGN_COLS}.0), floor(cell / ${SIGN_COLS}.0));
        for (int k = 0; k < 2; k++) { // erst der Schatten der Buchstaben, dann die Schrift
          vec2 tp = vec2((us + (k == 0 ? -0.025 : 0.0)) / tw, (band0 + 0.32 - y - (k == 0 ? 0.03 : 0.0)) / (tw / 8.0)) + 0.5; if (tp.x <= 0.0 || tp.x >= 1.0 || tp.y <= 0.0 || tp.y >= 1.0) continue; float tx = textureGrad(uSigns, (eck + tp) * ab, sx1 * sc, sy1 * sc).r;
          if (k == 0) c *= 1.0 - 0.45 * tx; else { c = mix(c, ink, tx); glow = mix(glow, ink * 0.9 * an, tx); }
        }
      } else if (abs(us) > iw * 0.5) c = rahm > 2.5 ? fr * 1.6 : putz;
      else if (y < hd && y > sill) {
        float ob = hd > ${f2(OBERLICHT.ab)} ? hd * ${f2(OBERLICHT.bei)} : 99.0;
        if (abs(qx) > pw * 0.5 - 0.04 || y > hd - 0.05 || y < sill + 0.05 || abs(y - ob) < 0.03) c = fr;
        else {
          glass = 1.0; vec2 q = vec2(us, y), e = eye; float D = max(dot(I, -n), 0.05), tief = 0.0; inner = vec3(-1.0);
          if (nische) { // zurückgesetzter Eingang: Seitenscheiben, Fußmatte, Tür in 0,9 m Tiefe
            float nx = ((e.x > 0.0 ? pw * 0.5 : -pw * 0.5) - qx) / (abs(e.x) < 1e-3 ? 1e-3 : e.x), ny = ((e.y > 0.0 ? hd : 0.02) - y) / (abs(e.y) < 1e-3 ? 1e-3 : e.y), nt = min(nx, ny);
            if (nt < 0.9) { glass = 0.0; c = ny < nx ? (e.y > 0.0 ? vec3(0.4) : vec3(0.05, 0.05, 0.055)) : mix(fr, vec3(0.14, 0.13, 0.12), 0.6) * (abs(nt - 0.45) > 0.4 ? 0.5 : 1.0); c *= 1.0 - 0.45 * nt; if (e.y > 0.0 && ny < nx && length(vec2(qx + e.x * nt, nt - 0.45)) < 0.09) glow += vec3(1.6, 1.4, 1.0); glow += c * 0.5 * (offen ? 1.0 : 0.3); }
            else { tief = 0.9; q += e * 0.9; }
          }
          if (glass > 0.0) {
            float tq = qx + e.x * tief; bool blattrand = dr && (abs(tq) > pw * 0.5 - 0.11 || q.y < 0.14 || abs(q.y - min(hd, ob) + 0.05) < 0.05 || pw > 1.55 && abs(tq) < 0.045);
            if (blattrand) { glass = 0.0; c = fr * (1.0 - 0.25 * tief); }
            else if (dr && abs(abs(tq) - (pw > 1.55 ? 0.1 : pw * 0.5 - 0.2)) < 0.016 && abs(q.y - 1.15) < 0.35) { glass = 0.0; c = vec3(0.42); }
            else {
              vec4 raum = bonnLaden(shopK, q, e, D + tief, uw * 0.5 - 0.1, hd, id, dr, sx1, sy1); inner = raum.rgb; glow += (vec3(1.0, 0.92, 0.78) * (inner * 1.7 + 0.03) + raum.a * 1.1) * (offen ? 1.0 : 0.22);
              float zettel = bhash(vec2(pc + id, 5.0)); bool angebot = !dr && zettel < 0.17 && (shopK == 1.0 || shopK == 3.0 || shopK == 10.0 || shopK == 17.0 || shopK == 18.0) && offen;
              vec2 pl = vec2(qx - (zettel - 0.085) * 3.0, y - 1.62); if (angebot && abs(pl.x) < 0.22 && abs(pl.y) < 0.3) { // Rabattplakat an der Scheibe
                bool weiss = abs(length(pl - vec2(-0.07, 0.08)) - 0.045) < 0.017 || abs(length(pl - vec2(0.07, -0.08)) - 0.045) < 0.017 || abs(pl.x * 0.8 - pl.y * 0.6) < 0.016 && length(pl) < 0.16; inner = weiss ? vec3(0.75) : vec3(0.55, 0.03, 0.03); }
              vec2 oe = vec2(tq - pw * 0.24, q.y - 1.5); if (dr && tief == 0.0 && abs(oe.x) < 0.075 && abs(oe.y) < 0.11) inner = abs(oe.x) < 0.055 && mod(oe.y, 0.03) < 0.009 ? vec3(0.2) : vec3(0.72); // Öffnungszeiten
            }
          }
        }
      } else if (y <= sill) c = dr ? vec3(0.1) : rahm < 1.5 ? fr * 1.25 + 0.02 : rahm < 2.5 ? fr * (abs(abs(qx) - pw * 0.42) < 0.02 || abs(abs(y - sill * 0.55) - sill * 0.32) < 0.02 ? 0.55 : 1.1) : vec3(0.2, 0.19, 0.18);
      else c = putz * 0.86;
    } else if (has) {
      float ww = ${F(FENSTER.w)}, sill = ${F(FENSTER.sill)}, wh = ${F(FENSTER.h)};
      bool mitte = door && street && col == dcol, klein = !mitte && (st == 4 ? mod(col * 2.0 + floor(vLook.w + 0.5), 5.0) < 1.5 : (st == 3 || st == 10) && nb > 1.5 && mod(col * 3.0 + floor(floor(vLook.w + 0.5) * 0.25), 5.0) < 0.5), stair = mitte && st == 3 && row > 0.5 && nb > 2.5; // wie kleinSpalte() in fassaden.ts
      if (klein) { if (st == 4) { ww = 1.1; sill = 0.9; wh = 1.45; } else { ww = 0.74; sill = 1.26; wh = 0.98; } }
      if (row < 0.5) sill += st == 1 || st == 8 ? 0.55 : 0.2;
      if (st == 5) ww = bw - 0.09; if (st == 9) ww = bw - 0.06; if (st == 7) wh = min(5.2, rh * 0.62);
      ww = min(ww, bw - 0.3); if (st == 5 || st == 9) ww = bw - 0.08; wh = min(wh, rh - sill - 0.28);
      if (stair) { ww = min(1.3, bw - 0.3); sill = 0.0; wh = rh - (row > cnt - 1.5 ? 0.4 : 0.0); } // Treppenhausband
      bool isDoor = door && street && row < 0.5 && col == dcol && st != 7;
      if (isDoor) { ww = min(bw - 0.2, st == 1 || st == 8 ? 1.5 : 1.1); sill = 0.0; wh = min(rh - 0.35, st == 1 || st == 8 ? 2.9 : 2.25); }
      if (st == 7 && door && street && row < 0.5 && col == floor(nb * 0.5)) { isDoor = true; ww = 2.2; sill = 0.0; wh = min(4.2, rh - 0.5); }
      bool arch = st == 7 || ((st == 1 || st == 8) && (row < 0.5 ? seed < 0.4 : row > cnt - 1.5 && seed > 0.7));
      vec2 hf = vec2(ww, wh) * 0.5, q = vec2(px, fy - sill - hf.y); float r = hf.x;
      #define EDGE(v) (stair ? hf.x - abs((v).x) : arch && (v).y > hf.y - r ? r - length((v) - vec2(0.0, hf.y - r)) : min(hf.x - abs((v).x), hf.y - abs((v).y)))
      float e = wh < 0.7 ? -1.0 : EDGE(q), aa = max(fw2.x, fw2.y), far = smoothstep(0.35, 0.9, aa);
      if (ornate || st == 2 || (st == 10 && seed > 0.6)) { // Faschen, Fensterbank, Verdachung
        float fr = st == 2 || st == 10 ? 0.11 : 0.17; if (e < 0.0 && e > -fr) c = trim * (e < -fr + 0.02 ? 0.8 : 1.0);
        if (abs(q.x) < hf.x + fr + 0.06 && q.y > -hf.y - 0.15 && q.y < -hf.y) c = trim * 1.04; if (abs(q.x) < hf.x + fr + 0.04 && q.y > -hf.y - 0.24 && q.y < -hf.y - 0.15) c *= 0.7;
        if (ornate && !arch && row > 0.5 && row < cnt - 0.5) { float v = q.y - hf.y; if (abs(q.x) < hf.x + 0.3) { if (v > 0.3 && v < 0.46) c = trim * 1.05; else if (v > 0.17 && v < 0.3) c *= v > 0.24 ? 0.66 : 0.86; } if (seed < 0.3 && row < 1.5 && v > 0.46 && v < 0.46 + (hf.x + 0.3 - abs(q.x)) * 0.45) c = trim * 0.94; }
      } else if (e < 0.0 && q.y < -hf.y && q.y > -hf.y - 0.06 && abs(q.x) < hf.x + 0.06) c = vec3(0.4, 0.4, 0.39);
      if ((st == 2 && seed > 0.55 || st == 13 && seed > 0.35) && !isDoor && street) { float sx = abs(q.x) - hf.x - 0.14; if (sx > 0.0 && sx < ww * 0.5 && abs(q.y) < hf.y && px * sign(px) < bw * 0.5) c = (seed > 0.8 || st == 13 ? vec3(0.05, 0.12, 0.07) : vec3(0.16, 0.08, 0.05)) * (0.7 + 0.5 * step(0.35, fract(q.y / 0.07))); } // Klappläden
      if (e > 0.0) {
        float sunk = (st == 9 ? 0.02 : st == 5 ? 0.12 : st == 7 ? 0.4 : isDoor ? 0.28 : 0.17) * (1.0 - smoothstep(60.0, 110.0, d)); vec2 v = q + sunk * eye; float e2 = EDGE(v);
        if (e2 < 0.0) c = c * (v.y > hf.y - 0.02 ? 0.42 : v.y < -hf.y ? 1.05 : 0.66); // Laibung
        else if (isDoor) {
          vec3 dc = st == 7 ? vec3(0.09, 0.055, 0.03) : seed < 0.25 ? vec3(0.1, 0.05, 0.025) : seed < 0.45 ? vec3(0.03, 0.08, 0.05) : seed < 0.6 ? vec3(0.03, 0.05, 0.1) : seed < 0.75 ? vec3(0.22, 0.22, 0.21) : vec3(0.13, 0.03, 0.025);
          float top = hf.y - v.y, mx = abs(abs(v.x) - hf.x * 0.5); c = dc * (0.85 + 0.3 * step(0.09, mx) * step(0.0, fract(v.y * 0.9) - 0.12)); if (e2 < 0.07 || abs(v.x) < 0.012) c = dc * 0.55; if (wh > 2.5 && top < 0.75) { glass = e2 > 0.08 && top < 0.68 ? 1.0 : 0.0; glow += vec3(1.0, 0.8, 0.55) * 0.5; } if (length(v - vec2(0.12, -hf.y + 1.05)) < 0.035) c = vec3(0.5, 0.42, 0.25);
        } else {
          vec3 fr = st == 5 || st == 9 || st == 4 ? (seed < 0.6 ? vec3(0.06, 0.063, 0.068) : vec3(0.4)) : st == 7 ? vec3(0.08) : seed < 0.12 ? vec3(0.13, 0.07, 0.035) : vec3(0.68, 0.68, 0.66); float fb = st == 9 ? 0.03 : 0.065, bar = e2; // Rahmen, Kämpfer und Sprossen
          if (st == 1 || st == 8 || st == 2 || st == 13) { bar = min(bar, abs(v.x) + 0.02); if (wh > 1.6) bar = min(bar, abs(v.y - hf.y * 0.42) + 0.015); if (st == 8 || st == 13 || (st == 2 && seed < 0.4)) bar = min(bar, abs(fract((v.y + hf.y) / 0.5) - 0.5) * 0.5 + 0.045); }
          else if (stair) bar = min(bar, seed < 0.5 ? min(abs(fract(v.x / 0.186) - 0.5) * 0.186, abs(fract((v.y + hf.y) / 0.187) - 0.5) * 0.187) + 0.05 : min(abs(v.x), abs(fract((v.y + hf.y) / 0.93) - 0.5) * 0.93) + 0.03);
          else if (st == 3 || st == 10 || st == 4) { if (ww > 1.2) bar = min(bar, abs(v.x - (id < 0.5 ? 0.0 : hf.x * 0.34)) + 0.02); }
          else if (st == 5) bar = min(bar, abs(v.y - hf.y * 0.45) + 0.03); else if (st == 6) bar = min(bar, abs(fract(v.x / 1.05) - 0.5) * 1.05 + 0.02); else if (st == 7) { bar = min(bar, abs(v.x) + 0.0); bar = min(bar, abs(fract(v.y / 0.55) - 0.5) * 0.55 + 0.05); }
          float fm = (1.0 - smoothstep(fb - aa * 0.7, fb + aa * 0.7, bar)) * (1.0 - far * 0.6);
          bool shut = (st == 3 || st == 10) && !stair && fract(id * 7.7) < 0.3; float roll = shut ? hf.y * (1.0 - 2.0 * fract(id * 23.0) * 0.8) : 9.0; // Rollladen
          if (v.y > roll) { c = vec3(0.5, 0.5, 0.47) * (0.75 + 0.35 * smoothstep(0.0, 0.7, fract(v.y / 0.055)) * k1 + 0.15 * (1.0 - k1)); }
          else {
            glass = 1.0 - fm; bool lit = fract(id * 13.1) < (st == 5 || st == 9 ? 0.14 : st == 7 ? 0.0 : home);
            vec2 w = v + 0.75 * eye; float cur = fract(id * 5.3), edge = abs(w.x) - hf.x * (0.35 + 0.5 * fract(id * 3.7)); vec3 cl = cur < 0.6 ? vec3(0.42, 0.4, 0.36) : cur < 0.8 ? vec3(0.35, 0.25, 0.17) : vec3(0.24, 0.29, 0.33);
            inner = vec3(0.028, 0.027, 0.026) * (1.0 + smoothstep(-hf.y, hf.y, -w.y)); bool cloth = (st < 5 || st == 10 || st == 8 || st == 13) && edge > 0.0 && cur < 0.85; if (cloth) inner = cl * (0.5 + 0.18 * sin(w.x * 42.0)) * 0.5; if (st == 5 && fract(id * 9.1) < 0.35 && v.y > hf.y * (1.0 - 2.0 * fract(id * 17.0))) inner = vec3(0.3, 0.3, 0.29) * (0.6 + 0.4 * step(0.4, fract(v.y / 0.05)));
            if (st == 7) { vec2 g = floor(v / 0.16); float h = bhash(g); inner = (h < 0.3 ? vec3(0.05, 0.06, 0.2) : h < 0.55 ? vec3(0.2, 0.03, 0.03) : h < 0.75 ? vec3(0.2, 0.14, 0.02) : vec3(0.03, 0.12, 0.07)) * 0.5; }
            if (lit) { vec3 lc = fract(id * 31.0) < 0.75 ? vec3(1.0, 0.72, 0.42) : fract(id * 31.0) < 0.9 ? vec3(0.95, 0.88, 0.75) : vec3(0.5, 0.62, 1.0); glow += lc * (cloth ? 0.55 : 0.85) * (0.55 + 0.45 * smoothstep(-hf.y * 1.4, hf.y, w.y)) * glass; }
            c = mix(inner, fr * (0.85 + 0.2 * smoothstep(-0.03, 0.03, v.y - hf.y + fb)), fm);
          }
        }
        if (st == 9 || far > 0.0) c = mix(c, base * 0.45, far * 0.35);
      }
    } else if (st == 0 && door && y < min(2.25, H - 0.2) && abs(fract((s - (L - min(2.9 * max(1.0, floor((L - 0.1) / 2.9 + 0.1)), L - 0.1)) * 0.5) / min(2.9, (L - 0.1) / max(1.0, floor((L - 0.1) / 2.9 + 0.1)))) - 0.5) < 0.43 && abs(s - L * 0.5) < L * 0.5 - 0.1) { // wie garagen() in fassaden.ts
       c = mix(vec3(0.5, 0.51, 0.5), vec3(0.18, 0.12, 0.08), step(0.6, seed)) * (0.8 + 0.25 * step(0.12, fract(y / 0.42))); } // Garagentor
    else if (st == 6 && door && y < 4.2 && abs(s - L * 0.5) < 2.0) c = vec3(0.24, 0.27, 0.3) * (0.75 + 0.35 * step(0.15, fract(y / 0.55)));
    else if (st == 12) { vec2 g = vec2(s / 0.8, y / 1.1), f = abs(fract(g) - 0.5); if (max(f.x, f.y) > 0.46) c = vec3(0.6, 0.62, 0.62); else { glass = 1.0; inner = mix(vec3(0.05, 0.12, 0.035), vec3(0.1, 0.11, 0.1), smoothstep(0.3, 2.6, y + vnoise(wp * 1.7) * 1.4)); } }
    // Glas: Spiegelbild des Himmels
    if (glass > 0.0) {
      vec3 V = I / max(d, 0.01), wob = vec3(0.0); wob = (vec3(bhash(vec2(col, row) + 3.0), bhash(vec2(col, row) + 8.0), bhash(vec2(col, row) + 17.0)) - 0.5) * 0.03; vec3 R = reflect(V, normalize(n + wob)); float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(-V, n), 0.0, 1.0), 5.0);
      if (shop && y < gh) c = inner; else if (st == 12) c = inner;
      float city = 1.0 - smoothstep(0.02, 0.22, R.y - 0.12 + (vnoise(vec2(R.x, R.z) * 9.0 + col) - 0.5) * 0.14); vec3 sk = mix(skyReflect(R), vec3(0.11, 0.105, 0.095) * (0.4 + 0.6 * (1.0 - uNight)), city * 0.75);
      gRefl += sk * glass * mix(fr, 0.2, st == 9 || st == 5 ? 0.5 : 0.18) * (1.0 - 0.7 * uNight); c *= 1.0 - 0.2 * glass;
    }
    gGlow += glow;
    // Schatten: am Fuß und unter der Traufe
    c *= 0.7 + 0.3 * smoothstep(0.0, 1.6, y); if (y < H + 0.1) c *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.7, H - y)) * step(0.5, float(side));
    float lp = bonnLight(vWPos.xz + n.xz * 2.2).x; gGlow += vec3(1.0, 0.85, 0.66) * min(c, vec3(0.6)) * lp * 1.5 * exp(-pow(max(0.0, y - 3.5) / 4.0, 2.0)) * (1.0 - glass);
    c *= mix(1.0, 0.82, uWet);
    diffuseColor.rgb = c;
  }`, { vertexColors: true });

export const roofMat = bonnMat('bonn-roofs', { vert: 'attribute vec2 aRoof;\nattribute vec4 aSort;\nvarying vec2 vRoof;\nflat varying vec4 vSort;', assign: 'vColor.rgb = pow(vColor.rgb, vec3(2.2));\nvRoof = aRoof;\nvSort = aSort;', frag: 'varying vec2 vRoof;\nflat varying vec4 vSort;' }, /* glsl */ `
  {
    int so = int(vSort.x + 0.5); float seed = vSort.y / 255.0, d = length(cameraPosition - vWPos), k1 = 1.0 - smoothstep(18.0, 55.0, d), k2 = 1.0 - smoothstep(70.0, 230.0, d), u = vRoof.x, v = vRoof.y;
    vec3 c = diffuseColor.rgb; vec2 p = vWPos.xz + vec2(10000.0, 0.0); float blot = vnoise(p * 0.33 + seed * 40.0), slick = 0.4;
    vec2 aa = vec2(length(vec2(dFdx(u), dFdy(u))), length(vec2(dFdx(v), dFdy(v))));
    if (so == 0) { // flach: Kies, Bitumen oder Gründach
      float fine = bhash(floor(p * 9.0)); if (seed < 0.45) c = vec3(0.3, 0.285, 0.26) * (0.86 + 0.28 * mix(0.5, fine, k1)); else if (seed < 0.8) { float ln = floor(u / 1.05); c = (seed < 0.6 ? vec3(0.13, 0.135, 0.145) : vec3(0.36, 0.36, 0.35)) * (0.9 + 0.2 * bhash(vec2(ln, floor(v / 7.0)))) * (1.0 - 0.4 * step(fract(u / 1.05), 0.05) * k2); } else c = mix(vec3(0.11, 0.17, 0.065), vec3(0.25, 0.22, 0.1), smoothstep(0.35, 0.8, vnoise(p * 0.9 + 11.0))) * (0.8 + 0.4 * mix(0.5, fine, k1));
      c *= 0.8 + 0.4 * blot; slick = 1.0;
    } else if (so == 1) { // Ziegel: Reihen 34 cm, Pfannen 21 cm gewölbt
      float r = floor(v / 0.34), fv = fract(v / 0.34), fu = fract(u / 0.21 + mod(r, 2.0) * 0.0), h = bhash(vec2(floor(u / 0.21), r)); c *= mix(1.0, 0.78 + 0.44 * h, k2) * (0.82 + 0.32 * blot);
      c *= 1.0 - (0.32 * smoothstep(0.75, 1.0, fv) * k2) * (1.0 - smoothstep(0.1, 0.3, aa.y)); c *= 1.0 + 0.3 * sin(fu * 6.283) * k1 * (1.0 - smoothstep(0.04, 0.1, aa.x)); c = mix(c, vec3(0.12, 0.13, 0.07), smoothstep(0.62, 0.85, vnoise(p * 0.8 + 5.0)) * 0.4);
    } else if (so == 2) { // Schiefer
      float r = floor(v / 0.2), fv = fract(v / 0.2), uu = u / 0.26 + mod(r, 2.0) * 0.5, h = bhash(vec2(floor(uu), r)); c *= mix(1.0, 0.7 + 0.6 * h, k2) * (0.85 + 0.3 * blot); c *= 1.0 - 0.35 * max(smoothstep(0.82, 1.0, fv), 1.0 - smoothstep(0.0, 0.05, abs(fract(uu) - 0.5) < 0.46 ? 0.1 : 0.0)) * k1; slick = 1.2;
    } else if (so == 3) { c *= 0.9 + 0.2 * blot; float f = abs(fract(u / 0.55) - 0.5); c *= 1.0 + (smoothstep(0.44, 0.47, f) * 0.35 - smoothstep(0.40, 0.44, f) * 0.3) * k2; slick = 1.2; }
    else if (so == 4) { vec2 f = abs(fract(vec2(u / 0.8, v / 1.5)) - 0.5); float b = step(0.46, max(f.x, f.y)); vec3 V = normalize(vWPos - cameraPosition); c = mix(vec3(0.06, 0.1, 0.06), vec3(0.55), b); gRefl += skyReflect(reflect(V, normalize(vWN))) * 0.3 * (1.0 - b) * (1.0 - 0.7 * uNight); gGlow += vec3(1.0, 0.85, 0.6) * 0.12 * (1.0 - b); }
    else if (so == 6) { vec3 b = laid(vec2(u, v), vec2(0.25, 0.077), 0.5); if (c.r > c.g * 1.4) { c *= mix(1.0, 0.75 + 0.5 * bhash(b.yz), k2); c = mix(c, vec3(0.34, 0.31, 0.27), (1.0 - smoothstep(0.004, 0.01, b.x)) * 0.7 * k1); } c *= 0.8 + 0.3 * blot; }
    else c *= 0.9 + 0.15 * blot;
    if ((so == 1 || so == 2) && vSort.w > 90.0 && v > 1.1 && v < 4.4) { // Dachfenster in lockerer Folge
      float cell = floor(u / 3.4), h = bhash(vec2(cell, seed * 77.0 + floor(vWPos.y * 0.0))); vec2 q = vec2((fract(u / 3.4) - 0.5) * 3.4, v - 2.4); 
      if (h > 0.62) { vec2 e = vec2(0.42, 0.62) - abs(q); float m = min(e.x, e.y); if (m > 0.0) { if (m < 0.07) c = vec3(0.07, 0.072, 0.075); else { vec3 V = normalize(vWPos - cameraPosition); c = vec3(0.03); vec3 sr = skyReflect(reflect(V, normalize(vWN))); gRefl += mix(sr, vec3(dot(sr, vec3(0.33))), 0.6) * 0.2 * (1.0 - 0.7 * uNight); gGlow += vec3(1.0, 0.75, 0.45) * step(0.75, h) * 0.7; } } }
    }
    if (uJahr > 3.0 && so != 4) { c = schneeAuf(c, p, smoothstep(0.2, 0.62, vWN.y)); slick *= 1.0 - schneeDecke(); }
    c *= mix(1.0, 0.72, uWet); gWet += wetSheen(vWPos, uWet * 0.12 * slick * (1.0 - 0.6 * uNight), HORIZON_C);
    diffuseColor.rgb = c;
  }`, { vertexColors: true });

export const partMat = bonnMat('bonn-parts', { vert: 'attribute vec4 aPart;\nattribute vec2 aUv;\nflat varying vec2 vPart;\nvarying vec3 vPv;', assign: 'vColor.rgb = pow(vColor.rgb, vec3(2.2));\nvPart = aPart.xy;\nvPv = vec3(aUv, aPart.w);', frag: 'flat varying vec2 vPart;\nvarying vec3 vPv;' }, /* glsl */ `
  {
    int kd = int(vPart.x + 0.5); float d = length(cameraPosition - vWPos), k1 = 1.0 - smoothstep(14.0, 40.0, d), k2 = 1.0 - smoothstep(50.0, 150.0, d), slick = 0.5, u = vPv.x, v = vPv.y;
    vec2 p = vWPos.xz + vec2(10000.0, 0.0); vec3 c = diffuseColor.rgb; float blot = vnoise(vec2(u, v) * 0.6 + p.x * 0.01), fine = k1 > 0.0 ? vnoise(vec2(u, v) * 29.0) : 0.5, aa = length(vec2(dFdx(u), dFdy(u)));
    if (kd == 1) c *= (0.84 + 0.24 * blot) * (1.0 + (fine - 0.5) * 0.14 * k1) * (0.75 + 0.25 * smoothstep(-0.1, 0.5, v));
    else if (kd == 2) { vec3 b = laid(vec2(u, v), vec2(0.25, 0.077), 0.5); c *= mix(1.0, 0.72 + 0.56 * bhash(b.yz), k2) * (0.85 + 0.2 * blot); c = mix(c, vec3(0.36, 0.33, 0.29), (1.0 - smoothstep(0.004, 0.01, b.x)) * 0.75 * k1); }
    else if (kd == 3) { vec3 b = cells(vec2(u / 0.42, v / 0.24)); c *= mix(1.0, 0.68 + 0.6 * b.z, k2) * (0.82 + 0.28 * blot); c *= 1.0 - (1.0 - smoothstep(0.03, 0.12, b.y)) * 0.55 * k1; c = mix(c, vec3(0.1, 0.13, 0.05), smoothstep(0.6, 0.85, vnoise(vec2(u, v) * 1.4)) * 0.45); }
    else if (kd == 4) { c = jahrGruen(c); float h = vnoise(vec2(u, v) * 9.0) * 0.5 + vnoise(vec2(u, v) * 21.0) * 0.5; c *= 0.55 + 0.95 * h; c *= 0.8 + 0.3 * smoothstep(0.0, 1.2, v); if (k1 > 0.0) { vec3 b = cells(vec2(u, v) / 0.055); c *= mix(1.0, (0.6 + 0.75 * b.z) * (0.62 + 0.46 * smoothstep(0.0, 0.3, b.y)), k1 * 0.85); c = mix(c, c * vec3(1.35, 1.2, 0.8), step(0.86, b.z) * 0.6 * k1); } c *= mix(1.0, 0.82 + 0.3 * vnoise(vec2(u * 1.1, v * 1.6) + 31.0), k2); slick = 0.1; }
    else if (kd == 5 || kd == 6) { // Zaun: Stäbe oder Latten, dazwischen Luft
      float h = vPart.y / 40.0, g = kd == 5 ? 0.115 : 0.13, w = kd == 5 ? 0.085 : 0.36; g *= exp2(ceil(max(0.0, log2(aa / (g * 0.3))))); float f = abs(fract(u / g) - 0.5), post = abs(fract(u / 2.4) - 0.5) * 2.4; bool rail = abs(v - 0.14) < 0.022 || abs(v - h + 0.1) < 0.022, pole = post < 0.03; float cover = smoothstep(0.0, 1.0, (w - f) / max(aa / g, 0.02) + 0.5);
      float keep = rail || pole ? 1.0 : cover; /* aus der Ferne weniger, dafür breitere Stäbe: gleiche Dichte ohne Flimmern */ if (keep < 0.5) discard; if (kd == 6) c *= 0.75 + 0.5 * bhash(vec2(floor(u / g), 1.0));
    }
    else if (kd == 7) { c *= (0.84 + 0.24 * blot) * (1.0 + (fine - 0.5) * 0.24 * k1); }
    else if (kd == 8 || kd == 10) { float f = abs(v - 0.5); if (kd == 10 && f > 0.32) c = vec3(0.02); else { vec3 V = normalize(vWPos - cameraPosition); gRefl += skyReflect(reflect(V, vec3(0.0, 1.0, 0.0))) * 0.3; c *= 0.55; } }
    else if (kd == 9) { float f = fract(u / 0.62), s = step(abs(f - 0.5), 0.2) * step(abs(v - 1.3), 1.28); if (s < 0.5) { if (k2 > 0.0 || true) { vec3 b = cells(p / 0.09); c = vec3(0.23, 0.205, 0.18) * mix(0.9, (0.6 + 0.75 * b.z) * (0.55 + 0.5 * smoothstep(0.0, 0.3, b.y)), k1); } } else c = (bhash(vec2(floor(u / 0.62), 3.0)) < 0.5 ? vec3(0.33, 0.32, 0.3) : vec3(0.3, 0.29, 0.27)) * (0.85 + 0.3 * blot); }
    else if (kd == 11) { // Teich
      vec3 V = normalize(vWPos - cameraPosition), wn = normalize(vec3((vnoise(p * 1.7 + uTime * 0.35) - 0.5) * 0.05 + (vnoise(p * vec2(6.0, 3.0) + uTime * 0.8) - 0.5) * 0.03 * k1, 1.0, (vnoise(p * 1.9 - uTime * 0.3 + 30.0) - 0.5) * 0.05 + (vnoise(p * vec2(3.0, 6.0) - uTime * 0.7) - 0.5) * 0.03 * k1)), R = reflect(V, wn); float fr = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0); c = mix(vec3(0.05, 0.075, 0.022), vec3(0.036, 0.056, 0.022), blot);
      // Am Ufer stehen Bäume: Flach gespiegelt sieht man ihre dunklen Kronen statt des Himmels, die Kante folgt der Himmelsrichtung
      vec3 bild = skyReflect(R) * vec3(0.92, 0.95, 0.82); float kraut = 0.0;
      if (R.y < 0.34) { float az = atan(R.z, R.x), kante = 0.15 + 0.09 * vnoise(vec2(az * 9.0 + 20.0, 1.0)) + 0.05 * vnoise(vec2(az * 31.0 + 90.0, 4.0)); bild = mix(bild, dot(skyReflect(vec3(0.0, 1.0, 0.0)), vec3(0.4)) * mix(vec3(0.07, 0.1, 0.03), vec3(0.17, 0.2, 0.07), vnoise(vec2(az * 40.0, R.y * 34.0))), 0.94 * (1.0 - smoothstep(kante - 0.05, kante + 0.05, R.y))); }
      // Treibende Pflanzenteppiche und Blätter, in Feldern über den See verteilt
      float feld = smoothstep(0.56, 0.74, vnoise(p * 0.035 + 7.0) * 0.7 + vnoise(p * 0.11) * 0.3);
      if (feld > 0.01) { kraut = feld * smoothstep(0.5, 0.62, vnoise(p * vec2(0.9, 2.3)) * 0.55 + vnoise(p * 5.5) * 0.3 + vnoise(p * 17.0) * 0.15 * k1); c = mix(c, mix(vec3(0.13, 0.16, 0.06), vec3(0.24, 0.23, 0.12), vnoise(p * 9.0)), kraut * 0.85); }
      gRefl += bild * fr * (1.0 - 0.75 * kraut); slick = 0.0;
    }
    else if (kd == 25) { // Freibecken: gefliester Boden durch das bewegte Wasser gesehen, in der Tiefe versetzt wie bei echter Brechung
      vec3 V = normalize(vWPos - cameraPosition); float tief = mod(vPart.y, 128.0) / 20.0, nah = 1.0 - smoothstep(30.0, 90.0, d); vec2 wl = vec2(vnoise(p * 2.1 + uTime * 0.7) - 0.5, vnoise(p * 2.3 - uTime * 0.6 + 40.0) - 0.5) * 0.09 + vec2(vnoise(p * 7.0 + uTime * 1.3) - 0.5, vnoise(p * 6.0 - uTime * 1.1) - 0.5) * 0.04 * k1; vec3 wn = normalize(vec3(wl.x, 1.0, wl.y)), B = refract(V, wn, 0.752);
      vec2 dir = pow(vColor.rg, vec2(0.4545)) * 2.008 - 1.008, o = B.xz / max(-B.y, 0.4) * tief, q = vec2(u, v) + vec2(dot(o, dir), dot(o, vec2(-dir.y, dir.x))); float weg = tief * (1.0 + 1.0 / max(-B.y, 0.4)); vec2 f = abs(fract(q / 0.25) - 0.5);
      c = vec3(0.33, 0.55, 0.6) * (1.0 + (bhash(floor(q / 0.25)) - 0.5) * 0.12 * k2) * (1.0 - step(0.465, max(f.x, f.y)) * 0.22 * k1); if (vPart.y > 127.5) c = mix(c, vec3(0.03, 0.07, 0.16), 1.0 - smoothstep(0.12, 0.15, abs(fract(q.y / 2.5) - 0.5) * 2.5));
      float netz = 1.0 - abs(vnoise(q * 1.5 + uTime * 0.35) + vnoise(q * 1.9 - uTime * 0.3 + 9.0) - 1.0) * 5.0; c *= 1.0 + 0.5 * max(0.0, netz) * nah; c *= exp(-weg * vec3(0.3, 0.05, 0.035));
      gRefl += skyReflect(reflect(V, wn)) * (0.03 + 0.97 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0)) * 0.8; slick = 0.0;
    }
    else if (kd == 12) { c *= 0.86 + 0.2 * vnoise(p * 0.4) + (vnoise(p * 23.0) - 0.5) * 0.3 * k1; slick = 1.0; }
    else if (kd == 13) { vec3 b = laid(p, vec2(0.3, 0.3), 0.5); c *= mix(1.0, 0.85 + 0.3 * bhash(b.yz), k2) * (1.0 - (1.0 - smoothstep(0.003, 0.009, b.x)) * 0.4 * k1); slick = 0.8; }
    else if (kd == 15) { float b = u / 0.145, i = floor(b), e = min(fract(b), 1.0 - fract(b)) * 0.145; c *= mix(1.0, 0.78 + 0.42 * bhash(vec2(i, 5.0)), k2) * (0.9 + 0.2 * vnoise(vec2(b * 6.0, v * 1.7 + i * 7.0))) * (1.0 - (1.0 - smoothstep(0.004, 0.011, e)) * 0.7 * k1); slick = 0.7; }
    else if (kd == 14) { vec3 b = cells(p / 0.09); c *= mix(0.9, (0.6 + 0.75 * b.z) * (0.55 + 0.5 * smoothstep(0.0, 0.3, b.y)), k1); }
    else if (kd == 16) { // Trogwand: Betonfelder mit Fugen, Regenfahnen unter der Kante, unten dunkler vom Spritzwasser
      float hh = max(vPart.y / 20.0, 0.3), f = abs(fract(u / 4.8) - 0.5) * 4.8, st = vnoise(vec2(u * 2.3, v * 0.16)) * 0.6 + vnoise(vec2(u * 7.0, v * 0.25)) * 0.4; c *= mix(1.0, 0.9 + 0.16 * bhash(vec2(floor(u / 4.8), 9.0)), k2) * (0.86 + 0.18 * blot) * (1.0 + (fine - 0.5) * 0.18 * k1);
      c *= 1.0 - 0.3 * smoothstep(0.42, 0.75, st) * smoothstep(hh - 2.6, hh, v); c *= 0.7 + 0.3 * smoothstep(0.0, 0.9, v); c *= 1.0 - (1.0 - smoothstep(0.012, 0.03, 2.4 - f)) * 0.55 * k2; vec2 an = abs(fract(vec2(u / 1.2, v / 1.2)) - 0.5) * 1.2; c *= 1.0 - (1.0 - smoothstep(0.02, 0.035, length(an))) * 0.35 * k1;
    }
    else if (kd == 17) { // Tunnel: unten heller Anstrich, darüber Ruß
      float f = abs(fract(u / 2.5) - 0.5) * 2.5; c *= (0.84 + 0.2 * blot) * (1.0 + (fine - 0.5) * 0.12 * k1); if (v < 8.0) { c *= v < 1.1 ? 0.62 : 1.0; c *= mix(1.0, 0.7, smoothstep(1.6, 4.4, v)) * (0.72 + 0.28 * smoothstep(0.0, 0.5, v)); c *= 1.0 - (1.0 - smoothstep(0.01, 0.025, 1.25 - f)) * 0.4 * k2; }
    }
    else if (kd >= 19 && kd <= 23) { // Gartenzäune: Maschendraht, Doppelstabmatte, Sichtschutz, Jägerzaun, Matte mit Streifen
      float h = vPart.y / 40.0, feld = kd == 21 ? 1.8 : 2.5, post = abs(fract(u / feld) - 0.5) * feld, pw = kd == 21 ? 0.045 : kd == 22 ? 0.05 : 0.026, dicht = 1.0, keep = 1.0; bool pole = feld * 0.5 - post < pw; vec2 g = fwidth(vec2(u, v)); vec3 grund = c;
      if (kd == 19) { float a = max(g.x, g.y), z = exp2(ceil(max(0.0, log2(a / 0.013)))); vec2 r = vec2(u + v, u - v) / (0.071 * z); vec2 f = 0.5 - abs(fract(r) - 0.5); float draht = min(f.x, f.y) * 0.05 * z; dicht = 0.1; keep = abs(v - h + 0.02) < 0.012 || abs(v - 0.06) < 0.008 ? 1.0 : step(draht, max(0.0016 * min(z, 2.0), a * 0.3)); grund = mix(grund, vec3(0.13, 0.16, 0.1), 0.45 * (1.0 - k1)); }
      else if (kd == 20 || kd == 23) { float a = max(g.x, g.y), zu = 0.05 * exp2(ceil(max(0.0, log2(g.x / 0.012)))), zv = 0.2 * exp2(ceil(max(0.0, log2(g.y / 0.04)))), s = (0.5 - abs(fract(u / zu) - 0.5)) * zu, w = (0.5 - abs(fract(v / zv) - 0.5)) * zv; if (kd == 20) grund = mix(grund, vec3(0.1, 0.13, 0.08), 0.4 * (1.0 - k1)); keep = max(step(s, max(0.003, g.x * 0.5)), step(w, max(0.007, g.y * 0.5)));
        if (kd == 23 && keep < 0.5 || kd == 23 && a > 0.011) { float n = floor(v / 0.2); keep = 1.0; grund = vec3(0.07, 0.075, 0.08) * (0.86 + 0.24 * bhash(vec2(n, floor(u / feld)))); grund *= 1.0 - (1.0 - smoothstep(0.0, 0.012, w)) * 0.45 * k1; } }
      else if (kd == 21) { float n = floor(v / 0.148), e = 0.5 - abs(fract(v / 0.148) - 0.5); float t = bhash(vec2(n, floor(u / feld + 0.5))); grund *= mix(1.0, 0.8 + 0.4 * t, k2) * (0.86 + 0.24 * vnoise(vec2(u * 1.3 + n * 5.0, v * 40.0))); grund *= 1.0 - (1.0 - smoothstep(0.02, 0.09, e)) * 0.6 * k2; keep = step(0.04, v); if (abs(v - h + 0.03) < 0.03) grund *= 1.12; }
      else { vec2 r = vec2(u + v, u - v) / 0.2; vec2 f = 0.5 - abs(fract(r) - 0.5); float a = max(g.x, g.y) / 0.14, l = min(f.x, f.y); bool rand2 = v > h - 0.02 || v < 0.05; keep = a > 0.9 ? step(bhash(floor(gl_FragCoord.xy)), 0.42) : rand2 ? step(min(f.x, f.y), 0.12) : step(l, 0.13); grund *= f.x < f.y ? 1.0 : 0.72; grund *= 0.8 + 0.35 * bhash(floor(r)); }
      if (pole) { keep = 1.0; grund = kd == 21 || kd == 22 ? c * 0.8 : c; } if (keep < 0.5) discard; c = grund; slick = 0.1;
    }
    else if (kd == 24) { // Lärmschutzwand: gelochte Kassetten zwischen Stahlpfosten auf Betonsockel
      float h = vPart.y / 40.0, f = (0.5 - abs(fract(u / 4.0) - 0.5)) * 4.0, e = (0.5 - abs(fract(v / 0.5) - 0.5)) * 0.5, n = bhash(vec2(floor(u / 4.0), 4.0)); if (f < 0.09) c = vec3(0.27, 0.28, 0.28); else if (v < 0.45) c = vec3(0.3, 0.29, 0.27) * (0.8 + 0.3 * blot); else { c *= mix(1.0, 0.9 + 0.2 * n, k2); c *= 1.0 - (1.0 - smoothstep(0.004, 0.016, e)) * 0.5 * k2; if (k1 > 0.0) { vec2 o = (fract(vec2(u, v) / 0.05) - 0.5) * 0.05; c *= 1.0 - (1.0 - smoothstep(0.008, 0.012, length(o))) * 0.4 * k1; } } c *= 0.82 + 0.25 * blot; c *= 1.0 - 0.2 * smoothstep(0.5, 0.8, vnoise(vec2(u * 3.0, v * 0.3))) * smoothstep(h - 1.6, h, v);
    }
    if (uJahr > 3.0 && vPv.z < 0.5 && kd != 11 && kd != 25 && kd != 18 && kd != 8 && kd != 10 && kd != 17) c = kd == 4 ? mix(c, SCHNEE, schneeDecke() * (0.25 + 0.7 * smoothstep(0.3, 0.8, vWN.y))) : schneeAuf(c, p, (kd == 12 ? 0.34 : kd == 13 || kd == 15 ? 0.5 : 0.9) * smoothstep(0.5, 0.85, vWN.y));
    float gLampe = vPv.z; if (kd == 18) { gRefl += c * 1.6; c *= 0.4; }
    ${UNTEN}
    ${LIT}
    diffuseColor.rgb = c;
  }`, { vertexColors: true, side: THREE.DoubleSide });

/** Tiefe der Bauteile für die Schattenkarte: Durchsichtige Zäune (Draht, Stabmatten) werfen keinen geschlossenen Schatten, Stäbe und Latten einen lichten. */
export const partDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
partDepth.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPart;\nattribute vec2 aUv;\nflat varying float vArt;\nvarying vec2 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt = aPart.x;\nvOrt = aUv;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vArt;\nvarying vec2 vOrt;').replace('#include <map_fragment>', /* glsl */ `
    { int a = int(vArt + 0.5); if (a == 19 || a == 20) discard; if (a == 5 && fract(vOrt.x * 4.0) > 0.3) discard; if ((a == 6 || a == 22) && fract(vOrt.x * 3.8) > 0.66) discard; }`);
};
partDepth.customProgramCacheKey = () => 'bonn-parts-tiefe';

export const bonnMaterials = [groundMat, markMat, wallMat, roofMat, partMat];
