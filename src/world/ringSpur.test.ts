import { describe, expect, it } from 'vitest';
import { GROUND_EAST, GROUND_Y, SPUR_END_X, SPUR_GRADE, SPUR_Z, minRadius, ringSpur, spurDistance } from './ringSpur';
import { RING_STEP, ringLine } from './ringLine';

describe('Abzweig der Ringbahn in den Hauptbahnhof', () => {
  const sp = ringSpur();
  it('Aus- und Einfahrt liegen hinter dem Bahnsteig Ost, die Einfahrt weiter südlich', () => {
    expect(sp.kOut * RING_STEP).toBeGreaterThan(36);
    expect(sp.kIn).toBeGreaterThan(sp.kOut + 20);
  });
  it('beide Äste beginnen am Prellbock auf Gleis 2 in Bodenhöhe und enden am Ring', () => {
    const o = sp.out.pts, i = sp.in.pts, ring = ringLine().pts;
    expect(o[o.length - 1].x).toBeCloseTo(SPUR_END_X, 0); expect(o[o.length - 1].z).toBeCloseTo(SPUR_Z, 3); expect(o[o.length - 1].y).toBeCloseTo(GROUND_Y, 2);
    expect(i[0].x).toBeCloseTo(SPUR_END_X, 0); expect(i[0].y).toBeCloseTo(GROUND_Y, 2);
    expect(Math.hypot(o[0].x - ring[sp.kOut].x, o[0].z - ring[sp.kOut].z)).toBeLessThan(0.5);
    expect(Math.hypot(i[i.length - 1].x - ring[sp.kIn].x, i[i.length - 1].z - ring[sp.kIn].z)).toBeLessThan(0.5);
    expect(Math.abs(o[0].y - ring[sp.kOut].y)).toBeLessThan(0.3);
  });
  it('Rampen steigen höchstens mit der erlaubten Steigung, Bögen sind weit genug', () => {
    for (const path of [sp.out, sp.in]) {
      for (let k = 1; k < path.pts.length; k++) {
        const a = path.pts[k - 1], b = path.pts[k];
        expect(Math.abs(b.y - a.y) / Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(SPUR_GRADE * 1.3);
      }
      expect(minRadius(path.pts.filter((p) => p.x > GROUND_EAST - 5))).toBeGreaterThan(70);
    }
  });
  it('der geschlossene Kurs hat gleichen Punktabstand, liegt bis zum Ring auf und hält im Hauptbahnhof zuletzt', () => {
    const r = sp.route.pts;
    for (let k = 0; k < r.length; k++) { const q = r[(k + 1) % r.length]; expect(Math.hypot(q.x - r[k].x, q.z - r[k].z)).toBeLessThan(RING_STEP + 0.2); }
    const names = sp.route.stations.map((s) => s.name);
    expect(names).toEqual(['Ringbahn Süd', 'Ringbahn West', 'Ringbahn Nord', 'Ringbahn Ost', 'Hauptbahnhof']);
    expect(sp.route.stations.map((s) => s.s)).toEqual([...sp.route.stations.map((s) => s.s)].sort((a, b) => a - b));
    expect(sp.route.length).toBeGreaterThan(ringLine().length);
  });
  it('Abstandsabfrage kennt die Rampe', () => {
    const p = sp.out.pts[Math.floor(sp.out.pts.length / 4)];
    expect(spurDistance(p.x, p.z)).toBeLessThan(1);
    expect(spurDistance(0, 5000)).toBe(Infinity);
  });
});
