import { describe, expect, it } from 'vitest';
// @ts-expect-error Bauskript ohne Typen
import { verflechter } from '../../scripts/bonn/verflechtung.mjs';

type P = [number, number]; type Linie = { kind: number; a: number; b: number; p: P[] };
const weg = (id: number, highway: string, p: P[], w: number, t = {}) => ({ id, t: { highway, lanes: '2', ...t }, p, w });
const laenge = (l: Linie[]) => l.reduce((s, m) => s + m.p.slice(1).reduce((q, [x, z], i) => q + Math.hypot(x - m.p[i][0], z - m.p[i][1]), 0), 0);
const rand = (p: P[]): Linie => ({ kind: 1, a: 15, b: 0, p });

describe('Fahrbahnlinien an Ausfahrten', () => {
  const bahn = weg(1, 'motorway', [[0, 0], [300, 0]], 10.3), ast = weg(2, 'motorway_link', [[50, 0], [70, 4.5], [150, 5], [300, 60]], 8);
  it('die Ausfahrt verliert ihre Linien auf der Autobahn', () => {
    const l = verflechter([bahn, ast])(ast, [rand([[50, 0], [70, 1], [150, 1.5], [300, 56.5]])]);
    expect(l.length).toBeGreaterThan(0); expect(Math.min(...l.flatMap((m: Linie) => m.p.map((q) => q[1])))).toBeGreaterThan(5);
  });
  it('die Randlinie der Autobahn wird daneben zum unterbrochenen Strich', () => {
    const l: Linie[] = verflechter([bahn, ast])(bahn, [rand([[0, 4.55], [300, 4.55]])]), strich = l.filter((m) => m.b);
    expect(strich.length).toBeGreaterThan(0); expect(strich.every((m) => m.a === 30)).toBe(true); expect(laenge(l)).toBeCloseTo(300, 0);
  });
  it('eine querende Straße und eine andere Ebene ändern nichts', () => {
    const quer = weg(3, 'trunk', [[150, -100], [150, 100]], 9), drueber = weg(4, 'motorway_link', [[0, 3], [300, 3]], 8, { layer: '1' }), l = [rand([[0, 4.55], [300, 4.55]])];
    expect(verflechter([bahn, quer, drueber])(bahn, l)).toEqual(l);
  });
});
