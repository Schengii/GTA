import * as THREE from 'three';
import { makeGrassMaterial } from '../render/materials';
import { fieldAt } from './fields';
import { hashCoords } from './rng';
import { CHUNK_SIZE } from './dims';
import { SIDEWALK_H } from './city';
import { hochgras } from '../bonn/auwiese';
import { bonnGras, inBonn } from '../bonn/region';
import { SEA_LEVEL, TUNNEL_X, TUNNEL_Z, airportDist, baseDist, biomeWeights, bridgeNear, fieldDist, highwayDist, isCityChunk, isShore, plantDist, restDist, roadDistance, terrainHeight, terrainSlope } from './terrain';

/** Halmbüschel rund um die Kamera: Reichweite, Rasterweite und Büschel je Feld. Im Shader zum Rand hin kleiner, daher kein Aufploppen. */
export const GRASS_REACH = 46, GRASS_CELL = 4, GRASS_PER_CELL = 12;
/** In Bonn dichter: Wegränder und ungemähte Stellen der Rheinaue; dazu Blütenbüschel. */
export const BONN_PER_CELL = 26, BLUETEN_PER_CELL = 7;
const STRIDE = 8; // x, y, z, Größe, Drehung, r, g, b
const rnd = (a: number, b: number, k: number) => (hashCoords(a, b, k) % 10007) / 10007;

/** Büschel eines Rasterfelds (rein, aus den Koordinaten): je Büschel `STRIDE` Werte. */
export function tuftsAt(i: number, j: number, lawn?: (x: number, z: number) => boolean): number[] {
  const out: number[] = [], cx = (i + 0.5) * GRASS_CELL, cz = (j + 0.5) * GRASS_CELL;
  if (isCityChunk(Math.floor(cx / CHUNK_SIZE), Math.floor(cz / CHUNK_SIZE))) return lawn ? parkTufts(i, j, lawn) : out;
  if (inBonn(cx, cz)) return bonnTufts(i, j);
  if (baseDist(cx, cz) < 6 || airportDist(cx, cz) < 6 || fieldDist(cx, cz) < 6 || plantDist(cx, cz) < 6 || highwayDist(cx, cz) < 14) return out;
  if (Math.abs(cx - TUNNEL_X) < 45 && Math.abs(cz - TUNNEL_Z) < 110) return out;
  const w = biomeWeights(cx, cz), hills = w.hills > 0.5;
  if (terrainSlope(cx, cz) > 0.6) return out;
  for (let k = 0; k < GRASS_PER_CELL; k++) {
    const x = (i + rnd(i, j, 170 + k)) * GRASS_CELL, z = (j + rnd(i, j, 190 + k)) * GRASS_CELL, r = rnd(i, j, 210 + k), q = rnd(i, j, 230 + k);
    if (restDist(x, z) < 1 || x > 1918 && x < 1932 && z > 290.5 && z < 303.5) continue; // Raststätte und ihre Zufahrt
    if (roadDistance(x, z) < 5.6 || bridgeNear(z, 6) && Math.abs(x - bridgeNear(z, 6)!.xc) < 60) continue;
    const y = terrainHeight(x, z);
    if (y < SEA_LEVEL + 1.6) continue;
    let s = 0, c: [number, number, number] = [0, 0, 0];
    if (hills) {
      const f = fieldAt(x, z), crop = f && f.edge > 2.8 ? f.crop : null;
      if (crop === 'plough' || (crop === 'meadow' && r < 0.7)) continue;
      if (crop === 'wheat') { s = 0.95; c = [0.6, 0.43, 0.14]; }
      else if (crop === 'rape') { s = 0.9; c = q < 0.6 ? [0.72, 0.58, 0.04] : [0.2, 0.34, 0.07]; }
      else if (crop === 'green') { s = 0.6; c = [0.15, 0.34, 0.08]; }
      else if (crop === 'meadow') { s = 0.3; c = [0.28, 0.41, 0.14]; }
      else { s = 0.25 + 0.4 * r * r; c = q < 0.25 ? [0.36, 0.4, 0.15] : [0.24, 0.37, 0.12]; }
    } else if (w.desert > 0.5 && !isShore(x, z, y)) {
      if (r > 0.07) continue;
      s = 0.3 + 0.35 * q; c = [0.5, 0.4, 0.18];
    } else {
      if (r > 0.3 || y < SEA_LEVEL + 3.4) continue; // Strandhafer auf den höheren Dünen
      s = 0.6 + 0.4 * q; c = [0.45, 0.46, 0.2];
    }
    const v = 0.8 + 0.4 * rnd(i, j, 250 + k);
    out.push(x, y - 0.03, z, s, q * 6.283, c[0] * v, c[1] * v, c[2] * v);
  }
  return out;
}

