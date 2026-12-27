import { describe, expect, it } from 'vitest';
// @ts-expect-error Bauskript ohne Typen
import { hausabstand, randspuren } from '../../scripts/bonn/hausabstand.mjs';
// @ts-expect-error Bauskript ohne Typen
import { spurfrei } from '../../scripts/bonn/spurfrei.mjs';

type P = [number, number]; type Weg = { id: number; t: Record<string, string>; p: P[]; w: number };
const strasse = (id: number, p: P[], w = 5.8): Weg => ({ id, t: { highway: 'residential' }, p, w }), haus = (x0: number, z0: number, x1: number, z1: number): P[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Kleinster Abstand der Achse von den Ecken und Kanten der Häuser, alle halbe Meter geprüft. */
const luft = (w: Weg, h: P[][]) => { let d = Infinity; for (let i = 1; i < w.p.length; i++) for (let k = 0; k <= 40; k++) { const x = w.p[i - 1][0] + ((w.p[i][0] - w.p[i - 1][0]) * k) / 40, z = w.p[i - 1][1] + ((w.p[i][1] - w.p[i - 1][1]) * k) / 40; for (const r of h) { const dx = Math.max(r[0][0] - x, 0, x - r[1][0]), dz = Math.max(r[0][1] - z, 0, z - r[2][1]); d = Math.min(d, Math.hypot(dx, dz)); } } return d; };

describe('Straßen neben Hauswänden', () => {
  it('rückt von einer nahen Wand ab, die Enden bleiben liegen', () => {
    const w = strasse(1, [[0, 0], [100, 0]]), h = [haus(45, 1.8, 55, 12)]; hausabstand([w], [w], [], h);
    expect(luft(w, h)).toBeGreaterThan(randspuren(w).rechts + 1.05); expect(w.p[0]).toEqual([0, 0]); expect(w.p.at(-1)).toEqual([100, 0]); expect(w.w).toBe(5.8);
  });
  it('wird zwischen zwei Häusern schmaler', () => {
    const w = strasse(1, [[0, 0], [60, 0]]), h = [haus(20, 2, 40, 9), haus(20, -9, 40, -2)]; hausabstand([w], [w], [], h);
    expect(w.w).toBeLessThan(4.1); expect(randspuren(w).rechts + 0.95).toBeLessThan(luft(w, h) + 0.01);
  });
  it('gemeinsame Punkte wandern mit, Brücken bleiben liegen', () => {
    const a = strasse(1, [[0, 0], [50, 0]]), b = strasse(2, [[50, 0], [100, 0]]), weg: Weg = { id: 3, t: { highway: 'footway' }, p: [[50, 0], [50, -20]], w: 2 }, punkt = { x: 50, z: 0 }, h = [haus(45, 1.8, 55, 12)]; hausabstand([a, b], [a, b, weg], [punkt], h);
    expect(a.p.at(-1)).toEqual(b.p[0]); expect(weg.p[0]).toEqual(b.p[0]); expect([punkt.x, punkt.z]).toEqual(b.p[0]); expect(b.p[0][1]).toBeLessThan(-0.5);
    const c = strasse(4, [[0, 0], [50, 0]]), d = { ...strasse(5, [[50, 0], [100, 0]]), t: { highway: 'residential', bridge: 'yes' } }; hausabstand([c, d], [c, d], [], [haus(40, 1.8, 45, 12)]); expect(c.p.at(-1)).toEqual([50, 0]); expect(d.p).toEqual([[50, 0], [100, 0]]);
  });
});

it('Leitplanken folgen der Kurve und schneiden sie nicht ab', () => {
  const bogen = (r: number): P[] => Array.from({ length: 31 }, (_, i) => [r * Math.sin((i / 30) * 1.2), r * Math.cos((i / 30) * 1.2)]), w = { ...strasse(1, bogen(200), 10), t: { highway: 'secondary' } }, stuecke = spurfrei([w]).linie(bogen(204), 0.4) as P[][];
  expect(stuecke).toHaveLength(1); for (let i = 1; i < stuecke[0].length; i++) { const [a, b] = [stuecke[0][i - 1], stuecke[0][i]]; expect(Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)).toBeGreaterThan(205.2); }
});

it('ein Gartenzaun, der schräg über die Achse läuft, liegt nicht quer auf der Fahrbahn', () => {
  const s = spurfrei([strasse(1, [[0, 0], [100, 0]])]), stuecke = s.linie([[20, -6], [30, -1.2], [36, 1.2], [46, 6]], 0.12) as P[][];
  for (const q of stuecke) for (let i = 1; i < q.length; i++) for (let k = 0; k <= 20; k++) expect(Math.abs(q[i - 1][1] + ((q[i][1] - q[i - 1][1]) * k) / 20)).toBeGreaterThan(2.7);
});
