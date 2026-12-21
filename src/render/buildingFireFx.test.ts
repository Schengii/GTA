import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BuildingFireFx, CHAR_TIME, FIRE_SLOTS, FLAMES_PER_SITE, PUFFS_PER_SITE, Scorch, charAt, firePlan } from './buildingFireFx';

const box = { x: 20, z: -10, w: 12, d: 8, h: 15 };

describe('firePlan', () => {
  it('setzt Wandflammen an die Fassade in Fensterhöhe und Dachflammen aufs Dach, Rauch über das Dach', () => {
    const p = firePlan(box, 0.25, 7);
    expect(p.flames.length).toBe(FLAMES_PER_SITE);
    expect(p.puffs.length).toBe(PUFFS_PER_SITE);
    for (const f of p.flames) {
      expect(f.y).toBeGreaterThan(0);
      expect(f.y).toBeLessThanOrEqual(0.25 + box.h);
      expect(f.at).toBeGreaterThanOrEqual(0); expect(f.at).toBeLessThanOrEqual(1);
      const inside = Math.abs(f.x - box.x) < box.w / 2 - 0.1 && Math.abs(f.z - box.z) < box.d / 2 - 0.1;
      if (f.y < 0.25 + box.h - 0.3) expect(inside).toBe(false); // Wandflamme sitzt außen an der Wand
      expect(Math.abs(f.x - box.x)).toBeLessThanOrEqual(box.w / 2 + 0.25);
      expect(Math.abs(f.z - box.z)).toBeLessThanOrEqual(box.d / 2 + 0.25);
    }
    for (const q of p.puffs) expect(q.y).toBeGreaterThan(box.h);
    expect(new Set(p.flames.map((f) => Math.round(f.y))).size).toBeGreaterThan(3); // mehrere Stockwerke
  });
  it('ist deterministisch und hängt vom Startwert ab', () => {
    expect(firePlan(box, 0, 3)).toEqual(firePlan(box, 0, 3));
    expect(firePlan(box, 0, 3).flames[0]).not.toEqual(firePlan(box, 0, 4).flames[0]);
  });
  it('niedrige Häuser haben nur ein Geschoss Wandflammen', () => {
    const low = firePlan({ ...box, h: 3.5 }, 0, 1);
    expect(low.flames.filter((f) => f.y < 3.3 - 0.3 + 0.01 && f.y > 0.8).length).toBeGreaterThan(0);
  });
});

describe('Rußgrad', () => {
  it('wächst mit der Brandzeit bis 1', () => {
    expect(charAt(0)).toBe(0);
    expect(charAt(CHAR_TIME / 2)).toBeCloseTo(0.5);
    expect(charAt(CHAR_TIME * 5)).toBe(1);
  });
  it('Rußhülle wird nur dichter und liegt um das Haus', () => {
    const scene = new THREE.Scene(), s = new Scorch(scene, box, 0.25);
    expect(scene.children).toContain(s.mesh);
    expect(s.mesh.scale.x).toBeGreaterThan(box.w); expect(s.mesh.scale.y).toBeGreaterThan(box.h);
    s.char = 0.6; s.char = 0.3;
    expect(s.char).toBe(0.6);
    s.dispose();
    expect(scene.children).not.toContain(s.mesh);
  });
});

describe('BuildingFireFx', () => {
  it('vergibt höchstens drei Plätze, Flammen erlöschen nacheinander, Platz wird wieder frei', () => {
    const scene = new THREE.Scene(), fx = new BuildingFireFx(scene), plan = firePlan(box, 0, 1);
    const slots = Array.from({ length: FIRE_SLOTS }, () => fx.allocate(plan));
    expect(slots).toEqual([0, 1, 2]);
    expect(fx.allocate(plan)).toBeNull();
    const fInt = (fx as unknown as { fInt: { array: Float32Array } }).fInt.array;
    const lit = (slot: number) => Array.from(fInt.slice(slot * FLAMES_PER_SITE, (slot + 1) * FLAMES_PER_SITE)).filter((v) => v > 0.01).length;
    expect(lit(0)).toBe(FLAMES_PER_SITE);
    fx.setIntensity(0, 0.5, 0.5);
    const half = lit(0);
    expect(half).toBeGreaterThan(0); expect(half).toBeLessThan(FLAMES_PER_SITE);
    fx.setIntensity(0, 0, 0);
    expect(lit(0)).toBe(0);
    expect(lit(1)).toBe(FLAMES_PER_SITE); // andere Plätze unberührt
    fx.release(1);
    expect(lit(1)).toBe(0);
    expect(fx.allocate(plan)).toBe(1);
    fx.dispose();
    expect(scene.children.length).toBe(0);
  });
});
