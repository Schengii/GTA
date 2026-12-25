import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { crownFocus, patch, seeThrough } from '../render/materials';
import { carModel, loadModels } from '../vehicles/carData';
import type { LotSource } from './chunkManager';
import { CHUNK_SIZE } from './dims';
import { REACH, REACH_OF, facadeWalls, type FacadeModel, type FacadeWall } from './facade';
import url from './facade.bin?url';
import { repeated } from '../binFile';

/**
 * Fassadenteile aus Blender an gewöhnlichen Häusern (nachgeladen): je Modell ein InstancedMesh für alle Wände, die zur Kamera zeigen
 * und im Blick liegen. In der Ferne bleibt die gemalte Fassade; am Rand der Sichtweite wachsen die Teile aus der Wand (Shader), damit
 * nichts aufspringt. Lage und Auswahl: `facade.ts`.
 */
export const loadFacade = () => loadModels(url);

type Ring = keyof typeof REACH;
/** Baustoffe mit Muster im Shader; ohne feste Farbe (`name#rrggbb`) nehmen alle außer Glas (`halle`: vor großen Räumen, abends durchgehend hell; `spiegel…`: Scheiben der Hochhäuser, siehe `KIND`) und Leuchte die Farbe der Aufstellung an. */
const KIND: Record<string, number> = { glas: 1, licht: 2, klinker: 3, stein: 4, ziegel: 5, schiefer: 6, blech: 7, holz: 8, halle: 9, /* Hochhausglas: abends dunkel, bis halb elf erleuchtet, die ganze Nacht erleuchtet */ spiegel: 10, spiegel2: 11, spiegel3: 12, rasen: 13, fels: 14, wasser: 15, laub: 16, bruch: 17, feldziegel: 18 }, FIXED: Record<string, number> = { glas: 0x26333d, halle: 0x26333d, licht: 0xffe6b4 };
/** Vordächer, Markisen, Balkone und Erker weichen, wenn sie zwischen Kamera und Figur stehen (sonst sieht man darunter nur Stoff); Türen und Fenster bleiben. */
const VEIL = 0.5;
/** Modell als eine Geometrie: Vertexfarbe und `aKind` (nimmt die Aufstellungsfarbe an, Nummer aus `KIND`; +2 = Dreieck ragt über `VEIL` m vor die Wand und weicht der Kamera). */
export function facadeGeometry(model: string): THREE.BufferGeometry {
  return mergeGeometries(carModel(model)!.parts.map((p) => {
    const [name, hex] = String(p.mat).split('#'), fixed = typeof p.mat === 'number' ? p.mat : hex ? parseInt(hex, 16) : FIXED[name], g = p.g.clone(), n = g.attributes.position.count, rgb = new THREE.Color(fixed ?? 0xffffff).toArray(), kind = repeated(n, [fixed === undefined ? 1 : 0, KIND[name] ?? 0]), z = g.attributes.position;
    for (let i = 0; i < n; i += 3) if (Math.max(z.getZ(i), z.getZ(i + 1), z.getZ(i + 2)) > VEIL) for (let k = 0; k < 3; k++) kind[(i + k) * 2] += 2;
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(repeated(n, rgb), 3));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 2));
    return g;
  }))!;
}

