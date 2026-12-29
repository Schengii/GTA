import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HausDerGeschichte, WEGE, baueHaus } from './hdg';
import { E0, E1, E2, GROSS, HINDERNISSE, KLEIN, RAMPE1, RAMPE2, boden, hoehen, stoss, strahl } from './hdgplan';
import { LANDMARKS, frame, toWorld } from './landmarks';
import type { Unten } from './region';

const R = 0.35, l = LANDMARKS.find((q) => q.model === 'Haus-der-Geschichte')!, f = frame(l);
/** Erreichbare Felder (0,2 m, je Ebene) vom Eingang aus, so wie eine Figur geht. */
function gang(): (x: number, z: number, y: number) => boolean {
  const S = 0.2, key = (i: number, j: number, y: number) => `${i},${j},${Math.round(y * 2)}`, start: [number, number, number] = [Math.round(-61.7 / S), -15, E0], da = new Set([key(...start)]), offen = [start];
  while (offen.length) { const [i, j, h] = offen.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + a, m = j + b, y = boden(n * S, m * S, h); if (y === null || Math.abs(y - h) > 0.45 || da.has(key(n, m, y)) || stoss(n * S, m * S, R, y)) continue; da.add(key(n, m, y)); offen.push([n, m, y]); } }
  return (x, z, y) => [-1, 0, 1].some((k) => da.has(`${Math.round(x / S)},${Math.round(z / S)},${Math.round(y * 2) + k}`));
}

describe('Haus der Geschichte innen', () => {
  it('führt vom Eingang über beide Rampen in die Ausstellung und zu jedem Teil des Hauses', () => {
    const da = gang(); for (const [x, z, y, name] of [[-61.7, -12, E0, 'Windfang'], [-40, -8, E0, 'Foyer'], [-47, -22, E0, 'Information'], [-56, -27.4, E0, 'Garderobe'], [-15, -17, E0, 'Laden'], [-55, -21, E1, 'Café'], [-46.5, -10, E1, 'kleiner Balkon'], [-23, -12, E2, 'großer Balkon'], [-12.7, -27.2, E2, 'Eingang der Ausstellung'], [4.5, -20.5, E2, 'Plenarsaal'], [0, -14, E2, 'Kleinbus'], [10, -14.5, E2, 'Kleinwagen'], [-6.7, -12, E2, 'Mauer']] as const) expect(da(x, z, y), name).toBe(true);
    for (const h of HINDERNISSE) expect(da((h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, h.y0 + 0.1), JSON.stringify(h)).toBe(false);
  });
  it('trennt die Ebenen: unter den Galerien geht man hindurch, oben hält das Geländer', () => {
    expect(hoehen(-55, -22)).toEqual([E0, E1]); expect(boden(-55, -22, E0)).toBe(E0); expect(boden(-55, -22, E1)).toBe(E1); expect(hoehen(GROSS.x, GROSS.z)).toEqual([E0, E2]); expect(hoehen(KLEIN.x + 2, KLEIN.z)).toEqual([E0, E1]); expect(boden(0, -15, 0)).toBe(E2); expect(boden(-61, 5)).toBeNull();
    expect(stoss(-55, -16.7, R, E1)!.z).toBeCloseTo(-16.85, 1); expect(stoss(-55, -16.7, R, E0)).toBeNull(); expect(stoss(-14.2, -20, R, E0)!.x).toBeCloseTo(-14.35, 1);
    for (const [r, z, ya, yb] of [[RAMPE1, -2.1, E1, E0], [RAMPE2, -29.3, E1, E2]] as const) { const m = (r.x0 + r.x1) / 2; expect(boden(m, z, (ya + yb) / 2)).toBeCloseTo((ya + yb) / 2); }
  });
  it('fängt den Blick an Wänden und Decken ab, nicht am Geländer', () => { expect(strahl(-30, 6, -15, 1, 0, 0, 50)).toBeCloseTo(16); expect(strahl(-55, 6, -22, 0, 1, 0, 9)).toBeCloseTo(1.2, 0); expect(strahl(-55, 8.6, -18, 0, 0, 1, 3)).toBeNull(); expect(strahl(-20, 12.5, -27, 1, 0, 0, 10)).toBeNull(); });
  it('hält die Wege der Besucher frei', () => { for (const w of WEGE) { let y = E0; for (let i = 0; i < w.length - 1; i++) { const [a, b] = w[i], [c, d] = w[i + 1], n = Math.ceil(Math.hypot(c - a, d - b) / 0.2); for (let k = 0; k <= n; k++) { const x = a + ((c - a) * k) / n, z = b + ((d - b) * k) / n, h = boden(x, z, y); expect(h, `${x},${z}`).not.toBeNull(); expect(Math.abs(h! - y), `${x},${z}`).toBeLessThan(0.45); y = h!; expect(stoss(x, z, 0.25, y), `${x.toFixed(1)},${z.toFixed(1)}`).toBeNull(); } } } });
  it('baut die Netze ohne kaputte Zahlen', () => { const b = baueHaus(); let n = 0; for (const t of [b.stein, b.bild, b.glas, b.boden]) { expect(t.pos.every(Number.isFinite)).toBe(true); expect(t.uv.every(Number.isFinite)).toBe(true); expect(t.col.every((v) => v >= 0 && v < 1.8)).toBe(true); n += t.idx.length / 3; } expect(n).toBeGreaterThan(8000); expect(n).toBeLessThan(60000); });
  it('öffnet die Tür, füllt sich mit Besuchern und räumt beim Weggehen auf', () => {
    const sonst: Unten = { boden: () => -7, innen: () => false, stoss: () => undefined, strahl: () => 3 }, h = new HausDerGeschichte(new THREE.Scene(), sonst, () => 0.4), zu = (x: number, z: number, y = E0, dt = 1) => { const [a, b] = toWorld(f, x, z); h.update(dt, a, l.y + y, b); };
    zu(-61.7, -2); expect(h.offen).toEqual([1]); zu(-61.7, -2, E0, 0.1); expect(h.besucher).toBeGreaterThan(14); zu(-15, -18, E2); expect(h.in).toBe(true); for (let i = 0; i < 1500; i++) zu(-15, -18, E2, 0.1); const [a, b] = toWorld(f, GROSS.x, GROSS.z); expect(h.boden(a, b, l.y + E2 + 0.5)).toBeCloseTo(l.y + E2); expect(h.boden(a, b, l.y + E0 + 0.5)).toBeCloseTo(l.y + E0); expect(h.boden(a, b, l.y + 25)).toBe(-7); zu(300, 0); expect(h.besucher).toBe(0);
  });
});
