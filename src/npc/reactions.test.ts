import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { seedRandom } from '../testUtil';
import * as THREE from 'three';
import { PedestrianManager } from './pedestrians';

describe('Reaktionen auf Gefahr', () => {
  let restore = () => {};
  beforeEach(() => { restore = seedRandom(1); }); // fester Zufall: kein zufälliges Rot im Gesamtlauf
  afterEach(() => restore());
  it('Passanten fliehen von einer Gefahr', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, 55, 55, []);
    const walkers = peds.peds.filter((q) => q.state === 'walk');
    const hx = walkers[0].x + 6, hz = walkers[0].z;
    const before = walkers.map((p) => Math.hypot(p.x - hx, p.z - hz));
    peds.alarm(hx, hz, 400, 8);
    for (const p of walkers) expect(p.panic).toBeGreaterThanOrEqual(8);
    for (let t = 0; t < 5; t += 0.1) peds.update(0.1, 55, 55, []);
    const fled = walkers.filter((p, i) => peds.peds.includes(p) && Math.hypot(p.x - hx, p.z - hz) > before[i] + 2).length;
    expect(fled).toBeGreaterThanOrEqual(Math.ceil(walkers.length / 2)); // die meisten laufen weg (einzelne stehen an Sackgassen)
  });

  it('Passanten bemerken ein Opfer: einer ruft die Polizei, einer hilft', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, 55, 55, []);
    const victim = peds.peds[0];
    const calls: number[] = [];
    peds.onWitness.push(() => calls.push(1));
    const other = peds.peds[1];
    victim.x = other.x + 4; victim.z = other.z; // Opfer liegt neben den anderen Passanten
    peds.damage(victim, 31, 1, 0, { anger: 0 }); // schwer verletzt, liegt
    for (let t = 0; t < 25; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(victim.called).toBe(true);
    expect(calls.length).toBe(1);
    expect(victim.aided).toBe(true);
  });
});
