import * as THREE from 'three';
import { BLOCK, CHUNK_SIZE, SIDEWALK_H, generateChunk, type Box, type ChunkData } from './city';
import { patchBuildingMaterial, patchGrassMaterial, patchSidewalkMaterial } from '../render/materials';

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const pole = new THREE.CylinderGeometry(0.08, 0.1, 6, 6).translate(0, 3, 0);
const trunk = new THREE.CylinderGeometry(0.2, 0.25, 2, 6).translate(0, 1, 0);
const crown = new THREE.ConeGeometry(1.5, 4, 7).translate(0, 4, 0);

const buildingMat = patchBuildingMaterial(new THREE.MeshLambertMaterial());
const sidewalkMat = patchSidewalkMaterial(new THREE.MeshLambertMaterial({ color: 0xa4a49f }));
const parkMat = patchGrassMaterial(new THREE.MeshLambertMaterial({ color: 0x5b8f4e }));
const roofMat = new THREE.MeshLambertMaterial({ color: 0x6f747a });
const dashMat = new THREE.MeshBasicMaterial({ color: 0xe8e2b0 });
const zebraMat = new THREE.MeshBasicMaterial({ color: 0xe9e9e4 });
const poleMat = new THREE.MeshLambertMaterial({ color: 0x444a50 });
const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1b0 });
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
const crownMat = new THREE.MeshLambertMaterial({ color: 0x2f6b3a });

interface LoadedChunk { group: THREE.Group; boxes: Box[]; meshes: THREE.InstancedMesh[] }

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

