import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { DebrisField, DEBRIS_LIFE, PIECES_PER_PROP } from './debris';

describe('Trümmer', () => {
  it('fliegen weg von der Stoßquelle, landen auf dem Boden und verschwinden', () => {
    const scene = new THREE.Scene();
    const d = new DebrisField(scene);
    d.burst(10, 0, 0.8, 0xc22a1f, 0, 0, 12, 0.3, () => 0.5);
    expect(d.pieces.length).toBe(PIECES_PER_PROP);
    for (let i = 0; i < 10; i++) d.update(0.05);
    expect(d.pieces.every((p) => p.mesh.position.x > 10)).toBe(true); // weg vom Auto bei x = 0
    for (let i = 0; i < 30; i++) d.update(0.05);
    expect(d.pieces.every((p) => p.mesh.position.y >= 0.3)).toBe(true);
    for (let i = 0; i < DEBRIS_LIFE / 0.05; i++) d.update(0.05);
    expect(d.pieces.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});
