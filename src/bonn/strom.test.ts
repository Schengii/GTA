import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { carModel } from '../vehicles/carData';
import { Freileitungen, MASTFORM, aufhaengung, geraete, seile } from './strom';
import { LEITUNGEN, MASTEN } from './stromNetz';

describe('Freileitungen', () => {
  it('hat für jede Bauart beide Modelle', () => { for (const f of MASTFORM) for (const n of ['', '-fern']) expect(carModel(f.name + n), f.name + n).toBeTruthy(); expect(carModel('Strom-Umspanner')).toBeTruthy(); expect(carModel('Strom-Stuetzer')).toBeTruthy(); });
  it('verbindet nur nahe Masten und dreht die Ausleger quer zur Leitung', () => {
    for (const l of LEITUNGEN) for (let i = 1; i < l.length; i++) {
      const [, ax, az, , , ar] = MASTEN[l[i - 1]], [, bx, bz] = MASTEN[l[i]], d = Math.hypot(bx - ax, bz - az); expect(d).toBeLessThan(900);
      expect(Math.cos(Math.atan2(bx - ax, bz - az) - ar)).toBeGreaterThan(0.6);
    }
  });
  it('hängt Seile über dem Boden auf', () => {
    for (let i = 0; i < MASTEN.length; i++) for (const p of aufhaengung(i)) expect(p[1] - MASTEN[i][3]).toBeGreaterThan(11);
    const s = seile(); expect(s.length % 6).toBe(0); expect(s.every(Number.isFinite)).toBe(true); expect(s.length / 6).toBeLessThan(20000);
  });
  it('zeigt nah den Gittermast, fern die einfache Fassung, nie beide', () => {
    const f = new Freileitungen(new THREE.Group()), [, x, z] = MASTEN[LEITUNGEN[0][5]], l = f.update(x + 10, z), hier = l.filter((s) => Math.hypot(s.x - x, s.z - z) < 1);
    expect(hier).toHaveLength(1); expect(hier[0].model.endsWith('-fern')).toBe(false); expect(l.some((s) => s.model.endsWith('-fern'))).toBe(true); expect(geraete().length).toBeGreaterThan(50);
  });
});
