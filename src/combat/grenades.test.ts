import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BLAST_CORE, BLAST_RADIUS, Grenades, blastDamage } from './grenades';

const noWall = () => null;
const flat = () => 0;

describe('blastDamage', () => {
  it('Vollschaden im Kern, linear fallend, null am Rand', () => {
    expect(blastDamage(100, 0)).toBe(100);
    expect(blastDamage(100, BLAST_CORE)).toBe(100);
    expect(blastDamage(100, (BLAST_CORE + BLAST_RADIUS) / 2)).toBeCloseTo(50);
    expect(blastDamage(100, BLAST_RADIUS)).toBe(0);
    expect(blastDamage(100, 50)).toBe(0);
  });
});

describe('Grenades', () => {
  it('fliegt im Bogen, prallt am Boden ab und explodiert nach dem Zünder genau einmal', () => {
    const g = new Grenades(new THREE.Scene());
    g.throw(0, 1.4, 0, 1, 0, 12, 2);
    const blasts: number[][] = [];
    let maxY = 0, bounced = false, prevVy = 0;
    for (let i = 0; i < 160; i++) {
      g.update(0.02, flat, noWall, (x, y, z) => blasts.push([x, y, z]));
      const a = g.active[0];
      if (a) { maxY = Math.max(maxY, a.y); if (prevVy < 0 && a.vy > 0) bounced = true; prevVy = a.vy; }
    }
    expect(blasts).toHaveLength(1);
    expect(maxY).toBeGreaterThan(2); // Bogen nach oben
    expect(bounced).toBe(true);
    expect(blasts[0][0]).toBeGreaterThan(5); // ist ein Stück gerollt
    expect(blasts[0][1]).toBeLessThan(0.3); // liegt am Boden
    expect(g.active).toHaveLength(0);
  });

  it('prallt an einer Wand ab und fliegt nicht hindurch', () => {
    const g = new Grenades(new THREE.Scene());
    // Wand bei x = 3
    const wall = (ox: number, _oy: number, _oz: number, dx: number, _dy: number, _dz: number, len: number) => {
      if (dx <= 0) return null;
      const t = (3 - ox) / dx;
      return t >= 0 && t <= len ? t : null;
    };
    g.throw(0, 1.4, 0, 1, 0, 20, 1.5);
    let maxX = 0;
    for (let i = 0; i < 100; i++) {
      g.update(0.02, flat, wall, () => {});
      for (const a of g.active) maxX = Math.max(maxX, a.x);
    }
    expect(maxX).toBeLessThanOrEqual(3.01);
  });

  it('clear entfernt alle Granaten aus der Szene', () => {
    const scene = new THREE.Scene();
    const g = new Grenades(scene);
    g.throw(0, 1, 0, 1, 0); g.throw(0, 1, 0, 0, 1);
    expect(scene.children).toHaveLength(2);
    g.clear();
    expect(scene.children).toHaveLength(0);
  });
});
