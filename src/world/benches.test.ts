import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateChunk } from './city';
import { ChunkManager } from './chunkManager';

describe('Parkbänke', () => {
  it('haben eine zerbrechliche Hitbox um ihre drei Teile und Sitzplätze daneben', () => {
    const benches: { c: ReturnType<typeof generateChunk>; o: ReturnType<typeof generateChunk>['colliders'][number] }[] = [];
    for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) {
      const c = generateChunk(cx, cz);
      for (const o of c.colliders) if (o.bench) benches.push({ c, o });
    }
    expect(benches.length).toBeGreaterThan(5);
    expect(benches.some(({ o }) => o.br![1] - o.br![0] === 4)).toBe(true);
    for (const { c, o } of benches) {
      const [a, b] = o.br!;
      expect(b - a).toBeLessThanOrEqual(4); // zwei Beine, Sitz, Lehne (die Straßenbahn-Schneise kann Teile entfernen)
      expect(b - a).toBeGreaterThan(0);
      expect(b).toBeLessThanOrEqual(c.props.length);
      expect(Math.hypot(c.props[a].x - o.x, c.props[a].z - o.z)).toBeLessThan(1);
      expect((c.seats ?? []).some((s) => Math.hypot(s.x - o.x, s.z - o.z) < 1.1)).toBe(true);
    }
  });

  it('smashProps schleudert die Bank weg: Hitbox und Sitzplätze verschwinden, nur einmal', () => {
    const world = new ChunkManager(new THREE.Scene(), 1);
    world.update(55, 55, 9);
    const o = world.collidersNear(55, 55, 300).find((q) => q.bench)!;
    expect(o).toBeDefined();
    const seatsNear = () => world.seatNear(o.x, o.z, 1.1, new Set());
    expect(seatsNear()).not.toBeNull();
    const out = world.smashProps(o.x, o.z, 0.05, 0);
    expect(out.length).toBe(1);
    expect(o.r).toBeLessThan(0);
    expect(seatsNear()).toBeNull();
    expect(world.smashProps(o.x, o.z, 0.05, 0)).toHaveLength(0);
  });
});
