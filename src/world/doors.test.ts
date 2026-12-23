import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, generateChunk, mod, SIDEWALK_H, type Box, type ChunkData, type Collider } from './city';
import { rampPush } from './rampSolid';
import { isCityChunk } from './terrain';
import { trackColliders } from '../trains/tramTrack';

type Door = ChunkData['shops'][number];
/** Häuser auf eigenem Vorplatz oder ganzem Block: Der Weg zur Straße darf länger sein als ein halber Block. */
const OWN_YARD = new Set(['station', 'fbi', 'prison', 'hospital']);
const onRoad = (x: number, z: number) => mod(x, CELL) > BLOCK || mod(z, CELL) > BLOCK;

describe('Eingänge der Stadt', () => {
  const doors: Door[] = [], walls: Box[] = [], posts: Collider[] = [];
  for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
    if (!isCityChunk(cx, cz)) continue;
    const d = generateChunk(cx, cz);
    doors.push(...d.shops); walls.push(...d.buildings.filter((b) => (b.y ?? SIDEWALK_H) < 1.9)); posts.push(...d.colliders.filter((c) => (c.y ?? 0) < 1.8));
  }
  posts.push(...trackColliders());
  const name = (s: Door) => `${s.kind} ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
  const inWall = (list: readonly Box[], x: number, z: number, r: number) => list.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);

  it('zeigen zur Straße: vor der Tür steht kein Haus, die Straße liegt auf ihrer Seite des Blocks', () => {
    expect(doors.length).toBeGreaterThan(250);
    const wrong = doors.filter((s) => {
      for (let t = 0.5; t < 48; t += 0.5) {
        const x = s.x + s.nx * t, z = s.z + s.nz * t;
        if (onRoad(x, z)) return t > BLOCK / 2 && !OWN_YARD.has(s.kind);
        if (inWall(walls, x, z, 0)) return true;
      }
      return true;
    });
    expect(wrong.map(name)).toEqual([]);
  });

  it('sind vom Gehweg aus zu Fuß erreichbar und nicht verstellt', () => {
    const step = 0.4, r = 0.35;
    const cut = doors.filter((s) => {
      const near = walls.filter((b) => Math.abs(b.x - s.x) < b.w / 2 + 36 && Math.abs(b.z - s.z) < b.d / 2 + 36), poles = posts.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < 36);
      const free = (x: number, z: number) => !inWall(near, x, z, r) && !poles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r) && !rampPush(x, z, SIDEWALK_H, r);
      if (!free(s.x, s.z)) return true;
      const seen = new Set(['0,0']), queue: [number, number][] = [[0, 0]];
      for (let n = 0; n < queue.length && n < 9000; n++) {
        const [i, j] = queue[n];
        // auch eine Straßenrampe zählt nicht als erreichte Straße: `free` lässt niemanden hinein
        if (onRoad(s.x + i * step, s.z + j * step)) return false;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${i + a},${j + b}`;
          if (!seen.has(k) && free(s.x + (i + a) * step, s.z + (j + b) * step)) { seen.add(k); queue.push([i + a, j + b]); }
        }
      }
      return true;
    });
    expect(cut.map(name)).toEqual([]);
  });

  it('haben einen freien Streifen vor sich (1,8 m breit, 3 m tief)', () => {
    const blocked = doors.filter((s) => posts.some((c) => { const dx = c.x - s.x, dz = c.z - s.z, a = Math.abs(dx * s.nz - dz * s.nx), b = dx * s.nx + dz * s.nz; return a < 0.9 + c.r && b > -0.9 && b < 3; }));
    expect(blocked.map(name)).toEqual([]);
  });

  it('kommen einander nicht in die Quere', () => {
    const close = doors.filter((s) => doors.some((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 3));
    expect(close.map(name)).toEqual([]);
  });
});
