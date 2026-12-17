import * as THREE from 'three';
import { nightUniform, powerUniform } from './daynight';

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

/** Laub, das zwischen Kamera und `crownFocus` liegt, gerastert ausblenden (Schatten bleiben). */
export function patchCrownMaterial(mat: THREE.MeshLambertMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFocus = crownFocus;
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;\nuniform float uTime;\nuniform float uWind;')
      // Wind: Krone wiegt sich, oben stärker als unten; Phase je Baum aus der Lage, damit nicht alle im Takt schwingen
      .replace('#include <begin_vertex>', `#include <begin_vertex>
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
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 leaf4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          leaf4 = instanceMatrix * leaf4;
        #endif
        vLeafPos = (modelMatrix * leaf4).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafPos;\nuniform vec3 uFocus;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        {
          vec3 ray = uFocus - cameraPosition;
          float t = dot(vLeafPos - cameraPosition, ray) / max(dot(ray, ray), 0.001);
          // Laub direkt an der Kamera ganz weg: gerastert lag es sonst als Punktgitter über dem halben Bild
          // schmaler Übergang: ein breiter zeigte das Raster als grobes Punktmuster auf den großen Laubflächen
          float hide = 1.0 - smoothstep(4.0, 4.5, length(vLeafPos - cameraPosition));
          if (t > 0.0 && t < 0.93) hide = max(hide, 1.0 - smoothstep(1.9, 2.15, length(vLeafPos - cameraPosition - ray * t)));
          if (hide >= 0.999 || hide > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        }`);
  };
  mat.customProgramCacheKey = () => 'gta-crown';
  return mat;
}

function patch(mat: THREE.MeshLambertMaterial, key: string, fragmentSnippet: string) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;\nvarying vec3 vBC;\nvarying vec3 vBS;')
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
        varying vec3 vBC;
        varying vec3 vBS;
        uniform float uNight;
        uniform float uPower;
        uniform float uWet;
        uniform float uTime;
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
          return exp(-r2 / 14.0) + 0.25 * exp(-r2 / 40.0);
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
        // weiches Wertrauschen (Flecken, Verwitterung)
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        vec3 gRefl = vec3(0.0); // Spiegelung (Glas): Himmel, Gegenbebauung, Sonnenglanz
        ${SKY_REFLECT_GLSL}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n#ifdef USE_FOG\n#define HORIZON_C fogColor\n#else\n#define HORIZON_C vec3(0.55, 0.6, 0.66)\n#endif\n${fragmentSnippet}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow * uNight * uPower * 0.72 + gWet + gRefl;');
    shader.uniforms.uNight = nightUniform;
    shader.uniforms.uPower = powerUniform;
    shader.uniforms.uWet = wetUniform;
    shader.uniforms.uTime = waterTime;
    bindSky(shader.uniforms);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Was eine glatte Fläche in Richtung R sieht: oben Himmelsverlauf, unten dunkle Stadt, dazu die Sonne als Glanzpunkt. */
const SKY_REFLECT_GLSL = /* glsl */ `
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

function bindSky(u: Record<string, THREE.IUniform>) {
  u.uSkyTop = skyLook.top;
  u.uSkyHor = skyLook.horizon;
  u.uSunDir = skyLook.sunDir;
  u.uSunGlint = skyLook.sunGlint;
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
        }`);
    bindSky(shader.uniforms);
    shader.uniforms.uWet = wetUniform;
  };
  mat.customProgramCacheKey = () => 'gta-gloss-' + key;
  return mat;
}

/**
 * Fassaden je Gebäude (Mitte und Maße aus der Instanzmatrix): Fenster sind an den Gebäudekanten ausgerichtet (Eckpfeiler,
 * gleich breite Achsen), der Stil hängt von Höhe und einem Zufallswert je Gebäude ab:
 * 0 Glasfassade (Bürohochhaus), 1 Wohnhaus mit Balkonen, 2 Altbau mit Gesimsen und hohen Fenstern, 3 Backstein mit Sprossenfenstern.
 * Erdgeschoss mit Schaufenstern, Attika am Dach, Schmutzverlauf unten. Nachts leuchten einzelne Fenster.
 */