function buildChunk(data: ChunkData): LoadedChunk {
  const group = new THREE.Group();
  const meshes: THREE.InstancedMesh[] = [];
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const add = (m: THREE.InstancedMesh) => { meshes.push(m); group.add(m); };

  // Gebäude
  const bm = instanced(unitBox, buildingMat, data.buildings.length, true);
  data.buildings.forEach((b, i) => {
    mtx.compose(new THREE.Vector3(b.x, SIDEWALK_H, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
    bm.setMatrixAt(i, mtx);
    bm.setColorAt(i, col.setHex(b.color));
  });
  add(bm);

  // Dachaufbauten
  const rm = instanced(unitBox, roofMat, data.roofs.length, true);
  data.roofs.forEach((r, i) => {
    mtx.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.w, r.h, r.d));
    rm.setMatrixAt(i, mtx);
  });
  add(rm);

  // Zebrastreifen
  const zm = instanced(unitBox, zebraMat, data.crosswalks.length);
  data.crosswalks.forEach((c, i) => {
    mtx.compose(new THREE.Vector3(c.x, 0.015, c.z), q, c.alongX ? new THREE.Vector3(0.8, 0.02, 3) : new THREE.Vector3(3, 0.02, 0.8));
    zm.setMatrixAt(i, mtx);
  });
  add(zm);

  // Gehwege und Parks
  const sm = instanced(unitBox, sidewalkMat, data.blocks.length);
  const pm = instanced(unitBox, parkMat, data.blocks.length);
  let si = 0, pi = 0;
  for (const bl of data.blocks) {
    mtx.compose(new THREE.Vector3(bl.x, 0, bl.z), q, new THREE.Vector3(BLOCK, SIDEWALK_H, BLOCK));
    if (bl.park) pm.setMatrixAt(pi++, mtx); else sm.setMatrixAt(si++, mtx);
  }
  sm.count = si; pm.count = pi;
  add(sm); add(pm);

  // Mittellinien
  const dm = instanced(unitBox, dashMat, data.dashes.length);
  data.dashes.forEach((d, i) => {
    mtx.compose(new THREE.Vector3(d.x, 0.02, d.z), q, d.alongX ? new THREE.Vector3(3, 0.02, 0.3) : new THREE.Vector3(0.3, 0.02, 3));
    dm.setMatrixAt(i, mtx);
  });
  add(dm);

  // Laternen
  const pl = instanced(pole, poleMat, data.lamps.length, true);
  const lh = instanced(unitBox, lampMat, data.lamps.length);
  data.lamps.forEach((l, i) => {
    mtx.compose(new THREE.Vector3(l.x, SIDEWALK_H, l.z), q, new THREE.Vector3(1, 1, 1));
    pl.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(l.x, SIDEWALK_H + 6, l.z), q, new THREE.Vector3(0.5, 0.2, 0.5));
    lh.setMatrixAt(i, mtx);
  });
  add(pl); add(lh);

  // Bäume
  if (data.trees.length) {
    const tt = instanced(trunk, trunkMat, data.trees.length, true);
    const tc = instanced(crown, crownMat, data.trees.length, true);
    data.trees.forEach((t, i) => {
      mtx.compose(new THREE.Vector3(t.x, SIDEWALK_H, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
      tt.setMatrixAt(i, mtx);
      tc.setMatrixAt(i, mtx);
    });
    add(tt); add(tc);
  }

  return { group, boxes: data.buildings, meshes };
}

/** Lädt Chunks rund um den Spieler und entlädt entfernte. */
export class ChunkManager {
  private chunks = new Map<string, LoadedChunk>();
  constructor(private scene: THREE.Scene, private radius = 1) {}

  get loadedCount() { return this.chunks.size; }

  update(px: number, pz: number, maxBuildsPerFrame = 3) {
    const ccx = Math.floor(px / CHUNK_SIZE);
    const ccz = Math.floor(pz / CHUNK_SIZE);
    const wanted = new Set<string>();
    const todo: [number, number][] = [];
    for (let dx = -this.radius; dx <= this.radius; dx++) {
      for (let dz = -this.radius; dz <= this.radius; dz++) {
        const key = (ccx + dx) + ',' + (ccz + dz);
        wanted.add(key);
        if (!this.chunks.has(key)) todo.push([ccx + dx, ccz + dz]);
      }
    }
    for (const [key, c] of this.chunks) {
      if (wanted.has(key)) continue;
      this.scene.remove(c.group);
      c.meshes.forEach((m) => m.dispose());
      this.chunks.delete(key);
    }
    todo.slice(0, maxBuildsPerFrame).forEach(([cx, cz]) => {
      const c = buildChunk(generateChunk(cx, cz));
      this.scene.add(c.group);
      this.chunks.set(cx + ',' + cz, c);
    });
  }

  /** Liefert den Verschiebungsvektor, der einen Kreis (Fahrzeug) aus allen Gebäuden schiebt, oder null. */
  pushOutCircle(x: number, z: number, radius: number): { x: number; z: number } | null {
    let px = 0, pz = 0, hit = false;
    for (const c of this.chunks.values()) {
      for (const b of c.boxes) {
        const hx = b.w / 2, hz = b.d / 2;
        const cx = x + px, cz = z + pz;
        if (Math.abs(cx - b.x) > hx + radius || Math.abs(cz - b.z) > hz + radius) continue;
        const nx = Math.max(b.x - hx, Math.min(cx, b.x + hx));
        const nz = Math.max(b.z - hz, Math.min(cz, b.z + hz));
        const dx = cx - nx, dz = cz - nz;
        const dist = Math.hypot(dx, dz);
        if (dist >= radius) continue;
        hit = true;
        if (dist === 0) {
          const ox = hx - Math.abs(cx - b.x), oz = hz - Math.abs(cz - b.z);
          if (ox < oz) px += (cx >= b.x ? 1 : -1) * (ox + radius);
          else pz += (cz >= b.z ? 1 : -1) * (oz + radius);
        } else {
          px += (dx / dist) * (radius - dist);
          pz += (dz / dist) * (radius - dist);
        }
      }
    }
    return hit ? { x: px, z: pz } : null;
  }

  /** Schiebt einen Kreis (Spieler) aus allen Gebäuden heraus. */
  resolveCollisions(pos: THREE.Vector3, radius: number) {
    for (const c of this.chunks.values()) {
      for (const b of c.boxes) {
        const hx = b.w / 2, hz = b.d / 2;
        if (Math.abs(pos.x - b.x) > hx + radius || Math.abs(pos.z - b.z) > hz + radius) continue;
        if (pos.y > SIDEWALK_H + b.h) continue;
        const nx = Math.max(b.x - hx, Math.min(pos.x, b.x + hx));
        const nz = Math.max(b.z - hz, Math.min(pos.z, b.z + hz));
        const dx = pos.x - nx, dz = pos.z - nz;
        const dist = Math.hypot(dx, dz);
        if (dist >= radius) continue;
        if (dist === 0) {
          // Mittelpunkt liegt im Gebäude: zur nächsten Kante schieben
          const ox = hx - Math.abs(pos.x - b.x), oz = hz - Math.abs(pos.z - b.z);
          if (ox < oz) pos.x += (pos.x >= b.x ? 1 : -1) * (ox + radius);
          else pos.z += (pos.z >= b.z ? 1 : -1) * (oz + radius);
        } else {
          pos.x += (dx / dist) * (radius - dist);
          pos.z += (dz / dist) * (radius - dist);
        }
      }
    }
  }
}
