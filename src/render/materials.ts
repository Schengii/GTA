import * as THREE from 'three';
import { nightUniform } from './daynight';

/** Nässe der Oberflächen 0..1 (von main.ts aus dem Regen gesetzt). */
export const wetUniform = { value: 0 };

/**
 * Erweitert ein MeshLambertMaterial um Weltkoordinaten (vWPos) und Weltnormale (vWN),
 * damit prozedurale Muster (Fenster, Pflaster, Asphalt) ohne Texturen und
 * unabhängig von der Instanz-Skalierung gezeichnet werden können.
 */
function patch(mat: THREE.MeshLambertMaterial, key: string, fragmentSnippet: string) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;')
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
        vWN = normalize(mat3(modelMatrix) * wn3);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        varying vec3 vWN;
        uniform float uNight;
        uniform float uWet;
        uniform float uTime;
        vec3 gGlow = vec3(0.0);
        // Lichtpfütze der Straßenlaternen (Blockecken bei 1 und 47 m, Raster 62 m), nur nachts sichtbar
        float lampPool(vec2 p) {
          vec2 q = mod(p, 62.0);
          float ax = min(min(abs(q.x - 1.0), abs(q.x - 47.0)), min(abs(q.x - 63.0), abs(q.x + 15.0)));
          float az = min(min(abs(q.y - 1.0), abs(q.y - 47.0)), min(abs(q.y - 63.0), abs(q.y + 15.0)));
          return exp(-(ax * ax + az * az) / 48.0);
        }
        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fragmentSnippet}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow * uNight;');
    shader.uniforms.uNight = nightUniform;
    shader.uniforms.uWet = wetUniform;
    shader.uniforms.uTime = waterTime;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Fassaden mit Fensterraster, Erdgeschoss mit Schaufenstern, dunkleres Dach. */
export function patchBuildingMaterial(mat: THREE.MeshLambertMaterial) {
  return patch(mat, 'gta-building', /* glsl */ `
    {
      vec3 n = normalize(vWN);
      if (abs(n.y) > 0.5) {
        diffuseColor.rgb *= 0.55;
      } else {
        float along = abs(n.x) > 0.5 ? vWPos.z : vWPos.x;
        float y = vWPos.y - 0.25;
        bool shop = y < 4.0;
        float row = shop ? 0.0 : 1.0 + floor((y - 4.0) / 3.4);
        float fy = shop ? y / 4.0 : fract((y - 4.0) / 3.4);
        float cw = shop ? 4.5 : 3.0;
        float fx = fract(along / cw);
        vec2 id = vec2(floor(along / cw), row) + vec2(floor(vWPos.x * 0.37), floor(vWPos.z * 0.41));
        float win = shop
          ? step(0.08, fx) * step(fx, 0.92) * step(0.12, fy) * step(fy, 0.72)
          : step(0.2, fx) * step(fx, 0.8) * step(0.22, fy) * step(fy, 0.8);
        float h = hash21(id);
        vec3 glass = mix(vec3(0.14, 0.2, 0.28), vec3(0.5, 0.64, 0.76), fy);
        if (h > 0.85) glass = vec3(0.95, 0.84, 0.55) * 0.8;
        if (shop && h > 0.4) glass = vec3(0.95, 0.88, 0.65) * 0.75;
        float d = length(cameraPosition - vWPos);
        float fade = smoothstep(100.0, 240.0, d);
        float inner = step(0.27, fx) * step(fx, 0.73) * step(0.29, fy) * step(fy, 0.76);
        float winUse = shop ? win : inner;
        float cover = mix(winUse, 0.3, fade);
        // Verlauf: unten dunkler (Schmutz, Verschattung zwischen Häusern), oben heller
        vec3 wall = diffuseColor.rgb * (shop ? 0.82 : 1.0) * mix(0.78, 1.0, smoothstep(0.0, 16.0, y));
        if (!shop) { // Fensterrahmen, Fensterbank und Geschossband (nur in der Nähe)
          float kn = 1.0 - fade;
          wall = mix(wall, wall * 0.5, (win - inner) * kn);
          float sill = step(0.15, fy) * step(fy, 0.21) * step(0.17, fx) * step(fx, 0.83);
          wall = mix(wall, min(wall * 1.25 + 0.04, vec3(1.0)), sill * kn);
          wall = mix(wall, wall * 0.86, step(fy, 0.045) * kn);
        }
        diffuseColor.rgb = mix(wall, mix(glass, vec3(0.45, 0.52, 0.6), fade), cover * 0.92);
        diffuseColor.rgb *= mix(1.0, 0.86, uWet);
        bool lit = (h > 0.85) || (shop && h > 0.4) || (!shop && h > 0.55 && h < 0.7);
        if (lit) gGlow = vec3(1.0, 0.82, 0.5) * winUse * (1.0 - fade) * 0.55;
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
      gGlow += vec3(1.0, 0.78, 0.45) * pool * (0.4 + uWet * (0.35 + puddle * 1.1 * spark));
      gGlow += vec3(0.5, 0.6, 0.8) * uWet * puddle * 0.05; // matter Himmelsschimmer in Pfützen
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
        gGlow += vec3(1.0, 0.78, 0.45) * lampPool(vWPos.xz) * 0.28; // Laternenlicht auf dem Gehweg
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
      diffuseColor.rgb *= mix(1.0, 0.85, uWet);
    }
  `);
}

/** Gelände: Landstraßen (alle 372 m, Linien des Stadtrasters) als Asphalt mit Randlinien und gestrichelter Mitte. aRoad = 0 blendet sie aus (Tunnel). */
export function patchTerrainMaterial(mat: THREE.MeshLambertMaterial) {
  const base = patch(mat, 'gta-terrain', /* glsl */ `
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
        float gph = sin(vWP.z * 0.37 + uTime * 0.3) * 1.3 + sin(vWP.x * 0.29 - uTime * 0.2) * 1.1; // verschobene Phase: kein starres Raster
        float gl = pow(max(0.0, sin(vWP.x * 1.7 + gph + uTime * 2.1) * sin(vWP.z * 1.9 - gph * 0.8 - uTime * 1.6)), 16.0);
        gl *= smoothstep(0.1, 0.7, 0.5 + 0.5 * sin(vWP.x * 0.13 + vWP.z * 0.11 + uTime * 0.25)); // großflächig mal mehr, mal weniger Glitzern
        float crest = smoothstep(1.2, 1.55, wv + 0.25 * sin(vWP.x * 1.3 + vWP.z * 0.9 + uTime * 2.4));
        diffuseColor.rgb += vec3(0.9, 0.95, 1.0) * (gl * 0.3 * (1.0 - uNight) + crest * 0.1);`);
  };
  m.customProgramCacheKey = () => 'gta-water';
  return m;
}
