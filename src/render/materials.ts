import * as THREE from 'three';
import { BLOCK, CELL, DOOR_GLASS, OFFICE_Y, PANE_COLOR } from '../world/dims';
import { BRIDGE_INSET, RIVER_I, RIVER_J0, RIVER_J1, RIVER_W } from '../world/river';
import { RAIL_J } from '../world/rail';
import { shopNameTexture } from './shopNames';
import { loadWares } from './wares';
import { JAHR_GLSL, LAUB_GLSL, NADEL_AB, jahrUniform } from '../world/jahreszeit';
import { bonnUniform, hourUniform, nightUniform, powerUniform } from './daynight';

/** Nässe der Oberflächen 0..1 (von main.ts aus dem Regen gesetzt). */
export const wetUniform = { value: 0 };

/**
 * Himmel für Spiegelungen (Glasfassaden, Lack): Zenit- und Horizontfarbe, Richtung und Farbe der Sonne (nachts Mond).
 * main.ts setzt die Werte je Bild aus der Tageszeit (`applyAtmosphere`).
 */
export const skyLook = {
  top: { value: new THREE.Color(0x3f82cc) },
  horizon: { value: new THREE.Color(0xcfe3ee) },
  sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.35).normalize() },
  /** Sonnenfarbe mal Helligkeit des Glanzpunkts (0 bei Regen und nachts fast 0). */
  sunGlint: { value: new THREE.Color(1, 0.95, 0.85) },
};

/**
 * Erweitert ein MeshLambertMaterial um Weltkoordinaten (vWPos) und Weltnormale (vWN),
 * damit prozedurale Muster (Fenster, Pflaster, Asphalt) ohne Texturen und
 * unabhängig von der Instanz-Skalierung gezeichnet werden können.
 */
/** Windstärke für wiegende Baumkronen (0 still … 1 Sturm; main.ts setzt sie aus dem Regen). */
export const windUniform = { value: 0.35 };

/** Blickziel der Kamera (Kopf der Figur bzw. Fahrzeug): Baumkronen dazwischen werden durchsichtig. */
export const crownFocus = { value: new THREE.Vector3(0, -1e4, 0) };

/**
 * Blendet aus, was zwischen Kamera und `crownFocus` steht (Uniform `uFocus`, Weltpunkt `pos`): gerastert im Umkreis `wide` um den Blickstrahl
 * und ganz bis `near` m vor der Kamera (gerastert läge es dort als Punktgitter über dem halben Bild). Schmaler Übergang: Ein breiter zeigt das
 * Raster als grobes Punktmuster. Schatten bleiben.
 */
export const seeThrough = (pos: string, near: number, wide: number) => /* glsl */ `{
          vec3 ray = uFocus - cameraPosition;
          float t = dot(${pos} - cameraPosition, ray) / max(dot(ray, ray), 0.001);
          float hide = 1.0 - smoothstep(${near.toFixed(2)}, ${(near + 0.5).toFixed(2)}, length(${pos} - cameraPosition));
          if (t > 0.0 && t < 0.93) hide = max(hide, 1.0 - smoothstep(${wide.toFixed(2)}, ${(wide + 0.25).toFixed(2)}, length(${pos} - cameraPosition - ray * t)));
          if (hide >= 0.999 || hide > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        }`;

