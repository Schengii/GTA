import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BeachLife } from './beachLife';
import type { BeachPerson } from './city';

const person = (pose: BeachPerson['pose'], x: number, z: number, team?: string): BeachPerson => ({ pose, x, y: 0, z, ry: 0, skin: 0xe0b48c, cloth: 0x2f80c8, br: [0, 1], team });
const run = (life: BeachLife, list: BeachPerson[], n: number, px = 0, pz = 0) => { for (let i = 0; i < n; i++) life.update(0.05, px, pz, 40, (x, z, r) => list.filter((p) => Math.hypot(p.x - x, p.z - z) < r)); };

describe('Menschen am Strand', () => {
  it('Figuren erscheinen in der Nähe und verschwinden wieder, der Spielzufall bleibt unberührt', () => {
    const scene = new THREE.Scene(), life = new BeachLife(scene), list = [person('lie', 3, 3), person('swim', 8, 0), person('stand', 90, 0)], random = Math.random;
    let calls = 0; Math.random = () => { calls++; return random(); };
    try { run(life, list, 40); } finally { Math.random = random; }
    expect(calls).toBe(0);
    expect(life.count).toBe(2); expect(scene.children.length).toBe(2);
    run(life, list, 40, 500, 0);
    expect(life.count).toBe(0); expect(scene.children.length).toBe(0);
  });

  it('beim Volleyball fliegt der Ball zwischen den Spielern über das Netz', () => {
    const scene = new THREE.Scene(), life = new BeachLife(scene), list = [person('play', -2, -3, 'a'), person('play', 2, 3, 'a'), person('play', -2, 3, 'a')];
    run(life, list, 30);
    const ball = scene.children.find((o) => (o as THREE.Mesh).isMesh)!;
    let top = 0, low = 9;
    for (let i = 0; i < 200; i++) { run(life, list, 1); top = Math.max(top, ball.position.y); low = Math.min(low, ball.position.y); expect(Math.abs(ball.position.x)).toBeLessThan(2.1); }
    expect(top).toBeGreaterThan(3.2); expect(low).toBeGreaterThan(2);
    run(life, [], 10);
    expect(scene.children.length).toBe(0);
  });
});
