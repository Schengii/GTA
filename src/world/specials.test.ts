import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { carModel } from '../vehicles/carData';
import { generateChunk, SIDEWALK_H, type ChunkData } from './city';
import { specialGeometry } from './specialScene';
import type { Owned, Special } from './specials';
import { isCityChunk } from './terrain';

const LISTS = ['buildings', 'trims', 'props', 'gables', 'roofs', 'glows', 'shops', 'antennas'] as const;
const chunks: ChunkData[] = [];
for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) if (isCityChunk(cx, cz)) chunks.push(generateChunk(cx, cz));
const all = chunks.flatMap((d) => d.specials), geos = new Map<string, THREE.BufferGeometry>();
const geo = (s: Special) => { const k = s.model + !!s.mirror; if (!geos.has(k)) geos.set(k, specialGeometry(s.model, s.mirror)); return geos.get(k)!; };
const name = (s: Special) => `${s.model} ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`;

describe('Sondergebäude aus Blender', () => {
  it('haben ein Modell und stehen an vielen Orten', () => {
    expect(all.length).toBeGreaterThan(300);
    expect(all.filter((s) => !carModel(s.model)).map(name)).toEqual([]);
    for (const m of ['Kirche', 'Schule', 'Bankhaus', 'Hotel', 'Krankenhaus', 'Feuerwache', 'Rettungswache', 'Polizeiwache', 'Polizeipraesidium', 'Bibliothek', 'Cafe', 'Juwelier', 'Gartenhaus-A', 'Gartenhaus-B', 'Gartenhaus-C']) expect(all.some((s) => s.model === m), m).toBe(true);
  });

  it('gehören zum selben Chunk wie ihre einfachen Teile, keins steht ohne einfachen Bau', () => {
    for (const d of chunks) {
      const used = new Set(LISTS.flatMap((k) => (d[k] as Owned[]).map((o) => o.sp)));
      for (const sp of used) if (sp) expect(d.specials, name(sp)).toContain(sp);
      const lonely = d.specials.filter((s) => !used.has(s) && !d.specials.some((o) => o !== s && used.has(o) && o.x === s.x && o.z === s.z));
      expect(lonely.map(name)).toEqual([]);
    }
  });

  it('lassen den Weg zur Tür frei: 1,2 m breit bis unter 2 m Höhe', () => {
    const bad: string[] = [];
    for (const d of chunks) for (const door of d.shops) for (const s of d.specials) {
      if (Math.hypot(s.x - door.x, s.z - door.z) > 32) continue;
      const p = geo(s).attributes.position, c = Math.cos(s.ry), n = Math.sin(s.ry), [ax, ay, az] = [s.sx ?? 1, s.sy ?? 1, s.sz ?? 1];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) * ay + s.y - SIDEWALK_H;
        if (y < 0.35 || y > 2) continue;
        const lx = p.getX(i) * ax, lz = p.getZ(i) * az, dx = s.x + lx * c + lz * n - door.x, dz = s.z - lx * n + lz * c - door.z;
        if (Math.abs(dx * door.nz - dz * door.nx) < 0.6 && Math.abs(dx * door.nx + dz * door.nz - 0.4) < 0.9) { bad.push(`${name(s)} vor ${door.kind}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  it('zeigen gespiegelt wie ungespiegelt nach außen (Dreiecke laufen in Richtung ihrer Normalen)', () => {
    for (const mirror of [false, true]) {
      const g = specialGeometry('Hotel', mirror), p = g.attributes.position.array, n = g.attributes.normal.array;
      let good = 0;
      for (let i = 0; i < p.length; i += 9) {
        const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
        if ((u[1] * v[2] - u[2] * v[1]) * n[i] + (u[2] * v[0] - u[0] * v[2]) * n[i + 1] + (u[0] * v[1] - u[1] * v[0]) * n[i + 2] >= 0) good++;
      }
      expect(good / (p.length / 9)).toBeGreaterThan(0.99);
    }
  });

  it('bleiben bezahlbar: kein Modell über 18 000 Dreiecke', () => {
    for (const s of all) expect(geo(s).attributes.position.count / 3, s.model).toBeLessThan(18000);
  });
});
