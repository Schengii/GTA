import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OP, OP_REACH, overpassAxis, overpassCenter, profileAt } from './overpass';
import { OverpassScene, buildOverpass, deckFrames } from './overpassScene';

describe('Überführung (Bauwerk)', () => {
  const g = buildOverpass().build(), p = g.getAttribute('position'), n = g.getAttribute('normal');
  it('bleibt schlank und ohne ungültige Werte', () => {
    expect(p.count / 3).toBeLessThan(3000);
    for (let i = 0; i < p.count; i++) expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true);
  });
  it('Fahrbahn liegt überall knapp über der befahrbaren Höhe, ohne Stufen', () => {
    for (let z = -OP_REACH + 0.5; z < OP_REACH; z += 0.5) {
      let top = -1;
      for (let i = 0; i < p.count; i += 3) { // Dreieck über dem Punkt (x = 2, z) suchen und Höhe darin bestimmen
        if (n.getY(i) < 0.5) continue;
        const [ax, az, bx, bz, cx, cz] = [p.getX(i), p.getZ(i), p.getX(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getZ(i + 2)];
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(det) < 1e-9) continue;
        const u = ((bz - cz) * (2 - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (2 - cx) + (ax - cx) * (z - cz)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        top = Math.max(top, u * p.getY(i) + v * p.getY(i + 1) + (1 - u - v) * p.getY(i + 2));
      }
      expect(top - profileAt(z), `z=${z}`).toBeGreaterThan(0.03);
      expect(top - profileAt(z), `z=${z}`).toBeLessThan(0.08);
    }
  });
  it('feine Fassung: weniger Kleinteile im Bauwerk, die Ausstattung bleibt in dessen Maßen', () => {
    expect(buildOverpass(true).build().getAttribute('position').count).toBeLessThan(p.count);
    const scene = new THREE.Scene(), o = new OverpassScene(scene);
    let c = { x: 0, z: 0 };
    find: for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) if (overpassAxis(i, j)) { c = overpassCenter(i, j); break find; }
    o.update(c.x, c.z);
    const m = o.group.children.find((q) => q.position.x === c.x && q.position.z === c.z) as THREE.Mesh, trim = m.children[0] as THREE.Mesh, far = m.geometry;
    expect(trim.visible).toBe(true);
    trim.geometry.computeBoundingBox();
    const b = trim.geometry.boundingBox!;
    expect(b.max.x).toBeLessThan(OP.half + 0.1); expect(b.max.z).toBeLessThan(OP_REACH); expect(b.max.y).toBeLessThan(OP.h + 1.2);
    o.update(c.x + 200, c.z);
    expect(trim.visible).toBe(false); expect(m.geometry).not.toBe(far);
  });
  it('Achse enthält die Knicke des Profils', () => {
    expect(deckFrames(-20, 20).map((f) => f.z)).toEqual([-20, -OP.flat, OP.flat, 20]);
  });
});
