import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyGeometryFor, buildBodyGeometry, type BodyLook, type TopStyle } from './humanBody';

const looks: BodyLook[] = [];
for (const hairStyle of [0, 1, 2, 3] as const) for (const shortSleeves of [false, true]) for (const shorts of [false, true]) for (const top of [0, 1, 3, 6] as TopStyle[]) {
  looks.push({ shirt: 0x3355aa + top, pants: 0x222244, skin: 0xc68642, hair: 0x5a3a1a, shoes: 0x101010, accent: 0xf2f2f2 - top, hairStyle, shortSleeves, shorts, top, legs: top % 2 ? 1 : 0 });
}

for (const hairStyle of [4, 5, 6, 7, 8, 9, 10, 11] as const) {
  const k = hairStyle;
  looks.push({ shirt: 0x3355aa, pants: 0x222244, skin: 0xc68642, hair: 0x5a3a1a, shoes: 0x101010, accent: 0xf2f2f2, hairStyle, shortSleeves: false, shorts: k % 2 === 0, top: k % 2 ? 7 : 4, legs: k % 2 ? 1 : 2,
    female: k % 2 === 0, girth: k / 6 - 1, old: k > 8, beard: k % 2 === 1, glasses: k % 3 === 0, bag: (k % 4) as 0 | 1 | 2 | 3, bagColor: 0x8a2f2a, seed: k / 12 });
}
// Zubehör: jede Art auf Hemd, Jacke und Shirt
for (const [k, top] of ([2, 3, 0] as TopStyle[]).entries()) for (const neck of [1, 2, 3] as const) {
  looks.push({ ...looks[0], top, shortSleeves: k !== 1, extras: { shades: neck === 1, ears: neck === 3 ? 2 : 1, neck, watch: true, color: 0x7a1f24 }, glasses: neck === 2, seed: neck / 4 });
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
      expect(b.index!.array).toEqual(new Uint16Array(a.index!.array));
      const ca = (a.getAttribute('color') as THREE.BufferAttribute).array, cb = (b.getAttribute('color') as THREE.BufferAttribute).array;
      let worst = 0;
      for (let i = 0; i < ca.length; i++) worst = Math.max(worst, Math.abs(ca[i] - cb[i]));
      expect(worst).toBeLessThan(0.01); // nur die 8-Bit-Rundung in dark() fehlt
      expect(b.getAttribute('aRole')).toBeUndefined();
    }
  });

  it('Knochengewichte ergeben überall 1, keine Punkte sind ungültig, nah und fern gleich hoch', () => {
    for (const l of looks) {
      const top = [false, true].map((far) => {
        const g = bodyGeometryFor(l, far), w = g.getAttribute('skinWeight'), p = g.getAttribute('position');
        let max = 0;
        for (let i = 0; i < w.count; i++) {
          if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 1e-5 || w.getX(i) < -1e-6 || w.getY(i) < -1e-6 || w.getZ(i) < -1e-6) throw new Error(`Gewicht ${i} (${JSON.stringify(l)})`);
          if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) throw new Error(`Punkt ${i}`);
          max = Math.max(max, p.getY(i));
        }
        return max;
      });
      expect(Math.abs(top[0] - top[1])).toBeLessThan(l.extras?.ears === 1 ? 0.05 : 0.03); // Kopfhörer gibt es nur nah
    }
  });

  it('die Schulter schließt an den Rumpf an, die Statur ändert Breite und Bauch', () => {
    const base: BodyLook = { ...looks[0], hairStyle: 0, shortSleeves: false, shorts: false };
    const width = (l: BodyLook, y0: number, y1: number) => { const p = bodyGeometryFor(l).getAttribute('position'); let x = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) > y0 && p.getY(i) < y1) x = Math.max(x, Math.abs(p.getX(i))); return x; };
    const belly = (l: BodyLook) => { const p = bodyGeometryFor(l).getAttribute('position'); let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - 1.03) < 0.01) z = Math.max(z, p.getZ(i)); return z; };
    expect(width(base, 1.28, 1.4)).toBeLessThan(0.27); // vorher 0,29: Arme hingen neben dem Rumpf
    expect(width({ ...base, female: true }, 1.28, 1.4)).toBeLessThan(width(base, 1.28, 1.4) - 0.01);
    expect(belly({ ...base, girth: 1 })).toBeGreaterThan(belly(base) + 0.03);
  });

  it('gibt jeder Figur eigene Puffer', () => {
    const l = looks[3];
    const a = bodyGeometryFor(l), b = bodyGeometryFor({ ...l, shirt: 0xff0000 });
    expect(a.getAttribute('color').array).not.toBe(b.getAttribute('color').array);
    expect(a.getAttribute('position').array).not.toBe(b.getAttribute('position').array);
  });
});
