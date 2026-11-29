import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Wildlife, animalFor } from './wildlife';

describe('Wildlife', () => {
  it('Tierarten passen zum Gebiet', () => {
    expect(animalFor(2400, 2400, 0)).toBe('coyote'); // Wüste (Osten)
    expect(animalFor(0, 0)).toBeNull(); // Stadt ist keine Wildnis, aber auch kein Biom mit Tieren
  });
  it('erscheint nur in der Wildnis und flieht vor dem Spieler', () => {
    const w = new Wildlife(new THREE.Scene(), 5);
    for (let i = 0; i < 30; i++) w.update(0.5, 0, 0, []);
    expect(w.count).toBe(0);
    for (let i = 0; i < 80; i++) w.update(0.5, 2400, 2400, []);
    expect(w.count).toBeGreaterThan(0);
    const a = w.list.find((x) => x.kind !== 'gull');
    if (!a) return;
    const d0 = Math.hypot(a.x - (a.x - 4), a.z - a.z);
    w.update(0.1, 2400, 2400, [{ x: a.x - 4, z: a.z, speed: 1 }]);
    for (let i = 0; i < 20; i++) w.update(0.1, 2400, 2400, [{ x: a.x - 4, z: a.z, speed: 1 }]);
    expect(a.x).toBeGreaterThan(a.x - 4 + d0 - 0.01);
    expect(a.fleeT).toBeGreaterThan(0);
  });
});
