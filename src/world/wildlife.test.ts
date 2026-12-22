import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Wildlife, animalFor } from './wildlife';

/** Fester Zufallsstrom: der Test hing sonst vom Zufall ab (Spawn kann in 40 s ausbleiben). */
beforeEach(() => { let s = 777; vi.spyOn(Math, 'random').mockImplementation(() => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }); });
afterEach(() => { vi.restoreAllMocks(); });

describe('Wildlife', () => {
  it('Tierarten passen zum Gebiet', () => {
    expect(animalFor(2400, 2400, 0)).toBe('coyote'); // Wüste (Osten)
  });
  it('erscheint nur in der Wildnis und flieht vor dem Spieler', () => {
    const w = new Wildlife(new THREE.Scene(), 5);
    for (let i = 0; i < 30; i++) w.update(0.5, 0, 0, []);
    expect(w.count).toBe(0);
    for (let i = 0; i < 80; i++) w.update(0.5, 2400, 2400, []);
    expect(w.count).toBeGreaterThan(0);
    const a = w.list.find((x) => x.kind !== 'gull');
    expect(a).toBeDefined(); if (!a) return;
    const x0 = a.x, threat = { x: a.x - 4, z: a.z, speed: 1 };
    // Nur 0,5 s: später kann das Tier an Wasser oder Stadtrand stoßen, abdrehen und die Flucht neu beginnen
    for (let i = 0; i < 5; i++) w.update(0.1, 2400, 2400, [threat]);
    expect(a.x).toBeGreaterThan(x0 + 3);
    expect(a.fleeT).toBeGreaterThan(0);
  });
});
