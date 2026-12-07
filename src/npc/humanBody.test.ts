import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyGeometryFor, buildBodyGeometry, type BodyLook, type TopStyle } from './humanBody';

const looks: BodyLook[] = [];
for (const hairStyle of [0, 1, 2, 3] as const) for (const shortSleeves of [false, true]) for (const shorts of [false, true]) for (const top of [0, 1, 3, 6] as TopStyle[]) {
  looks.push({ shirt: 0x3355aa + top, pants: 0x222244, skin: 0xc68642, hair: 0x5a3a1a, shoes: 0x101010, accent: 0xf2f2f2 - top, hairStyle, shortSleeves, shorts, top, legs: top % 2 ? 1 : 0 });
}

describe('bodyGeometryFor (Vorlage je Form)', () => {
  it('liefert dieselben Punkte, Knochen und Muster wie der direkte Aufbau', () => {
    for (const l of looks) {
      const a = buildBodyGeometry(l), b = bodyGeometryFor(l);
      for (const name of ['position', 'normal', 'skinIndex', 'skinWeight', 'aHead', 'aCloth']) {
        const x = (a.getAttribute(name) as THREE.BufferAttribute).array, y = (b.getAttribute(name) as THREE.BufferAttribute).array;
        expect(y.length, name).toBe(x.length);
        for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 1e-6) throw new Error(`${name}[${i}] ${x[i]} != ${y[i]} (${JSON.stringify(l)})`);
      }
      const ca = (a.getAttribute('color') as THREE.BufferAttribute).array, cb = (b.getAttribute('color') as THREE.BufferAttribute).array;
      let worst = 0;
      for (let i = 0; i < ca.length; i++) worst = Math.max(worst, Math.abs(ca[i] - cb[i]));
      expect(worst).toBeLessThan(0.01); // nur die 8-Bit-Rundung in dark() fehlt
      expect(b.getAttribute('aRole')).toBeUndefined();
    }
  });

  it('gibt jeder Figur eigene Puffer', () => {
    const l = looks[3];
    const a = bodyGeometryFor(l), b = bodyGeometryFor({ ...l, shirt: 0xff0000 });
    expect(a.getAttribute('color').array).not.toBe(b.getAttribute('color').array);
    expect(a.getAttribute('position').array).not.toBe(b.getAttribute('position').array);
  });
});