export function patchBuildingMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-building-2', /* glsl */ `
    {
      vec3 n = normalize(vWN);
      float top = vBC.y + vBS.y;
      if (abs(n.y) > 0.5) {
        // Dach: Kies mit Fugen der Dachbahnen, Rand (Attika) heller
        float g = hash21(floor(vWPos.xz * 1.7));
        vec2 e = min(abs(vWPos.xz - (vBC.xz - vBS.xz * 0.5)), abs(vWPos.xz - (vBC.xz + vBS.xz * 0.5)));
        float rim = 1.0 - step(0.35, min(e.x, e.y));
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.5 + g * 0.08), diffuseColor.rgb * 0.8, rim);
      } else {
        bool xf = abs(n.x) > 0.5;
        float fw = xf ? vBS.z : vBS.x;
        float fc = xf ? vBC.z : vBC.x;
        float along = (xf ? vWPos.z : vWPos.x) - (fc - fw * 0.5);
        float y = vWPos.y - 0.25;
        float seed = hash21(floor(vBC.xz * 0.5) + 0.37);
        int style = top > 38.0 ? (seed < 0.55 ? 0 : seed < 0.8 ? 1 : 3) : top < 14.0 ? (seed < 0.45 ? 1 : seed < 0.85 ? 2 : 3) : (seed < 0.15 ? 0 : seed < 0.45 ? 1 : seed < 0.75 ? 2 : 3);
        float bay = style == 0 ? 1.6 : style == 1 ? 3.1 : style == 2 ? 2.7 : 3.8;
        float flH = style == 0 ? 3.6 : style == 1 ? 3.0 : style == 2 ? 3.7 : 4.0;
        float ground = style == 1 ? 3.3 : 4.2;
        float ww = style == 0 ? 0.94 : style == 1 ? 0.48 : style == 2 ? 0.42 : 0.62;
        float wh = style == 0 ? 0.7 : style == 1 ? 0.5 : style == 2 ? 0.6 : 0.52;
        float margin = style == 0 ? 0.3 : 0.7;
        float span = max(fw - 2.0 * margin, 0.5);
        float nb = max(1.0, floor(span / bay));
        float bw = span / nb, loc = along - margin;
        float fx = fract(loc / bw), bayId = floor(loc / bw);
        bool corner = loc < 0.0 || loc > span;
        bool shop = y < ground;
        float row = shop ? 0.0 : 1.0 + floor((y - ground) / flH);
        float fy = shop ? y / ground : fract((y - ground) / flH);
        bool attic = y > top - 0.25 - (style == 0 ? 0.6 : 0.9);
        float d = length(cameraPosition - vWPos);
        float fade = smoothstep(110.0, 260.0, d), kn = 1.0 - fade;
        vec2 id = vec2(bayId + floor(fc * 3.1), row + floor(top));
        float hw = hash21(id + floor(vBC.xz));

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
        float win = 0.0, inner = 0.0, frame = 0.0;
        if (!corner && !attic) {
          if (shop) {
            float sw = style == 0 ? 0.47 : 0.42;
            win = step(abs(fx - 0.5), sw) * step(0.1, fy) * step(fy, 0.76);
            inner = step(abs(fx - 0.5), sw - 0.03) * step(0.13, fy) * step(fy, 0.73);
          } else {
            float y0 = 0.5 - wh * 0.5 + 0.06, y1 = 0.5 + wh * 0.5 + 0.06;
            win = step(abs(fx - 0.5), ww * 0.5 + 0.03) * step(y0 - 0.03, fy) * step(fy, y1 + 0.03);
            inner = step(abs(fx - 0.5), ww * 0.5) * step(y0, fy) * step(fy, y1);
            if (style == 3) inner *= 1.0 - max(step(abs(fract((fx - 0.5) / (ww / 3.0) + 0.5) - 0.5), 0.04), step(abs(fract((fy - y0) / (wh / 2.0)) - 0.5), 0.47) - step(abs(fract((fy - y0) / (wh / 2.0)) - 0.5), 0.45)) * kn; // Sprossen
            if (style == 2) { // Altbau: Gesims je Geschoss, Fensterverdachung
              wall = mix(wall, min(wall * 1.18 + 0.03, vec3(1.0)), step(fy, 0.07) * kn);
              wall = mix(wall, min(wall * 1.25, vec3(1.0)), step(abs(fx - 0.5), ww * 0.5 + 0.08) * step(y1 + 0.04, fy) * step(fy, y1 + 0.09) * kn);
            }
            if (style == 1 && hash21(vec2(bayId, floor(fc))) < 0.35 && row > 0.0) { // Balkon: Platte und Brüstung
              float bal = step(abs(fx - 0.5), 0.46) * step(fy, 0.36);
              wall = mix(wall, wall * 0.62, bal * kn);
              wall = mix(wall, min(wall * 1.4, vec3(1.0)), bal * step(fy, 0.05) * kn);
            }
            if (style == 0) { // Glasfassade: Brüstungsband dunkel, Pfosten
              wall = mix(base * 0.55, base * 0.4, step(fy, 0.12));
            }
          }
          frame = win - inner;
        }
        if (attic) wall = mix(wall, min(base * 1.12, vec3(1.0)), step(top - 0.25 - y, 0.18)); // Abdeckblech oben
        // Glas: Himmel spiegelt oben, unten dunkler; einzelne Fenster mit Vorhang oder Jalousie
        vec3 sky = style == 0 ? vec3(0.42, 0.58, 0.68) : vec3(0.5, 0.62, 0.72);
        vec3 glass = mix(vec3(0.1, 0.15, 0.21), sky, fy * 0.8 + 0.1);
        if (style == 0) glass = mix(glass, seed < 0.2 ? vec3(0.25, 0.42, 0.45) : seed < 0.4 ? vec3(0.42, 0.34, 0.24) : vec3(0.2, 0.3, 0.45), 0.4); // Tönung je Hochhaus: grün, bronze, blau
        if (!shop && hw > 0.72 && style != 0) glass = mix(glass, vec3(0.85, 0.8, 0.68), 0.55 * step(0.45, fy)); // Vorhang oben
        if (!shop && hw < 0.12 && style != 0) glass *= 1.0 - step(0.5, fract(fy * 18.0)) * 0.35; // Jalousie
        if (shop) glass = mix(vec3(0.12, 0.14, 0.16), vec3(0.95, 0.88, 0.7), step(0.35, hw) * 0.6);
        bool lit = (hw > 0.86) || (shop && hw > 0.35) || (!shop && hw > 0.55 && hw < 0.68);
        wall = mix(wall, wall * 0.55, frame * kn);
        float cover = mix(inner + frame * fade, style == 0 ? 0.75 : 0.32, fade);
        diffuseColor.rgb = mix(wall, mix(glass, vec3(0.45, 0.52, 0.6), fade), clamp(cover, 0.0, 1.0) * 0.94);
        diffuseColor.rgb *= mix(1.0, 0.86, uWet);
        // Glas spiegelt: Fresnel (flacher Blick spiegelt mehr), jede Scheibe minimal verkippt, damit nicht alles ein Spiegel ist
        {
          float gm = clamp(cover, 0.0, 1.0) * (lit ? 0.35 : 1.0);
          vec3 V = normalize(cameraPosition - vWPos);
          vec3 nn = n;
          float tilt = (hash21(id + 11.0) - 0.5) * 0.06 * kn;
          if (xf) nn.z += tilt; else nn.x += tilt;
          nn.y += (hash21(id + 23.0) - 0.5) * 0.04 * kn;
          nn = normalize(nn);
          vec3 R = reflect(-V, nn);
          float f0 = style == 0 ? 0.16 : shop ? 0.07 : 0.05;
          float fres = f0 + (1.0 - f0) * pow(1.0 - clamp(dot(V, nn), 0.0, 1.0), 5.0);
          float amt = gm * fres * (style == 0 ? 1.0 : 0.75);
          diffuseColor.rgb *= 1.0 - amt * 0.7;
          gRefl = skyReflect(R) * amt;
        }
        // Ladenschild über dem Schaufenster: farbige Tafel mit Schriftblöcken, nachts leuchtend (jeder zweite Laden)
        if (shop && !corner && style != 1 && fy > 0.8 && fy < 0.95 && hash21(vec2(bayId, floor(fc)) + 41.0) > 0.45) {
          float hs = hash21(vec2(bayId, floor(fc)) + 57.0);
          vec3 neon = hs < 0.25 ? vec3(1.0, 0.25, 0.3) : hs < 0.45 ? vec3(0.25, 0.85, 1.0) : hs < 0.6 ? vec3(1.0, 0.3, 0.9) : hs < 0.75 ? vec3(0.35, 1.0, 0.45) : vec3(1.0, 0.85, 0.55);
          float letters = step(0.3, hash21(vec2(floor(fx * 14.0), bayId))) * step(abs(fx - 0.5), 0.36) * step(abs(fy - 0.875), 0.045);
          diffuseColor.rgb = mix(vec3(0.08), neon * 0.55, 0.25 + 0.55 * letters);
          gGlow += neon * (0.25 + 2.2 * letters) * kn;
        }
        // Ferne: einzelne Fenster wären kleiner als ein Pixel (Flimmern), daher gemitteltes Licht je Gebäude und Gruppe von drei Geschossen
        if (fade > 0.0 && !corner && !attic) {
          float grp = hash21(vec2(floor(row / 3.0), floor(along / 9.0)) + floor(vBC.xz) * 0.13);
          float share = (0.25 + 0.6 * grp) * (0.6 + 0.4 * seed);
          vec3 warm = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.9, 1.0), step(0.7, hash21(vec2(seed, floor(row / 3.0)))));
          gGlow += warm * share * fade * (shop ? 0.5 : 0.32);
        }
        if (lit) { // Licht je Fenster: meist warmes Glühlicht, dazu kaltweiße LED, bläulicher Fernseher; Helligkeit gestreut
          float h2 = fract(hw * 53.7 + seed * 7.1), h3 = fract(hw * 91.3 + seed * 3.7);
          vec3 tint = h2 < 0.55 ? vec3(1.0, 0.78, 0.46) : h2 < 0.8 ? vec3(1.0, 0.93, 0.78) : h2 < 0.93 ? vec3(0.78, 0.87, 1.0) : vec3(0.5, 0.62, 1.0);
          if (shop) tint = vec3(1.0, 0.9, 0.7); // Schaufenster einheitlich hell
          gGlow = tint * inner * kn * (shop ? 0.6 : 0.36 + 0.34 * h3);
          if (shop) {
            vec3 front = h2 < 0.5 ? vec3(1.0, 0.82, 0.55) : h2 < 0.75 ? vec3(0.95, 0.95, 0.9) : h2 < 0.9 ? vec3(0.65, 0.85, 1.0) : vec3(1.0, 0.62, 0.55);
            float cell = hash21(vec2(floor(fx * 7.0), floor(fy * 6.0)) + id);
            float goods = step(fy, 0.46) * step(0.42, cell) * step(fract(fy * 6.0), 0.78); // Auslage: dunkle Umrisse
            float mullion = step(abs(fract(fx * 3.0) - 0.5), 0.47);
            float ceiling = 0.5 + 0.75 * smoothstep(0.25, 0.7, fy);
            gGlow = front * inner * kn * (0.18 + 0.34 * h3) * ceiling * (1.0 - 0.7 * goods) * (0.35 + 0.65 * mullion);
          }
        }
      }
    }
  `);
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
export function patchAsphaltMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-asphalt', /* glsl */ `
    {
      float d = length(cameraPosition.xz - vWPos.xz);
      float fine = hash21(floor(vWPos.xz * 2.5));
      float coarse = hash21(floor(vWPos.xz * 0.15));
      float k = 1.0 - smoothstep(40.0, 110.0, d);
      diffuseColor.rgb *= 1.0 + (fine - 0.5) * 0.14 * k + (coarse - 0.5) * 0.1;
      // Flickstellen (neuerer, dunklerer Belag), Risse und Ölflecken
      vec2 pc = floor(vWPos.xz / vec2(3.4, 2.3));
      float fix = step(0.9, hash21(pc + 5.0));
      diffuseColor.rgb *= 1.0 - fix * (0.12 + 0.08 * hash21(pc + 9.0));
      float cr = abs(vnoise(vWPos.xz * 0.45) - 0.5);
      diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.018, cr)) * 0.28 * k * step(0.45, vnoise(vWPos.xz * 0.07));
      diffuseColor.rgb *= 1.0 - smoothstep(0.72, 0.9, vnoise(vWPos.xz * 0.8 + 31.0)) * 0.18 * k;
      // Regen: nasser, dunkler Asphalt mit spiegelnden Pfützen
      vec2 pp = vWPos.xz * 0.2, pi = floor(pp), pf = fract(pp);
      pf = pf * pf * (3.0 - 2.0 * pf);
      float pn = mix(mix(hash21(pi), hash21(pi + vec2(1.0, 0.0)), pf.x), mix(hash21(pi + vec2(0.0, 1.0)), hash21(pi + vec2(1.0, 1.0)), pf.x), pf.y);
      float puddle = smoothstep(0.58, 0.72, pn);
      diffuseColor.rgb *= mix(1.0, 0.66, uWet);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.25, 0.31), uWet * puddle * 0.6);
      // Laternenlicht auf der Fahrbahn: nass deutlich heller, Pfützen spiegeln die Lampen als Glanzflecken
      float pool = lampPool(vWPos.xz);
      float spark = 0.6 + 0.4 * hash21(floor(vWPos.xz * 3.0));
      gGlow += vec3(1.0, 0.82, 0.58) * pool * (0.45 + uWet * (0.35 + puddle * 1.1 * spark));
      gGlow += vec3(0.5, 0.6, 0.8) * uWet * puddle * 0.05; // matter Himmelsschimmer in Pfützen
      // Laternen spiegeln sich als lange Lichtstreifen, in Pfützen schärfer und heller
      if (uWet > 0.05 && uNight > 0.05 && d < 120.0) {
        float st = lampStreak(vWPos, puddle) * (0.55 + 0.9 * vnoise(vWPos.xz * vec2(2.2, 1.3))); // Körnung bricht den Streifen
        gGlow += vec3(1.0, 0.8, 0.55) * st * uWet * (0.35 + 1.0 * puddle) * (1.0 - smoothstep(80.0, 120.0, d));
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
      diffuseColor.rgb *= mix(1.0, 0.8, uWet);
      gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * (0.3 + uWet * 0.2) * diffuseColor.rgb;
      gWet += wetSheen(vWPos, uWet * 0.05 * (1.0 - 0.6 * uNight), HORIZON_C);
    }
  `);
}

/** Gehwegplatten mit Fugen, nur auf der Oberseite. */
export function patchSidewalkMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-sidewalk', /* glsl */ `
    {
      if (vWN.y > 0.5) {
        vec2 g = fract(vWPos.xz / 1.6);
        float d = length(cameraPosition.xz - vWPos.xz);
        float k = 1.0 - smoothstep(30.0, 90.0, d);
        float line = min(step(g.x, 0.035) + step(g.y, 0.035), 1.0);
        float tile = hash21(floor(vWPos.xz / 1.6));
        diffuseColor.rgb *= 1.0 - 0.14 * line * k;
        diffuseColor.rgb *= 1.0 + (tile - 0.5) * 0.1 * k;
        diffuseColor.rgb *= mix(1.0, 0.76, uWet);
        gGlow += vec3(1.0, 0.82, 0.58) * lampPool(vWPos.xz) * (0.24 + uWet * 0.2); // Laternenlicht auf dem Gehweg, nass heller (heller Belag: schwächer als auf Asphalt)
        gWet += wetSheen(vWPos, uWet * 0.035 * (1.0 - line * 0.6) * (1.0 - 0.6 * uNight), HORIZON_C); // nasse Platten glänzen, Fugen kaum
      } else {
        diffuseColor.rgb *= 0.8; // Bordstein-Seite dunkler
      }
    }
  `);
}

/** Gras mit leichter Variation. */
export function patchGrassMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-grass', /* glsl */ `
    {
      float d = length(cameraPosition.xz - vWPos.xz);
      float k = 1.0 - smoothstep(30.0, 100.0, d);
      float n = hash21(floor(vWPos.xz * 1.5));
      float b = hash21(floor(vWPos.xz * 0.12));
      diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.18 * k + (b - 0.5) * 0.12;
      // weiche Flecken: sattgrüne und trockene, gelbliche Stellen
      float dry = vnoise(vWPos.xz * 0.09);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.05, 0.7), smoothstep(0.55, 0.85, dry) * 0.6);
      diffuseColor.rgb *= 0.92 + 0.16 * vnoise(vWPos.xz * 0.35);
      diffuseColor.rgb *= mix(1.0, 0.85, uWet);
    }
  `);
}

/** Gelände: Landstraßen (alle 372 m, Linien des Stadtrasters) als Asphalt mit Randlinien und gestrichelter Mitte. aRoad = 0 blendet sie aus (Tunnel). */
export function patchTerrainMaterial(mat: THREE.MeshLambertMaterial) {
  const base = patch(mat, 'gta-terrain', /* glsl */ `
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
      c *= 1.0 + (hash21(floor(p * 3.0)) - 0.5) * 0.09 * near;
      // steile Hänge: Fels statt Gras/Sand, mit Schichtung
      float slope = 1.0 - clamp(normalize(vWN).y, 0.0, 1.0);
      float rock = smoothstep(0.22, 0.4, slope + (vnoise(p * 0.08) - 0.5) * 0.16);
      vec3 rockC = mix(vec3(0.4, 0.37, 0.33), vec3(0.6, 0.48, 0.36), sandy);
      rockC *= 0.82 + 0.3 * vnoise(vec2(p.x * 0.3 + p.y * 0.3, vWPos.y * 1.6));
      c = mix(c, rockC, rock * 0.85);
      diffuseColor.rgb = c;
    }
    {
      float rx = abs(mod(vWPos.x - 55.0 + 186.0, 372.0) - 186.0);
      float rz = abs(mod(vWPos.z - 55.0 + 186.0, 372.0) - 186.0);
      float d = min(rx, rz);
      float onRoad = (1.0 - smoothstep(4.3, 4.9, d)) * step(-0.7, vWPos.y) * vRoad;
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
      float onHw = (1.0 - smoothstep(10.7, 11.1, hd)) * step(abs(vWPos.x), 6000.0) * step(-0.7, vWPos.y) * vRoad;
      vec3 hw = vec3(0.19, 0.195, 0.21) * (hd > 8.6 ? 1.12 : 1.0);
      hw = mix(hw, vec3(0.52, 0.53, 0.54), 1.0 - smoothstep(0.85, 1.05, hd));
      float dashL = (1.0 - smoothstep(0.08, 0.17, abs(hd - 4.7))) * step(0.5, fract(vWPos.x / 14.0));
      float edgeL = 1.0 - smoothstep(0.1, 0.19, abs(hd - 8.5));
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
      .replace('#include <common>', '#include <common>\nattribute float aRoad;\nvarying float vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
    prev.call(base, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('varying vec3 vWN;', 'varying vec3 vWN;\nvarying float vRoad;');
  };
  return base;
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
        diffuseColor.rgb *= 1.0 + (hash21(floor(vWPos.xz * 5.0)) - 0.5) * 0.3 * near;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.2, 1.05, 0.7), smoothstep(0.45, 0.85, vnoise(vWPos.xz * 0.17)) * 0.6);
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
 * Straßenmöbel und Bodenplatten (Instanzen des Einheitsquaders): große waagerechte Flächen bekommen Plattenfugen und Flecken,
 * und sehr helle werden gedämpft (sie brannten mittags zu reinem Weiß aus). Schmale Teile wie Markierungen bleiben unverändert.
 */
