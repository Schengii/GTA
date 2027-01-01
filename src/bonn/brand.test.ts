import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAMES_PER_SITE, PUFFS_PER_SITE, Scorch, firePlan, freieWaende } from '../render/buildingFireFx';
import { CHUNK_SIZE } from '../world/dims';
import { brandhaus } from './brand';
import { buildTile, type BonnBuilt } from './build';
import { bonnTown, setBonnBase, setBonnGround } from './region';
import { solidHit, solidPush, solidRay, type SolidData } from './solids';
import { bonnDatei } from './testdaten';
import { BonnTown } from './town';

const ORTE = [[-10560, -820], [-12080, 704], [-8900, -807], [-8274, 3801]] as const, R = 60;
const um = (x: number, z: number) => { const l: BonnBuilt[] = []; for (let cx = Math.floor((x - R) / CHUNK_SIZE); cx <= Math.floor((x + R) / CHUNK_SIZE); cx++) for (let cz = Math.floor((z - R) / CHUNK_SIZE); cz <= Math.floor((z + R) / CHUNK_SIZE); cz++) { const b = buildTile(bonnDatei(`${cx}_${cz}`), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); l.push(b); } return l; };
beforeAll(() => { setBonnBase(bonnDatei('basis')); bonnTown.map = new BonnTown(bonnDatei('karte')); return () => { bonnTown.map = null; }; });

describe('Gebäudebrand in Bonn', () => {
  it('findet überall ein Haus mit freier Wand zur Straße, Flammen sitzen außen und nicht im Nachbarhaus', () => {
    for (const [x, z] of ORTE) {
      const s = um(x, z).map((b) => b.solids), h = brandhaus(s, x, z, R)!; expect(h, `${x}, ${z}`).not.toBeNull(); const f = h.front!, voll = (px: number, y: number, pz: number, r: number) => s.some((q) => solidHit(q, px, y, pz, r));
      expect(Math.hypot(f.nx, f.nz)).toBeCloseTo(1); expect(voll(f.x - f.nx * 0.6, h.sohle! + 1.5, f.z - f.nz * 0.6, 0.1)).toBe(true); for (const d of [1, 2.5, 4]) expect(voll(f.x + f.nx * d, h.sohle! + 1.5, f.z + f.nz * d, 0.3), `vor der Tür ${x}, ${z}`).toBe(false);
      const p = firePlan(h, h.sohle!, 7); expect(p.flames).toHaveLength(FLAMES_PER_SITE); expect(p.puffs).toHaveLength(PUFFS_PER_SITE); const wand = p.flames.slice(0, FLAMES_PER_SITE - Math.round(FLAMES_PER_SITE * 0.3));
      expect(wand.filter((q) => voll(q.x, q.y, q.z, 0.05)).length, `verdeckt ${x}, ${z}`).toBeLessThan(wand.length * 0.15); for (const q of p.flames.slice(wand.length)) { expect(q.y).toBeGreaterThan(h.sohle! + h.h - 0.5); expect(q.y).toBeLessThan(h.sohle! + h.h + h.first! + 0.5); }
    }
  }, 60_000);

  it('Häuser halten auch dort, wo sie über den Kachelrand ragen', () => {
    const ring = Float32Array.from([-20, 10, 12, 10, 12, 30, -20, 30]), cell = new Uint32Array((CHUNK_SIZE / 8) ** 2 + 1), list: number[] = []; for (let i = 0; i < cell.length - 1; i++) { cell[i] = list.length; if (i % (CHUNK_SIZE / 8) < 2 && i / (CHUNK_SIZE / 8) < 4) list.push(0); } cell[cell.length - 1] = list.length;
    const s: SolidData = { ox: 0, oz: 0, ring, at: Uint32Array.from([0, 4]), y: Float32Array.from([0, 9, -3]), cell, list: Uint16Array.from(list) };
    expect(solidHit(s, -12, 2, 20, 0.3)).toBe(true); expect(solidHit(s, -25, 2, 20, 0.3)).toBe(false); expect(solidPush(s, -19.8, 20, 0.4, 0)!.x).toBeLessThan(0); expect(solidRay(s, { ox: -40, oy: 2, oz: 20, dx: 1, dy: 0, dz: 0 }, 60)).toBeCloseTo(20);
  });

  it('die Rußhülle zeigt nach außen, egal wie herum der Umriss läuft', () => {
    for (const ring of [[0, 0, 10, 0, 10, 6, 0, 6], [0, 6, 10, 6, 10, 0, 0, 0]]) {
      expect(freieWaende(ring, [true, false, true, true])).toHaveLength(3); for (const w of freieWaende(ring)) expect(((w.ax + w.bx) / 2 - 5) * w.nx + ((w.az + w.bz) / 2 - 3) * w.nz).toBeGreaterThan(0);
      const g = new Scorch(new THREE.Scene(), { x: 5, z: 3, w: 10, d: 6, h: 8, ring }, 0).mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'); expect(p.count).toBe(24);
      for (let i = 0; i < 24; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)); expect(b.sub(a).cross(c.sub(a)).dot(new THREE.Vector3().fromBufferAttribute(n, i))).toBeGreaterThan(0); }
    }
  });
});
