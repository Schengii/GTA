import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PedestrianManager } from './pedestrians';

describe('Reaktionen auf Gefahr', () => {
  it('Passanten fliehen von einer Gefahr', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 6);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, 55, 55, []);
    const p = peds.peds.find((q) => q.state === 'walk')!;
    const hx = p.x + 6, hz = p.z;
    const before = Math.hypot(p.x - hx, p.z - hz);
    peds.alarm(hx, hz, 40, 8);
    expect(p.panic).toBeGreaterThanOrEqual(8);
    for (let t = 0; t < 5; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(Math.hypot(p.x - hx, p.z - hz)).toBeGreaterThan(before + 3);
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