export function patchPropMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-prop', /* glsl */ `
    if (vWN.y > 0.7 && min(vBS.x, vBS.z) > 2.0) {
      float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb *= min(1.0, (0.34 + 0.22 * smoothstep(0.34, 1.0, lum)) / max(lum, 0.01)); // 0,34 entspricht etwa dem Gehweg
      float near = 1.0 - smoothstep(16.0, 48.0, length(cameraPosition - vWPos));
      diffuseColor.rgb *= 0.93 + 0.12 * vnoise(vWPos.xz * 0.5);
      if (vBS.y < 0.6 && lum > 0.3) { // dünne helle Platte am Boden: Fugen
        vec2 t = vWPos.xz / 1.2, g = fract(t);
        diffuseColor.rgb *= 1.0 + (hash21(floor(t)) - 0.5) * 0.08 * near;
        diffuseColor.rgb *= 1.0 - 0.2 * min(step(g.x, 0.025) + step(g.y, 0.025), 1.0) * near;
      }
    }
  `);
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
        // Lichtglitzern auf kleinen Wellenkämmen (tagsüber) und feine Schaumlinien auf den Kämmen
        // je Feld ein Funke mit zufälliger Lage, Größe und Takt (Sinusraster sah wie ein Punktgitter aus); fern ausgeblendet, sonst flimmert es
        vec2 gq = vWP.xz / 1.3 + vec2(sin(vWP.z * 0.31 + uTime * 0.4), sin(vWP.x * 0.27 - uTime * 0.3)) * 0.6, gc = floor(gq);
        vec3 gr = fract(sin(vec3(dot(gc, vec2(127.1, 311.7)), dot(gc, vec2(269.5, 183.3)), dot(gc, vec2(419.2, 371.9)))) * 43758.5453);
        float gl = smoothstep(0.05 + 0.13 * gr.z, 0.0, length((fract(gq) - 0.2 - 0.6 * gr.xy) * vec2(0.6, 1.5)));
        gl *= pow(max(0.0, sin(uTime * (1.2 + gr.x * 2.2) + gr.y * 40.0)), 6.0) * step(0.45, gr.z) * (1.0 - smoothstep(35.0, 130.0, length(cameraPosition - vWP)));
        gl *= smoothstep(0.1, 0.7, 0.5 + 0.5 * sin(vWP.x * 0.13 + vWP.z * 0.11 + uTime * 0.25)); // großflächig mal mehr, mal weniger Glitzern
        float crest = smoothstep(1.2, 1.55, wv + 0.25 * sin(vWP.x * 1.3 + vWP.z * 0.9 + uTime * 2.4));
        diffuseColor.rgb += vec3(0.9, 0.95, 1.0) * (gl * 0.15 * (1.0 - uNight) + crest * 0.1);
        // Spiegelung: Wellennormale aus vier Sinuswellen (Ableitung exakt), Fresnel, Himmel und Sonne aus skyLook
        vec2 slope = vec2(0.0);
        ${[[0.8, 0.6, 0.23, 0.9, 0.05], [-0.4, 0.9, 0.41, 1.3, 0.03], [0.95, -0.3, 0.9, 2.1, 0.015], [-0.7, -0.7, 1.7, 2.9, 0.008]]
          .map(([dx, dz, f, s, a]) => `{ vec2 d = normalize(vec2(${dx.toFixed(2)}, ${dz.toFixed(2)})); slope += d * ${(a * f).toFixed(4)} * cos(dot(d, vWP.xz) * ${f.toFixed(2)} + uTime * ${s.toFixed(2)}); }`).join('\n        ')}
        float wFar = smoothstep(60.0, 260.0, length(cameraPosition - vWP));
        vec3 wn = normalize(vec3(-slope.x * (1.0 - wFar * 0.7), 1.0, -slope.y * (1.0 - wFar * 0.7)));
        vec3 wV = normalize(cameraPosition - vWP);
        vec3 wR = reflect(-wV, wn);
        wR.y = abs(wR.y);
        float wF = 0.02 + 0.98 * pow(1.0 - clamp(dot(wV, wn), 0.0, 1.0), 5.0);
        gWaterRefl = skyReflect(wR) * wF;
        diffuseColor.rgb *= 1.0 - wF * 0.8;
        diffuseColor.a = mix(diffuseColor.a, 1.0, wF);`)
      .replace('#include <common>', `#include <common>\n${SKY_REFLECT_GLSL}\nvec3 gWaterRefl = vec3(0.0);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gWaterRefl;');
    bindSky(shader.uniforms);
  };
  m.customProgramCacheKey = () => 'gta-water';
  return m;
}