/** Kurzer Parkrasen der Stadt: niedrige Büschel nur auf freier Wiese (`ChunkManager.lawnAt`). */
function parkTufts(i: number, j: number, lawn: (x: number, z: number) => boolean) {
  const out: number[] = [];
  for (let k = 0; k < GRASS_PER_CELL; k++) {
    const x = (i + rnd(i, j, 170 + k)) * GRASS_CELL, z = (j + rnd(i, j, 190 + k)) * GRASS_CELL, r = rnd(i, j, 210 + k), q = rnd(i, j, 230 + k);
    if (!lawn(x, z)) continue;
    const v = 0.85 + 0.35 * rnd(i, j, 250 + k);
    out.push(x, SIDEWALK_H - 0.02, z, 0.12 + 0.16 * r * r, q * 6.283, (q < 0.2 ? 0.24 : 0.15) * v, 0.23 * v, 0.07 * v);
  }
  return out;
}

/** Bonn: kurzer Rasen, am Rand der Wege höhere Büschel, in Flecken der Rheinaue und auf Wiesen hohes, teils trockenes Gras. */
function bonnTufts(i: number, j: number) {
  const out: number[] = [];
  for (let k = 0; k < BONN_PER_CELL; k++) {
    const x = (i + rnd(i, j, 170 + k)) * GRASS_CELL, z = (j + rnd(i, j, 190 + k)) * GRASS_CELL, art = bonnGras(x, z); if (!art) continue;
    const r = rnd(i, j, 210 + k), q = rnd(i, j, 230 + k), v = 0.85 + 0.35 * rnd(i, j, 250 + k), y = terrainHeight(x, z) - 0.02, hoch = art > 1 ? hochgras(x, z, art === 3) : 0;
    const rand = art > 1 && [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => !bonnGras(x + a, z + b));
    if (hoch > r * 0.6) out.push(x, y, z, 0.3 + (0.3 + 0.35 * q) * hoch, q * 6.283, (q < 0.35 ? 0.42 : 0.2) * v, (q < 0.35 ? 0.37 : 0.29) * v, (q < 0.35 ? 0.15 : 0.08) * v);
    else if (rand && r < 0.75) out.push(x, y, z, 0.2 + 0.24 * r, q * 6.283, (q < 0.25 ? 0.3 : 0.17) * v, 0.26 * v, 0.08 * v);
    else if (k < GRASS_PER_CELL) out.push(x, y, z, 0.12 + 0.16 * r * r, q * 6.283, (q < 0.2 ? 0.24 : 0.15) * v, 0.23 * v, 0.07 * v);
  }
  return out;
}
/** Blüten der Wiesen: Margeriten, Butterblumen, Flockenblumen und Mohn, je Fleck überwiegend eine Art. */
const BLUETEN = [[0.85, 0.83, 0.76], [0.85, 0.62, 0.05], [0.42, 0.2, 0.55], [0.72, 0.08, 0.05]] as const;
export function bluetenAt(i: number, j: number): number[] {
  const out: number[] = []; if (!inBonn((i + 0.5) * GRASS_CELL, (j + 0.5) * GRASS_CELL)) return out;
  for (let k = 0; k < BLUETEN_PER_CELL; k++) {
    const x = (i + rnd(i, j, 310 + k)) * GRASS_CELL, z = (j + rnd(i, j, 330 + k)) * GRASS_CELL, art = bonnGras(x, z); if (art < 2 || hochgras(x, z, art === 3) < 0.35 + 0.5 * rnd(i, j, 350 + k)) continue;
    const q = rnd(i, j, 370 + k), fleck = rnd(Math.floor(i / 3), Math.floor(j / 3), 390), c = BLUETEN[Math.floor((q < 0.7 ? fleck : (fleck + q) % 1) * 4)]; out.push(x, terrainHeight(x, z) - 0.02, z, 0.42 + 0.3 * q, q * 40, c[0], c[1], c[2]);
  }
  return out;
}
/** Fünf Stängel mit sechseckiger Blüte (`y` ab 1 = Blüte, siehe `makeGrassMaterial`). */
function blumenGeometry() {
  const pos: number[] = [], nor: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4, r = 0.1 + 0.17 * ((k * 3) % 5) / 4, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1 + 0.1 * ((k * 2) % 5) / 4, w = 0.032;
    pos.push(x * 0.6 - 0.006, 0, z * 0.6, x * 0.6 + 0.006, 0, z * 0.6, x, h - 0.01, z);
    for (let n = 1; n < 5; n++) for (const e of [0, n, n + 1]) pos.push(x + w * Math.cos(e * 1.0472), h + 0.012 * Math.sin(e * 2.1), z + w * Math.sin(e * 1.0472));
  }
  for (let n = 0; n < pos.length / 3; n++) nor.push(0, 1, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}

