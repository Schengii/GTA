import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { JAHRESZEITEN, NADEL_AB, SOMMER } from './jahreszeit';
import { treeLook } from './treeLook';
import { DEFAULT_SETTINGS } from '../ui/settings';

describe('Jahreszeit', () => {
  it('ist ohne Zutun Sommer', () => { expect(DEFAULT_SETTINGS.season).toBe(SOMMER); expect(JAHRESZEITEN).toHaveLength(4); });
  it('trennt Laub und Nadeln an der Grundfarbe', () => {
    const nadel = new THREE.Color(0x46693f), laub = new THREE.Color(0x628d42);
    for (let i = 0; i < 4000; i++) for (const gross of [1, 2]) for (const kind of [0, 1] as const) {
      const look = treeLook(kind, i / 4000, true, false, gross), von = kind === 0 ? nadel : laub;
      const g = von.g * look.crown[1], b = von.b * look.crown[2];
      if (look.species === 'kirsche') expect(b).toBeGreaterThan(g);
      else if (kind === 0) { expect(b / g).toBeGreaterThan(NADEL_AB); expect(b).toBeLessThan(g); } else expect(b / g).toBeLessThan(NADEL_AB);
    }
  });
});
