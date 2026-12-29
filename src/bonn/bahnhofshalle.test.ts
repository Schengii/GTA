import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Bahnhofshalle, baueHalle, zeilen } from './bahnhofshalle';
import { NULLPUNKT, RICHTUNG } from './bahnsteig';
import { Tafel, wann } from './hallenbild';
import { AUSGANG, BODEN, BREIT, EINGANG, HINDERNISSE, STEIG, boden, stoss, strahl } from './hallenplan';
import { LANDMARKS, frame, toWorld } from './landmarks';
import type { Unten } from './region';

const R = 0.35, l = LANDMARKS.find((q) => q.model === 'Bonn-Hauptbahnhof')!, f = frame(l);
/** Erreichbare Felder (0,2 m) von der Freitreppe aus, so wie eine Figur geht. */
function gang(): (x: number, z: number) => boolean {
  const S = 0.2, key = (i: number, j: number) => i * 1000 + j, da = new Set<number>([key(0, 1)]), offen: [number, number][] = [[0, 1]];
  while (offen.length) { const [i, j] = offen.pop()!, h = boden(i * S, j * S)!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + a, m = j + b, x = n * S, z = m * S, y = boden(x, z); if (y === null || da.has(key(n, m)) || Math.abs(y - h) > 0.45 || stoss(x, z, R, y)) continue; da.add(key(n, m)); offen.push([n, m]); } }
  return (x, z) => da.has(key(Math.round(x / S), Math.round(z / S)));
}

describe('Empfangshalle im Bonner Hauptbahnhof', () => {
  it('führt von der Freitreppe durch jede Tür in die Halle und zu allen Ausgängen am Gleis', () => {
    const da = gang(); for (const x of EINGANG.x) expect(da(x, -1.6), `Eingang ${x}`).toBe(true); for (const x of AUSGANG.x) expect(da(x, -18.8), `Ausgang ${x}`).toBe(true);
    for (const [x, z, name] of [[0, -6, 'Mitte'], [-7.2, -8, 'Reisezentrum'], [7.2, -6, 'Backstube'], [5.9, -8.6, 'Auskunft'], [-7, -17, 'Durchgang']] as const) expect(da(x, z), name).toBe(true);
    for (const h of HINDERNISSE) expect(da((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2)).toBe(false);
  });
  it('steigt über Stufen vom Hallenboden zum Bahnsteig', () => { expect(boden(0, -5)).toBeCloseTo(BODEN); expect(boden(0, -17)).toBeCloseTo(STEIG); expect(boden(0, -14.85)).toBeCloseTo((BODEN + STEIG) / 2, 1); expect(boden(0, 1)).toBeNull(); expect(boden(9, -5)).toBeNull(); });
  it('hält an Wänden und Bänken und fängt den Blick ab', () => {
    expect(stoss(BREIT - 0.1, -7, R, BODEN)!.x).toBeCloseTo(BREIT - R, 2); expect(stoss(0, -1.6, R, BODEN)).toBeNull(); expect(stoss(1, -1.6, R, BODEN)).not.toBeNull(); expect(stoss(20, 0, R, 0)).toBeUndefined();
    expect(strahl(0, 2, -7, 1, 0, 0, 50)).toBeCloseTo(BREIT, 2); expect(strahl(0, 2, -7, 0, 0, 1, 5)).toBeNull();
  });
  it('baut die Netze ohne kaputte Zahlen', () => { const b = baueHalle(); let n = 0; for (const t of [b.stein, b.bild, b.glas, b.boden]) { expect(t.pos.every(Number.isFinite)).toBe(true); expect(t.uv.every(Number.isFinite)).toBe(true); expect(t.col.every((v) => v >= 0 && v < 1.8)).toBe(true); n += t.idx.length / 3; } expect(n).toBeGreaterThan(2000); expect(n).toBeLessThan(40000); });
  it('zeigt die nächsten Züge mit Gleis und zeichnet nur bei Änderungen neu', () => {
    const an = (v: number) => ({ x: NULLPUNKT[0] - v * RICHTUNG[1], z: NULLPUNKT[1] + v * RICHTUNG[0] }), z = zeilen({ abfahrten: () => [{ linie: 'RE5', nach: 'Emmerich', ueber: '', ...an(0), t: 5 }, { linie: 'S23', nach: 'Bad Münstereifel', ueber: 'Duisdorf', ...an(-29), t: 200 }] });
    expect(z.map((q) => [q.linie, q.gleis])).toEqual([['RE 5', 1], ['S 23', 5]]); expect(zeilen(null)).toEqual([]); expect([5, 42, 200].map(wann)).toEqual(['fährt ein', '40 s', '3 min']); const t = new Tafel(); expect(t.zeige(z, 12)).toBe(true); expect(t.zeige(z, 12)).toBe(false); expect(t.zeige(z, 12.1)).toBe(true);
  });
  it('öffnet die nächsten Türen, füllt sich mit Reisenden und räumt beim Weggehen auf', () => {
    const scene = new THREE.Scene(), sonst: Unten = { boden: () => -7, innen: () => false, stoss: () => undefined, strahl: () => 3 }, h = new Bahnhofshalle(scene, sonst, () => [], () => 0.4), y = l.y + BODEN, zu = (x: number, z: number, dt = 1) => { const [a, b] = toWorld(f, x, z); h.update(dt, a, y, b); };
    zu(0, 3); expect(h.offen.slice(0, 3)).toEqual([1, 1, 1]); expect(h.offen.slice(3)).toEqual([0, 0, 0]); expect(h.in).toBe(false); zu(0, 3, 0.1); expect(h.besucher).toBeGreaterThan(8);
    zu(0, -10); expect(h.in).toBe(true); for (let i = 0; i < 900; i++) zu(0, -10, 0.1); const [a, b] = toWorld(f, 0, -17); expect(h.boden(a, b, y + 1)).toBeCloseTo(l.y + STEIG); expect(h.boden(a, b, y + 8)).toBe(-7); zu(300, 0); expect(h.besucher).toBe(0);
  });
});
