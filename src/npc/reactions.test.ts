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
    // Zwei Passanten bleiben in Sichtweite und gefasst (sonst hängt das Ergebnis davon ab, wohin der Zufall sie laufen lässt)
    const near = peds.peds.filter((p) => p !== victim).slice(0, 2);
    for (let t = 0; t < 25; t += 0.1) {
      for (const p of near) if (!p.help && p.state === 'walk') { p.panic = 0; if (Math.hypot(p.x - victim.x, p.z - victim.z) > 12) { p.x = victim.x + 4; p.z = victim.z; } }
      peds.update(0.1, 55, 55, []);
    }
    expect(victim.called).toBe(true);
    expect(calls.length).toBe(1);
    expect(victim.aided).toBe(true);
  });

  it('Überfallener hebt die Hände, bleibt stehen und flieht erst danach', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, 55, 55, []);
    const p = peds.peds.find((q) => q.state === 'walk' && !q.angry)!;
    expect(peds.rob(p)).toBe(true);
    const x0 = p.x, z0 = p.z;
    for (let t = 0; t < 1.0; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeLessThan(0.3); // steht
    expect(p.freezeT).toBeGreaterThan(0);
    for (let t = 0; t < 3; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(p.freezeT).toBeUndefined();
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeGreaterThan(2); // läuft weg
  });
});