/** Gewöhnliches Lambert-Material, das zwischen Kamera und Figur weicht (Weltpunkt aus der Blicklage, ohne eigene Varying). */
export function patchVeil(mat: THREE.MeshLambertMaterial) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFocus = crownFocus;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFocus;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 veilAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
        ${seeThrough('veilAt', 2.5, 0.9)}`);
  };
  mat.customProgramCacheKey = () => 'gta-veil';
  return mat;
}

/** Wertrauschen in 3D (0..1), für Laub und Rinde. */
const NOISE3_GLSL = /* glsl */ `
float tHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float tNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(tHash3(i), tHash3(i + vec3(1, 0, 0)), f.x), mix(tHash3(i + vec3(0, 1, 0)), tHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(tHash3(i + vec3(0, 0, 1)), tHash3(i + vec3(1, 0, 1)), f.x), mix(tHash3(i + vec3(0, 1, 1)), tHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

/** Wind für Bäume und Büsche: oben stärker als unten; Phase je Pflanze aus der Lage, damit nicht alle im Takt schwingen. */
function addPlantWind(shader: THREE.WebGLProgramParametersWithUniforms, head: string, body: string) {
  shader.uniforms.uTime = waterTime;
  shader.uniforms.uWind = windUniform;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;\nvarying vec3 vLocal;\nuniform float uTime;\nuniform float uWind;' + head)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLocal = position;
        {
          #ifdef USE_INSTANCING
            vec3 root = instanceMatrix[3].xyz;
          #else
            vec3 root = floor((modelMatrix * vec4(position, 1.0)).xyz / 4.0) * 4.0; // zusammengefasste Netze: Phase je 4-m-Feld
          #endif
          float ph = dot(root.xz, vec2(0.37, 0.21));
          float sway = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25 + sin(uTime * 6.1 + position.x * 3.0 + ph) * 0.08;
          float up = clamp(position.y, 0.0, 6.0) * 0.06;
          transformed.x += sway * up * uWind;
          transformed.z += sway * up * uWind * 0.6;
        }` + body)
    .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 leaf4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          leaf4 = instanceMatrix * leaf4;
        #endif
        vLeafPos = (modelMatrix * leaf4).xyz;`);
}

/**
 * Bäume aus Blender (`world/treeData.ts`): Zweige und Rinde aus dem Atlas, Laubfarbe aus der Instanzfarbe (Rinde behält
 * ihre eigene). `aLeaf`: x = Schattierung (innen und unten dunkler), y = 1 Laub, 0 Rinde. Laub, das zwischen Kamera und
 * `crownFocus` liegt, wird gerastert ausgeblendet (Schatten bleiben).
 */
export function patchTreeMaterial(mat: THREE.MeshLambertMaterial) {
  mat.side = THREE.DoubleSide;
  mat.alphaTest = 0.42;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFocus = crownFocus;
    shader.uniforms.uJahr = jahrUniform;
    shader.uniforms.uBonn = bonnUniform;
    // einfache Formen in groß: der Stamm wächst langsamer in die Breite als die Krone (die hohen Formen, Kennung 0,2, haben ihren eigenen Stamm)
    addPlantWind(shader, '\nattribute vec2 aLeaf;\nvarying vec2 vLeaf;\nflat varying float vBaum;', '\nvLeaf = aLeaf; vBaum = 0.5;\n#ifdef USE_INSTANCING\nvBaum = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);\n#endif\n#ifdef USE_INSTANCING\nif (aLeaf.y < 0.1) transformed.xz *= mix(min(1.0, 1.7 / length(instanceMatrix[0].xyz)), 1.0, smoothstep(1.0, 2.6, position.y));\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;\nvarying vec3 vLocal;\nvarying vec2 vLeaf;\nflat varying float vBaum;\nuniform vec3 uFocus;\nuniform float uBonn;' + LAUB_GLSL)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${seeThrough('vLeafPos', 4, 1.9)}`)
      .replace('#include <map_fragment>', `
        vec4 leafTex = texture2D(map, vMapUv);
        leafTex.rgb = pow(leafTex.rgb / max(leafTex.a, 0.02), vec3(2.2)); // Farbe liegt mit Alpha vorverrechnet im Atlas
        {
          // kleine Mip-Stufen mitteln die Lücken weg, das Laub würde in der Ferne ausdünnen: Deckung nachziehen
          vec2 lx = dFdx(vMapUv) * 2048.0, ly = dFdy(vMapUv) * 2048.0;
          diffuseColor.a = leafTex.a * (1.0 + 0.28 * max(0.0, 0.5 * log2(max(max(dot(lx, lx), dot(ly, ly)), 1.0))));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vLeaf.y > 0.5) diffuseColor.rgb = jahrLaub(diffuseColor.rgb, vBaum, diffuseColor.b > diffuseColor.g * ${NADEL_AB} && diffuseColor.b < diffuseColor.g) * leafTex.rgb * (0.35 + 2.3 * vLeaf.x);
        else diffuseColor.rgb = mix(leafTex.rgb * 1.5 * vLeaf.x, vec3(0.05, 0.065, 0.03), 0.4 * smoothstep(0.6, 0.0, vLocal.y));`)
      // Zweigflächen sind von beiden Seiten gleich beleuchtet, die Normale zeigt immer aus der Krone heraus
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vLeaf.y > 0.5) normal = normalize(vNormal);`)
      // In Bonn lässt Laub Sonne durch: Blätter auf der Gegenseite leuchten gelbgrün, am stärksten beim Blick gegen die Sonne
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        if (vLeaf.y > 0.5) {
          vec3 sonne = directionalLights[0].direction;
          float durch = 0.16 * max(0.0, 0.35 - dot(normal, sonne)) + 0.4 * pow(max(0.0, -dot(normalize(vViewPosition), sonne)), 5.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.25, 1.3, 0.55) * directionalLights[0].color * durch * vLeaf.x * uBonn * (uJahr > 2.5 ? 0.15 : 1.0);
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => 'gta-tree';
  return mat;
}

/** Sträucher: Blätter und Schatten in Weltmaßen, damit große und kleine Büsche gleich feines Laub haben, dazu ein ausgefranster Umriss. */
export function patchBushMaterial(mat: THREE.MeshLambertMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uJahr = jahrUniform;
    addPlantWind(shader, '', '');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;\nvarying vec3 vLocal;' + JAHR_GLSL + NOISE3_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float far = smoothstep(25.0, 60.0, length(vLeafPos - cameraPosition));
          float n = tNoise3(vLeafPos * 5.0) * 0.55 + mix(tNoise3(vLeafPos * 15.0 + 7.0), 0.5, far) * 0.45;
          diffuseColor.rgb *= (0.45 + 0.6 * smoothstep(0.0, 0.8, vLocal.y)) * (0.35 + 1.15 * n); diffuseColor.rgb = jahrGruen(diffuseColor.rgb);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          if (rim > 0.5 && tNoise3(vLeafPos * 9.0) < (rim - 0.5) * 1.9) discard;
        }`);
  };
  mat.customProgramCacheKey = () => 'gta-crown-bush';
  return mat;
}

/** Schnee auf waagerechten Flächen je Material: Dächer voll, Gehwege geräumt, Fahrbahnen gestreut. Wiesen färbt `jahrGruen`. */
const SCHNEE_TEIL = '(vKind.y > 14.5 && vKind.y < 15.5 || vKind.y > 0.5 && vKind.y < 2.5 ? 0.0 : 0.9)'; // Glas, Leuchten und Wasser bleiben frei
const SCHNEE_AUF: Record<string, string> = { 'gta-facade': SCHNEE_TEIL, 'gta-facade-grow': SCHNEE_TEIL, 'gta-facade-batch': SCHNEE_TEIL, 'gta-building-5': '0.95', 'gta-roof-tiles': '0.95', 'gta-roofbox': '0.9', 'gta-gable-wall': '0.9', 'gta-sidewalk': '0.5', 'gta-paving-0': '0.5', 'gta-paving-1': '0.5', 'gta-paving-2': '0.5', 'gta-asphalt': '0.34', 'gta-marking': '0.34', 'gta-rail': '0.7', 'gta-prop': '0.85' };
export function patch(mat: THREE.MeshLambertMaterial, key: string, fragmentSnippet: string) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;\nflat varying vec3 vBC;\nflat varying vec3 vBS;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.0);
        vec3 wn3 = objectNormal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
          wn3 = mat3(instanceMatrix) * wn3;
        #endif
        wp4 = modelMatrix * wp4;
        vWPos = wp4.xyz;
        #ifdef USE_INSTANCING
          vBC = instanceMatrix[3].xyz; // Mitte unten des Quaders (Einheitsquader 0..1 in y)
          vBS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #else
          vBC = vec3(0.0); vBS = vec3(1.0);
        #endif
        vWN = normalize(mat3(modelMatrix) * wn3);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        varying vec3 vWN;
        // flat: Werte je Haus nicht interpolieren, sonst weichen sie je Pixel in der letzten Stelle ab, floor() springt und Fenster rauschen (NVIDIA)
        flat varying vec3 vBC;
        flat varying vec3 vBS;
        uniform float uNight;
        uniform float uHour;
        uniform float uPower;
        uniform float uWet;
        uniform float uTime;
        ${JAHR_GLSL}
        vec3 gGlow = vec3(0.0);
        vec3 gWet = vec3(0.0); // Glanz nasser Flächen (auch am Tag, nicht mit uNight gewichtet)
        // Himmelsspiegelung nasser Böden: flacher Blick spiegelt mehr (Fresnel), Farbe vom Horizont (Nebelfarbe)
        // skyC = Horizontfarbe, im Hauptteil aus fogColor (hier oben ist fogColor noch nicht deklariert)
        vec3 wetSheen(vec3 p, float amount, vec3 skyC) {
          vec3 V = normalize(cameraPosition - p);
          float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
          skyC = mix(skyC, vec3(dot(skyC, vec3(0.333))), 0.55); // entsättigt, sonst wirkt die Straße wie Wasser
          return skyC * fres * amount;
        }
        // Lichtpfütze der Straßenlaternen (Blockecken bei 1 und 47 m, Raster 62 m), nur nachts sichtbar
        float lampPool(vec2 p) {
          vec2 q = mod(p, 62.0);
          float ax = min(min(abs(q.x - 1.0), abs(q.x - 47.0)), min(abs(q.x - 63.0), abs(q.x + 15.0)));
          float az = min(min(abs(q.y - 1.0), abs(q.y - 47.0)), min(abs(q.y - 63.0), abs(q.y + 15.0)));
          // enger Kegel mit hellem Kern statt einer breiten Fläche (vier Ecken einer Kreuzung überlappten sich zu Beige)
          float r2 = ax * ax + az * az;
          return exp(-r2 / 16.0) + 0.3 * exp(-r2 / 60.0) + 0.2 * exp(-r2 / 420.0); // dazu schwaches Streulicht bis zur Blockmitte
        }
        // breiter Schein derselben Laternen (Hauswände stehen einige Meter hinter dem Mast)
        float lampPoolWide(vec2 p) {
          vec2 q = mod(p, 62.0), a = min(min(abs(q - 1.0), abs(q - 47.0)), min(abs(q - 63.0), abs(q + 15.0)));
          return 0.95 * exp(-dot(a, a) / 90.0) + 0.16 * exp(-dot(a, a) / 500.0);
        }
        // Nächster Leuchtenkopf (xz): Masten an den Blockecken 1/47, Ausleger zur Fahrbahn in x (LAMP_HEAD 1,55 m)
        vec2 lampHeadNear(vec2 p) {
          vec2 c = floor(p / 62.0) * 62.0, q = p - c;
          float hx = q.x < 24.0 ? -0.55 : (q.x < 55.0 ? 48.55 : 61.45);
          float hz = q.y < 24.0 ? 1.0 : (q.y < 55.0 ? 47.0 : 63.0);
          return c + vec2(hx, hz);
        }
        // Spiegelung der Laternen auf nassem Boden: schmal quer, lang zum Betrachter hin (raue Nässe streut im Höhenwinkel)
        float lampStreak(vec3 p, float sharp) {
          vec3 V = normalize(cameraPosition - p);
          vec3 R = vec3(-V.x, V.y, -V.z);
          float h = length(R.xz);
          if (h < 1e-3) return 0.0;
          vec2 az = R.xz / h;
          float el0 = atan(R.y, h), best = 0.0;
          // Abtasten in gleichen Metern entlang des Strahls (Einzugsbereich je Laterne rund 30 m), nicht in Winkeln:
          // sonst fallen ferne Laternen zwischen zwei Stichproben und die Streifen bekommen harte Kanten
          float lh = 6.3 - p.y;
          float h0 = lh / tan(min(el0 + 0.2, 1.4)), h1 = min(lh / tan(max(el0 - 0.5, 0.03)), 120.0);
          float stp = max((h1 - h0) / 6.0, 4.0);
          for (int i = 0; i < 7; i++) {
            float t = h0 + float(i) * stp;
            if (t > h1) break;
            vec2 head = lampHeadNear(p.xz + az * t);
            vec3 D = vec3(head.x, 6.3, head.y) - p;
            float hd = length(D.xz);
            if (dot(D.xz, az) <= 0.0) continue;
            float side = dot(D.xz / hd, vec2(-az.y, az.x));
            float dEl = atan(D.y, hd) - el0;
            float bw = dEl < 0.0 ? mix(0.22, 0.07, sharp) : mix(0.08, 0.03, sharp);
            float aw = mix(0.03, 0.012, sharp);
            best = max(best, exp(-side * side / (aw * aw) - dEl * dEl / (bw * bw)));
          }
          return best;
        }
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        // Häuser: Zufallswert, Bauart und Kennung einer Ladeneinheit (Fassade und Licht auf dem Gehweg müssen übereinstimmen)
        // Gitterwert ganzzahlig: hash21(i + 1) rundet je nach Treiber anders als im Nachbarfeld, das gab harte Kanten an Gitterlinien
        float lattice(ivec2 i) {
          uint h = uint(i.x) * 374761393u + uint(i.y) * 668265263u;
          h = (h ^ (h >> 13u)) * 1274126177u;
          return float((h ^ (h >> 16u)) & 65535u) / 65535.0;
        }
        // vier Gitterwerte auf einmal: dieselben Zahlen, aber ein Viertel der Anweisungen (Direct3D übersetzt Ganzzahlrechnung sehr langsam)
        vec4 lattice4(ivec4 x, ivec4 y) {
          uvec4 h = uvec4(x) * 374761393u + uvec4(y) * 668265263u;
          h = (h ^ (h >> 13u)) * 1274126177u;
          return vec4((h ^ (h >> 16u)) & 65535u) / 65535.0;
        }
        float houseSeed(vec2 c) { return lattice(ivec2(floor(c * 0.5 + 0.01))); }
        vec4 houseSeeds(vec2 c, vec4 k) { return lattice4(ivec4(floor((c.x + k) * 0.5 + 0.01)), ivec4(floor((c.y + k) * 0.5 + 0.01))); }
        // Zufallswert k einer Ladeneinheit (Kennung aus shopSid)
        float unitHash(vec2 sid, int k) { return lattice(ivec2(floor(sid + 0.5)) + ivec2(k * 131, k * 57)); }
        // Zufallswerte 1 bis 4 auf einmal
        vec4 unitHashes(vec2 sid) {
          ivec2 i = ivec2(floor(sid + 0.5));
          return lattice4(i.x + ivec4(131, 262, 393, 524), i.y + ivec4(57, 114, 171, 228));
        }
        int houseStyle(float top, float seed) {
          return top > 38.0 ? (seed < 0.55 ? 0 : seed < 0.8 ? 1 : 3) : top < 14.0 ? (seed < 0.45 ? 1 : seed < 0.85 ? 2 : 3) : (seed < 0.15 ? 0 : seed < 0.45 ? 1 : seed < 0.75 ? 2 : 3);
        }
        // Öffnungszeiten je Auslage (0 Lebensmittel, 1 Mode, 2 Bücher und Technik, 3 Dienstleistung), je Laden bis 30 min versetzt; h4 > 0.86: Spätkauf
        float shopOpen(int cat, float h4) {
          if (h4 > 0.86) return 1.0;
          float j = fract(h4 * 37.0) - 0.5;
          return step((cat == 0 ? 6.0 : cat == 1 ? 9.5 : cat == 2 ? 9.0 : 8.0) + j, uHour) * step(uHour, (cat == 0 ? 22.5 : cat == 1 ? 21.0 : cat == 2 ? 20.5 : 19.5) + j);
        }
        vec2 shopSid(float uid, float fc, vec2 c, float side) { return vec2(uid * 3.0 + floor(fc * 3.1), floor(c.x + c.y) + side * 5.0); }
        // Wand zur Blockmitte (Innenhof)? Koordinate q entlang der Normalen, Vorzeichen s; dieselbe Regel wie facesYard in world/courtyards.ts
        bool yardFace(float q, float s) { return (24.0 - mod(q, 62.0)) * s > 0.0; }
        // weiches Wertrauschen (Flecken, Verwitterung)
        float vnoise(vec2 p) {
          ivec2 i = ivec2(floor(p));
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          vec4 l = lattice4(i.x + ivec4(0, 1, 0, 1), i.y + ivec4(0, 0, 1, 1));
          vec2 m = mix(l.xz, l.yw, f.x);
          return mix(m.x, m.y, f.y);
        }
        // Schnee auf einer Fläche: menge = Anteil bei voller Decke, fleckig, solange er dünn liegt
        vec3 schneeAuf(vec3 c, vec2 p, float menge) {
          float s = schneeDecke() * menge; if (s < 0.01) return c;
          float n = vnoise(p * 0.31) * 0.4 + vnoise(p * 1.7) * 0.35 + vnoise(p * 6.1) * 0.25;
          return mix(c, SCHNEE * (0.9 + 0.16 * vnoise(p * 0.8 + 7.0)), smoothstep(n - 0.14, n + 0.14, s * 1.3 - 0.14) * 0.96);
        }
        // Laub am Boden: gedrehte kleine Ellipsen je 22-cm-Feld, Anteil amount, nur in der Nähe (near)
        vec3 leafLitter(vec3 c, vec2 p, float amount, float near) {
          if (near <= 0.0 || amount <= 0.0) return c;
          vec2 g = p / 0.22, id = floor(g), f = fract(g) - 0.5;
          float h = hash21(id + 3.0), a = h * 40.0;
          f = mat2(cos(a), sin(a), -sin(a), cos(a)) * (f - (vec2(hash21(id + 7.0), hash21(id + 13.0)) - 0.5) * 0.4);
          float leaf = (1.0 - smoothstep(0.1, 0.17, length(f * vec2(0.62, 1.2)))) * step(1.0 - amount, hash21(id + 21.0));
          return mix(c, mix(vec3(0.3, 0.17, 0.04), vec3(0.2, 0.2, 0.05), h), leaf * near * 0.85);
        }
        vec3 gRefl = vec3(0.0); // Spiegelung (Glas): Himmel, Gegenbebauung, Sonnenglanz
        ${SKY_REFLECT_GLSL}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n#ifdef USE_FOG\n#define HORIZON_C fogColor\n#else\n#define HORIZON_C vec3(0.55, 0.6, 0.66)\n#endif\n${fragmentSnippet}${SCHNEE_AUF[key] ? `\nif (uJahr > 3.0) diffuseColor.rgb = schneeAuf(diffuseColor.rgb, vWPos.xz, ${SCHNEE_AUF[key]} * smoothstep(0.35, 0.75, vWN.y));` : ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow * uNight * uPower * 0.72 + gWet + gRefl;');
    shader.uniforms.uHour = hourUniform;
    shader.uniforms.uNight = nightUniform;
    shader.uniforms.uPower = powerUniform;
    shader.uniforms.uJahr = jahrUniform; shader.uniforms.uWet = wetUniform;
    shader.uniforms.uTime = waterTime;
    bindSky(shader.uniforms);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Was eine glatte Fläche in Richtung R sieht: oben Himmelsverlauf, unten dunkle Stadt, dazu die Sonne als Glanzpunkt. */
export const SKY_REFLECT_GLSL = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHor;
  uniform vec3 uSunDir;
  uniform vec3 uSunGlint;
  vec3 skyReflect(vec3 R) {
    float h = R.y;
    vec3 up = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.6, h));
    vec3 down = mix(uSkyHor * 0.42, vec3(0.08, 0.085, 0.09), smoothstep(0.0, -0.35, h));
    vec3 c = h > 0.0 ? up : down;
    float s = max(dot(R, uSunDir), 0.0);
    return c + uSunGlint * (pow(s, 900.0) * 14.0 + pow(s, 60.0) * 0.35);
  }`;

export function bindSky(u: Record<string, THREE.IUniform>) {
  u.uSkyTop = skyLook.top;
  u.uSkyHor = skyLook.horizon;
  u.uSunDir = skyLook.sunDir;
  u.uSunGlint = skyLook.sunGlint;
}

/** Sprünge im Glas: Strahlen und Ringe um zwei Treffer (Wagenkoordinaten). */
const CRACK_GLSL = /* glsl */ `
          float crk = 0.0;
          for (int i = 0; i < 2; i++) {
            vec2 cp = vec2(vLP.x + (abs(vLP.x) > 0.55 ? vLP.z : 0.0), vLP.y * 1.3) - (i == 0 ? vec2(0.3, 1.5) : vec2(-0.45, 1.62));
            float cr = length(cp), ca = atan(cp.y, cp.x) * 1.75 + sin(cr * 17.0) * 0.18;
            float ray = smoothstep(0.035, 0.0, abs(fract(ca) - 0.5) * cr) * smoothstep(0.75, 0.1, cr);
            float ring = smoothstep(0.1, 0.0, abs(fract(cr * 7.0 + sin(ca * 6.28) * 0.12) - 0.5)) * smoothstep(0.42, 0.08, cr);
            crk = max(crk, max(ray, ring));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), crk); diffuseColor.a = mix(diffuseColor.a, 0.85, crk);`;

/** Zustand eines Fahrzeuglacks: `hurt` Schaden vorn, hinten, links (+x), rechts; `dirt` Schmutz 0..1 und Zufallswert; `shape` halbe Länge, halbe Breite, Fuß der Frontscheibe, Gürtellinie. */
export interface CarWear { hurt: { value: THREE.Vector4 }; dirt: { value: THREE.Vector2 }; shape: { value: THREE.Vector4 }; /** 1 = ausgebranntes Wrack (verkohlt, Rost, eingesunkenes Dach), 0 = intakt */ wreck: { value: number } }
export const carWear = (length: number, width: number, zHood: number, belt: number, dirt: number, seed: number): CarWear => ({
  hurt: { value: new THREE.Vector4(0, 0, 0, 0) }, dirt: { value: new THREE.Vector2(dirt, seed) }, shape: { value: new THREE.Vector4(length / 2, width / 2, zHood, belt) }, wreck: { value: 0 },
});

/** Autolack: Klarlack (`patchGloss`) mit Straßenschmutz am Schweller und hinter den Rädern sowie Beulen, Kratzern und aufgeworfener Haube je getroffener Seite; `camo` = matter Tarnanstrich (Militär). */
export function patchCarPaint(mat: THREE.MeshPhongMaterial, wear: CarWear, camo = false): THREE.MeshPhongMaterial {
  patchGloss(mat, 0.04, 'paint');
  const gloss = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    gloss.call(mat, shader, renderer);
    Object.assign(shader.uniforms, { uHurt: wear.hurt, uDirt: wear.dirt, uShape: wear.shape, uWreck: wear.wreck });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLP;\nuniform vec4 uShape;\nuniform float uWreck;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLP = position;
        if (uWreck > 0.5) { // Wrack: Dach und Haube sacken ein, das Blech wirft Falten
          float wk = smoothstep(uShape.w - 0.05, uShape.w + 0.45, position.y);
          transformed.y -= wk * (0.07 + 0.05 * sin(position.x * 7.0 + position.z * 5.0)) + 0.02 * sin(position.z * 9.0 + position.x * 3.0) * smoothstep(0.1, 0.6, position.y);
          transformed.x += 0.03 * sin(position.y * 11.0 + position.z * 4.0);
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLP; uniform vec4 uHurt, uShape; uniform vec2 uDirt; uniform float uWreck;
        float cpDull = 0.0, cpHit = 0.0;
        float cpH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float cpN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(cpH(i), cpH(i + vec3(1, 0, 0)), f.x), mix(cpH(i + vec3(0, 1, 0)), cpH(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(cpH(i + vec3(0, 0, 1)), cpH(i + vec3(1, 0, 1)), f.x), mix(cpH(i + vec3(0, 1, 1)), cpH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 q = vLP + 20.0 + uDirt.y;
          vec2 rel = vLP.zx / uShape.xy;
          cpHit = max(max(uHurt.x * smoothstep(0.2, 0.95, rel.x), uHurt.y * smoothstep(0.2, 0.95, -rel.x)), max(uHurt.z * smoothstep(0.35, 0.95, rel.y), uHurt.w * smoothstep(0.35, 0.95, -rel.y)));
          float n1 = cpN(q * 2.3), n2 = cpN(q * vec3(5.0, 23.0, 5.0));${camo ? `
          { // Tarnanstrich: große Flecken in Braun und Schwarzgrün (Faktor auf den Lack), matt
            vec3 cq = vLP * vec3(1.0, 1.25, 0.85) + 31.0;
            float c1 = cpN(cq * 1.15) + 0.25 * cpN(cq * 3.1), c2 = cpN(cq * 1.05 + 17.0) + 0.25 * cpN(cq * 2.7 + 5.0);
            diffuseColor.rgb *= mix(vec3(1.0), vec3(1.35, 0.92, 0.75), smoothstep(0.71, 0.74, c1));
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.36, 0.38), smoothstep(0.76, 0.79, c2));
            cpDull = 0.8;
          }` : ''}
          if (cpHit > 0.01) { // Kratzer bis auf Grundierung und Blech
            float scr = smoothstep(1.0 - 0.55 * cpHit, 1.06 - 0.5 * cpHit, n1 * 0.55 + n2 * 0.5 + 0.1);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.16, 0.15, 0.14), vec3(0.42), n2), scr * 0.85);
            diffuseColor.rgb *= 1.0 - 0.35 * cpHit * n1;
            cpDull = max(cpDull, cpHit * 0.7);
          }
          float low = 1.0 - smoothstep(0.3, 0.5 + 0.35 * uDirt.x, vLP.y + (n1 - 0.5) * 0.09);
          float film = uDirt.x * (0.1 + 0.9 * low) * (0.75 + 0.25 * n1);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.165, 0.125), film * 0.75 * (1.0 - 0.6 * uWet));
          cpDull = max(cpDull, film);
          if (uWreck > 0.5) { // ausgebrannt: Ruß, Rostschlieren, Lackreste in Blasen, oben am stärksten verkohlt
            float w1 = cpN(q * 3.1), w2 = cpN(q * vec3(7.0, 3.0, 7.0) + 9.0);
            vec3 soot = mix(vec3(0.03, 0.028, 0.026), vec3(0.085, 0.078, 0.07), w2 * smoothstep(0.5, 1.0, vLP.y)); // oben graue Asche
            vec3 rust = mix(vec3(0.19, 0.085, 0.04), vec3(0.3, 0.14, 0.06), w1);
            float rs = smoothstep(0.64, 0.8, w1 * 0.7 + w2 * 0.45 + 0.25 * (1.0 - smoothstep(0.3, 0.8, vLP.y)) - 0.2);
            vec3 burnt = mix(soot, rust, rs);
            float blister = smoothstep(0.84, 0.9, w1 + 0.2 * w2) * (1.0 - smoothstep(0.35, 0.9, vLP.y));
            diffuseColor.rgb = mix(burnt, diffuseColor.rgb * 0.3, blister);
            cpDull = 1.0;
          }
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uHurt.x + uHurt.y + uHurt.z + uHurt.w > 0.01) { // Beulen: Höhenfeld aus Rauschen, Neigung über die Bildschirmableitung (Bedingung je Wagen gleich, sonst ist die Ableitung am Rand undefiniert)
          float hgt = cpN((vLP + 20.0 + uDirt.y) * 4.6) * 0.11 * cpHit;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));
        }`)
      .replace('float fres = f0 +', 'float fres = (1.0 - 0.85 * cpDull) * (f0 +').replace('0.0, 1.0), 5.0);', '0.0, 1.0), 5.0));')
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength *= 1.0 - 0.8 * cpDull;');
  };
  mat.customProgramCacheKey = () => camo ? 'gta-carpaint-tarn' : 'gta-carpaint';
  return mat;
}

/**
 * Klarlack bzw. Glas auf Phong-Materialien (Fahrzeuge): Himmel und Sonne spiegeln sich, im flachen Blick stärker (Fresnel).
 * f0 = Grundspiegelung senkrecht, `cap` = Obergrenze (große ebene Flächen wie Züge zeigen sonst die Horizontkante), `key` trennt die Shader-Varianten. Weltnormale kommt aus der View-Matrix, keine Vertexänderung.
 */
export function patchGloss<M extends THREE.MeshPhongMaterial>(mat: M, f0: number, key: string, cap = 1): M {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWet;\n${SKY_REFLECT_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 vW = normalize((vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz);
          vec3 R = reflect(-vW, nW);
          float f0 = ${f0.toFixed(3)} + uWet * 0.05; // nass glänzt der Lack stärker
          float fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(vW, nW), 0.0, 1.0), 5.0);
          ${cap < 1 ? `fres = min(fres, ${cap.toFixed(2)});` : ''}
          totalEmissiveRadiance += skyReflect(R) * fres;
          diffuseColor.rgb *= 1.0 - uWet * 0.12 * max(nW.y, 0.0); // oben nass etwas dunkler
          diffuseColor.rgb *= 1.0 - fres * 0.5;
          ${key === 'cabin' || key === 'crack' ? `diffuseColor.a = mix(diffuseColor.a, 0.92, min(1.0, fres * 1.6)); // Pkw-Scheiben: im flachen Blick spiegeln sie statt durchzuscheinen` : ''}
          ${key === 'crack' ? CRACK_GLSL : ''}
        }`);
    if (key === 'crack') {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;');
    }
    bindSky(shader.uniforms);
    shader.uniforms.uWet = wetUniform;
  };
  mat.customProgramCacheKey = () => 'gta-gloss-' + key;
  return mat;
}

/**
 * Fassaden je Gebäude (Mitte und Maße aus der Instanzmatrix): Fenster sind an den Gebäudekanten ausgerichtet (Eckpfeiler,
 * gleich breite Achsen), der Stil hängt von Höhe und einem Zufallswert je Gebäude ab:
 * 0 Glasfassade (Bürohochhaus; Bauart `tk`: 0 Fensterbänder, 1 Vorhangfassade ganz aus Glas, 2 senkrechte Pfeiler, 3 Steinraster mit
 * tiefen Fenstern; Technikgeschosse mit Lamellen, nachts teils beleuchtete Krone), 1 Wohnhaus mit Loggien, 2 Altbau mit Gesimsen und hohen Fenstern, 3 Backstein mit Sprossenfenstern.
 * Erdgeschoss mit Schaufenstern, Attika am Dach, Schmutzverlauf unten. Nachts leuchten einzelne Fenster.
 */
export function patchBuildingMaterial(mat: THREE.MeshLambertMaterial) {
  const base = patch(mat, 'gta-building-5', /* glsl */ `
    {
      vec3 pdx = dFdx(vWPos), pdy = dFdy(vWPos); // außerhalb der Verzweigungen, für die Schrift der Ladenschilder
      vec3 n = normalize(vWN);
      float top = vBC.y + vBS.y;
      if (abs(n.y) > 0.5) {
        // Dach je Haus: Kies, Bitumenbahnen (dunkel oder hell beschichtet) oder Gründach; Rand (Attika) in Fassadenfarbe
        float rs = houseSeed(vBC.xz + 7.0), rd = length(cameraPosition - vWPos), rn = 1.0 - smoothstep(30.0, 110.0, rd);
        bool rowHouse = abs(vBC.y - 0.254) < 0.002;
        vec2 rp = rs * 13.0 > 6.0 ? vWPos.xz : vWPos.zx; // Richtung der Bahnen
        float dirt = vnoise(vWPos.xz * 0.35 + rs * 40.0), fine = hash21(floor(vWPos.xz * 9.0));
        vec3 rc;
        if (rs < 0.36) { // Kies
          rc = vec3(0.30, 0.285, 0.26) * (0.86 + 0.28 * mix(0.5, fine, rn)) * (0.84 + 0.32 * dirt);
        } else if (rs < 0.68 || !rowHouse || top > 30.0) { // Bitumenbahnen, überlappend verlegt; hell beschichtet oder dunkel
          bool pale = rs > 0.84 || (rs > 0.52 && rs < 0.6);
          float lane = rp.x / 1.1, ln = floor(lane), cross2 = fract(rp.y / 7.5 + hash21(vec2(ln, 3.0)));
          rc = (pale ? vec3(0.42, 0.42, 0.40) : vec3(0.125, 0.13, 0.14)) * (0.9 + 0.2 * hash21(vec2(ln, floor(rp.y / 7.5 + hash21(vec2(ln, 3.0))))));
          rc *= 1.0 - (pale ? 0.35 : 0.45) * max(step(fract(lane), 0.05), step(cross2, 0.008)) * (1.0 - smoothstep(60.0, 220.0, rd));
          rc *= 0.8 + 0.4 * dirt;
        } else { // Gründach mit Kiesrand
          float moss = vnoise(vWPos.xz * 0.9 + 11.0);
          rc = mix(vec3(0.10, 0.17, 0.06), vec3(0.24, 0.23, 0.09), smoothstep(0.35, 0.8, moss)) * (0.8 + 0.4 * mix(0.5, fine, rn));
          rc = mix(rc, vec3(0.24, 0.09, 0.06), smoothstep(0.78, 0.9, vnoise(vWPos.xz * 1.7 + 30.0)) * 0.5);
        }
        float puddle = smoothstep(0.62, 0.72, vnoise(vWPos.xz * 0.22 + rs * 90.0)); // Wasserränder, bei Regen Pfützen
        rc *= 1.0 - 0.22 * puddle - 0.3 * uWet;
        gWet += wetSheen(vWPos, uWet * (0.05 + 0.5 * puddle), HORIZON_C);
        vec2 e = min(abs(vWPos.xz - (vBC.xz - vBS.xz * 0.5)), abs(vWPos.xz - (vBC.xz + vBS.xz * 0.5)));
        float rim = 1.0 - step(0.35, min(e.x, e.y));
        float ew = min(e.x, e.y);
        if (rs >= 0.68 && rowHouse && top <= 30.0) rc = mix(vec3(0.33, 0.32, 0.29) * (0.8 + 0.4 * mix(0.5, fine, rn)), rc, step(0.95, ew));
        rc *= 0.72 + 0.28 * smoothstep(0.35, 1.6, ew); // Schmutz und Schatten an der Attika
        diffuseColor.rgb = mix(rc, diffuseColor.rgb * 0.8, rim);
      } else {
        bool xf = abs(n.x) > 0.5;
        float fw = xf ? vBS.z : vBS.x;
        float fc = xf ? vBC.z : vBC.x;
        float along = (xf ? vWPos.z : vWPos.x) - (fc - fw * 0.5);
        float y = vWPos.y - 0.25;
        vec4 seeds = houseSeeds(vBC.xz, vec4(0.0, 31.0, 57.0, 63.0)); // Bauart, Büroturm, Krone, Balkone
        float seed = seeds.x;
        bool office = abs(vBC.y - ${OFFICE_Y}) < 0.002; // Dienstgebäude (FBI): immer Bürofassade mit Fensterbändern oder Glas
        int style = office ? 0 : houseStyle(top, seed);
        int tk = office && top < 30.0 ? 0 : style == 0 ? int(seeds.y * 3.999) : -1; // Bauart des Büroturms
        float bay = style == 0 ? (tk == 3 ? 3.2 : 1.6) : style == 1 ? 3.1 : style == 2 ? 2.7 : 3.8;
        float flH = style == 0 ? 3.6 : style == 1 ? 3.0 : style == 2 ? 3.7 : 4.0;
        bool named = abs(vBC.y - 0.254) < 0.002; // Kennung aus buildChunk (SHOP_ROW_Y): gewöhnliches Haus mit Ladenzeile
        float ground = style == 1 && !named ? 3.3 : 4.2;
        // Geschosse gehen bis zur Attika glatt auf, sonst schneidet die Dachkante Fenster an
        float lastRow = max(1.0, floor((top - (style == 0 ? 0.85 : 1.15) - ground) / flH + 0.5));
        flH = clamp((top - (style == 0 ? 0.85 : 1.15) - ground) / lastRow, flH * 0.75, flH * 1.34);
        float ww = style == 0 ? (tk == 2 ? 0.66 : tk == 3 ? 0.76 : 0.94) : style == 1 ? 0.48 : style == 2 ? 0.42 : 0.62;
        float wh = style == 0 ? (tk == 1 ? 0.78 : tk == 2 ? 0.76 : tk == 3 ? 0.62 : 0.7) : style == 1 ? 0.5 : style == 2 ? 0.6 : 0.52;
        float margin = style == 0 && tk != 3 ? 0.3 : 0.7, rg = tk == 3 ? 2.0 : 3.0; // rg: Fensterachsen je Büro
        float span = max(fw - 2.0 * margin, 0.5);
        float nb = max(1.0, floor(span / bay));
        float bw = span / nb, loc = along - margin;
        float fx = fract(loc / bw), bayId = floor(loc / bw);
        bool corner = loc < 0.0 || loc > span;
        bool shop = y < ground, front = named && shop && !corner;
        float row = shop ? 0.0 : 1.0 + floor((y - ground) / flH);
        float fy = shop ? y / ground : fract((y - ground) / flH);
        bool attic = y > top - 0.25 - (style == 0 ? 0.6 : 0.9);
        float d = length(cameraPosition - vWPos);
        float fade = smoothstep(110.0, 260.0, d), kn = 1.0 - fade;
        // Fensterraster: verschwindet erst, wenn ein Pixel einen großen Teil von Achse oder Geschoss überdeckt (sonst Flimmern)
        float foot = max((xf ? abs(pdx.z) + abs(pdy.z) : abs(pdx.x) + abs(pdy.x)) / bw, (abs(pdx.y) + abs(pdy.y)) / flH), wf = smoothstep(0.24, 0.55, foot);
        vec2 id = vec2(bayId + floor(fc * 3.1), row + floor(top));
        // Büros fassen drei Scheiben zu einem Raum zusammen (Licht und Einrichtung gelten je Raum)
        float hw = hash21((style == 0 && !shop ? vec2(floor(bayId / rg) + floor(fc * 3.1), id.y) : id) + floor(vBC.xz));

        vec3 base = diffuseColor.rgb;
        if (style == 3) base = mix(base, vec3(0.55, 0.28, 0.2), 0.75);
        vec3 wall = base * mix(0.84, 1.0, smoothstep(0.0, 3.0, y));
        // Wandstruktur: Backsteinfugen, Altbau-Putzquader im Erdgeschoss, Plattenfugen beim Wohnhaus
        if (style == 3) {
          float br = step(0.88, fract(y / 0.09)) + step(0.94, fract((along + step(0.5, fract(y / 0.18)) * 0.12) / 0.24));
          wall *= 1.0 - min(br, 1.0) * 0.18 * kn;
          wall *= 0.92 + 0.16 * hash21(floor(vec2(along / 0.24, y / 0.09))) * kn;
        } else if (style == 2 && shop) {
          wall *= 1.0 - step(0.9, fract(y / 0.5)) * 0.25 * kn;
        } else if (style == 1) {
          wall *= 1.0 - (step(0.985, fract(y / flH)) + step(0.99, fract(along / (bw * 2.0)))) * 0.15 * kn;
        }
        // Verwitterung: großflächige Flecken, Regenschlieren unter den Fensterachsen, Dachkante und Sockel dunkler
        float stain = vnoise(vec2(along * 0.12 + seed * 17.0, y * 0.07));
        float streakCol = smoothstep(0.55, 0.95, hash21(vec2(floor(along / bw * 2.0), floor(fc) + 3.0)));
        float streak = streakCol * (0.5 + 0.5 * vnoise(vec2(along * 3.0, y * 0.35))) * (style == 0 ? 0.3 : 1.0);
        wall *= (0.9 + 0.14 * stain) * (1.0 - 0.1 * streak * kn);
        wall *= 1.0 - 0.12 * smoothstep(top - 3.0, top, y) * streakCol; // Schmutz läuft von der Attika herab
        float win = 0.0, inner = 0.0, frame = 0.0, sheen = 0.0, caveG = 1.0; // sheen: spiegelnde Brüstung ohne Raum dahinter, caveG: Schatten des Sturzes auf der Scheibe
        // Technikgeschosse: oberstes Geschoss, bei sehr hohen Türmen eines auf halber Höhe
        bool mech = style == 0 && !shop && top > 30.0 && (row >= lastRow || (lastRow > 17.0 && row == floor(lastRow * 0.55)));
        bool loggia = style == 1 && !shop && lattice(ivec2(int(bayId), int(floor(fc)))) < 0.35; // Balkone davor: world/facade.ts
        if (mech && !attic) {
          float slat = smoothstep(0.0, 0.7, fract(y / 0.3)), post = step(abs(fx - 0.5), 0.46);
          wall = mix(base * 0.55, mix(base * 0.8, base * (0.3 + 0.4 * slat) + 0.03, post), kn);
        } else if (!corner && !attic) {
          if (shop) {
            float sw = style == 0 ? 0.47 : 0.42;
            win = step(abs(fx - 0.5), sw) * step(0.1, fy) * step(fy, 0.76);
            inner = step(abs(fx - 0.5), sw - 0.03) * step(0.13, fy) * step(fy, 0.73);
          } else {
            float y0 = 0.5 - wh * 0.5 + 0.06, y1 = 0.5 + wh * 0.5 + 0.06;
            // Laibung: Die Scheibe sitzt hinter der Wand. Der Blickstrahl trifft Seite, Sturz oder Bank der Öffnung, sonst verschiebt er Scheibe und Raum
            float sunk = loggia ? 1.25 : tk == 3 ? 0.42 : tk == 2 ? 0.34 : style == 0 ? 0.0 : 0.17;
            sunk *= 1.0 - smoothstep(70.0, 125.0, d);
            vec2 hole = loggia ? vec2(0.46, 0.0) : vec2(ww * 0.5 + 0.03, 0.0);
            float h0 = loggia ? 0.05 : y0 - 0.03, h1 = loggia ? 0.94 : y1 + 0.03;
            bool open = abs(fx - 0.5) < hole.x && (tk == 2 || (fy > h0 && fy < h1));
            float cave = 1.0; // Schatten in der Öffnung
            bool rail = loggia && fy < 0.36 && !(d < 50.0 && named && seeds.w < 0.62 && !yardFace(xf ? vWPos.x : vWPos.z, sign(xf ? n.x : n.z))); // nah steht dort ein Balkon (BALCONY_SHARE). Brüstung: verputzt, Milchglas oder Stäbe
            if (rail && open && seed > 0.35 && seed < 0.7) rail = fy > 0.335 || fract(along / 0.13) < 0.2 * kn;
            if (open && !rail) {
              vec3 I = vWPos - cameraPosition;
              vec2 q = vec2(fx, fy) + sunk * vec2(xf ? I.z : I.x, I.y) / max(dot(I, -n), 0.05) / vec2(bw, flH);
              if (abs(q.x - 0.5) > hole.x) { open = false; wall *= loggia ? 0.62 : 0.7; }
              else if (tk != 2 && q.y > h1) { open = false; wall *= loggia ? 0.5 : 0.48; }
              else if (tk != 2 && q.y < h0) { open = false; wall = loggia ? vec3(0.3, 0.29, 0.28) : min(wall * 1.16, vec3(1.0)); }
              else {
                fx = q.x;
                if (tk != 2) fy = q.y; // Pfeilerfassade: nur seitlich, sonst wandert die Brüstung ins Nachbargeschoss
                cave = mix(1.0, loggia ? 0.6 : 0.72, smoothstep(0.35, 1.0, (fy - h0) / (h1 - h0)) * (loggia ? 1.0 : 0.8));
                if (loggia) { ww = 0.66; y0 = 0.08; y1 = 0.78; }
              }
            } else open = false;
            if (open || style == 0 && tk < 2) {
              win = step(abs(fx - 0.5), ww * 0.5 + 0.03) * step(y0 - 0.03, fy) * step(fy, y1 + 0.03);
              inner = step(abs(fx - 0.5), ww * 0.5) * step(y0, fy) * step(fy, y1);
              if (loggia) inner *= step(0.02, abs(fx - 0.5)); // zweiflügelige Tür
            }
            if (style == 3) inner *= 1.0 - max(step(abs(fract((fx - 0.5) / (ww / 3.0) + 0.5) - 0.5), 0.04), step(abs(fract((fy - y0) / (wh / 2.0)) - 0.5), 0.47) - step(abs(fract((fy - y0) / (wh / 2.0)) - 0.5), 0.45)) * kn; // Sprossen
            if (style == 2) { // Altbau: Gesims je Geschoss, Fensterverdachung
              wall = mix(wall, min(wall * 1.18 + 0.03, vec3(1.0)), step(fy, 0.07) * kn);
              wall = mix(wall, min(wall * 1.25, vec3(1.0)), step(abs(fx - 0.5), ww * 0.5 + 0.08) * step(y1 + 0.04, fy) * step(fy, y1 + 0.09) * kn);
            }
            float post = 0.0; // Pfosten der Glasfassaden, über die Pixelbreite gemittelt (sonst Punktmuster bei flachem Blick)
            if (style == 0 && tk < 2) {
              float pw = max(xf ? abs(pdx.z) + abs(pdy.z) : abs(pdx.x) + abs(pdy.x), 1e-4) / bw, xa = loc / bw - pw * 0.5, xb = xa + pw;
              post = ((floor(xb) - floor(xa)) * 0.06 + min(fract(xb), 0.03) + max(fract(xb) - 0.97, 0.0) - min(fract(xa), 0.03) - max(fract(xa) - 0.97, 0.0)) / pw;
              inner = step(y0, fy) * step(fy, y1) * (1.0 - clamp(post, 0.0, 1.0));
            }
            if (loggia) {
              if (rail) {
                bool milk = seed >= 0.7;
                wall = mix(wall, fy < 0.05 ? min(wall * 1.3, vec3(1.0)) : milk ? vec3(0.42, 0.52, 0.54) : seed <= 0.35 ? wall * 1.12 : vec3(0.16, 0.17, 0.18), kn);
                wall *= 1.0 - 0.45 * kn * step(0.335, fy) * step(fy, 0.36); // Handlauf
                if (milk && fy > 0.05) sheen = 0.6 * kn;
              } else if (open) wall *= cave;
            }
            if (tk == 0) wall = mix(base * 0.55, base * 0.4, step(fy, 0.12)); // Brüstungsband dunkel, Pfosten
            else if (tk == 1) { // Brüstung aus getöntem Glas, schmale helle Profile
              vec3 pane = (seed < 0.2 ? vec3(0.1, 0.17, 0.18) : seed < 0.4 ? vec3(0.17, 0.14, 0.1) : vec3(0.09, 0.13, 0.19)) * (0.85 + 0.3 * hash21(id + 31.0));
              float prof = fy < 0.025 || abs(fy - y0 + 0.015) < 0.012 ? 1.0 : clamp(post, 0.0, 1.0);
              wall = mix(pane, min(base * 0.8 + 0.12, vec3(1.0)), prof * kn);
              sheen = 0.9 * kn * (1.0 - prof);
              frame = 0.0;
            } else if (tk == 2) { // Pfeiler: gerundet, dazwischen dunkle Brüstung
              float u = (abs(fx - 0.5) - hole.x) / (0.5 - hole.x);
              wall = mix(base * 0.8, open ? base * 0.36 : wall * (0.82 + 0.3 * clamp(u, 0.0, 1.0)), kn);
            } else if (tk == 3) wall *= 1.0 - 0.3 * kn * (1.0 - step(0.012, fy) * step(abs(fx - 0.5), 0.494)); // Plattenfuge
            if (open && !loggia && tk != 1) caveG = cave;
          }
          frame = win - inner;
        }
        float nw = 1.0 - smoothstep(35.0, 75.0, d); // Nähe: Raumtiefe, Vorhänge, Anbauten
        bool flipX = xf ? n.x > 0.0 : n.z < 0.0; // Schrift von links nach rechts lesbar
        // Giebelwerbung: verblasste Wandmalerei auf einzelnen Seiten von Altbau und Backstein, ersetzt dort die Fenster
        float adH = lattice(ivec2(floor(vBC.xz * 0.5 + 0.01)) + ivec2((xf ? 3 : 7) + int(sign(xf ? n.x : n.z)), 911));
        if (named && style >= 2 && adH < 0.2 && nb >= 4.0 && top > 13.0) {
          float aw = (nb - 2.0) * bw, ax = (loc - bw) / aw, ah = min(2.0 * flH, top - ground - 2.0), ay = (y - ground - 0.5) / ah;
          if (ax > 0.0 && ax < 1.0 && ay > 0.0 && ay < 1.0) {
            float pick = adH * 5.0, lx = flipX ? 1.0 - ax : ax;
            vec3 bg = pick < 0.3 ? vec3(0.05, 0.13, 0.2) : pick < 0.6 ? vec3(0.34, 0.07, 0.04) : vec3(0.62, 0.5, 0.28);
            vec3 fg = pick < 0.6 ? vec3(0.8, 0.72, 0.54) : vec3(0.2, 0.06, 0.04);
            float tw = min(aw * 0.86, ah * 4.0), tx = (lx - 0.5) * aw / tw + 0.5, ty = (ay - 0.32) * ah / (tw / 8.0) + 0.5, ink = 0.0;
            if (tx > 0.0 && tx < 1.0 && ty > 0.0 && ty < 1.0) {
              vec2 gs = vec2(1.0 / tw, 8.0 / (tw * 16.0));
              ink = textureGrad(uShopNames, vec2(tx, 1.0 - (floor(fract(pick * 7.3) * 15.99) + 1.0 - ty) / 16.0), vec2(xf ? pdx.z : pdx.x, pdx.y) * gs, vec2(xf ? pdy.z : pdy.x, pdy.y) * gs).r;
            }
            vec2 sunP = vec2((lx - 0.5) * aw, (ay - 0.5) * ah); // Strahlenkranz über dem Namen
            float sr = length(sunP) / ah;
            if (ay > 0.5) ink = max(ink, max(step(sr, 0.15), step(0.19, sr) * step(sr, 0.4) * step(0.5, fract(atan(sunP.y, sunP.x) * 3.5))));
            vec2 edge = vec2(min(ax, 1.0 - ax) * aw, min(ay, 1.0 - ay) * ah);
            if (min(edge.x, edge.y) > 0.16 && min(edge.x, edge.y) < 0.28) ink = 1.0;
            float worn = 0.62 + 0.38 * smoothstep(0.3, 0.6, vnoise(vec2(along * 0.9, y * 0.7) + seed * 50.0)); // abgeblättert
            wall = mix(wall, mix(bg, fg, ink) * (0.85 + 0.3 * stain), worn * 0.92);
            win = inner = frame = 0.0;
            gGlow += wall * 0.3 * smoothstep(1.3, 0.0, ay) * kn; // Strahler unter der Malerei
          }
        }
        // Klimagerät unter dem Fenster, Fallrohr an der Hauskante
        if (nw > 0.0 && !shop && !attic && !corner && (style == 1 || style == 3) && win < 0.5) {
          float ac = hash21(id * 1.7 + 5.0);
          vec2 q = vec2((fx - 0.5) * bw - 0.25, fy * flH - (style == 1 ? 0.5 : 0.72));
          if (ac < 0.13 && !loggia && abs(q.x) < 0.43 && q.y > -0.5 && q.y < 0.28) {
            if (q.y > -0.28) {
              float fan = length(q - vec2(0.12, 0.0));
              vec3 box = vec3(0.6, 0.6, 0.57) * (0.82 + 0.3 * smoothstep(-0.28, 0.28, q.y));
              if (fan < 0.21) box *= fan < 0.05 ? 0.6 : 0.3 + 0.25 * step(0.5, fract(fan * 22.0)); // Lüftergitter
              else if (q.x < -0.14) box *= 0.75 + 0.25 * step(0.4, fract(q.y * 18.0)); // Lamellen
              wall = mix(wall, box, nw);
            } else wall *= 1.0 - 0.35 * nw * smoothstep(-0.5, -0.28, q.y); // Schatten und Rostfahne darunter
          }
        }
        if (nw > 0.0 && named && style != 0 && !attic && fw > 5.0 && seed > 0.2) {
          float px = (along - 0.34) / 0.065;
          if (abs(px) < 1.0) wall = mix(wall, vec3(0.3, 0.31, 0.31) * (0.6 + 0.55 * sqrt(1.0 - px * px)) * (fract(y / 2.4) < 0.03 ? 0.6 : 1.0), nw);
          else if (px > 0.0 && px < 2.2) wall *= 1.0 - 0.22 * nw * (2.2 - px) / 1.2; // Schatten neben dem Rohr
        }
        if (attic) wall = mix(wall, min(base * 1.12, vec3(1.0)), step(top - 0.25 - y, 0.18)); // Abdeckblech oben
        // Glas: Himmel spiegelt oben, unten dunkler; einzelne Fenster mit Vorhang oder Jalousie
        vec3 sky = style == 0 ? vec3(0.42, 0.58, 0.68) : vec3(0.5, 0.62, 0.72);
        vec3 glass = mix(vec3(0.1, 0.15, 0.21), sky, fy * 0.8 + 0.1);
        if (style == 0) glass = mix(glass, tk == 1 ? glass * vec3(0.75, 0.9, 1.05) : glass, 0.5), glass = mix(glass, seed < 0.2 ? vec3(0.25, 0.42, 0.45) : seed < 0.4 ? vec3(0.42, 0.34, 0.24) : vec3(0.2, 0.3, 0.45), 0.4); // Tönung je Hochhaus: grün, bronze, blau
        if (!shop && hw > 0.72 && style != 0) glass = mix(glass, vec3(0.85, 0.8, 0.68), 0.55 * step(0.45, fy)); // Vorhang oben
        if (!shop && hw < 0.12 && style != 0) glass *= 1.0 - step(0.5, fract(fy * 18.0)) * 0.35; // Jalousie
        if (shop) glass = mix(vec3(0.12, 0.14, 0.16), vec3(0.95, 0.88, 0.7), step(0.35, hw) * 0.6);
        // Raum hinter der Scheibe: Blickstrahl trifft Rückwand, Seitenwände, Boden oder Decke (Maße in Metern); davor Möbel, Personen, Vorhänge
        vec3 roomL = vec3(1.0); // Helligkeit und Farbe bei eingeschaltetem Licht
        if (!shop && inner > 0.5 && nw > 0.0) {
          float r1 = fract(hw * 37.7 + seed), r2 = fract(hw * 71.9 + seed * 5.0), r3 = fract(hw * 113.3 + seed * 3.0), r4 = fract(hw * 191.7 + seed * 9.0);
          bool office = style == 0;
          float rw = office ? bw * rg : bw, H = flH - 0.15, D = office ? 6.0 : 4.0;
          vec2 q0 = vec2(office ? (bayId - floor(bayId / rg) * rg + fx - 0.5 * rg) * bw : (fx - 0.5) * bw, fy * flH);
          vec3 I = vWPos - cameraPosition;
          vec2 per = vec2(xf ? I.z : I.x, I.y) / max(dot(I, -n), 0.05);
          float px = per.x < 0.0 ? min(per.x, -1e-3) : max(per.x, 1e-3), py = per.y < 0.0 ? min(per.y, -1e-3) : max(per.y, 1e-3);
          float tx = ((px > 0.0 ? 0.5 : -0.5) * rw - q0.x) / px, ty = ((py > 0.0 ? H : 0.05) - q0.y) / py;
          float t = max(min(D, min(tx, ty)), 0.0);
          vec2 h = q0 + per * t;
          vec3 paint = office ? vec3(0.78, 0.8, 0.8) : r1 < 0.4 ? vec3(0.86, 0.78, 0.64) : r1 < 0.6 ? vec3(0.62, 0.7, 0.6) : r1 < 0.8 ? vec3(0.62, 0.68, 0.76) : vec3(0.78, 0.5, 0.38);
          vec3 c = paint;
          if (t >= D - 1e-3) { // Rückwand: Tür oder Schrank, Bild
            float dx = h.x - (r2 - 0.5) * rw * 0.6;
            if (abs(dx) < 0.45 && h.y < 2.1) c = r3 < 0.5 ? vec3(0.4, 0.26, 0.15) : vec3(0.85, 0.83, 0.78);
            else if (abs(abs(dx) - 0.95) < 0.3 && h.y > 1.35 && h.y < 1.95) c = 0.25 + 0.5 * vec3(r3, r4, r2);
          } else if (ty < tx) c = py > 0.0 ? vec3(0.9) + (office ? 1.1 * step(abs(fract(h.x / 1.6) - 0.5), 0.14) * step(0.25, fract(t / 2.0)) : 0.0) : (office ? vec3(0.3, 0.32, 0.36) : vec3(0.42, 0.28, 0.17));
          else c *= 0.82; // Seitenwand
          vec3 L = vec3(h.x, h.y - H + 0.4, t - D * 0.5);
          c *= 0.42 + (office ? 0.5 : 1.0 / (1.0 + 0.55 * dot(L, L)));
          vec2 p2 = q0 + per * (office ? 1.8 : 2.6); // Möbel: Schreibtisch mit Bildschirmen oder Sofa, Regal, Pflanze
          if (t > (office ? 1.8 : 2.6)) {
            float u = p2.x + (r3 - 0.5);
            if (office) {
              float m = abs(fract(u / 1.5) - 0.5) * 1.5;
              if (p2.y < 0.76) c = vec3(0.22, 0.2, 0.19); else if (m < 0.3 && p2.y > 0.86 && p2.y < 1.24) c = r4 < 0.5 ? vec3(0.06) : vec3(0.35, 0.5, 0.7);
            } else if (r4 < 0.4) { if (abs(u) < 0.85 && p2.y < 0.85) c = vec3(0.3, 0.14, 0.1) + 0.15 * vec3(r2, r1, r3); }
            else if (r4 < 0.7) { if (abs(u) < 0.5 && p2.y < 1.95) c = fract(p2.y / 0.39) < 0.1 ? vec3(0.24, 0.15, 0.09) : mix(vec3(0.2, 0.13, 0.08), 0.15 + 0.5 * vec3(hash21(floor(p2 * vec2(14.0, 2.56))), r1, r2), 0.7); }
            else if (length((p2 - vec2(0.5 - r3, 1.15)) * vec2(1.0, 0.75)) < 0.36 + 0.08 * sin(atan(p2.y - 1.15, u) * 8.0)) c = vec3(0.1, 0.26, 0.09);
            if (!office && length((q0 + per * D * 0.5 - vec2(0.0, H - 0.55)) * vec2(0.8, 1.2)) < 0.17) c = vec3(2.2, 1.9, 1.4); // Hängelampe
          }
          if (r2 > 0.84) { // Person am Fenster, bewegt sich langsam
            vec2 w = q0 + per * 0.9 - vec2((r3 - 0.5) * 0.9 + 0.12 * sin(uTime * 0.35 + r4 * 40.0), 0.0);
            if (length((w - vec2(0.0, 1.62)) * vec2(1.15, 0.9)) < 0.115 || (w.y < 1.46 && abs(w.x) < 0.24 - 0.12 * smoothstep(1.3, 1.46, w.y))) c = vec3(0.07, 0.06, 0.06) + 0.1 * vec3(r4, r1, r3);
          }
          float ex = abs(fx - 0.5) / (ww * 0.5), cloth = 0.0; // Vorhang oder Jalousie direkt hinter der Scheibe
          vec3 cc = vec3(0.82, 0.78, 0.7);
          if (office) { if (r1 < 0.4) { float low = 0.85 - 0.45 * r3; cloth = step(low, fy) * (0.55 + 0.45 * step(0.35, fract(fy * 30.0))); cc = vec3(0.7, 0.72, 0.72); } }
          else if (r1 < 0.36) { cloth = step(0.5 + 0.25 * r2, ex); cc = mix(vec3(0.85, 0.8, 0.7), r3 < 0.35 ? vec3(0.6, 0.22, 0.16) : r3 < 0.6 ? vec3(0.3, 0.42, 0.5) : vec3(0.85, 0.8, 0.7), 0.8); }
          else if (r1 < 0.52) cloth = 0.88; // zugezogen
          else if (r1 < 0.64) cloth = step(0.62 - 0.2 * r2, fy); // Rollo
          if (!office) cc *= 0.82 + 0.2 * sin(fx * bw * 38.0 + sin(fx * 23.0) * 1.5) * step(r1, 0.52); // Falten
          roomL = mix(c, cc * 0.85, cloth);
          glass = mix(glass, mix(min(c, vec3(0.6)) * 0.2 + vec3(0.015, 0.02, 0.028), cc * 0.6, cloth), nw * (office ? 0.5 : 0.82)); // ohne Licht: dunkler Raum, heller Stoff
        }
        float hourN = uHour < 12.0 ? uHour + 24.0 : uHour; // Abend und Nacht fortlaufend: 18 bis 36 Uhr
        bool lit = (hw > 0.86) || (shop && hw > 0.35) || (!shop && hw > 0.55 && hw < 0.68);
        if (!shop) { // abends brennt mehr Licht, nach der Schlafenszeit (Büros: Feierabend) bleibt knapp ein Drittel an
          bool awake = hourN < (style == 0 ? 19.5 : 21.5) + 4.5 * fract(hw * 173.0);
          lit = awake ? lit || (hw > 0.68 && hw < 0.8) : lit && fract(hw * 59.0) < 0.3;
        }
        if (!front) wall = mix(wall, wall * 0.55, frame * kn);
        float cover = mix(inner + frame * fade * (1.0 - wf), style != 0 ? 0.32 : mech ? 0.0 : tk == 1 ? 0.8 : tk == 2 ? 0.5 : tk == 3 ? 0.45 : 0.75, wf);
        diffuseColor.rgb = mix(wall, mix(glass * caveG, vec3(0.45, 0.52, 0.6), fade), clamp(cover, 0.0, 1.0) * 0.94);
        diffuseColor.rgb *= mix(1.0, 0.86, uWet);
        // Ladenzeile gewöhnlicher Häuser: Einheiten von rund 5 m mit Tür, Schaufenster samt Auslage und Namensschild (Maße in Metern)
        bool shopLit = false;
        vec3 room = vec3(0.0);
        if (front) {
          float nu = max(1.0, floor(span / 5.0)), uw = span / nu, uid = floor(loc / uw), um = loc - uid * uw;
          bool flip = xf ? n.x > 0.0 : n.z < 0.0; // von links nach rechts lesbar
          if (flip) um = uw - um;
          vec2 sid = shopSid(uid, fc, vBC.xz, sign(xf ? n.x : n.z));
          vec4 hu = unitHashes(sid);
          float h1 = hu.x, h2 = hu.y, h3 = hu.z, h4 = hu.w, h5 = unitHash(sid, 5);
          bool tagged = false;
          float near = 1.0 - smoothstep(28.0, 75.0, d);
          float fb = min(3.12, vBS.y - 1.2), wt = fb - 0.12; // Unterkante Schild, Oberkante Fenster
          vec3 I = vWPos - cameraPosition;
          vec2 per = vec2((xf ? I.z : I.x) * (flip ? -1.0 : 1.0), I.y) / max(dot(I, -n), 0.05); // Blick in den Raum je Meter Tiefe
          float glassM = 0.0;
          vec3 col = wall * (y < 0.42 ? 0.6 : 1.0);
          float ns = sign(xf ? n.x : n.z);
          if (yardFace(xf ? vBC.x + ns * vBS.x * 0.5 : vBC.z + ns * vBS.z * 0.5, ns)) { // Rückfassade am Innenhof
            float cxu = um - uw * 0.5, ax = abs(cxu);
            col = wall * 0.94;
            if (near > 0.0) {
              float g = vnoise(vec2(along * 1.3, y * 0.5 + h1 * 9.0)), run = vnoise(vec2(along * 5.0, y * 0.35));
              col *= 1.0 - near * (0.34 * smoothstep(1.5, 0.0, y - g * 0.9) + 0.16 * smoothstep(0.55, 0.8, run));
              col = mix(col, vec3(0.16, 0.2, 0.1), near * 0.5 * smoothstep(0.55, 0.8, g) * smoothstep(0.7, 0.05, y)); // Moos am Sockel
            }
            if (h1 < 0.36) { // Stahltür, daneben Zähler- oder Lüftungskasten
              vec3 steel = h2 < 0.4 ? vec3(0.2, 0.27, 0.24) : h2 < 0.7 ? vec3(0.3, 0.31, 0.32) : vec3(0.24, 0.12, 0.09);
              if (ax < 0.62 && y < 2.28) {
                col = vec3(0.13);
                if (ax < 0.54 && y < 2.2) {
                  col = steel * (0.92 + 0.16 * step(0.5, fract(y / 0.73)) * near);
                  if (h3 > 0.5 && ax < 0.2 && y > 1.45 && y < 1.95) { glassM = 1.0; room = vec3(0.34, 0.36, 0.34) * (1.0 - 0.45 * near * step(0.8, max(fract(um * 14.0), fract(y * 14.0)))); shopLit = h4 > 0.3; }
                  else if (cxu > 0.36 && cxu < 0.46 && y > 1.0 && y < 1.08) col = vec3(0.6);
                }
              } else if (abs(cxu - 1.5) < 0.36 && y > 0.75 && y < 1.75) col = (abs(cxu - 1.5) > 0.33 ? vec3(0.22) : vec3(0.42, 0.43, 0.4)) * (1.0 - 0.3 * near * step(1.35, y) * step(0.5, fract(y * 14.0)));
              else if (abs(cxu + 1.5) < 0.34 && y > 2.35 && y < 2.85) col = vec3(0.34, 0.35, 0.35) * (0.5 + 0.7 * fract(y / 0.08) * near + 0.35 * (1.0 - near)); // Lüftungsgitter
            } else if (h1 < 0.74) { // hohe, vergitterte Fenster
              float wx = abs(ax - 0.95);
              if (wx < 0.6 && y > 1.42 && y < 2.74) {
                col = y < 1.52 ? vec3(0.4) : wall * 1.12;
                if (wx < 0.52 && y > 1.52 && y < 2.66) {
                  glassM = 1.0; shopLit = h5 > 0.45;
                  room = mix(vec3(0.19, 0.24, 0.26), vec3(0.36, 0.33, 0.26), step(0.5, h2)) * (0.8 + 0.3 * smoothstep(1.5, 2.6, y)); // Milchglas
                  if (h3 < 0.65) { float bar = max(step(abs(fract(um / 0.15) - 0.5), 0.09), step(abs(fract(y / 0.5) - 0.5), 0.035)); room *= 1.0 - 0.75 * bar * near; glassM = 1.0 - bar * near; col = vec3(0.1); }
                }
              } else if (wx < 0.34 && y > 0.1 && y < 0.36) col = vec3(0.07) + 0.1 * near * step(0.5, fract(um / 0.07)); // Kellerschacht
            } else if (h1 < 0.86) { // Rolltor der Anlieferung
              tagged = h4 < 0.6;
              if (ax < 1.3 && y < 2.95) {
                col = vec3(0.16);
                if (ax < 1.2 && y < 2.85) col = (h2 < 0.5 ? vec3(0.34, 0.36, 0.37) : vec3(0.2, 0.27, 0.33)) * (0.8 + 0.28 * smoothstep(0.1, 0.5, fract(y / 0.14)) * near);
                if (y < 0.28 && near > 0.0) col = mix(col, mix(vec3(0.5, 0.36, 0.03), vec3(0.05), step(0.5, fract((um + y) / 0.3))), near * 0.8);
              }
            } else if (h4 < 0.5) tagged = true;
            else if (ax < 1.5 && y > 0.8 && y < 2.9) { // zugemauertes Fenster, Reste von Plakaten
              vec2 q = vec2((um) / 0.75, (y - 0.8) / 1.05), ic = floor(q), f = fract(q);
              float r = hash21(ic + sid + 4.0);
              if (r > 0.3 && f.x > 0.06 && f.x < 0.9 && f.y > 0.05 && f.y < 0.92) col = mix(col, (f.y > 0.5 ? mix(vec3(0.45, 0.12, 0.1), vec3(0.1, 0.3, 0.42), fract(r * 7.0)) : vec3(0.5, 0.47, 0.4) - 0.25 * step(0.6, fract(f.y * 9.0)) * step(f.x, 0.75)), (0.55 + 0.35 * r) * near + 0.4 * (1.0 - near));
            }
            if (um < 0.16 && um > 0.05) col = vec3(0.36, 0.37, 0.37) * (um < 0.08 ? 0.6 : 1.0) * (fract(y / 1.5) < 0.05 ? 0.6 : 1.0); // Fallrohr
          } else if (h1 > (style == 1 ? 0.4 : style >= 2 ? 0.72 : 2.0)) { // Haustür und zwei Fenster (DOOR_UNIT in world/facade.ts)
            float dx = abs(um - uw * 0.5), wx = abs(dx - uw * 0.32);
            vec3 wood = h2 < 0.35 ? vec3(0.2, 0.11, 0.06) : h2 < 0.7 ? vec3(0.07, 0.16, 0.13) : vec3(0.12, 0.15, 0.22);
            if (dx < 0.72 && y < 2.55) {
              col = wall * 1.25;
              if (dx < 0.58 && y < 2.42) {
                col = wood * (1.0 - 0.45 * near * step(0.4, max(step(abs(dx - 0.3), 0.2), 0.0) * step(abs(fract(y / 0.75) - 0.5), 0.34)) * 0.6);
                if (y > 1.95) { glassM = 1.0; room = vec3(0.5, 0.4, 0.25); shopLit = h4 > 0.3; }
              }
            } else if (wx < 0.66 && y > 0.95 && y < min(2.6, wt)) {
              col = wall * 1.2;
              if (wx < 0.58 && y > 1.03 && y < min(2.52, wt - 0.08) && abs(wx) > 0.025) { glassM = 1.0; room = mix(vec3(0.16, 0.18, 0.2), vec3(0.6, 0.56, 0.48), step(0.3, wx)); shopLit = h5 > 0.55; }
            }
          } else {
            int cat = int(h2 * 3.999);
            float dc = h5 < 0.5 ? 1.05 : uw - 1.05, dx = abs(um - dc);
            vec3 sign = h3 < 0.2 ? vec3(0.28, 0.03, 0.04) : h3 < 0.4 ? vec3(0.02, 0.13, 0.09) : h3 < 0.6 ? vec3(0.02, 0.06, 0.17) : h3 < 0.8 ? vec3(0.04, 0.04, 0.045) : vec3(0.62, 0.55, 0.42);
            bool paleSign = h3 >= 0.8;
            vec3 trim = paleSign ? vec3(0.2, 0.13, 0.08) : sign * 0.8 + 0.02;
            bool open = shopOpen(cat, h4) > 0.5, shut = h4 < 0.1 || (!open && h4 < 0.5); // nach Ladenschluss Rollladen oder dunkles Schaufenster
            if (um > 0.2 && um < uw - 0.2 && y > fb && y < fb + 0.64) { // Namensschild
              float tw = min(3.8, uw - 0.7), tx = (um - uw * 0.5) / tw + 0.5, ty = (y - fb - 0.32) / (tw / 8.0) + 0.5;
              float nm = float(cat * 4) + floor(h1 * (style == 1 ? 2.5 : 1.0) * 3.999), ink = 0.0;
              if (tx > 0.0 && tx < 1.0 && ty > 0.0 && ty < 1.0) {
                vec2 gs = vec2(1.0 / tw, 8.0 / (tw * 16.0));
                ink = textureGrad(uShopNames, vec2(tx, 1.0 - (nm + 1.0 - ty) / 16.0), vec2(xf ? pdx.z : pdx.x, pdx.y) * gs, vec2(xf ? pdy.z : pdy.x, pdy.y) * gs).r;
              }
              ink = mix(0.16, ink, 1.0 - smoothstep(70.0, 130.0, d));
              vec3 ic = paleSign ? vec3(0.09, 0.05, 0.03) : vec3(0.86, 0.8, 0.66);
              col = mix(sign * (y > fb + 0.59 || y < fb + 0.05 ? 1.5 : 1.0), ic, ink);
              if (h4 > 0.2 && open) gGlow += paleSign ? sign * (1.0 - ink) * 0.8 : (sign * 0.5 + vec3(1.0, 0.85, 0.6) * ink * 1.5) * kn;
            } else if (um > 0.32 && um < uw - 0.32 && y < wt) {
              col = trim;
              float dW = uw - 2.0 * 0.32, jx = dx < 0.66 ? 0.0 : fract((um - 0.32) / (dW / 3.0));
              bool door = dx < 0.66;
              bool pane = door ? (dx < 0.5 && ((y > 0.18 && y < 2.2) || (y > 2.34 && y < wt - 0.06))) : (y > 0.5 && y < wt - 0.06 && dx > 0.74 && um > 0.39 && um < uw - 0.39 && jx > 0.018 && jx < 0.982);
              if (shut && y < wt - 0.05 && (door || y > 0.45)) col = vec3(0.3, 0.31, 0.32) * (0.78 + 0.3 * smoothstep(0.1, 0.5, fract(y / 0.11)) * near), tagged = true; // Rollladen
              else if (pane) {
                glassM = 1.0; shopLit = h4 > 0.28 && open;
                vec2 p1 = vec2(um, y) + per * 0.6, p2 = vec2(um, y) + per * 3.0; // Auslage 0,6 m, Rückwand 3 m hinter der Scheibe
                vec3 paint = cat == 0 ? vec3(0.62, 0.5, 0.34) : cat == 1 ? vec3(0.66, 0.6, 0.57) : cat == 2 ? vec3(0.42, 0.48, 0.54) : vec3(0.5, 0.6, 0.54);
                room = paint * (0.55 + 0.35 * smoothstep(0.2, 2.6, p2.y));
                vec3 goods = room;
                if (near > 0.0) { // fern nur die gemittelte Raumfarbe (spart Rechenzeit)
                vec2 gx = vec2(xf ? pdx.z : pdx.x, pdx.y), gy = vec2(xf ? pdy.z : pdy.x, pdy.y);
                if (p2.y < 0.0) room = vec3(0.3, 0.25, 0.2) * 0.8; // Boden
                else if (p2.y > 3.1) room = vec3(0.5) + 0.5 * step(abs(fract(p2.x / 1.6) - 0.5), 0.2); // Decke mit Leuchten
                else { vec4 w = wares(vec2(p2.x + h1 * 9.0, p2.y), 3.2, vec2(cat, 0.0), gx * (1.0 + 3.0 / d), gy * (1.0 + 3.0 / d)); room = mix(room, w.rgb, w.a); }
                goods = room;
                if (!door) {
                  vec4 w = wares(vec2(p1.x + h1 * 5.0, p1.y - 0.5), 2.4, vec2(cat, 1.0), gx * (1.0 + 0.6 / d), gy * (1.0 + 0.6 / d));
                  goods = mix(room * (1.0 - 0.25 * smoothstep(1.4, 0.6, p1.y)), w.rgb, w.a);
                } else if (dx > 0.36 && dx < 0.41 && y > 0.85 && y < 1.35) { goods = vec3(0.7); glassM = 0.3; } // Türgriff
                }
                room = mix(paint * 0.55, goods, near);
                if (door && near > 0.0 && dx < 0.24 && y > 1.5 && y < 1.68) { // Schild in der Tür: grün offen, rot geschlossen
                  vec3 lamp = open ? vec3(0.1, 0.75, 0.25) : vec3(0.8, 0.08, 0.05);
                  float rim = step(0.2, dx) + step(y, 1.53) + step(1.65, y);
                  room = mix(room, rim > 0.0 ? lamp : lamp * 0.35 + 0.5 * step(0.5, fract(um * 14.0)) * step(abs(y - 1.59), 0.035), near);
                  gGlow += lamp * 0.5 * near;
                } else if (!open) { room *= 0.6; gGlow += room * 0.14 * near; } // Notlicht
              }
            }
          }
          if (tagged && near > 0.0 && h5 < 0.65) { // Graffiti auf dem Rollladen: dicke Buchstaben mit dunklem Rand, leicht geneigt
            vec2 g = vec2((um - uw * 0.5) / 0.6 - (y - 1.35) * 0.35, (y - 1.35 - 0.12 * sin(um * 2.2 + h1 * 6.0)) / 0.5);
            float gi = floor(g.x + 0.5), k1 = hash21(vec2(gi, 2.0) + sid);
            vec2 l = vec2(g.x - gi, g.y * (0.9 + 0.25 * k1));
            float yc = abs(l.y) - 0.78, line;
            if (k1 < 0.28) line = abs(length(l * vec2(1.0, 0.45)) - 0.27); // O
            else if (k1 < 0.52) line = min(max(abs(l.x + 0.24), yc), abs(length((l - vec2(0.0, 0.36)) * vec2(1.0, 0.75)) - 0.26)); // P
            else if (k1 < 0.78) line = max(abs(l.x - 0.26 * sin(l.y * 3.9)), yc); // S
            else line = min(max(abs(abs(l.x) - 0.2 * (0.9 - l.y)), yc), max(abs(l.y + 0.25) * 0.6, abs(l.x) - 0.2)); // A
            float body = step(abs(gi), 1.5 + floor(h3 * 2.0));
            vec3 spray = h3 < 0.35 ? vec3(0.75, 0.12, 0.35) : h3 < 0.7 ? vec3(0.1, 0.45, 0.65) : vec3(0.8, 0.5, 0.08);
            col = mix(col, vec3(0.03), body * step(line, 0.2) * near);
            col = mix(col, spray * (0.8 + 0.4 * h5), body * step(line, 0.12) * near);
          }
          if (glassM > 0.0) col = room * 0.85;
          cover = glassM;
          lit = false;
          diffuseColor.rgb = col * mix(1.0, 0.86, uWet);
        }
        // Glas spiegelt: Fresnel (flacher Blick spiegelt mehr), jede Scheibe minimal verkippt, damit nicht alles ein Spiegel ist
        {
          float gm = clamp(max(cover, sheen), 0.0, 1.0) * (lit ? 0.35 : 1.0) * (shopLit ? 1.0 - 0.6 * uNight : 1.0);
          vec3 V = normalize(cameraPosition - vWPos);
          vec3 nn = n;
          float tilt = (hash21(id + 11.0) - 0.5) * 0.06 * kn;
          if (xf) nn.z += tilt; else nn.x += tilt;
          nn.y += (hash21(id + 23.0) - 0.5) * 0.04 * kn;
          nn = normalize(nn);
          vec3 R = reflect(-V, nn);
          float f0 = tk == 1 ? 0.22 : style == 0 ? 0.16 : shop ? 0.07 : 0.05;
          float fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(V, nn), 0.0, 1.0), 5.0);
          float amt = gm * fres * (style == 0 ? 1.0 : 0.75);
          diffuseColor.rgb *= 1.0 - amt * 0.7;
          gRefl = skyReflect(R) * amt;
          if (shopLit) { gGlow += room * cover * 1.15 * kn; gRefl += room * cover * 0.12 * (1.0 - uNight); } // Ladenlicht, tagsüber nur schwach
        }
        // Ferne: einzelne Fenster wären kleiner als ein Pixel (Flimmern), daher gemitteltes Licht je Gebäude, über die Geschosse nur leicht gestreut
        if (wf > 0.0 && !corner && !attic && !mech) {
          float grp = hash21(vec2(floor(row / 3.0), floor(along / 9.0)) + floor(vBC.xz) * 0.13);
          float share = (0.46 + 0.18 * grp) * (0.6 + 0.4 * seed);
          vec3 warm = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.9, 1.0), step(0.7, hash21(vec2(seed, 3.0))));
          gGlow += warm * share * wf * (shop ? 0.5 * (hourN > 22.5 ? 0.4 : 1.0) : 0.32 * (1.0 - 0.5 * smoothstep(22.0, 25.5, hourN)));
        }
        if (lit) { // Licht je Fenster: meist warmes Glühlicht, dazu kaltweiße LED, bläulicher Fernseher; Helligkeit gestreut
          float h2 = fract(hw * 53.7 + seed * 7.1), h3 = fract(hw * 91.3 + seed * 3.7);
          vec3 tint = h2 < 0.55 ? vec3(1.0, 0.78, 0.46) : h2 < 0.8 ? vec3(1.0, 0.93, 0.78) : h2 < 0.93 ? vec3(0.78, 0.87, 1.0) : vec3(0.5, 0.62, 1.0);
          if (shop) tint = vec3(1.0, 0.9, 0.7); // Schaufenster einheitlich hell
          gGlow = tint * inner * (1.0 - wf) * (shop ? 0.6 : 0.36 + 0.34 * h3);
          if (!shop) {
            gGlow *= mix(vec3(1.0), roomL * 1.05, nw);
            if (h2 >= 0.93) gGlow *= 0.7 + 0.5 * hash21(vec2(floor(uTime * 3.0), hw * 60.0)); // Fernseher flackert
          }
          if (shop) {
            vec3 front = h2 < 0.5 ? vec3(1.0, 0.82, 0.55) : h2 < 0.75 ? vec3(0.95, 0.95, 0.9) : h2 < 0.9 ? vec3(0.65, 0.85, 1.0) : vec3(1.0, 0.62, 0.55);
            float cell = hash21(vec2(floor(fx * 7.0), floor(fy * 6.0)) + id);
            float goods = step(fy, 0.46) * step(0.42, cell) * step(fract(fy * 6.0), 0.78); // Auslage: dunkle Umrisse
            float mullion = step(abs(fract(fx * 3.0) - 0.5), 0.47);
            float ceiling = 0.5 + 0.75 * smoothstep(0.25, 0.7, fy);
            gGlow = front * inner * kn * (0.18 + 0.34 * h3) * ceiling * (1.0 - 0.7 * goods) * (0.35 + 0.65 * mullion);
          }
        }
        // Krone: Technikgeschoss unter dem Dach nachts angestrahlt (warm, kühl oder farbig), bei knapp der Hälfte der Türme
        if (mech && !attic && top > 45.0 && row >= lastRow) {
          float ck = seeds.z;
          if (ck > 0.55) gGlow = (ck < 0.75 ? vec3(1.0, 0.76, 0.46) : ck < 0.88 ? vec3(0.62, 0.8, 1.0) : ck < 0.94 ? vec3(0.25, 0.9, 0.8) : vec3(0.95, 0.3, 0.35)) * (0.08 + 0.34 * (1.0 - fy) * (1.0 - fy)) * mix(0.75, 0.35 + 0.8 * smoothstep(0.0, 0.7, fract(y / 0.3)), kn);
        }
        // Hauswände an den Laternen: warmer Schein auf den unteren Geschossen
        if (uNight > 0.02 && y < 12.0 && d < 160.0) gGlow += diffuseColor.rgb * vec3(1.0, 0.8, 0.55) * lampPoolWide(vWPos.xz) * exp(-(y - 2.5) * (y - 2.5) / 22.0) * (1.0 - smoothstep(110.0, 160.0, d));
      }
    }
  `);
  const prev = base.onBeforeCompile;
  base.onBeforeCompile = (shader, renderer) => {
    prev.call(base, shader, renderer);
    shader.uniforms.uShopNames = { value: shopNameTexture() };
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWN;', 'varying vec3 vWN;\nuniform sampler2D uShopNames;\n' + WARES);
    shader.uniforms.uWares = { value: loadWares() };
  };
  return base;
}

/**
 * Straßenbeläge (nur Oberseite gemustert): 0 Kopfsteinpflaster (versetzte Steine, Fugen, Steine einzeln getönt),
 * 1 rote Klinker im Läuferverband, 2 Betonplatten mit Fugen und Flecken. Nachts Laternenlicht, bei Regen nass.
 */
export function patchPavingMaterial(mat: THREE.MeshLambertMaterial, kind: 0 | 1 | 2) {
  const size = kind === 0 ? 'vec2(0.24, 0.19)' : kind === 1 ? 'vec2(0.24, 0.115)' : 'vec2(3.0, 3.0)';
  const gap = kind === 0 ? '0.13' : kind === 1 ? '0.08' : '0.012';
  const tone = kind === 0 ? '0.32' : kind === 1 ? '0.22' : '0.1';
  return patch(mat, 'gta-paving-' + kind, /* glsl */ `
    {
      if (vWN.y > 0.5) {
        vec2 sz = ${size};
        vec2 p = vWPos.xz;
        // Verlegerichtung quer zur Fahrbahn: lange Seite entlang der kürzeren Ausdehnung des Belags
        if (vBS.x > vBS.z) p = p.yx;
        vec2 g = p / sz;
        g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5; // versetzte Reihen
        vec2 f = fract(g), id = floor(g);
        float d = length(cameraPosition.xz - vWPos.xz), k = 1.0 - smoothstep(25.0, 80.0, d);
        float edge = min(min(f.x, 1.0 - f.x) * sz.x, min(f.y, 1.0 - f.y) * sz.y) / max(sz.x, sz.y);
        float joint = 1.0 - smoothstep(0.0, ${gap} * 0.5, edge);
        float h = hash21(id);
        diffuseColor.rgb *= 1.0 + (h - 0.5) * ${tone} * (0.4 + 0.6 * k);
        ${kind === 0 ? 'diffuseColor.rgb *= 1.0 - 0.12 * smoothstep(0.2, 0.0, edge) * k; // gewölbte Steine' : ''}
        ${kind === 2 ? 'diffuseColor.rgb *= 1.0 - 0.12 * smoothstep(0.55, 0.75, hash21(floor(vWPos.xz * 0.7))); // Flecken' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, joint * (0.35 + 0.65 * k));
        diffuseColor.rgb *= mix(1.0, 0.7, uWet);
        float pool = lampPool(vWPos.xz);
        gGlow += vec3(1.0, 0.82, 0.58) * pool * (0.42 + uWet * 0.5);
      }
    }
  `);
}

/** Asphalt mit feiner Körnung und großflächigen Flecken. */
/** Aussparung des Stadtflusses in Asphalt und Gehweg (gleiche Flächen wie `inCityRiver` in world/river.ts). */
const RX0 = RIVER_I * CELL + (BLOCK - RIVER_W) / 2;
const RIVER_HOLE = /* glsl */ `{
      float rj = floor(vWPos.z / 62.0), rz = vWPos.z - rj * 62.0;
      if (vWPos.x > ${RX0.toFixed(1)} && vWPos.x < ${(RX0 + RIVER_W).toFixed(1)} && rj > ${(RIVER_J0 - 0.5).toFixed(1)} && rj < ${(RIVER_J1 + 0.5).toFixed(1)}
        && rz > ${BRIDGE_INSET.toFixed(1)} && rz < (abs(rj - ${RAIL_J.toFixed(1)}) < 0.5 ? ${(BLOCK / 2 - 3.4).toFixed(1)} : ${(BLOCK - BRIDGE_INSET).toFixed(1)})) discard;
    }`;
export function patchAsphaltMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-asphalt', /* glsl */ `
    ${RIVER_HOLE}
    {
      float d = length(cameraPosition.xz - vWPos.xz);
      float k = 1.0 - smoothstep(40.0, 110.0, d), kf = 1.0 - smoothstep(10.0, 26.0, d);
      vec2 wp = vWPos.xz;
      // Belag: Korn aus der Nähe, darüber weiche, große Helligkeitsflecken (keine harten Felder)
      // (Nahdetails nur rechnen, wo man sie sieht: jede Rauschabfrage kostet auf der ganzen Fahrbahn Bildrate)
      if (kf > 0.0) diffuseColor.rgb *= 1.0 + ((vnoise(mat2(0.8, 0.6, -0.6, 0.8) * wp * 19.0) + vnoise(mat2(0.39, 0.92, -0.92, 0.39) * wp * 43.0)) * 0.5 - 0.5) * 0.42 * kf;
      float big = vnoise(wp * 0.085), mid = vnoise(wp * 0.37 + 11.0);
      diffuseColor.rgb *= 0.86 + 0.2 * big + 0.1 * mid;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.07, 1.02, 0.94), smoothstep(0.5, 0.8, mid)); // staubig-warme Stellen
      // Flickstellen: unregelmäßiges Rechteck je Feld, dunkler, mit Teerfuge am Rand
      {
        vec2 pg = vec2(11.0, 9.0), pc = floor(wp / pg), pf = (fract(wp / pg) - 0.5) * pg;
        float h1 = hash21(pc + 5.0), h2 = hash21(pc + 9.0), h3 = hash21(pc + 14.0);
        if (h3 > 0.56 && k > 0.0) {
          vec2 hs = vec2(0.5 + 1.9 * h1, 0.5 + 1.3 * h2);
          vec2 r = abs(pf - (vec2(h2, h1) - 0.5) * 3.0) - hs;
          float sd = max(r.x, r.y) + (vnoise(wp * 2.6) - 0.5) * 0.14;
          diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(-0.04, 0.08, sd)) * (h2 > 0.75 ? -0.1 : 0.1 + 0.12 * h1) * k; // meist frischer Belag, manchmal heller Altbelag
          diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.02, 0.07, abs(sd))) * 0.3 * k;
        }
      }
      // Risse: grobe Linien und feine Netzrisse in abgenutzten Bereichen, einzelne mit Teer vergossen
      float worn = smoothstep(0.38, 0.6, big) * k;
      if (worn > 0.0) {
        vec2 cw = wp + vec2(mid, big) * 1.6;
        if (kf > 0.0) cw += (vec2(vnoise(wp * 2.7 + 3.0), vnoise(wp * 2.7 + 40.0)) - 0.5) * 0.55 + (vec2(vnoise(wp * 9.0), vnoise(wp * 9.0 + 21.0)) - 0.5) * 0.16; // zackiger Verlauf
        float gap = abs(vnoise(cw * 0.45) - 0.5), wide = 0.35 + 0.65 * vnoise(wp * 0.8 + 60.0);
        diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0015, 0.0095 * wide, gap)) * 0.5 * worn * smoothstep(0.25, 0.5, vnoise(wp * 0.23 + 77.0));
        if (kf > 0.0) diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.03, abs(vnoise(cw * 1.7 + 5.0) - 0.5))) * 0.22 * kf * worn * smoothstep(0.45, 0.7, mid);
      }
      // Reifenspuren: dunklere, leicht polierte Fahrstreifen in jeder Spur (Spurmitte 3,5 m neben der Straßenmitte, Räder ±0,8 m), nicht auf Kreuzungen
      vec2 rq = abs(mod(wp, 62.0) - 55.0);
      float ro = rq.x < 7.0 && rq.y > 7.5 ? rq.x : rq.y < 7.0 && rq.x > 7.5 ? rq.y : 9.0, rl = rq.x < 7.0 ? rq.y : rq.x;
      float tyre = exp(-pow((abs(ro - 3.5) - 0.8) / 0.34, 2.0)) * (0.6 + 0.4 * mid);
      diffuseColor.rgb *= 1.0 - 0.15 * tyre;
      // Ölspur in der Spurmitte, vor den Haltelinien am stärksten
      if (k > 0.0 && abs(ro - 3.5) < 0.9) {
        float oil = exp(-pow((ro - 3.5) / 0.38, 2.0)) * (0.25 + 0.75 * exp(-max(rl - 11.0, 0.0) / 7.0)) * smoothstep(0.4, 0.75, vnoise(wp * 1.9 + 31.0));
        diffuseColor.rgb *= 1.0 - 0.3 * oil * k;
      }
      // Rinnstein: heller Betonstreifen mit Stoßfugen, davor Schmutz und angewehtes Laub
      float gu = ro < 8.0 ? 7.0 - ro : 9.0;
      if (gu < 1.4) {
        float al = rq.x < 7.0 ? wp.y : wp.x;
        float strip = 1.0 - smoothstep(0.3, 0.34, gu);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.24, 0.23) * (0.85 + 0.3 * mid) * (1.0 - 0.4 * step(fract(al * 0.5), 0.012) * k), strip * 0.75);
        float dirt = (1.0 - smoothstep(0.05, 1.2, gu)) * smoothstep(0.3, 0.75, vnoise(wp * 0.55 + 8.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.075, 0.06), dirt * 0.5);
        if (kf > 0.0) diffuseColor.rgb = leafLitter(diffuseColor.rgb, wp, smoothstep(0.5, 0.8, vnoise(wp * 0.16 + 2.0)) * (1.0 - smoothstep(0.1, 1.0, gu)) * 0.5, kf);
      }
      // Regen: nasser, dunkler Asphalt mit spiegelnden Pfützen
      float puddle = smoothstep(0.58, 0.72, vnoise(wp * 0.2));
      diffuseColor.rgb *= mix(1.0, 0.66, uWet);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.25, 0.31), uWet * puddle * 0.6);
      // Laternenlicht auf der Fahrbahn: nass deutlich heller, Pfützen spiegeln die Lampen als Glanzflecken
      float pool = lampPool(vWPos.xz);
      float spark = 0.6 + 0.4 * vnoise(vWPos.xz * 3.0); // weich: harte Felder ergaben bei Regen sichtbare Kacheln
      // trocken: Licht mal Belag, damit Korn, Risse und Flickstellen auch nachts zu sehen sind (0,1 = mittlere Helligkeit des Asphalts)
      float tarLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.085;
      gGlow += vec3(1.0, 0.85, 0.66) * pool * (0.3 * min(tarLum * tarLum, 2.0) * (1.0 - 0.5 * uWet) + uWet * (0.5 + puddle * 1.1 * spark));
      gGlow += vec3(0.5, 0.6, 0.8) * uWet * puddle * 0.05; // matter Himmelsschimmer in Pfützen
      // Laternen spiegeln sich als lange Lichtstreifen, in Pfützen schärfer und heller
      if (uWet > 0.05 && uNight > 0.05 && d < 85.0) {
        float st = lampStreak(vWPos, puddle) * (0.55 + 0.9 * vnoise(vWPos.xz * vec2(2.2, 1.3))); // Körnung bricht den Streifen
        gGlow += vec3(1.0, 0.8, 0.55) * st * uWet * (0.35 + 1.0 * puddle) * (1.0 - smoothstep(55.0, 85.0, d));
      }
      // Tag und Nacht: nasser Asphalt glänzt im flachen Blick, Pfützen spiegeln deutlich
      gWet += wetSheen(vWPos, uWet * (0.06 + puddle * 0.22) * (1.0 - 0.6 * uNight), HORIZON_C);
      // Pfützen als Spiegel: Himmelsverlauf und Sonnenglanz, leicht gewellt
      if (uWet > 0.05 && puddle > 0.01) {
        vec3 pV = normalize(cameraPosition - vWPos);
        vec3 pn = normalize(vec3((hash21(floor(vWPos.xz * 4.0)) - 0.5) * 0.04, 1.0, (hash21(floor(vWPos.xz * 4.0) + 3.0) - 0.5) * 0.04));
        vec3 pR = reflect(-pV, pn);
        float pF = 0.03 + 0.97 * pow(1.0 - clamp(pV.y, 0.0, 1.0), 5.0);
        gRefl += skyReflect(pR) * pF * uWet * puddle * 0.55;
      }
      // Regentropfen in Pfützen: kleine Ringe, die sich ausbreiten (nur in der Nähe)
      if (uWet > 0.3 && puddle > 0.1 && d < 45.0) {
        vec2 rc = vWPos.xz * 2.6, ri = floor(rc), rf = fract(rc) - 0.5;
        float ph = hash21(ri + 7.0), t = fract(uTime * 0.9 + ph);
        float ring = 1.0 - smoothstep(0.0, 0.035, abs(length(rf) - t * 0.42));
        gWet += vec3(0.75, 0.8, 0.88) * ring * (1.0 - t) * puddle * (uWet - 0.3) * 0.16 * (1.0 - smoothstep(20.0, 40.0, d));
      }
    }
  `);
}

/**
 * Fahrbahnmarkierungen (Zebrastreifen, Mittellinien): beleuchtet wie der Asphalt, damit sie nachts nicht weiß leuchten
 * (vorher unbeleuchtet), mit Laternenlicht und nass etwas dunkler und glänzend.
 */
export function patchMarkingMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-marking', /* glsl */ `
    {
      // abgefahrene Farbe: Lücken zeigen den Asphalt, in den Reifenspuren mehr; fern nur noch etwas dunkler
      vec2 mq = abs(mod(vWPos.xz, 62.0) - 55.0);
      float mo = mq.x < 7.0 && mq.y > 7.0 ? mq.x : mq.y < 7.0 && mq.x > 7.0 ? mq.y : 9.0;
      float mt = exp(-pow((abs(mo - 3.5) - 0.8) / 0.4, 2.0)), md = length(cameraPosition.xz - vWPos.xz);
      float wear = md < 70.0 ? vnoise(vWPos.xz * 1.1) * 0.5 + vnoise(vWPos.xz * 6.3) * 0.5 : 0.5;
      diffuseColor.rgb *= (0.72 + 0.26 * wear) * (1.0 - 0.14 * mt);
      if (md < 70.0) { // Farbe sitzt auf dem Korn: Splitt scheint fein durch, Haarrisse, weiche Übergänge statt ausgestanzter Löcher
        float grain = hash21(floor(vWPos.xz * 85.0)) * 0.6 + hash21(floor(vWPos.xz * 31.0)) * 0.4, kg = 1.0 - smoothstep(10.0, 26.0, md);
        float bare = smoothstep(0.16, -0.12, wear - 0.3 - 0.13 * mt + (grain - 0.5) * 0.3 * kg);
        float crack = 1.0 - smoothstep(0.0, 0.035, abs(vnoise(vWPos.xz * 2.3 + 17.0) - 0.5) + 0.05 * step(0.62, vnoise(vWPos.xz * 0.6)));
        bare = max(bare, crack * 0.6 * kg) * (1.0 - smoothstep(45.0, 70.0, md));
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.22 * grain * kg), vec3(0.098, 0.107, 0.125) * (0.8 + 0.5 * grain), bare * 0.86);
      }
      diffuseColor.rgb *= mix(1.0, 0.8, uWet);
      // im Laternenlicht heller als der Asphalt daneben (dessen Schein ist schwächer), auch im nassen Glanz
      gGlow += vec3(1.0, 0.86, 0.66) * lampPool(vWPos.xz) * (0.72 + uWet * 0.5);
      if (uWet > 0.05 && uNight > 0.05 && md < 85.0) gGlow += vec3(1.0, 0.8, 0.55) * lampStreak(vWPos, 0.2) * uWet * 0.6 * (1.0 - smoothstep(55.0, 85.0, md));
      gWet += wetSheen(vWPos, uWet * 0.05 * (1.0 - 0.6 * uNight), HORIZON_C);
    }
  `);
}

/** Fußmatte: Kokosfaser mit Gummirand, schmaler Streifen in der Farbe des Ladens, Laufspur in der Mitte. */
export const patchDoormat = (mat: THREE.MeshLambertMaterial) => patch(mat, 'gta-doormat', /* glsl */ `
    {
      vec2 p = vWPos.xz - vBC.xz, s = vBS.xz; if (s.y > s.x) { p = p.yx; s = s.yx; }
      vec2 e = s * 0.5 - abs(p); float m = min(e.x, e.y), near = 1.0 - smoothstep(6.0, 22.0, length(cameraPosition - vWPos));
      vec3 coir = vec3(0.13, 0.085, 0.05) * (1.0 + (hash21(floor(vWPos.xz * 140.0)) - 0.5) * 0.7 * near) * (0.85 + 0.3 * vnoise(vWPos.xz * 7.0));
      coir *= 1.0 - 0.28 * exp(-pow(p.x / 0.42, 2.0));
      vec3 band = diffuseColor.rgb * 0.42 * (1.0 + (hash21(floor(vWPos.xz * 140.0)) - 0.5) * 0.4 * near);
      diffuseColor.rgb = m < 0.05 ? vec3(0.018) * (1.0 + step(0.5, fract((p.x + p.y) * 14.0)) * 0.5 * near) : m > 0.1 && m < 0.15 ? band : coir;
      diffuseColor.rgb *= mix(1.0, 0.75, uWet);
      gGlow += diffuseColor.rgb * vec3(1.0, 0.8, 0.55) * lampPool(vWPos.xz) * 0.8;
    }
  `);

/** Gehwegplatten mit Fugen, nur auf der Oberseite. */
export function patchSidewalkMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-sidewalk', /* glsl */ `
    ${RIVER_HOLE}
    {
      if (vWN.y > 0.5) {
        float d = length(cameraPosition.xz - vWPos.xz);
        float k = 1.0 - smoothstep(30.0, 90.0, d), kf = 1.0 - smoothstep(8.0, 28.0, d), line = 0.0;
        vec2 q = mod(vWPos.xz, 62.0), ed = min(q, 48.0 - q); // Abstand zur Bordsteinkante (Block 48 m, Raster 62 m)
        float e = min(ed.x, ed.y);
        if (e < 0.3) { // Bordstein aus Granit: hell, Stoßfuge je Meter, dunkle Fuge zum Pflaster
          float al = ed.x < ed.y ? vWPos.z : vWPos.x;
          line = max(step(0.27, e), step(fract(al), 0.02));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.5, 0.49), 0.6) * (1.0 - 0.35 * line * k) * (1.0 + (hash21(vec2(floor(al), 3.0)) - 0.5) * 0.12 * k);
          diffuseColor.rgb *= 1.0 + (hash21(floor(vWPos.xz * 45.0)) - 0.5) * 0.16 * kf;
        } else if (e < 1.1) { // Streifen aus Kleinpflaster
          vec2 t = vWPos.xz / 0.115, g = fract(t);
          line = min(step(g.x, 0.14) + step(g.y, 0.14), 1.0) * kf;
          diffuseColor.rgb *= 0.84 * (1.0 - 0.3 * line) * (1.0 + (hash21(floor(t)) - 0.5) * 0.34 * kf);
        } else { // Gehwegplatten im Halbverband
          vec2 t = vWPos.xz; t.x += 0.5 * mod(floor(t.y), 2.0);
          vec2 g = fract(t);
          line = min(step(g.x, 0.022) + step(g.y, 0.022), 1.0);
          diffuseColor.rgb *= (1.0 - 0.2 * line * k) * (1.0 + (hash21(floor(t)) - 0.5) * 0.12 * k);
          diffuseColor.rgb *= 0.86 + 0.16 * vnoise(vWPos.xz * 0.6) + 0.05;
          if (kf > 0.0 && e < 14.0) { // Kaugummiflecken und Moos in den Fugen
            vec2 kg = vWPos.xz / 0.9, ki = floor(kg), kp = fract(kg) - 0.5 - (vec2(hash21(ki), hash21(ki + 4.0)) - 0.5) * 0.7;
            diffuseColor.rgb *= 1.0 - 0.3 * kf * step(0.62, hash21(ki + 8.0)) * (1.0 - smoothstep(0.025, 0.04, length(kp)));
            if (line > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.15, 0.06), line * kf * 0.6 * smoothstep(0.55, 0.75, vnoise(vWPos.xz * 0.4 + 9.0)));
          }
        }
        diffuseColor.rgb *= mix(1.0, 0.76, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * (0.24 + uWet * 0.2); // Laternenlicht auf dem Gehweg, nass heller (heller Belag: schwächer als auf Asphalt)
        gWet += wetSheen(vWPos, uWet * 0.035 * (1.0 - line * 0.6) * (1.0 - 0.6 * uNight), HORIZON_C); // nasse Platten glänzen, Fugen kaum
        // flache Pfützen in Plattenmulden und an der Rinne vor dem Bordstein (seltener als auf der Fahrbahn)
        if (uWet > 0.05) {
          float sp = smoothstep(0.66, 0.78, vnoise(vWPos.xz * 0.33 + 17.0)) + (1.0 - smoothstep(0.3, 0.9, e)) * smoothstep(0.55, 0.7, vnoise(vWPos.xz * 0.5 + 3.0));
          sp = clamp(sp, 0.0, 1.0) * uWet * k;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.18, 0.21), sp * 0.55);
          vec3 sV = normalize(cameraPosition - vWPos);
          gRefl += skyReflect(reflect(-sV, vec3(0.0, 1.0, 0.0))) * (0.03 + 0.97 * pow(1.0 - clamp(sV.y, 0.0, 1.0), 5.0)) * sp * 0.5;
          gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * sp * 0.6;
        }
      } else {
        float al = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x; // Bordstein-Seite: gleicher Granit, nach unten schmutzig
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.5, 0.49), 0.6) * mix(0.75, 1.15, smoothstep(0.0, 0.2, vWPos.y));
        diffuseColor.rgb *= 1.0 - 0.35 * step(fract(al), 0.02) * (1.0 - smoothstep(20.0, 60.0, length(cameraPosition - vWPos)));
      }
    }
  `);
}

/** Lichtkegel der Laternen: oben am hellsten, zum Rand weich, bei Regen kräftiger; tagsüber nicht gezeichnet. */
export function makeLampConeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: nightUniform, uPower: powerUniform, uWet: wetUniform },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vN;
      varying vec3 vW;
      varying float vH;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz; vH = position.y / 6.05; vN = mat3(instanceMatrix) * normal;
        gl_Position = uNight < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uPower;
      uniform float uWet;
      varying vec3 vN;
      varying vec3 vW;
      varying float vH;
      void main() {
        vec3 V = cameraPosition - vW;
        float d = length(V), edge = abs(dot(normalize(vN), V / d));
        float a = edge * edge * (0.12 + 0.88 * vH * vH) * smoothstep(0.0, 0.25, vH) * smoothstep(1.5, 6.0, d) * (1.0 - smoothstep(70.0, 130.0, d));
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * a * 0.085 * (1.0 + uWet * 1.2) * uNight * uPower, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Reichweite des Ladenlichts vor der Fassade (m); um so viel ragt die Lichtfläche je Seite über das Haus hinaus. */
export const SPILL_REACH = 4.5;
/**
 * Licht aus Schaufenstern und Haustüren auf dem Gehweg: eine flache additive Fläche je Haus mit Ladenzeile (zwei Dreiecke, nur nachts).
 * Rechnet Einheiten und Zufallswerte mit denselben Funktionen wie die Fassade (`shopSid` usw.), daher liegt das Licht vor den richtigen Fenstern.
 */
export function makeSpillMaterial() {
  const base = patch(new THREE.MeshLambertMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 'gta-spill', /* glsl */ `
    {
      vec2 hs = vBS.xz * 0.5 - ${SPILL_REACH.toFixed(2)}, p = vWPos.xz - vBC.xz, o = abs(p) - hs;
      float dist = max(o.x, o.y), d = length(cameraPosition - vWPos);
      vec2 q = mod(vWPos.xz, 62.0), ed = min(q, 48.0 - q);
      if (dist < 0.0 || dist > ${SPILL_REACH.toFixed(2)} || d > 130.0 || min(ed.x, ed.y) < 0.0) discard;
      bool xf = o.x > o.y;
      float side = sign(xf ? p.x : p.y), fw = xf ? hs.y * 2.0 : hs.x * 2.0, fc = xf ? vBC.z : vBC.x;
      int style = houseStyle(vBC.y - 0.06 + vBS.y, houseSeed(vBC.xz));
      float margin = style == 0 ? 0.3 : 0.7, span = max(fw - 2.0 * margin, 0.5), loc = (xf ? p.y : p.x) + fw * 0.5 - margin;
      float nu = max(1.0, floor(span / 5.0)), uw = span / nu, uid = clamp(floor(loc / uw), 0.0, nu - 1.0), um = loc - uid * uw;
      if (xf ? side > 0.0 : side < 0.0) um = uw - um;
      vec2 sid = shopSid(uid, fc, vBC.xz, side);
      vec4 hu = unitHashes(sid);
      float h1 = hu.x, h2 = hu.y, h4 = hu.w;
      vec3 light = vec3(0.0);
      if (yardFace(xf ? vBC.x + side * hs.x : vBC.z + side * hs.y, side)) { // Hof: nur ein wenig Licht aus der Tür
        vec2 r = vec2(um - uw * 0.5, dist - 0.5);
        if (h1 < 0.36 && h4 > 0.3) light = vec3(1.0, 0.82, 0.58) * exp(-dot(r, r) / 1.6) * 0.2;
      } else if (h1 > (style == 1 ? 0.4 : style >= 2 ? 0.72 : 2.0)) { // Haustürlampe
        vec2 r = vec2(um - uw * 0.5, dist - 0.5);
        if (h4 > 0.3) light = vec3(1.0, 0.76, 0.46) * exp(-dot(r, r) / 2.4) * 0.3;
      } else if (h4 > 0.28 && shopOpen(int(h2 * 3.999), h4) > 0.5) { // Schaufenster (nur offene Läden): wird nach außen breiter, weicher und schwächer
        float s = 0.2 + dist * 0.45;
        float lat = smoothstep(0.32 - s, 0.32 + s, um) * smoothstep(0.32 - s, 0.32 + s, uw - um);
        vec3 tint = h2 < 0.25 ? vec3(1.0, 0.8, 0.52) : h2 < 0.5 ? vec3(1.0, 0.9, 0.78) : h2 < 0.75 ? vec3(0.78, 0.88, 1.0) : vec3(0.85, 1.0, 0.86);
        light = tint * lat * exp(-dist * 0.5) * 0.42;
      }
      gGlow += light * (1.0 - smoothstep(2.6, ${SPILL_REACH.toFixed(2)}, dist)) * smoothstep(0.0, 0.5, min(ed.x, ed.y)) * (1.0 - smoothstep(80.0, 130.0, d)) * (1.0 + uWet * 0.5);
    }
  `);
  const prev = base.onBeforeCompile;
  base.onBeforeCompile = (shader, renderer) => {
    prev.call(base, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nif (uNight < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // tagsüber nichts zeichnen');
  };
  return base;
}

/** Halmbüschel (`world/grassField.ts`): wiegen sich im Wind, werden zum Rand der Reichweite kleiner, unten dunkler. */
export function makeGrassMaterial(reach: number, blumen = false) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uWind = windUniform;
    shader.uniforms.uJahr = jahrUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;\nvarying float vTip;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 root = instanceMatrix[3].xyz;
          vTip = position.y;
          transformed *= 1.0 - smoothstep(${(reach * 0.7).toFixed(1)}, ${(reach - 2).toFixed(1)}, distance(root.xz, cameraPosition.xz));
          float ph = dot(root.xz, vec2(0.31, 0.23));
          transformed.x += (sin(uTime * 1.7 + ph) * 0.16 + sin(uTime * 4.3 + ph * 2.3) * 0.05) * position.y * position.y * (0.3 + uWind);
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip;' + JAHR_GLSL)
      .replace('#include <color_fragment>', blumen ? '#include <color_fragment>\nif (uJahr > 1.5) discard;\ndiffuseColor.rgb = vTip > 0.985 ? diffuseColor.rgb : jahrGruen(vec3(0.12, 0.2, 0.05));' : '#include <color_fragment>\ndiffuseColor.rgb = jahrGruen(diffuseColor.rgb) * (0.8 + 0.6 * vTip);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); // Rückseiten nicht abdunkeln');
  };
  mat.customProgramCacheKey = () => (blumen ? 'gta-grass-flowers' : 'gta-grass-blades');
  return mat;
}

/** Gras mit leichter Variation. */
export function patchGrassMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-grass', /* glsl */ `
    {
      diffuseColor.rgb = jahrGruen(diffuseColor.rgb);
      vec2 wp = vWPos.xz;
      float d = length(cameraPosition.xz - wp);
      float k = 1.0 - smoothstep(30.0, 100.0, d), kf = 1.0 - smoothstep(12.0, 34.0, d);
      float big = vnoise(wp * 0.09), mid = vnoise(wp * 0.41 + 7.0), tuft = k > 0.0 ? vnoise(wp * 2.3) : 0.5, blade = kf <= 0.0 ? 0.5 : vnoise(vec2(wp.x * 13.0 + wp.y * 4.0, wp.y * 31.0 - wp.x * 9.0));
      // weiche Flecken: satte, trockene und niedrige Stellen, aus der Nähe Büschel und Halme
      diffuseColor.rgb *= 0.8 + 0.22 * mid + 0.16 * big;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.12, 0.75), smoothstep(0.5, 0.85, big) * 0.65);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.86, 0.8), smoothstep(0.58, 0.85, mid) * 0.6);
      diffuseColor.rgb *= 1.0 + (tuft - 0.5) * 0.4 * k + (blade - 0.5) * 0.5 * kf;
      // Klee und Gänseblümchen in Gruppen
      if (kf > 0.0) {
      vec2 fg = wp / 0.34, fi = floor(fg), fp = fract(fg) - 0.5 - (vec2(hash21(fi), hash21(fi + 5.0)) - 0.5) * 0.6;
      float fl = step(0.8, hash21(fi + 11.0)) * smoothstep(0.62, 0.8, vnoise(wp * 0.28 + 21.0)) * kf * (1.0 - smoothstep(0.07, 0.1, length(fp)));
      diffuseColor.rgb = mix(diffuseColor.rgb, hash21(fi + 2.0) < 0.75 ? vec3(0.75, 0.75, 0.68) : vec3(0.75, 0.55, 0.05), fl);
      }
      // Trampelpfade quer über die Ecken, ausgetreten und mit unregelmäßigem Rand
      vec2 q = mod(wp, 62.0) - 24.0;
      float tp = min(abs(q.x - q.y), abs(q.x + q.y)) * 0.707 + (mid - 0.5) * 1.7 + (tuft - 0.5) * 0.5;
      float path = (1.0 - smoothstep(0.3, 1.0, tp)) * step(0.5, vWN.y) * smoothstep(0.02, 0.2, big);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.09) * (0.75 + 0.5 * tuft), path * 0.8);
      if (kf > 0.0) diffuseColor.rgb = leafLitter(diffuseColor.rgb, wp, smoothstep(0.55, 0.85, vnoise(wp * 0.15 + 13.0)) * 0.3, kf);
      diffuseColor.rgb *= mix(1.0, 0.85, uWet);
    }
  `);
}

/** Gelände: Landstraßen (alle 372 m, Linien des Stadtrasters) als Asphalt mit Randlinien und gestrichelter Mitte. aRoad.x = 0 blendet sie aus (Tunnel), -1 lässt nur die Autobahn; aRoad.y = Anteil der Äcker. */
export function patchTerrainMaterial(mat: THREE.MeshLambertMaterial) {
  const base = patch(mat, 'gta-terrain', /* glsl */ `
    diffuseColor.rgb = jahrGruen(diffuseColor.rgb);
    {
      // Bodenvariation ohne Dreiecke: große hellere/dunklere Flecken, trockene Stellen im Gras, nahe der Kamera Rippel im Sand
      vec2 p = vWPos.xz;
      float n1 = sin(p.x * 0.031 + sin(p.y * 0.017) * 2.0) * sin(p.y * 0.037 + sin(p.x * 0.021) * 1.7);
      float n2 = sin(p.x * 0.11 + p.y * 0.07) * sin(p.y * 0.13 - p.x * 0.05);
      float n = n1 * 0.65 + n2 * 0.35;
      vec3 c = diffuseColor.rgb;
      float sandy = clamp((c.r - c.b) * 3.0 - 0.6, 0.0, 1.0) * step(c.g, c.r);
      float grass = clamp((c.g - c.r) * 6.0, 0.0, 1.0);
      c *= 1.0 + n * 0.14;
      c = mix(c, c * vec3(1.08, 1.0, 0.8), grass * max(0.0, n1) * 0.9);
      float rip = sin(dot(p, vec2(0.62, 0.34)) + sin(p.x * 0.05 + p.y * 0.02) * 3.0);
      float near = 1.0 - smoothstep(50.0, 130.0, distance(p, cameraPosition.xz));
      c *= 1.0 + sandy * rip * 0.07 * near;
      // unregelmäßige Flecken in zwei Größen, feine Körnung nah an der Kamera
      float blot = vnoise(p * 0.045) * 0.6 + vnoise(p * 0.19) * 0.4;
      c *= 0.9 + 0.2 * blot;
      c *= 1.0 + (vnoise(p * 5.0) * 0.5 + vnoise(mat2(0.8, 0.6, -0.6, 0.8) * p * 11.0) * 0.5 - 0.5) * 0.2 * (1.0 - smoothstep(20.0, 70.0, distance(p, cameraPosition.xz)));
      // steile Hänge: Fels statt Gras/Sand, mit Schichtung
      float slope = 1.0 - clamp(normalize(vWN).y, 0.0, 1.0);
      float rock = smoothstep(0.22, 0.4, slope + (vnoise(p * 0.08) - 0.5) * 0.16);
      vec3 rockC = mix(vec3(0.4, 0.37, 0.33), vec3(0.6, 0.48, 0.36), sandy);
      rockC *= 0.82 + 0.3 * vnoise(vec2(p.x * 0.3 + p.y * 0.3, vWPos.y * 1.6));
      c = mix(c, rockC, rock * 0.85);
      diffuseColor.rgb = c;
    }
    {
      // Äcker und Wiesen im Hügelland: gleiche Parzellen wie fieldAt (world/fields.ts), kleine ganze Zahlen statt Rauschen
      vec2 g = vWPos.xz - 55.0, sq = floor(g / 372.0), l = g - sq * 372.0;
      float farm = mod(mod(sq.x, 97.0) * 37.0 + mod(sq.y, 97.0) * 59.0 + 23.0, 97.0);
      bool strip = vWPos.x > -1430.0 && vWPos.x < -1065.0 && vWPos.z > -315.0 && vWPos.z < 55.0; // Stadtflughafen
      float green = clamp((diffuseColor.g - diffuseColor.r) * 9.0, 0.0, 1.0) * smoothstep(0.4, 1.0, vWPos.y) * vFeld;
      if (farm < 45.5 && green > 0.01 && !strip) {
        vec2 pc = floor(l / vec2(93.0, 124.0)), u = l - pc * vec2(93.0, 124.0);
        float h = mod(farm * 13.0 + pc.x * 29.0 + pc.y * 47.0, 97.0);
        vec2 eu = min(u, vec2(93.0, 124.0) - u), el = min(l, 372.0 - l) - 13.0;
        float e = min(min(min(eu.x, eu.y), min(el.x, el.y)), abs(vWPos.z - 241.0) - 22.0);
        if (h < 79.5 && e > 0.0) {
          float d = distance(vWPos.xz, cameraPosition.xz), row = mod(floor(h), 2.0) < 0.5 ? u.x : u.y, nr = 1.0 - smoothstep(25.0, 90.0, d);
          float tram = (1.0 - smoothstep(0.25, 0.45, abs(abs(mod(row, 18.0) - 9.0) - 0.9))) * (1.0 - smoothstep(60.0, 220.0, d)); // Fahrgassen
          float v = vnoise(vWPos.xz * 0.09);
          vec3 c = h < 19.5 ? vec3(0.56, 0.41, 0.15) : h < 35.5 ? vec3(0.2, 0.125, 0.075) : h < 51.5 ? vec3(0.13, 0.27, 0.07) : h < 61.5 ? vec3(0.62, 0.53, 0.05) : vec3(0.3, 0.42, 0.14);
          if (h > 19.5 && h < 51.5) c *= 1.0 + (h < 35.5 ? 0.35 : 0.45) * sin(row * (h < 35.5 ? 7.0 : 8.4)) * nr; // Furchen und Pflanzreihen
          if (h > 61.5) c *= 1.0 + 0.09 * sign(sin(row * 0.7)) * (1.0 - smoothstep(200.0, 420.0, d)); // Mähstreifen
          else c = mix(c, vec3(0.24, 0.17, 0.1), tram * 0.7);
          c *= 0.82 + 0.36 * v;
          c *= 1.0 + (vnoise(vWPos.xz * 9.0) - 0.5) * 0.3 * nr;
          diffuseColor.rgb = mix(diffuseColor.rgb, c, smoothstep(2.0, 3.0, e + (vnoise(vWPos.xz * 0.8) - 0.5) * 0.8) * green);
        }
      }
    }
    {
      // Wegrand: Schotterbankett neben dem Asphalt, dahinter ein ungemähter, dunklerer Streifen
      float rv = min(abs(mod(vWPos.x - 55.0 + 186.0, 372.0) - 186.0), abs(mod(vWPos.z - 55.0 + 186.0, 372.0) - 186.0));
      float on = step(-0.7, vWPos.y) * max(vRoad, 0.0), wob = vnoise(vWPos.xz * 0.7);
      diffuseColor.rgb *= 1.0 - 0.2 * on * (1.0 - smoothstep(6.5, 9.5, rv + wob * 2.0));
      float gr = on * (1.0 - smoothstep(5.3, 5.9, rv + wob * 0.7));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.27) * (0.65 + 0.35 * vnoise(vWPos.xz * 17.0) + 0.35 * vnoise(mat2(0.8, 0.6, -0.6, 0.8) * vWPos.xz * 11.0)), gr * 0.8);
    }
    {
      float rx = abs(mod(vWPos.x - 55.0 + 186.0, 372.0) - 186.0);
      float rz = abs(mod(vWPos.z - 55.0 + 186.0, 372.0) - 186.0);
      float d = min(rx, rz);
      float onRoad = (1.0 - smoothstep(4.3, 4.9, d)) * step(-0.7, vWPos.y) * max(vRoad, 0.0);
      float along = rx < rz ? vWPos.z : vWPos.x;
      float dash = step(0.5, fract(along / 9.0));
      float center = (1.0 - smoothstep(0.12, 0.2, d)) * dash;
      float edge = smoothstep(3.6, 3.7, d) - smoothstep(3.95, 4.05, d);
      vec3 road = vec3(0.23, 0.24, 0.26) + vec3(0.85, 0.8, 0.5) * center * 0.9 + vec3(0.8) * edge * 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, road, onRoad);
    }
    {
      // Autobahn A1 (Mitte z = 241): Betonmittelstreifen, zwei Spuren je Richtung, Randlinien, Standstreifen
      float hd = abs(vWPos.z - 241.0);
      float eng = clamp((vWPos.x + 2968.0) / 122.0, 0.0, 1.0), rand = mix(5.6, 8.5, eng), aus = mix(6.0, 11.0, eng); // Verengung vor Bonn (hwVoll)
      float onHw = (1.0 - smoothstep(aus - 0.3, aus + 0.1, hd)) * step(abs(vWPos.x), 6200.0) * step(-0.7, vWPos.y) * abs(vRoad);
      vec3 hw = vec3(0.19, 0.195, 0.21) * (hd > rand + 0.1 ? 1.12 : 1.0) * mix(0.4, 1.0, smoothstep(0.0, 0.5, eng));
      hw = mix(hw, vec3(0.52, 0.53, 0.54), (1.0 - smoothstep(0.95 * eng - 0.1, 0.95 * eng + 0.1, hd)) * step(0.08, eng));
      float dashL = (1.0 - smoothstep(0.08, 0.17, abs(hd - 4.7))) * step(0.5, fract(vWPos.x / 14.0)) * step(0.5, eng);
      dashL = max(dashL, (1.0 - smoothstep(0.05, 0.1, hd)) * (1.0 - step(0.08, eng)));
      float edgeL = 1.0 - smoothstep(0.1, 0.19, abs(hd - rand));
      hw = mix(hw, vec3(0.92), max(dashL, edgeL) * 0.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, hw, onHw);
    }
    {
      // Küstenschaum: bewegte weiße Linie an der Wasserlinie (SEA_LEVEL = -1.5)
      float fh = vWPos.y + 1.5;
      float wob = sin(vWPos.x * 0.35 + uTime * 0.8) * 0.5 + sin(vWPos.z * 0.28 - uTime * 0.6) * 0.5;
      float ln = fh + wob * 0.12 + sin(uTime * 0.9) * 0.05;
      float foam = smoothstep(-0.3, -0.16, ln) * (1.0 - smoothstep(-0.02, 0.06, ln));
      float lace = 0.5 + 0.5 * sin(vWPos.x * 2.3 + uTime * 0.9) * sin(vWPos.z * 2.7 - uTime * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.97, 0.98), foam * (0.35 + 0.45 * lace));
    }
  `);
  const prev = base.onBeforeCompile;
  base.onBeforeCompile = (shader, renderer) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aRoad;\nvarying float vRoad;\nvarying float vFeld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad.x; vFeld = aRoad.y;');
    prev.call(base, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWN;', 'varying vec3 vWN;\nvarying float vRoad;\nvarying float vFeld;');
  };
  return base;
}

/** Dachkästen (Technik, Treppenhäuser): Blechpaneele mit Lamellenfeld, oben heller Blechdeckel. */
export function patchRoofBoxMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-roofbox', /* glsl */ `
    {
      float d = length(cameraPosition - vWPos), near = 1.0 - smoothstep(40.0, 160.0, d);
      if (abs(vWN.y) < 0.5) {
        float u = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x, p = fract(u / 1.35), c = floor(u / 1.35);
        diffuseColor.rgb *= 1.0 - 0.35 * step(p, 0.035) * near;
        if (hash21(vec2(c, floor(vWPos.x + vWPos.z) * 0.0)) < 0.4 && p > 0.12 && p < 0.9) diffuseColor.rgb *= 1.0 - (0.18 + 0.32 * step(0.5, fract(vWPos.y / 0.16))) * near;
        diffuseColor.rgb *= 0.88 + 0.2 * vnoise(vec2(u * 1.5, vWPos.y * 0.35));
      } else diffuseColor.rgb *= 0.92 + 0.22 * vnoise(vWPos.xz * 0.8);
      diffuseColor.rgb *= mix(1.0, 0.8, uWet);
    }
  `);
}

/**
 * Bahnanlage (`render/mesher.ts`): Vertexfarbe mal Oberfläche nach `aKind`: Schotter mit einzelnen Steinen, Beton, Maschendraht,
 * Asphalt, Selbstleuchtendes, helle Dachunterseiten, Bahnsteigplatten, Gras und Schotter mit aufgemalten Schwellen (Fernansicht).
 */
export function patchRailMaterial(mat: THREE.MeshLambertMaterial) {
  const base = patch(mat, 'gta-rail', /* glsl */ `
    {
      float d = length(cameraPosition - vWPos), near = 1.0 - smoothstep(18.0, 60.0, d);
      int kd = int(vKind + 0.5);
      if (kd == 1 || kd == 9) { // Schotter: Steine mit dunklen Fugen, Flecken, Bremsstaub
        if (near > 0.0) {
          vec2 q = vWPos.xz / 0.1, c = floor(q), best = c; float d1 = 9.0, d2 = 9.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 k = c + vec2(float(i), float(j)), o = k + 0.15 + 0.7 * vec2(hash21(k), hash21(k + 17.0)) - q;
            float e = dot(o, o);
            if (e < d1) { d2 = d1; d1 = e; best = k; } else if (e < d2) d2 = e;
          }
          diffuseColor.rgb *= mix(1.0, (0.72 + 0.5 * hash21(best + 5.0)) * mix(0.45, 1.08, smoothstep(0.02, 0.22, sqrt(d2) - sqrt(d1))), near);
        }
        diffuseColor.rgb *= 0.86 + 0.28 * vnoise(vWPos.xz * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.9, 0.72), 0.5 * vnoise(vWPos.xz * vec2(0.12, 1.4)));
        if (kd == 9) { // Schwellen in der Ferne (nah liegen echte Schwellen darüber, gleiche Teilung: 82 je 62 m)
          float sw = abs(fract(vWPos.x * 82.0 / 62.0) - 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.295, 0.28), (1.0 - smoothstep(0.15, 0.2, sw)) * 0.8 * (1.0 - smoothstep(90.0, 200.0, d)));
        }
        diffuseColor.rgb *= mix(1.0, 0.68, uWet);
        gWet += wetSheen(vWPos, uWet * 0.02, HORIZON_C);
      } else if (kd == 2) { // Beton
        diffuseColor.rgb *= 0.9 + 0.2 * vnoise(vWPos.xz * 1.3 + vWPos.y * 2.1);
        diffuseColor.rgb *= 1.0 - 0.12 * near * hash21(floor(vWPos.xz * 22.0 + vWPos.y * 17.0));
        diffuseColor.rgb *= mix(1.0, 0.74, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * 0.12;
      } else if (kd == 3) { // Maschendraht: Rauten, in der Ferne ausgeblendet
        float u = abs(vWN.z) > 0.5 ? vWPos.x : vWPos.z;
        vec2 r = abs(fract(vec2(u + vWPos.y, u - vWPos.y) / 0.11) - 0.5);
        if (0.5 - max(r.x, r.y) > 0.045 + d * 0.0026 || d > 70.0 || hash21(gl_FragCoord.xy) < smoothstep(16.0, 70.0, d)) discard;
      } else if (kd == 4) { // Asphalt der Anrampung, Markierungen
        diffuseColor.rgb *= 1.0 + (hash21(floor(vWPos.xz * 2.5)) - 0.5) * 0.14 * near + (vnoise(vWPos.xz * 0.5) - 0.5) * 0.14;
        diffuseColor.rgb *= mix(1.0, 0.66, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * (0.45 + uWet * 0.3);
        gWet += wetSheen(vWPos, uWet * 0.1 * (1.0 - 0.6 * uNight), HORIZON_C);
      } else if (kd == 10) { // Quadermauerwerk im Läuferverband, unten nass und mit Algen
        float u = abs(vWN.z) > 0.5 ? vWPos.x : vWPos.z, row = floor(vWPos.y / 0.42);
        vec2 t = vec2(u / 1.1 + 0.5 * mod(row, 2.0), vWPos.y / 0.42), g = fract(t);
        diffuseColor.rgb *= 1.0 - 0.4 * max(step(g.x, 0.03), step(g.y, 0.07)) * (1.0 - smoothstep(25.0, 90.0, d));
        diffuseColor.rgb *= (0.84 + 0.3 * hash21(floor(t) + 3.0)) * (0.88 + 0.24 * vnoise(vec2(u, vWPos.y) * 1.7));
        float damp = 1.0 - smoothstep(-1.45, -0.75, vWPos.y + 0.25 * vnoise(vec2(u * 0.8, 1.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.5, 0.34), damp);
        diffuseColor.rgb *= mix(1.0, 0.78, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * diffuseColor.rgb * (0.12 + 0.5 * lampPool(vWPos.xz));
      } else if (kd == 5) { // selbstleuchtend (Anzeigen, Leuchtstreifen)
        gRefl += diffuseColor.rgb * 0.85;
      } else if (kd == 6) { // Dachunterseite: von den Lampen und vom Boden aufgehellt
        gRefl += diffuseColor.rgb * (0.16 + 0.2 * uNight * uPower);
      } else if (kd == 7) { // Bahnsteigplatten mit Fugen
        vec2 t = vWPos.xz / vec2(0.8, 0.6), g = fract(t);
        diffuseColor.rgb *= 1.0 - 0.22 * min(step(g.x, 0.03) + step(g.y, 0.04), 1.0) * near;
        diffuseColor.rgb *= 1.0 + (hash21(floor(t)) - 0.5) * 0.12 * near;
        diffuseColor.rgb *= 0.92 + 0.14 * vnoise(vWPos.xz * 0.6);
        diffuseColor.rgb *= mix(1.0, 0.76, uWet);
        gWet += wetSheen(vWPos, uWet * 0.04, HORIZON_C);
      } else if (kd == 8) { // Gras
        ${LAWN}
        diffuseColor.rgb *= mix(1.0, 0.85, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * 0.1;
      } else diffuseColor.rgb *= mix(1.0, 0.85, uWet);
    }
  `);
  const prev = base.onBeforeCompile;
  base.onBeforeCompile = (shader, renderer) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nvarying float vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind;');
    prev.call(base, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWN;', 'varying vec3 vWN;\nvarying float vKind;');
  };
  return base;
}

/**
 * Glasscheibe eines Quaders (Ladenfront, Türflügel): Rahmen mit Sprossen, dahinter ein Raum mit Boden, Rückwand und Regalen (Parallaxe, keine Geometrie),
 * davor die Spiegelung des Himmels. Nachts leuchtet der Raum bis 22 Uhr, danach nur schwach. `goods`: Auslage im Fenster (Türen haben keine).
 */
const PANE_GLSL = /* glsl */ `
  void shopPane(inout vec3 tint, bool goods) {
    vec3 n = normalize(vWN);
    if (abs(n.y) > 0.5) { tint = vec3(0.05, 0.055, 0.06); return; }
    bool xf = abs(n.x) > 0.5;
    float w = xf ? vBS.z : vBS.x, h = vBS.y, u = xf ? vWPos.z - vBC.z : vWPos.x - vBC.x, y = vWPos.y - vBC.y;
    if (w < 0.3) { tint = vec3(0.05, 0.055, 0.06); return; } // Schmalseite
    float d = length(cameraPosition - vWPos), kn = 1.0 - smoothstep(40.0, 110.0, d), a = u + w * 0.5;
    float cols = max(1.0, floor(w / 1.5 + 0.5)), cw = w / cols, m = abs(fract(a / cw + 0.5) - 0.5) * cw;
    float frame = max(step(m, 0.04), max(step(y, 0.07), step(h - 0.07, y)));
    vec3 I = vWPos - cameraPosition;
    vec2 per = vec2(xf ? I.z : I.x, I.y) / max(dot(I, -n), 0.05);
    const float DEEP = 3.2;
    vec2 back = vec2(u, y) + per * DEEP; // Treffpunkt auf der Rückwand
    vec3 room = vec3(0.62, 0.56, 0.47) * (0.75 + 0.25 * smoothstep(0.0, h, back.y));
    if (goods && back.y > 0.15 && back.y < h * 0.75) { // Regale an der Rückwand
      vec2 s = vec2(back.x / 0.16, back.y / 0.46), f = fract(s);
      float c = hash21(floor(s) + floor(vBC.xz)), bay = abs(fract(back.x / 1.5) - 0.5) * 1.5; // Regalfelder von 1,5 m mit Lücke
      vec3 ware = mix(vec3(0.42), 0.34 + 0.2 * cos(6.2832 * (c + vec3(0.0, 0.1, 0.25))), 0.6) * (0.6 + 0.6 * fract(c * 17.0));
      vec3 shelf = f.y < 0.08 ? vec3(0.24, 0.18, 0.12) : c > 0.3 && f.y < 0.35 + 0.4 * fract(c * 9.0) && abs(f.x - 0.5) < 0.38 ? ware : vec3(0.3, 0.26, 0.21);
      if (bay < 0.62) room = mix(room, shelf, 0.85 * kn);
    }
    if (back.y < 0.0) { vec2 fl = vec2(u, y) + per * (-y / min(per.y, -0.001)); room = vec3(0.3, 0.27, 0.23) * (0.85 + 0.15 * step(0.5, fract(fl.x * 0.8))); }
    if (back.y > h) room = vec3(0.7, 0.68, 0.62);
    if (goods) { // Auslage dicht hinter der Scheibe
      vec2 g = vec2(u, y) + per * 0.5; float gi = floor(g.x / 0.9), gh = hash21(vec2(gi, 5.0) + floor(vBC.xz)), gx = abs(fract(g.x / 0.9) - 0.5) * 0.9;
      if (g.y < 0.32) room = vec3(0.34, 0.3, 0.26);
      else if (gh > 0.25 && gx < 0.13 + 0.16 * gh && g.y < 0.32 + 0.35 + 0.8 * fract(gh * 7.0)) room = (0.24 + 0.12 * cos(6.2832 * (fract(gh * 13.0) + vec3(0.0, 0.12, 0.3)))) * kn + room * (1.0 - kn);
    }
    vec3 V = -normalize(I);
    float fres = 0.09 + 0.91 * pow(1.0 - clamp(dot(V, n), 0.0, 1.0), 5.0);
    float open = step(7.0, uHour) * step(uHour, 22.0);
    vec3 bar = vec3(0.075, 0.08, 0.09);
    tint = mix(room * vec3(0.3, 0.32, 0.34), bar, frame);
    gRefl += skyReflect(reflect(-V, n)) * fres * (1.0 - frame) * (1.0 - 0.35 * uNight);
    gGlow += room * vec3(1.0, 0.88, 0.68) * (1.0 - frame) * (0.12 + 0.75 * open);
  }`;
const lin = (hex: number, k = 1) => { const c = new THREE.Color(hex); return `vec3(${(c.r * k).toFixed(5)}, ${(c.g * k).toFixed(5)}, ${(c.b * k).toFixed(5)})`; };
/** Hängt `shopPane` hinter die gemeinsamen Hilfsfunktionen von `patch`. */
function withPane<M extends THREE.MeshLambertMaterial>(mat: M): M {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${PANE_GLSL}\nvoid main() {`);
  };
  return mat;
}
/** Gesimse, Sockel und Ladenfronten: Quader in `PANE_COLOR` sind Schaufenster. */
export const patchTrimMaterial = (mat: THREE.MeshLambertMaterial) => withPane(patch(mat, 'gta-trim', /* glsl */ `
  if (distance(diffuseColor.rgb, ${lin(PANE_COLOR)}) < 0.004) shopPane(diffuseColor.rgb, true);
`) as THREE.MeshLambertMaterial);
/** Dachflächen: Tonpfannen auf rötlichen, Schiefer oder Blechbahnen auf grauen Dächern; Unterseite Holz, Stirnbretter hell. */
export const patchRoofTiles = (mat: THREE.MeshLambertMaterial) => patch(mat, 'gta-roof-tiles', /* glsl */ `
  {
    vec3 n = normalize(cross(dFdx(vWPos), dFdy(vWPos))); // vWN stimmt bei gestreckten Schrägen nicht
    float d = length(cameraPosition - vWPos), near = 1.0 - smoothstep(25.0, 90.0, d);
    if (n.y > 0.985) diffuseColor.rgb = vec3(0.15, 0.155, 0.16) * (0.8 + 0.4 * vnoise(vWPos.xz * 0.35)); // flacher Teil
    else if (n.y > 0.12) {
      bool xf = abs(n.x) > abs(n.z), clay = diffuseColor.r > diffuseColor.b * 1.6;
      float u = xf ? vWPos.z : vWPos.x, s = vWPos.y / max(sqrt(1.0 - n.y * n.y), 0.2);
      vec2 g = clay ? vec2(u / 0.26, s / 0.36) : vec2(u / 0.3 + 0.5 * mod(floor(s / 0.24), 2.0), s / 0.24);
      vec2 c = floor(g), f = fract(g);
      float tone = hash21(c + 5.0) - 0.5;
      float relief = clay ? 0.72 + 0.42 * sin(f.x * 3.1416) - 0.3 * smoothstep(0.86, 1.0, f.y) : 1.0 - 0.4 * max(step(f.x, 0.05), step(0.93, f.y));
      diffuseColor.rgb *= mix(1.0, relief * (1.0 + 0.34 * tone), near) * (0.84 + 0.3 * vnoise(vec2(u * 0.35, s * 0.3)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.13, 0.05), 0.3 * smoothstep(0.62, 0.85, vnoise(vec2(u * 0.7, s * 0.55) + 9.0))); // Moos
      diffuseColor.rgb *= mix(1.0, 0.7, uWet);
      gWet += wetSheen(vWPos, uWet * 0.2, HORIZON_C);
    } else if (n.y < -0.12) diffuseColor.rgb = vec3(0.3, 0.2, 0.12);
    else if (abs(vBS.x - vBS.y) > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.6, 0.55), 0.7);
  }`);
/** Giebelwand: Putz oder Mauerwerk wie an der Hauswand darunter. */
export const patchGableWall = (mat: THREE.MeshLambertMaterial) => patch(mat, 'gta-gable-wall', /* glsl */ `
  {
    float a = abs(vWN.x) > 0.5 ? vWPos.z : vWPos.x, y = vWPos.y, kn = 1.0 - smoothstep(60.0, 160.0, length(cameraPosition - vWPos));
    if (diffuseColor.r > diffuseColor.b * 1.9 && diffuseColor.g < 0.4) diffuseColor.rgb *= 1.0 - min(step(0.88, fract(y / 0.09)) + step(0.94, fract((a + step(0.5, fract(y / 0.18)) * 0.12) / 0.24)), 1.0) * 0.18 * kn;
    diffuseColor.rgb *= (0.88 + 0.16 * vnoise(vec2(a * 0.3, y * 0.3))) * mix(1.0, 0.86, uWet);
  }`);
/** Türblätter der begehbaren Gebäude. */
export const patchDoorMaterial = (mat: THREE.MeshLambertMaterial) => withPane(patch(mat, 'gta-door', 'shopPane(diffuseColor.rgb, false);') as THREE.MeshLambertMaterial);

/**
 * Straßenmöbel und Bodenplatten (Instanzen des Einheitsquaders): große waagerechte Flächen bekommen Plattenfugen und Flecken,
 * und sehr helle werden gedämpft (sie brannten mittags zu reinem Weiß aus). Schmale Teile wie Markierungen bleiben unverändert.
 */
/** Rasenstreifen (Mittelstreifen, Rasengleis): Flecken, Büschel, Halme und einzelne Blüten auf waagerechten Flächen. */
const LAWN = /* glsl */ `{
        vec2 gp = vWPos.xz; float gd = length(cameraPosition.xz - gp), gk = 1.0 - smoothstep(30.0, 100.0, gd), gf = 1.0 - smoothstep(10.0, 30.0, gd);
        float mid = vnoise(gp * 0.41 + 7.0), tuft = vnoise(gp * 2.3), blade = gf <= 0.0 ? 0.5 : vnoise(vec2(gp.x * 13.0 + gp.y * 4.0, gp.y * 31.0 - gp.x * 9.0)) * 0.6 + vnoise(gp * 47.0) * 0.4;
        diffuseColor.rgb = jahrGruen(mix(diffuseColor.rgb, vec3(0.055, 0.1, 0.028), 0.75)) * (0.78 + 0.4 * mid) * (1.0 + (tuft - 0.5) * 0.5 * gk + (blade - 0.5) * 0.9 * gf);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.6, 1.15, 0.8), smoothstep(0.55, 0.85, vnoise(gp * 0.8 + 31.0)) * 0.5 * gk);
        vec2 fi = floor(gp / 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.58, 0.46), gf * step(0.94, hash21(fi + 11.0)) * step(length(fract(gp / 0.3) - 0.3 - 0.4 * hash21(fi)), 0.055));
      }`;
/** Bildatlas der Auslagen (`render/wares.ts`): `p` in Metern ab links unten, `size` Kantenlänge des Felds, `cell` Spalte und Zeile; waagerecht fortgesetzt, 8 von 512 Pixeln Rand wie in `auslagen.py`. */
const WARES = /* glsl */ `uniform sampler2D uWares;
  vec4 wares(vec2 p, float size, vec2 cell, vec2 gx, vec2 gy) {
    vec2 k = vec2(0.25, 0.5) * 0.96875 / size, t = vec2(fract(p.x / size), clamp(p.y / size, 0.0, 1.0));
    return textureGrad(uWares, (cell + 0.015625 + 0.96875 * t) * vec2(0.25, 0.5), gx * k, gy * k);
  }`;
/** Kennfarbe des Plakatbands im Modell der Litfaßsäule (`scripts/blender/moebel.py`). */
const POSTER_BAND = 0x6b5f4d;
export function patchPropMaterial(mat: THREE.MeshLambertMaterial) {
  return withPane(patch(mat, 'gta-prop', /* glsl */ `
    if (distance(diffuseColor.rgb, ${lin(DOOR_GLASS, 1.9)}) < 0.004) shopPane(diffuseColor.rgb, false); // gläserne Türflügel (1,9 = PROP_BOOST in chunkManager.ts)
    bool posterNear = distance(diffuseColor.rgb, ${lin(POSTER_BAND, 1.9)}) < 0.004; // feines Modell: Band ab 0,9 m
    if (posterNear || (abs(vBS.x - 1.03) < 0.004 && abs(vBS.y - 1.2) < 0.004)) { // Plakatband der Litfaßsäule (world/streetFurniture.ts): fünf Plakate mit Kopf, Bild und Zeilen
      float pa = (atan(vWPos.z - vBC.z, vWPos.x - vBC.x) / 6.2832 + 0.5) * 5.0, pu = fract(pa), pv = (vWPos.y - vBC.y - (posterNear ? 0.9 : 0.0)) / 1.2;
      float ph = hash21(floor(pa) + vBC.xz);
      vec3 pc = 0.35 + 0.6 * cos(6.2832 * (ph + vec3(0.0, 0.33, 0.67)));
      vec3 col = mix(pc, vec3(0.93, 0.9, 0.82), step(0.5, fract(ph * 7.0)) * step(pv, 0.62));
      col = mix(col, vec3(0.08), step(0.82, pv) * step(pv, 0.92) * step(0.1, pu) * step(pu, 0.9) * step(0.4, hash21(vec2(floor(pu * 12.0), ph)))); // Titelzeile
      col = mix(col, pc * 0.45, (1.0 - smoothstep(0.17, 0.2, length(vec2(pu - 0.5, (pv - 0.5) * 0.9)))) * step(pv, 0.75));
      col = mix(col, vec3(0.12), step(0.12, pv) * step(pv, 0.3) * step(0.15, pu) * step(pu, 0.85) * step(0.45, fract((pv - 0.12) * 16.7)) * 0.7);
      diffuseColor.rgb = mix(col, vec3(0.85, 0.82, 0.74), step(0.94, abs(pu - 0.5) * 2.0));
    }
    if (abs(vBS.x - 0.42) < 0.004 && abs(vBS.y - 0.75) < 0.004) { // Leitkegel (0,42 x 0,75): schwarzer Gummifuß, zwei Reflexbänder
      float ky = (vWPos.y - vBC.y) / 0.75, band = step(0.38, ky) * step(ky, 0.55) + step(0.68, ky) * step(ky, 0.83);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86), band);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), step(ky, 0.085));
      gGlow += diffuseColor.rgb * band * uNight * 0.2;
    }
    bool leafy = diffuseColor.r < diffuseColor.g * 0.45 && diffuseColor.b < diffuseColor.g * 0.3;
    if (leafy && vWN.y > 0.7 && vBS.y < 0.1 && max(vBS.x, vBS.z) > 4.0) ${LAWN}
    else if (leafy && vBS.y > 0.4) { // geschnittene Hecke: Laub in Büscheln, innen dunkel, oben heller Austrieb
      vec2 hp = abs(vWN.y) > 0.6 ? vWPos.xz : vec2(abs(vWN.x) > 0.7 ? vWPos.z : vWPos.x, vWPos.y);
      float hd = 1.0 - smoothstep(14.0, 50.0, length(cameraPosition - vWPos)), lf = vnoise(hp * 21.0) * 0.55 + vnoise(hp * 8.0) * 0.45;
      diffuseColor.rgb *= mix(1.0, 0.25 + 1.6 * lf * lf + 0.3 * lf, hd) * (0.7 + 0.45 * smoothstep(0.0, 1.0, (vWPos.y - vBC.y) / vBS.y));
      diffuseColor.rgb *= vec3(1.0 + 0.5 * vnoise(hp * 1.3), 1.0, 0.9);
    } else if (vBS.y < 0.05 && max(vBS.x, vBS.z) > 3.0 && (diffuseColor.r > diffuseColor.g * 2.0 || diffuseColor.g > 0.9)) { // Farbbelag (Radstreifen) und Linien: Korn, Reifenschmutz, abgefahrene Stellen
      vec2 mp = vWPos.xz; float bd = length(cameraPosition.xz - mp), bk = 1.0 - smoothstep(12.0, 34.0, bd), gr = hash21(floor(mp * 85.0)) * 0.6 + hash21(floor(mp * 31.0)) * 0.4;
      float wr = vnoise(mp * 1.1) * 0.5 + vnoise(mp * 6.3) * 0.5;
      diffuseColor.rgb *= (0.76 + 0.3 * vnoise(mp * 0.35)) * (1.0 + (gr - 0.5) * 0.5 * bk);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.107, 0.12) * (0.8 + 0.5 * gr), 0.42 * smoothstep(0.12, -0.12, wr - 0.33 + (gr - 0.5) * 0.3 * bk) * (1.0 - smoothstep(40.0, 80.0, bd)));
    }
    if (vWN.y > 0.7 && min(vBS.x, vBS.z) > 2.0) {
      float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb *= min(1.0, (0.34 + 0.22 * smoothstep(0.34, 1.0, lum)) / max(lum, 0.01)); // 0,34 entspricht etwa dem Gehweg
      float near = 1.0 - smoothstep(16.0, 48.0, length(cameraPosition - vWPos));
      diffuseColor.rgb *= 0.93 + 0.12 * vnoise(vWPos.xz * 0.5);
      if (vBS.y < 0.6 && lum > 0.3) { // dünne helle Platte am Boden: Fugen
        vec2 t = vWPos.xz / 1.2, g = fract(t);
        diffuseColor.rgb *= 1.0 + (hash21(floor(t)) - 0.5) * 0.08 * near;
        diffuseColor.rgb *= 1.0 - 0.2 * min(step(g.x, 0.025) + step(g.y, 0.025), 1.0) * near;
      } else if (vBS.y > 0.045 && vBS.y < 0.06 && lum > 0.2) { // graue Hofzufahrt: Betonpflaster im Verband, Flecken, Moos in den Fugen
        vec2 t = vWPos.xz / vec2(0.4, 0.2); t.x += 0.5 * mod(floor(t.y), 2.0);
        vec2 g = abs(fract(t) - 0.5) * vec2(0.4, 0.2); float fine = 1.0 - smoothstep(9.0, 26.0, length(cameraPosition - vWPos));
        float joint = smoothstep(0.006, 0.014, min(0.2 - g.x, 0.1 - g.y)), moss = smoothstep(0.52, 0.75, vnoise(vWPos.xz * 0.9 + 5.0));
        diffuseColor.rgb *= vec3(1.1, 1.02, 0.9) * (0.82 + 0.3 * vnoise(vWPos.xz * 0.7)) * (1.0 + (hash21(floor(t)) - 0.5) * 0.3 * near);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.45, vec3(0.06, 0.085, 0.03), moss), (1.0 - joint) * fine);
        diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.62, 0.8, vnoise(vWPos.xz * 1.7 + 40.0)) * near;
      }
      if (vWPos.y < 1.0) gGlow += diffuseColor.rgb * vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * 0.7; // Laternenlicht wie auf dem Gehweg daneben
    }
    // nasse Beläge (Radstreifen, Flächen): dunkler und im flachen Blick glänzend; Markierungen ohne Höhe haben keine brauchbare Normale (nach dem Helligkeitsausgleich, der die Abdunklung sonst aufhebt)
    if (uWet > 0.01 && (vBS.y < 0.05 || (vWN.y > 0.7 && min(vBS.x, vBS.z) > 2.0))) {
      diffuseColor.rgb *= mix(1.0, 0.74, uWet);
      gWet += wetSheen(vWPos, uWet * 0.06 * (1.0 - 0.6 * uNight), HORIZON_C);
    }
  `) as THREE.MeshLambertMaterial);
}

/** Wasser: leicht durchsichtig, mit sanft wandernden Helligkeitswellen. */
export const waterTime = { value: 0 };
export function makeWaterMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0x226e96, transparent: true, opacity: 0.84, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uNight = nightUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uTime;\nuniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wv = sin(vWP.x * 0.21 + uTime * 0.9) * sin(vWP.z * 0.17 - uTime * 0.7) + 0.5 * sin((vWP.x + vWP.z) * 0.6 + uTime * 1.7);
        diffuseColor.rgb += vec3(0.05, 0.07, 0.08) * wv;
        // Stadtfluss: trüber, grüner und fast undurchsichtig, feine Kräuselung
        float river = step(${RX0.toFixed(1)}, vWP.x) * step(vWP.x, ${(RX0 + RIVER_W).toFixed(1)}) * step(abs(vWP.z - 24.0), ${((RIVER_J1 + 0.5) * CELL).toFixed(1)});
        diffuseColor = mix(diffuseColor, vec4(0.045, 0.105, 0.09, 0.95), river * 0.85);
        // Rhein bei Bonn: graugrün und trüb
        float rhein = 1.0 - step(-1650.0, vWP.x);
        diffuseColor = mix(diffuseColor, mix(vec4(0.062, 0.088, 0.066, 0.94), vec4(0.115, 0.09, 0.052, 0.96), smoothstep(-1.2, 1.5, vWP.y)), rhein * 0.9); // Hochwasser: braun
        // Lichtglitzern auf kleinen Wellenkämmen (tagsüber) und feine Schaumlinien auf den Kämmen
        // je Feld ein Funke mit zufälliger Lage, Größe und Takt (Sinusraster sah wie ein Punktgitter aus); fern ausgeblendet, sonst flimmert es
        vec2 gq = vWP.xz / 1.3 + vec2(sin(vWP.z * 0.31 + uTime * 0.4), sin(vWP.x * 0.27 - uTime * 0.3)) * 0.6, gc = floor(gq);
        vec3 gr = fract(sin(vec3(dot(gc, vec2(127.1, 311.7)), dot(gc, vec2(269.5, 183.3)), dot(gc, vec2(419.2, 371.9)))) * 43758.5453);
        float gl = smoothstep(0.05 + 0.13 * gr.z, 0.0, length((fract(gq) - 0.2 - 0.6 * gr.xy) * vec2(0.6, 1.5)));
        gl *= pow(max(0.0, sin(uTime * (1.2 + gr.x * 2.2) + gr.y * 40.0)), 6.0) * step(0.45, gr.z) * (1.0 - smoothstep(35.0, 130.0, length(cameraPosition - vWP)));
        gl *= smoothstep(0.1, 0.7, 0.5 + 0.5 * sin(vWP.x * 0.13 + vWP.z * 0.11 + uTime * 0.25)); // großflächig mal mehr, mal weniger Glitzern
        float crest = smoothstep(1.2, 1.55, wv + 0.25 * sin(vWP.x * 1.3 + vWP.z * 0.9 + uTime * 2.4));
        diffuseColor.rgb += vec3(0.9, 0.95, 1.0) * (gl * 0.15 * (1.0 - uNight) + crest * 0.1 * (1.0 - smoothstep(90.0, 420.0, length(cameraPosition - vWP)))); // Schaumkämme fern weg: sie ergäben ein Punktgitter
        // Spiegelung: Wellennormale aus vier Sinuswellen (Ableitung exakt), Fresnel, Himmel und Sonne aus skyLook
        vec2 slope = vec2(0.0);
        ${[[0.8, 0.6, 0.23, 0.9, 0.05], [-0.4, 0.9, 0.41, 1.3, 0.03], [0.95, -0.3, 0.9, 2.1, 0.015], [-0.7, -0.7, 1.7, 2.9, 0.008]]
          .map(([dx, dz, f, s, a]) => `{ vec2 d = normalize(vec2(${dx.toFixed(2)}, ${dz.toFixed(2)})); slope += d * ${(a * f).toFixed(4)} * cos(dot(d, vWP.xz) * ${f.toFixed(2)} + uTime * ${s.toFixed(2)}); }`).join('\n        ')}
        if (river > 0.5) {
          float rf = 1.0 - smoothstep(30.0, 140.0, length(cameraPosition - vWP));
          slope += rf * vec2(0.035 * cos(vWP.x * 4.1 + vWP.z * 1.3 + uTime * 2.3) + 0.03 * cos(vWP.x * 2.2 - vWP.z * 3.1 - uTime * 1.7), 0.04 * cos(vWP.z * 3.7 - vWP.x * 0.9 + uTime * 2.0) + 0.02 * cos(vWP.z * 7.1 + vWP.x * 2.0 - uTime * 3.1));
        }
        float wFar = smoothstep(60.0, 260.0, length(cameraPosition - vWP));
        vec3 wn = normalize(vec3(-slope.x * (1.0 - wFar * 0.7), 1.0, -slope.y * (1.0 - wFar * 0.7)));
        vec3 wV = normalize(cameraPosition - vWP);
        vec3 wR = reflect(-wV, wn);
        wR.y = abs(wR.y);
        float wF = 0.02 + 0.98 * pow(1.0 - clamp(dot(wV, wn), 0.0, 1.0), 5.0);
        gWaterRefl = skyReflect(wR) * wF;
        if (river > 0.5) {
          // flache Strahlen treffen Kaimauern und Häuser statt Himmel: dunkler und wärmer
          gWaterRefl *= mix(vec3(0.42, 0.4, 0.36), vec3(1.0), smoothstep(0.02, 0.3, wR.y));
          if (uNight > 0.05) { // Laternen beider Promenaden spiegeln sich als lange, zitternde Lichtstreifen
            float lit = 0.0;
            for (int s = 0; s < 2; s++) {
              float lx = s == 0 ? ${(RX0 - 5.15).toFixed(2)} : ${(RX0 + RIVER_W + 5.15).toFixed(2)}, t = (lx - vWP.x) / (abs(wR.x) < 0.02 ? 0.02 : wR.x);
              if (t < 0.0) continue;
              float hz = vWP.z + wR.z * t, c = floor(hz / 62.0) * 62.0, q = hz - c, lz = c + (q < 16.8 ? 9.6 : q < 31.2 ? 24.0 : q < 54.8 ? 38.4 : 71.6);
              vec3 D = vec3(lx, 6.3, lz) - vWP; float hd = length(D.xz);
              vec2 az = normalize(wR.xz);
              float side = dot(D.xz / hd, vec2(-az.y, az.x)), el = atan(D.y, hd) - atan(wR.y, length(wR.xz));
              lit += exp(-side * side / 0.0012 - el * el / 0.05) * (1.0 - smoothstep(60.0, 160.0, hd));
            }
            gWaterRefl += vec3(1.0, 0.78, 0.48) * lit * uNight * 0.6;
          }
        }
        diffuseColor.rgb *= 1.0 - wF * 0.8;
        diffuseColor.a = mix(diffuseColor.a, 1.0, wF);`)
      .replace('#include <common>', `#include <common>\n${SKY_REFLECT_GLSL}\nvec3 gWaterRefl = vec3(0.0);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gWaterRefl;');
    bindSky(shader.uniforms);
  };
  m.customProgramCacheKey = () => 'gta-water';
  return m;
}