/** Material der Fassadenteile und Sonderbauten: Glas spiegelt und ist abends teils beleuchtet, Leuchten brennen nachts. `reach`: wächst dort aus der Wand. */
export function facadeMaterial(reach: { value: number } | null, batched = false): THREE.MeshLambertMaterial {
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'gta-facade' + (reach ? '-grow' : '') + (batched ? '-batch' : ''), /* glsl */ `
    ${reach ? `if (vKind.x > 1.5) ${seeThrough('vWPos', 2.5, 0.9)}` : ''}
    {
      float d = length(cameraPosition - vWPos);
      vec3 n = normalize(vWN); vec2 P = vWPos.xz - (vBC.x < -1650.0 ? vBC.xz : vec2(0.0)); // in Bonn (x um −9000) ab der Mitte des Modells, sonst flimmern die Muster
      if (vKind.y > 0.5 && vKind.y < 1.5 || vKind.y > 8.5 && vKind.y < 12.5) {
        vec3 V = normalize(cameraPosition - vWPos);
        float f0 = vKind.y > 9.5 ? min(0.3, 0.08 + 0.8 * (diffuseColor.r + diffuseColor.g + diffuseColor.b)) : 0.1, fres = f0 + (1.0 - f0) * pow(1.0 - clamp(abs(dot(V, n)), 0.0, 1.0), 5.0);
        gRefl = skyReflect(reflect(-V, n)) * fres;
        float hr = uHour < 12.0 ? uHour + 24.0 : uHour, w = lattice(ivec2(floor(vBC.xz * 2.0)) + ivec2(int(floor(vWPos.y / 3.4)) * 37, int(floor(dot(P, vec2(n.z, -n.x)) / 2.6)) * 53));
        if (vKind.y > 9.5) gGlow += vec3(1.0, 0.86, 0.64) * (vKind.y > 11.5 || vKind.y > 10.5 && hr < 22.5 ? 0.34 + 0.14 * vnoise(vec2(dot(P, vec2(n.z, -n.x)) * 0.7, vWPos.y * 0.9)) : 0.0);
        else if (vKind.y > 8.5) gGlow += vec3(1.0, 0.85, 0.6) * (hr < 25.0 ? 0.5 : 0.3) * (0.8 + 0.4 * vnoise(vec2(dot(P, vec2(n.z, -n.x)) * 0.35, vWPos.y * 0.6)));
        else if (w < (hr < 22.5 ? 0.62 : 0.2)) gGlow += mix(vec3(1.0, 0.76, 0.44), vec3(0.95, 0.9, 0.78), fract(w * 17.0)) * (0.3 + 0.3 * fract(w * 53.0));
      } else if (vKind.y > 1.5 && vKind.y < 2.5) gGlow += diffuseColor.rgb * 1.5;
      else {
        if (vKind.y > 17.5) { // Festungsmauer: Feldsteine zwischen Ziegellagen, je nach Ausbesserung mal mehr Stein, mal mehr Ziegel
          vec2 q = vec2(dot(P, normalize(vec2(n.z, -n.x) + 1e-4)), vWPos.y); q += 0.01 * vec2(vnoise(q * 7.0), vnoise(q.yx * 7.0));
          float fleck = smoothstep(0.22, 0.62, 0.62 * vnoise(q * vec2(0.23, 0.6) + 3.0) + 0.38 * vnoise(q * vec2(0.9, 2.1))), nah = 1.0 - smoothstep(26.0, 80.0, d), reihe = floor(q.y / 0.249), sx = q.x / 0.36 + 0.5 * mod(reihe, 2.0) + 0.3 * lattice(ivec2(int(reihe), 5)); ivec2 id = ivec2(int(floor(sx)), int(reihe));
          float w = lattice(id), w2 = lattice(id + ivec2(71, 13)); vec2 e = abs(vec2(fract(sx) - 0.5 + 0.1 * (w2 - 0.5), fract(q.y / 0.249) - 0.5)) * vec2(0.36, 0.249), halb = vec2(0.18, 0.1245) * (0.7 + 0.24 * w2);
          vec3 stein = mix(mix(vec3(0.28, 0.285, 0.3), vec3(0.47, 0.42, 0.34), w2), vec3(0.65, 0.58, 0.46), step(0.68, fract(w2 * 29.0))) * (0.8 + 0.4 * vnoise(q * 19.0)), fuge = vec3(0.47, 0.41, 0.33);
          vec2 g = q / vec2(0.25, 0.083); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = min(fract(g), 1.0 - fract(g)) * vec2(0.25, 0.083); vec3 ziegel = mix(vec3(0.33, 0.185, 0.14), vec3(0.47, 0.32, 0.25), lattice(ivec2(floor(g)) + ivec2(41, 7)));
          vec3 c = mix(fuge, ziegel, smoothstep(0.004, 0.012, min(f.x, f.y))); float rund = length(max(e - halb * 0.5, 0.0) / (halb * 0.5));
          if (w < 0.16 + 0.8 * fleck) c = mix(stein, fuge * 0.8, smoothstep(0.86, 1.08, rund));
          vec3 fern = mix(mix(fuge, vec3(0.4, 0.255, 0.2), 0.76), vec3(0.45, 0.405, 0.335), 0.2 + 0.7 * fleck); diffuseColor.rgb *= mix(fern, c, nah) * (0.86 + 0.26 * vnoise(q * vec2(0.5, 0.16) + 9.0));
        } else if (vKind.y > 16.5) { // Bruchsteinmauer und Kopfsteinpflaster: ungleich lange, rundliche Steine in Lagen, jeder mit eigenem Ton
          vec3 an = abs(n); vec2 q = an.y > max(an.x, an.z) ? P : vec2(dot(P, normalize(vec2(n.z, -n.x) + 1e-4)), vWPos.y); q += 0.012 * vec2(vnoise(q * 9.0), vnoise(q.yx * 9.0)); float zeile = floor(q.y / 0.155), x = q.x / 0.24 + 7.31 * lattice(ivec2(int(zeile), 3)), i = floor(x), a = 0.32 * lattice(ivec2(int(i), int(zeile))), f = x - i; if (f < a) { i -= 1.0; f += 1.0; } float ende = 1.0 + 0.32 * lattice(ivec2(int(i) + 1, int(zeile))), start = 0.32 * lattice(ivec2(int(i), int(zeile)));
          float ton = lattice(ivec2(int(i) + 91, int(zeile))), rx = min(f - start, ende - f) * 0.24, ry = min(fract(q.y / 0.155), 1.0 - fract(q.y / 0.155)) * 0.155, rand = min(rx, ry), nah = 1.0 - smoothstep(16.0, 55.0, d); vec3 c = diffuseColor.rgb * mix(vec3(0.74, 0.78, 0.84), vec3(1.3, 1.17, 1.0), ton) * (0.82 + 0.36 * fract(ton * 37.0)); c *= 0.86 + 0.28 * vnoise(q * vec2(31.0, 27.0)); c *= mix(0.42, 1.0, smoothstep(0.004, 0.02, rand)) * (0.94 + 0.1 * smoothstep(0.02, 0.06, rand)); diffuseColor.rgb = mix(diffuseColor.rgb * 0.95, c, nah);
        } else if (vKind.y > 15.5) { // geschnittenes Laub: Blättchen in zwei Größen, dazwischen Schatten
          vec3 an = abs(n); vec2 q = an.y > max(an.x, an.z) ? P : vec2(an.x > an.z ? P.y : P.x, vWPos.y); float dark = 1.0, near = 1.0 - smoothstep(14.0, 60.0, d);
          for (int s = 0; s < 2; s++) { float z = s == 0 ? 0.075 : 0.045; vec2 g = q / z + vec2(float(s) * 17.3, vnoise(q * 3.0) * 1.5), i0 = floor(g), f = g - i0; float a = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(x, y); float r = lattice(ivec2(i0 + c) + ivec2(s * 31, 5)); vec2 o = c + 0.2 + 0.6 * vec2(r, fract(r * 57.0)) - f; float e = length(o * mat2(cos(r * 6.0), sin(r * 6.0), -sin(r * 6.0), cos(r * 6.0)) * vec2(1.0, 1.7)); if (e < a) { a = e; id = fract(r * 91.0); } } dark *= mix(1.0, (0.62 + 0.62 * id) * (1.12 - 0.62 * a), near * (s == 0 ? 1.0 : 0.6)); }
          diffuseColor.rgb *= dark * (0.8 + 0.4 * vnoise(q * 1.1 + vWPos.y));
        } else if (vKind.y > 14.5) { // fließendes Wasser: flach spiegelnd, im Fall weiße Strähnen
          float st = 1.0 - smoothstep(0.3, 0.85, n.y), up = sqrt(max(1.0 - n.y * n.y, 0.0001)), u = dot(P, vec2(n.z, -n.x)) / up;
          float w = mix(vnoise(P * 5.0 + uTime * vec2(0.7, 0.5)) * 0.6 + vnoise(P * 11.0 - uTime * vec2(0.9, 1.3)) * 0.4, vnoise(vec2(u * 17.0, vWPos.y * 1.7 + uTime * 3.4)) * 0.65 + vnoise(vec2(u * 41.0, vWPos.y * 3.0 + uTime * 5.0)) * 0.35, st);
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.35 + 0.5 * w), vec3(0.86, 0.9, 0.91), clamp(st * 0.35 + smoothstep(0.52, 0.8, w) * (0.25 + 0.75 * st), 0.0, 1.0));
          vec3 V = normalize(cameraPosition - vWPos); gRefl = skyReflect(reflect(-V, normalize(n + vec3(w - 0.5, 0.0, 0.5 - w) * 0.25))) * (0.08 + 0.6 * pow(1.0 - clamp(dot(V, n), 0.0, 1.0), 4.0)) * (1.0 - st);
        } else if (vKind.y > 13.5) { // Fels und Granit: Körnung, Adern, etwas Moos auf der Oberseite
          vec2 q = abs(n.y) > 0.6 ? P : vec2(dot(P, vec2(n.z, -n.x)) / sqrt(max(1.0 - n.y * n.y, 0.01)), vWPos.y), h = q + vWPos.y * vec2(0.7, 0.3);
          float fine = 1.0 - smoothstep(6.0, 26.0, d);
          diffuseColor.rgb *= 0.74 + 0.22 * vnoise(h * 1.6) + 0.18 * vnoise(h * 6.0) + fine * (0.2 * (vnoise(q * 48.0) - 0.5) + 0.26 * (vnoise(q * 115.0) - 0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.34, 0.19), 0.42 * smoothstep(0.5, 0.95, n.y) * smoothstep(0.55, 0.8, vnoise(P * 2.3 + 7.0)));
        } else if (vKind.y > 12.5) diffuseColor.rgb *= 0.62 + 0.4 * vnoise(P * 0.35) + 0.3 * vnoise(P * 2.1) + 0.24 * vnoise(P * vec2(23.0, 19.0)) * (1.0 - smoothstep(20.0, 70.0, d));
        else if (vKind.y > 2.5) { // Mauerwerk, Dachdeckung, Blech und Holz: u entlang der Fläche, v aufwärts (auf Schrägen entlang der Neigung)
          float up = sqrt(max(1.0 - n.y * n.y, 0.0));
          vec2 q = up < 0.2 ? P : vec2(dot(P, vec2(n.z, -n.x)) / up, vWPos.y / up);
          vec2 s = vKind.y < 3.5 ? vec2(0.25, 0.083) : vKind.y < 4.5 ? vec2(0.94, 0.47) : vKind.y < 5.5 ? vec2(0.24, 0.34) : vKind.y < 6.5 ? vec2(0.3, 0.24) : vKind.y < 7.5 ? vec2(0.32, 60.0) : vec2(0.15, 3.1);
          vec2 g = q / s, w = fwidth(g);
          if (vKind.y < 5.5 ? vKind.y < 4.5 : vKind.y < 6.5) g.x += 0.5 * mod(floor(g.y), 2.0); // Läuferverband
          vec2 f = fract(g), e = min(f, 1.0 - f) * s; ivec2 id = ivec2(floor(g));
          float near = 1.0 - smoothstep(0.25, 0.8, max(w.x, w.y)), tone = lattice(id + ivec2(41, 7)), joint = vKind.y < 3.5 ? 0.007 : 0.012;
          vec3 c = diffuseColor.rgb;
          if (vKind.y < 4.5) {
            float line = 1.0 - smoothstep(joint * 0.6, joint * 1.5, min(e.x, e.y));
            c *= vKind.y < 3.5 ? 0.78 + 0.44 * tone : 0.92 + 0.14 * tone;
            c = mix(c, vKind.y < 3.5 ? vec3(0.42, 0.39, 0.35) : c * 0.6, line * (vKind.y < 3.5 ? 0.75 : 0.8));
          } else if (vKind.y < 5.5) c *= (0.72 + 0.5 * tone) * (0.62 + 0.5 * sin(f.x * 3.14159)) * mix(0.55, 1.0, smoothstep(0.0, 0.16, f.y));
          else if (vKind.y < 6.5) c *= (0.8 + 0.4 * tone) * mix(0.55, 1.0, smoothstep(0.0, 0.12, f.y)) * mix(0.75, 1.0, smoothstep(0.0, 0.05, e.x / s.x));
          else if (vKind.y < 7.5) c *= 0.88 + 0.2 * smoothstep(0.02, 0.05, e.x) - 0.12 * step(0.5, f.x);
          else c *= (0.8 + 0.36 * tone) * mix(0.45, 1.0, smoothstep(0.004, 0.012, e.x)) * (0.93 + 0.12 * vnoise(vec2(q.x * 40.0, q.y * 2.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb * (vKind.y < 3.5 ? 0.97 : vKind.y > 4.5 && vKind.y < 5.5 ? 0.85 : 0.96), c, near);
        }
        diffuseColor.rgb *= 0.9 + 0.16 * vnoise(vec2(dot(vWPos.xz, vec2(0.9, 0.7)) * 1.3, vWPos.y * 0.9)) - (n.y > 0.6 ? 0.1 : n.y < -0.6 ? 0.22 : 0.0);
        if (uNight > 0.02 && vWPos.y < 12.0) gGlow += diffuseColor.rgb * vec3(1.0, 0.8, 0.55) * lampPoolWide(vWPos.xz) * exp(-(vWPos.y - 2.75) * (vWPos.y - 2.75) / 22.0) * (1.0 - smoothstep(110.0, 160.0, d));
      }
      diffuseColor.rgb *= mix(1.0, 0.86, uWet);
    }`);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, renderer) => {
    prev.call(mat, s, renderer);
    if (reach) { s.uniforms.uReach = reach; s.uniforms.uFocus = crownFocus; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aKind;\nflat varying vec2 vKind;${reach ? '\nuniform float uReach;' : ''}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvKind = aKind;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color * mix(vec3(1.0), instanceColor, mod(aKind.x, 2.0));\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${reach ? '\ntransformed.z *= 1.0 - smoothstep(uReach * 0.82, uReach, distance(instanceMatrix[3].xyz, cameraPosition));' : ''}`);
    if (batched) s.vertexShader = s.vertexShader.replace(/#ifdef USE_INSTANCING\b/g, '#ifdef USE_BATCHING').replace(/\binstanceMatrix\b/g, 'batchingMatrix')
      .replace('#ifdef USE_INSTANCING_COLOR', '#ifdef USE_BATCHING_COLOR').replace(/\binstanceColor\b/g, 'getBatchingColor(getIndirectIndex(gl_DrawID)).rgb');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWN;', `varying vec3 vWN;\nflat varying vec2 vKind;${reach ? '\nuniform vec3 uFocus;' : ''}`);
  };
  return mat;
}

/** Teile eines Modells an einer Wand: Matrizen und Farben hintereinander. */
interface Batch { model: FacadeModel; ring: Ring; n: number; m: Float32Array; c: Float32Array }
interface Panel { x: number; y: number; z: number; r: number; nx: number; nz: number; batches: Batch[] }
/** Wände eines Chunks; `part`: so viele der `PARTS` Portionen sind gerechnet. */
interface Entry { src: LotSource; panels: Panel[]; part: number }
/** Ein Chunk am Stück kostet rund 10 ms: in Portionen, je Bild eine und weitere nur innerhalb von `BUDGET` ms. */
const PARTS = 6, BUDGET = 2;
/** Aufrechte Teile aus `Part` in Instanzmatrizen (Drehung um y, Streckung). */
function panel(w: FacadeWall): Panel {
  const by = new Map<FacadeModel, FacadeWall['parts']>();
  for (const p of w.parts) { const l = by.get(p.m); if (l) l.push(p); else by.set(p.m, [p]); }
  return {
    x: w.x, y: w.y, z: w.z, r: w.r, nx: w.nx, nz: w.nz,
    batches: [...by].map(([model, list]) => {
      const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3);
      list.forEach((p, i) => {
        const s = Math.sin(p.ry), k = Math.cos(p.ry);
        m.set([k * p.sx, 0, -s * p.sx, 0, 0, p.sy, 0, 0, s * p.sz, 0, k * p.sz, 0, p.x, p.y, p.z, 1], i * 16);
        c.set(p.c, i * 3);
      });
      return { model, ring: REACH_OF[model], n: list.length, m, c };
    }),
  };
}

/** Kameraweg (m), nach dem die Auswahl neu entsteht; so viel weiter wird ausgewählt. */
const STEP = 2;
/** Werfen Schatten (Vorbauten mit sichtbarer Tiefe). */
const CASTS = new Set<FacadeModel>(['Balkon-Stab', 'Balkon-Glas', 'Erker', 'Gesims-Altbau', 'Ladenmarkise']);

export class FacadeScene {
  readonly group = new THREE.Group();
  /** Ausschalten für Vergleiche (`__game.facade.group.visible`). */
  private entries = new Map<string, Entry>();
  private meshes = new Map<FacadeModel, THREE.InstancedMesh>();
  private reach = { fine: { value: 0 }, mid: { value: 0 }, wide: { value: 0 } };
  private mats: Record<Ring, THREE.Material>;
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  private at = new THREE.Vector3(Infinity, 0, 0); private sig = ''; private shown: Panel[] = [];

  constructor(scene: THREE.Scene) {
    this.group.name = 'fassaden';
    this.mats = { fine: facadeMaterial(this.reach.fine), mid: facadeMaterial(this.reach.mid), wide: facadeMaterial(this.reach.wide) };
    for (const model of Object.keys(REACH_OF) as FacadeModel[]) this.meshes.set(model, this.pool(model, 64, facadeGeometry(model)));
    scene.add(this.group);
  }

  private pool(model: FacadeModel, cap: number, geo: THREE.BufferGeometry) {
    const o = new THREE.InstancedMesh(geo, this.mats[REACH_OF[model]], cap);
    o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    o.name = model; o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = CASTS.has(model); o.matrixAutoUpdate = false;
    this.group.add(o);
    return o;
  }

  /** Je Bild vor dem Zeichnen; `scale` streckt die Sichtweiten mit der Grafikstufe. Rechnet höchstens einen Chunk neu. */
  update(lots: ReadonlyMap<string, LotSource>, camera: THREE.PerspectiveCamera, scale = 1) {
    const p = camera.position, t0 = performance.now();
    let fresh = false;
    for (const [k, e] of this.entries) if (lots.get(k) !== e.src) { this.entries.delete(k); fresh = true; }
    for (const r of Object.keys(REACH) as Ring[]) this.reach[r].value = REACH[r] * scale;
    let next: [string, LotSource] | null = null, best = REACH.wide * scale;
    for (const [k, src] of lots) {
      if (src.wild || this.entries.has(k)) continue;
      const d = Math.hypot(Math.max(src.ox - p.x, 0, p.x - src.ox - CHUNK_SIZE), Math.max(src.oz - p.z, 0, p.z - src.oz - CHUNK_SIZE));
      if (d < best) { best = d; next = [k, src]; }
    }
    if (next) this.entries.set(next[0], { src: next[1], panels: [], part: 0 });
    let some = false;
    for (const e of this.entries.values()) while (e.part < PARTS && !(some && performance.now() - t0 > BUDGET)) {
      e.panels.push(...facadeWalls(e.src, e.part++, PARTS).map(panel));
      some = fresh = true;
    }

    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const shown: Panel[] = [], far = REACH.wide * scale;
    let sig = 0;
    let id = 0;
    for (const e of this.entries.values()) for (const w of e.panels) {
      id++;
      const dx = p.x - w.x, dz = p.z - w.z;
      if ((w.nx || w.nz) && dx * w.nx + dz * w.nz < 0.05) continue; // von hinten
      if (Math.hypot(dx, dz) - w.r > far) continue;
      this.ball.center.set(w.x, w.y, w.z); this.ball.radius = w.r;
      if (!this.frustum.intersectsSphere(this.ball)) continue;
      shown.push(w); sig = (Math.imul(sig, 31) + id) | 0;
    }
    const key = sig + ',' + shown.length + ',' + scale;
    if (!fresh && key === this.sig && p.distanceToSquared(this.at) < STEP * STEP) return;
    this.sig = key; this.at.copy(p); this.shown = shown;
    this.fill(scale);
  }

  /** Instanzpuffer aus den sichtbaren Wänden füllen. */
  private fill(scale: number) {
    const count = new Map<FacadeModel, number>(), p = this.at, need = new Map<FacadeModel, number>();
    for (const w of this.shown) for (const b of w.batches) need.set(b.model, (need.get(b.model) ?? 0) + b.n);
    for (const [model, n] of need) {
      const o = this.meshes.get(model)!;
      if (o.instanceMatrix.count >= n) continue;
      this.group.remove(o); o.dispose();
      this.meshes.set(model, this.pool(model, Math.ceil(n * 1.4), o.geometry));
    }
    for (const w of this.shown) {
      const dist = Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z) - w.r;
      for (const b of w.batches) {
        const lim = REACH[b.ring] * scale + STEP;
        if (dist > lim) continue;
        const o = this.meshes.get(b.model)!, M = o.instanceMatrix.array as Float32Array, C = o.instanceColor!.array as Float32Array;
        let at = count.get(b.model) ?? 0;
        for (let i = 0; i < b.n; i++) {
          const k = i * 16, dx = b.m[k + 12] - p.x, dy = b.m[k + 13] - p.y, dz = b.m[k + 14] - p.z;
          if (dx * dx + dy * dy + dz * dz > lim * lim) continue;
          for (let q = 0; q < 16; q++) M[at * 16 + q] = b.m[k + q];
          C[at * 3] = b.c[i * 3]; C[at * 3 + 1] = b.c[i * 3 + 1]; C[at * 3 + 2] = b.c[i * 3 + 2];
          at++;
        }
        count.set(b.model, at);
      }
    }
    for (const [model, o] of this.meshes) {
      o.count = count.get(model) ?? 0; o.visible = o.count > 0;
      if (o.count) { o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; }
    }
  }
}
