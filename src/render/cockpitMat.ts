/** Oberflächen im Fahrerplatz (`vehicles/cockpit.ts`): ein Material für alles, die Art je Ecke (`aArt`) bestimmt Maserung, Glanz und Nachtbeleuchtung. */
import * as THREE from 'three';
import { nightUniform } from './daynight';
import { SKY_REFLECT_GLSL, bindSky } from './materials';

let mat: THREE.MeshPhongMaterial | null = null;
/** Arten: 0 genarbt, 1 glatt, 2 Stoff, 3 Leder, 4 Metall, 5 Hochglanz, 6 Holz, 7 Carbon, 8 Teppich, 9 leuchtet. */
export function cockpitMat(): THREE.MeshPhongMaterial {
  if (mat) return mat;
  mat = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x333333, shininess: 30 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArt; flat varying float vArt; varying vec3 vCP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvArt = aArt; vCP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        flat varying float vArt; varying vec3 vCP; uniform float uNacht;
        ${SKY_REFLECT_GLSL}
        float ckH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float ckN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(ckH(i), ckH(i + vec3(1, 0, 0)), f.x), mix(ckH(i + vec3(0, 1, 0)), ckH(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(ckH(i + vec3(0, 0, 1)), ckH(i + vec3(1, 0, 1)), f.x), mix(ckH(i + vec3(0, 1, 1)), ckH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ckGlanz = 0.0, ckF0 = 0.0;
        {
          int art = int(vArt + 0.5);
          if (art < 9) diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.82)); vec3 q = vCP + 9.0;
          float fern = clamp(1.0 - length(fwidth(vCP)) * 260.0, 0.0, 1.0); // feine Maserung nur, solange sie über Bildpunkte passt
          if (art == 0) { ckGlanz = 0.12; diffuseColor.rgb *= 1.0 + (ckN(q * 520.0) - 0.5) * 0.34 * fern; }
          else if (art == 1) { ckGlanz = 0.4; }
          else if (art == 2) { vec3 w = q * 420.0; float g = sin(w.x) * sin(w.y + w.z) * 0.5; diffuseColor.rgb *= 0.98 + (g * 0.22 + (ckN(q * 300.0) - 0.5) * 0.3) * fern; }
          else if (art == 3) { ckGlanz = 0.3; float n = ckN(q * 260.0) * 0.6 + ckN(q * 610.0) * 0.4; diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.3 * fern; diffuseColor.rgb *= 0.94 + 0.12 * ckN(q * 14.0); }
          else if (art == 4) { ckGlanz = 1.0; ckF0 = 0.42; diffuseColor.rgb *= 0.72; }
          else if (art == 5) { ckGlanz = 1.2; ckF0 = 0.05; }
          else if (art == 6) { ckGlanz = 0.9; ckF0 = 0.03; float r = ckN(q * vec3(7.0, 90.0, 90.0)) + 0.5 * ckN(q * vec3(16.0, 260.0, 260.0)); diffuseColor.rgb *= 0.62 + 0.55 * r; }
          else if (art == 7) { ckGlanz = 1.0; ckF0 = 0.03; vec2 c = floor(vec2(q.x, q.y + q.z) * 260.0); float t = mod(c.x + c.y, 4.0); diffuseColor.rgb *= 1.0 + (t < 1.5 ? 0.9 : -0.25) * fern; }
          else if (art == 8) { diffuseColor.rgb *= 0.8 + (ckN(q * 380.0) - 0.3) * 0.5 * fern; }
        }`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = ckGlanz;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (0.45 * (1.0 - uNacht) + 0.03); // Streulicht durch die Scheiben ringsum
        if (vArt > 8.5) totalEmissiveRadiance += diffuseColor.rgb * (0.25 + 0.65 * uNacht);
        else if (ckF0 > 0.0) {
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz), vW = normalize((vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz);
          float fres = ckF0 + (1.0 - ckF0) * pow(1.0 - clamp(dot(vW, nW), 0.0, 1.0), 5.0) * 0.6;
          totalEmissiveRadiance += skyReflect(reflect(-vW, nW)) * fres * 0.38;
        }`);
    bindSky(sh.uniforms); sh.uniforms.uNacht = nightUniform;
  };
  mat.customProgramCacheKey = () => 'gta-cockpit';
  return mat;
}