/** Ein Büschel: neun Halme aus je einem Dreieck, Normalen nach oben (Licht wie der Boden darunter). */
function tuftGeometry() {
  const pos: number[] = [], nor: number[] = [];
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, r = 0.05 + 0.09 * (k % 3), x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(a + 1.3) * 0.02, dz = Math.sin(a + 1.3) * 0.02;
    const h = 0.55 + 0.45 * ((k * 5) % 7) / 6, out = 0.16 + 0.22 * ((k * 3) % 5) / 4;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.cos(a) * out, h, z + Math.sin(a) * out);
    for (let n = 0; n < 3; n++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Gras, Getreide und Strandhafer nahe der Kamera (nachgeladen, ein Draw-Call), in Bonn dazu Wiesenblumen (ein zweiter). */
export class GrassField {
  readonly mesh: THREE.InstancedMesh;
  readonly blumen: THREE.InstancedMesh;
  private cells = new Map<string, number[]>(); private beete = new Map<string, number[]>();
  private at = '';

  constructor(scene: THREE.Scene, private lawn?: (x: number, z: number) => boolean) {
    const n = Math.ceil(GRASS_REACH / GRASS_CELL) * 2 + 1;
    this.mesh = new THREE.InstancedMesh(tuftGeometry(), makeGrassMaterial(GRASS_REACH), n * n * BONN_PER_CELL);
    this.blumen = new THREE.InstancedMesh(blumenGeometry(), makeGrassMaterial(GRASS_REACH, true), n * n * BLUETEN_PER_CELL); this.blumen.name = 'wiesenblumen'; this.blumen.receiveShadow = true; this.blumen.count = 0; this.blumen.visible = false; this.blumen.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(this.blumen);
    this.mesh.name = 'gras'; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = false;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); // Farbpuffer anlegen, bevor der Shader übersetzt wird
    scene.add(this.mesh);
  }

  update(px: number, pz: number) {
    const ci = Math.floor(px / GRASS_CELL), cj = Math.floor(pz / GRASS_CELL), key = `${ci},${cj}`;
    if (key === this.at) return;
    this.at = key;
    this.cells = this.fill(this.mesh, this.cells, ci, cj, px, pz, (i, j) => tuftsAt(i, j, this.lawn));
    this.beete = this.fill(this.blumen, this.beete, ci, cj, px, pz, bluetenAt);
  }

  private fill(mesh: THREE.InstancedMesh, cells: Map<string, number[]>, ci: number, cj: number, px: number, pz: number, at: (i: number, j: number) => number[]) {
    const R = Math.ceil(GRASS_REACH / GRASS_CELL), next = new Map<string, number[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    let n = 0;
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      if (Math.hypot(i - ci, j - cj) > R + 0.5) continue;
      const id = `${i},${j}`, t = cells.get(id) ?? at(i, j);
      if (t.length) next.set(id, t); // leere Felder neu prüfen: ihr Stadt-Chunk war vielleicht noch nicht geladen
      for (let k = 0; k < t.length; k += STRIDE) {
        m.compose(p.set(t[k], t[k + 1], t[k + 2]), q.setFromAxisAngle(up, t[k + 4]), sc.set(0.6 + t[k + 3] * 0.8, t[k + 3], 0.6 + t[k + 3] * 0.8));
        mesh.setMatrixAt(n, m); mesh.setColorAt(n, col.setRGB(t[k + 5], t[k + 6], t[k + 7])); n++;
      }
    }
    mesh.count = n; mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.boundingSphere = (mesh.boundingSphere ?? new THREE.Sphere()).set(p.set(px, terrainHeight(px, pz), pz), GRASS_REACH + 30);
    return next;
  }
}
