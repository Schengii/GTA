import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { EjectedDrivers, TOTAL_TIME, THROW_DIST } from './ejected';

describe('Autoklau-Animation', () => {
  it('Fahrer wird zur Fahrertür-Seite geworfen, liegt, steht auf, flieht und verschwindet', () => {
    const scene = new THREE.Scene();
    const d = new EjectedDrivers(scene);
    const e = d.spawn(10, 20, 0, 0, () => 0.5); // Fahrtrichtung +z, Tür links = +x
    expect(scene.children.length).toBe(1);
    for (let i = 0; i < 10; i++) d.update(0.05);
    expect(e.x).toBeGreaterThan(10 + THROW_DIST * 0.8);
    expect(Math.abs(e.z - 20)).toBeLessThan(0.1);
    for (let i = 0; i < 24; i++) d.update(0.05); // liegt
    const lie = e.x;
    expect(e.x).toBeCloseTo(lie);
    for (let i = 0; i < 80; i++) d.update(0.05); // flieht
    expect(Math.hypot(e.x - lie, e.z - 20)).toBeGreaterThan(3);
    for (let i = 0; i < TOTAL_TIME / 0.05; i++) d.update(0.05);
    expect(d.list.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });

  it('clear räumt alle ab', () => {
    const scene = new THREE.Scene();
    const d = new EjectedDrivers(scene);
    d.spawn(0, 0, 0, 1); d.spawn(5, 5, 0, 2);
    d.clear();
    expect(scene.children.length).toBe(0);
  });
});
