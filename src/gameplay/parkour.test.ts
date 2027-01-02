import { describe, expect, it } from 'vitest';
import { rayAabb, type Ray } from '../combat/hitbox';
import { ABSTAND, Deckung, LEHNE, sucheWand, wandBei } from './deckung';
import { HOCH, kletterlage, kletterweg, type Umwelt } from './klettern';

type Kasten = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
const welt = (k: Kasten[], boden = (_x: number, _z: number) => 10): Umwelt => ({
  strahl: (r: Ray, max) => k.reduce<number | null>((b, q) => { const t = rayAabb(r, ...q, b ?? max); return t ?? b; }, null),
  fest: (x, y, z, r) => k.some((q) => x > q[0] - r && x < q[3] + r && y > q[1] - r && y < q[4] + r && z > q[2] - r && z < q[5] + r),
  boden,
});
/** Mauer quer vor der Figur (steht bei z = 0, schaut nach +z); Boden auf 10 m wie in Bonn. */
const mauer = (h: number, dick = 0.3): Kasten => [-4, 10, 0.8, 4, 10 + h, 0.8 + dick];

describe('Klettern', () => {
  it('über Mauern bis 2,3 m, landet dahinter und bleibt nie in der Mauer', () => {
    for (const h of [0.8, 1.2, 1.8, 2.2]) {
      const u = welt([mauer(h)]), w = kletterweg(u, 0, 10, 0, 0, 1)!;
      expect(w.kante).toBeGreaterThan(h - 0.01); expect(w.kante).toBeLessThan(h + 0.15);
      expect(w.nach[2]).toBeGreaterThan(1.1 + 0.4);
      for (let k = 0; k <= 1; k += 0.02) { const q = kletterlage(w, k); expect(u.fest(q.x, q.y + 0.03, q.z, 0) && q.y < 10 + h - 0.02).toBe(false); }
      const e = kletterlage(w, 1); expect(Math.hypot(e.x - w.nach[0], e.z - w.nach[2])).toBeLessThan(1e-6); expect(e.arme).toBe(0);
    }
  });
  it('nicht, wenn zu hoch, zu dick, versperrt, zu tief dahinter oder nichts da', () => {
    expect(kletterweg(welt([]), 0, 10, 0, 0, 1)).toBeNull();
    expect(kletterweg(welt([mauer(HOCH + 0.5)]), 0, 10, 0, 0, 1)).toBeNull();
    expect(kletterweg(welt([[-0.1, 10, 0.8, 0.1, 11.6, 1]]), 0, 10, 0, 0, 1)).toBeNull(); // Pfosten
    expect(kletterweg(welt([mauer(1, 6)]), 0, 10, 0, 0, 1)).toBeNull();
    expect(kletterweg(welt([mauer(1), [-4, 11.5, 0.9, 4, 16, 9]]), 0, 10, 0, 0, 1)).toBeNull();
    expect(kletterweg(welt([mauer(1)], (_x, z) => (z > 1 ? 2 : 10)), 0, 10, 0, 0, 1)).toBeNull();
  });
});

describe('Deckung', () => {
  const lauf = (d: Deckung, u: Umwelt, ix: number, iz: number, ziel: boolean, n: number) => { let q = null as ReturnType<Deckung['update']>; for (let i = 0; i < n; i++) q = d.update(0.05, u, 10, ix, iz, ziel); return q; };
  it('findet die Wand auch seitlich und misst ihre Ausrichtung', () => {
    const u = welt([mauer(3)]);
    expect(sucheWand(u, 0, 10, 0, 1.2)!.nz).toBeCloseTo(-1, 1);
    expect(wandBei(u, 0, 10, 0, 0, 1)).toMatchObject({ tief: false });
    expect(wandBei(welt([mauer(1)]), 0, 10, 0, 0, 1)!.tief).toBe(true);
    expect(sucheWand(u, 0, 10, -5, 0)).toBeNull();
  });
  it('niedrig: geduckt geschützt, beim Zielen steht man auf', () => {
    const u = welt([mauer(1)]), d = new Deckung(); expect(d.rein(u, 0, 10, 0, 0)).toBe(true);
    let q = lauf(d, u, 0, 0, false, 5)!; expect(q.hocke).toBe(1); expect(q.z).toBeCloseTo(0.8 - ABSTAND, 1);
    expect(d.schuetzt(0, -1)).toBe(true); expect(d.schuetzt(0, 1)).toBe(false); // Schuss von hinten trifft
    q = lauf(d, u, 0, 0, true, 20)!; expect(q.hocke).toBe(0); expect(d.schuetzt(0, -1)).toBe(false);
  });
  it('hoch: geht bis zur Ecke, lehnt sich nur dort heraus und kommt zurück', () => {
    const u = welt([mauer(3)]), d = new Deckung(); d.rein(u, 0, 10, 0, 0);
    expect(lauf(d, u, 0, 0, true, 20)!.x).toBeCloseTo(0, 2); expect(d.raus).toBe(0);
    const ecke = lauf(d, u, 1, 0, false, 80)!; expect(d.kante).not.toBe(0); expect(ecke.x).toBeGreaterThan(3.3); expect(ecke.x).toBeLessThan(4.1);
    expect(lauf(d, u, 0, 0, true, 20)!.x).toBeCloseTo(ecke.x + LEHNE, 1);
    expect(lauf(d, u, 0, 0, false, 20)!.x).toBeCloseTo(ecke.x, 1);
  });
  it('endet beim Weglaufen und wenn das Auto wegfährt', () => {
    const u = welt([mauer(1)]), d = new Deckung(); d.rein(u, 0, 10, 0, 0);
    expect(lauf(d, u, 0, -1, false, 6)).toBeNull(); expect(d.an).toBe(false);
    d.rein(u, 0, 10, 0, 0); expect(lauf(d, welt([]), 0, 0, false, 10)).toBeNull();
  });
});
