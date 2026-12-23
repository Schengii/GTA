import * as THREE from 'three';
import { merge, paint, type Geo } from '../render/vcGeo';
import { carModel } from '../vehicles/carData';

/** Gemeinsames der Schienenfahrzeuge aus Blender (`strassenbahn.py`, `zug.py`): Teile nach Material, Innenraumlicht, Fahrgäste. */

/** Ab dieser Farbzahl gehört ein Teil zum Innenraum (nachts beleuchtet). */
const INNEN = 1 << 24;
const GLOW: Record<string, number> = { head: 0xfff2c8, tail: 0xe02018, amber: 0xffb020 };
const SKIN = [0xd8a988, 0xa87450, 0xe6bf9e, 0x7a4f35], CLOTH = [0x3a6a52, 0x7a3a3a, 0x8a8d92, 0x2f4470, 0xb08a3a, 0x24282e], HAIR = [0x2a1c12, 0x5a3a1e, 0x14100d, 0x8a6a3a, 0x9a9a96];

/** Teile eines Modells nach Material: außen, innen, Scheiben, Leuchten (Farbzahl = Vertexfarbe). `turn` dreht um 180°, `colors` füllt Platzhalter wie `stripe`. */
export function modelGeos(name: string, turn = false, colors: Record<string, number> = {}) {
  const body: Geo[] = [], inside: Geo[] = [], glass: Geo[] = [], glow: Geo[] = [];
  for (const { g, mat } of carModel(name)!.parts) {
    const n = mat as unknown as number | string, c = g.clone();
    if (turn) c.rotateY(Math.PI);
    if (n === 'glass') glass.push(paint(c, 0xffffff));
    else if (typeof n === 'string') { if (n in colors) body.push(paint(c, colors[n])); else glow.push(paint(c, GLOW[n])); }
    else if (n >= INNEN) inside.push(paint(c, n - INNEN)); else body.push(paint(c, n));
  }
  return { body: merge(body), inside, glass: glass.length ? merge(glass) : null, glow: glow.length ? merge(glow) : null };
}

/** Fester Zufallswert je Platz. */
export const seatHash = (seed: number, i: number) => Math.imul(seed * 31 + i + 7, 2654435761) >>> 8;

/** Sitzende Figur (Modell `Fahrgast` der Busse) mit der Hüfte bei (x, y, z); `tone`: Farbe je Materialnummer. */
const figure = (tone: Record<number, number>, x: number, y: number, z: number, face: number) =>
  carModel('Fahrgast')!.parts.map((q) => paint(q.g.clone().rotateY(face < 0 ? Math.PI : 0), tone[q.mat as unknown as number] ?? 0x16181b).translate(x, y, z - face * 0.05));
export const sitterGeos = (h: number, x: number, y: number, z: number, face: number) =>
  figure({ 1: CLOTH[(h >> 3) % CLOTH.length], 2: SKIN[(h >> 5) % SKIN.length], 3: HAIR[(h >> 7) % HAIR.length], 4: CLOTH[(h >> 9) % CLOTH.length] }, x, y, z, face);
export const driverGeos = (seed: number, x: number, y: number, z: number, face = 1) =>
  figure({ 1: 0x2f4470, 2: SKIN[seed % SKIN.length], 3: HAIR[seed % HAIR.length], 4: 0x24282e }, x, y, z, face);

/** Das Eigenleuchten übernimmt die Vertexfarbe (vor dem Übersetzen des Shaders aufrufen; Programmschlüssel muss eigen sein). */
export function tintEmissive(mat: THREE.Material) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;\n#include <emissivemap_fragment>');
    before.call(mat, sh, renderer);
  };
}
/** Innenraum: Lambert mit Vertexfarben, nachts über `emissive` in den eigenen Farben beleuchtet. */
export function insideMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  tintEmissive(mat);
  mat.customProgramCacheKey = () => 'gta-bahn-innen';
  return mat;
}
