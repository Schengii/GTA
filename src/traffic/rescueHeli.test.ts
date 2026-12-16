import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RescueHeli, type HeliPhase } from './rescueHeli';

describe('Rettungshubschrauber', () => {
  it('holt den Patienten, liefert ihn auf dem Dach des Krankenhauses ab und fliegt dann weg', () => {
    const pad = { x: -152, z: -73, y: 22.5 };
    const h = new RescueHeli(new THREE.Scene(), { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, pad);
    const seen: HeliPhase[] = []; let onPad = 0, minPadDist = Infinity;
    for (let i = 0; i < 20000 && !h.done; i++) {
      h.update(0.05, true);
      if (seen[seen.length - 1] !== h.phase) seen.push(h.phase);
      if (h.phase === 'unload') { onPad++; minPadDist = Math.min(minPadDist, Math.hypot(h.x - pad.x, h.z - pad.z)); expect(h.y).toBeCloseTo(pad.y, 1); }
      expect(Number.isFinite(h.x + h.y + h.z)).toBe(true);
    }
    expect(h.done).toBe(true);
    expect(seen).toEqual(expect.arrayContaining(['land', 'load', 'lift', 'away', 'hover', 'pad', 'unload', 'rise', 'leave', 'done']));
    expect(onPad * 0.05).toBeGreaterThan(8); // gut 9 s Übergabe
    expect(minPadDist).toBeLessThan(1);
  });
  it('rollt auf dem Dach eine Trage mit zwei Sanitätern aus dem Heck und räumt sie danach ab', () => {
    const pad = { x: -152, z: -73, y: 22.5 };
    const scene = new THREE.Scene();
    const h = new RescueHeli(scene, { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, pad);
    let n0 = 0, nUnload = 0, nAfter = 0, moved = 0;
    for (let i = 0; i < 20000 && !h.done; i++) {
      if (h.phase === 'hover') n0 = scene.children.length;
      h.update(0.05, true);
      if (h.phase === 'unload') { nUnload = scene.children.length; moved = 1; }
      if (h.phase === 'rise') nAfter = scene.children.length;
    }
    expect(nUnload - n0).toBe(3); // Trage + zwei Sanitäter
    expect(nAfter).toBe(n0);
    expect(moved).toBe(1);
  });
  it('ohne Krankenhaus fliegt er nach dem Abheben einfach weg', () => {
    const h = new RescueHeli(new THREE.Scene(), { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, null);
    for (let i = 0; i < 20000 && !h.done; i++) h.update(0.05, true);
    expect(h.done).toBe(true);
  });
});
