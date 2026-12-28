import { describe, expect, it } from 'vitest';
import daten from './garagen.json';
import { type Anlage, bodenIn, ebene, eingang, plane, stossAn, strahlAn, welt } from './garagenplan';

const plaene = (daten.hallen as Anlage[]).map(plane), name = (p: Anlage) => `${Math.round(p.x)},${Math.round(p.z)}`;

describe('Bonn: befahrbare Parkhäuser und Tiefgaragen', () => {
  it('durch jedes Tor kommt ein Wagen ohne Stufe und ohne anzustoßen in die Halle', () => {
    expect(plaene.length).toBeGreaterThan(20);
    for (const p of plaene) {
      let y = p.y; for (let w = 0; w <= p.w0 + 3; w += 0.25) {
        const f = bodenIn(p, 0, w, y); expect(f, `${name(p)} w ${w}`).not.toBeNull(); expect(Math.abs(f! - y), `${name(p)} Stufe bei ${w}`).toBeLessThan(0.3); y = f!;
        if (p.tor !== 'breit') { const [x, z] = welt(p, 0, w); expect(stossAn(p, x, z, 1, y) ?? null, `${name(p)} stößt bei ${w} an`).toBeNull(); }
      }
      expect(y, name(p)).toBeCloseTo(ebene(p, eingang(p)), 1);
    }
  });
  it('Rampen verbinden die Ebenen ohne Sprung, und die Decke darüber ist hoch genug', () => {
    const mit = plaene.filter((p) => p.rampe); expect(mit.length).toBeGreaterThan(8);
    for (const p of mit) for (let k = 0; k < p.n - 1; k++) {
      const r = p.rampe!, L = Math.sign(r.bis - r.von), m = r.achse === 'u' ? (r.w0 + r.w1) / 2 : (r.u0 + r.u1) / 2; let y = ebene(p, k);
      for (let s = -2; s <= Math.abs(r.bis - r.von) + 2; s += 0.25) { const v = r.von + s * L, [u, w] = r.achse === 'u' ? [v, m] : [m, v], f = bodenIn(p, u, w, y); expect(f, `${name(p)} Rampe ${s}`).not.toBeNull(); expect(Math.abs(f! - y), `${name(p)} Rampe ${s}`).toBeLessThan(0.3); y = f!; const [x, z] = welt(p, u, w); expect(stossAn(p, x, z, 1, y) ?? null, `${name(p)} Rampe ${s} versperrt`).toBeNull(); }
      expect(y, name(p)).toBeCloseTo(ebene(p, k + 1), 1);
    }
  });
  it('Stellplätze liegen in der Halle, und keine Stütze steht in Fahrgasse oder Parklücke', () => {
    for (const p of plaene) {
      expect(p.plaetze.length, name(p)).toBeGreaterThan(1);
      for (const q of p.plaetze) { expect(q.u > p.u0 && q.u < p.u1 && q.w > p.w0 && q.w < p.w1, name(p)).toBe(true); const [x, z] = welt(p, q.u, q.w); expect(stossAn(p, x, z, 0.9, ebene(p, q.k)) ?? null, `${name(p)} Platz ${q.k}/${q.nr}`).toBeNull(); }
      for (const [a, b, c, d] of p.gassen) for (const s of p.stuetzen) { const l = Math.hypot(c - a, d - b) || 1, u = (s.u0 + s.u1) / 2 - a, w = (s.w0 + s.w1) / 2 - b, rand = Math.min(0.5, 1.5 / l), t = Math.max(rand, Math.min(1 - rand, (u * (c - a) + w * (d - b)) / (l * l))); /* Querwege beginnen an der Stützenreihe */ expect(Math.hypot(u - (c - a) * t, w - (d - b) * t), `${name(p)} Stütze in der Gasse`).toBeGreaterThan(1.5); }
    }
  });
  it('Kamera- und Schusslinien enden an Wand oder Decke der Halle', () => {
    for (const p of plaene) { const [a, b, c, d] = p.gassen[0], [x, z] = welt(p, (a + c) / 2, (b + d) / 2), y = ebene(p, eingang(p)) + 1.4; const t = strahlAn(p, { ox: x, oy: y, oz: z, dx: 0, dy: 1, dz: 0 }, 50); expect(t, name(p)).not.toBeNull(); expect(t!, name(p)).toBeLessThan(p.h + 0.4); }
  });
});
