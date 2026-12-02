import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { DebrisField, DEBRIS_LIFE, PIECES_PER_PROP, TOPPLE_TIME, POLE_LIFE } from './debris';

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

  it('Mast kippt vom Aufprall weg auf den Boden, bleibt liegen und verschwindet', () => {
    const scene = new THREE.Scene();
    const d = new DebrisField(scene);
    d.topple(10, 0, 6, 0x6a7077, 0, 0, 0.3, true); // Aufprall bei x = 0: Mast fällt nach +x
    expect(d.poles.length).toBe(1);
    const top = () => new THREE.Vector3(0, 6, 0).applyMatrix4((d.poles[0].pivot.updateMatrixWorld(true), d.poles[0].pivot.matrixWorld));
    d.update(0.01);
    expect(top().y).toBeGreaterThan(5.9); // steht noch fast senkrecht
    for (let i = 0; i < (TOPPLE_TIME / 0.05) + 2; i++) d.update(0.05);
    const t = top();
    expect(t.x).toBeCloseTo(16, 0); // Spitze liegt 6 m weiter in Fallrichtung
    expect(t.y).toBeLessThan(0.6);
    expect(Math.abs(t.z)).toBeLessThan(0.1);
    for (let i = 0; i < POLE_LIFE / 0.05; i++) d.update(0.05);
    expect(d.poles.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});
