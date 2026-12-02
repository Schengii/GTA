import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bullets } from './bullets';
import { rayAabb } from './hitbox';

/** Eine Wand bei z = 10 (Quader 2 m dick, breit und hoch). */
const wall = (_b: unknown, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) => {
  const t = rayAabb({ ox, oy, oz, dx, dy, dz }, -50, 0, 10, 50, 10, 12, len);
  return t === null ? null : { t };
};

describe('Bullets', () => {
  it('fliegt mit endlicher Geschwindigkeit und trifft die Wand an der richtigen Stelle', () => {
    const scene = new THREE.Scene();
    const bl = new Bullets(scene);
    bl.fire(0, 1, 0, 0, 0, 1, 50, 25, 'player');
    const hits: number[][] = [];
    for (let i = 0; i < 20 && bl.count; i++) bl.update(0.05, wall, (_b, _h, x, y, z) => hits.push([x, y, z]));
    expect(hits).toHaveLength(1);
    expect(hits[0][2]).toBeCloseTo(10, 5);
    expect(bl.count).toBe(0);
  });

  it('fliegt auch bei großem Zeitschritt nicht durch die Wand (Strecke wird geprüft)', () => {
    const scene = new THREE.Scene();
    const bl = new Bullets(scene);
    bl.fire(0, 1, 0, 0, 0, 1, 200, 25, 'enemy');
    const hits: number[] = [];
    bl.update(0.5, wall, (_b, _h, _x, _y, z) => hits.push(z)); // 100 m in einem Schritt
    expect(hits).toEqual([expect.closeTo(10, 5)]);
  });

  it('verschwindet nach Ablauf der Lebensdauer ohne Treffer und gibt Meshes wieder frei', () => {
    const scene = new THREE.Scene();
    const bl = new Bullets(scene);
    const never = () => null;
    bl.fire(0, 1, 0, 1, 0, 0, 40, 10, 'player', 0.3);
    for (let i = 0; i < 10; i++) bl.update(0.05, never, () => {});
    expect(bl.count).toBe(0);
    bl.fire(0, 1, 0, 1, 0, 0, 40, 10, 'player');
    expect(scene.children.length).toBe(1); // Mesh wiederverwendet
  });

  it('ersetzt bei Überfüllung das älteste Geschoss', () => {
    const bl = new Bullets(new THREE.Scene(), 3);
    for (let i = 0; i < 5; i++) bl.fire(i, 1, 0, 0, 0, 1, 10, 1, 'player');
    expect(bl.count).toBe(3);
    expect(bl.active[0].x).toBe(2);
  });
});
