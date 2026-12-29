import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Muenster, baueMuenster } from './muenster';
import { LANDMARKS, frame, toWorld } from './landmarks';
import { BODEN, CHOR, HINDERNISSE, JOCHE, SEITE, TREPPE, TUER, WESTCHOR, boden, stoss, strahl } from './muensterplan';
import type { Unten } from './region';

const R = 0.35;
/** Erreichbare Felder (0,25 m) vom Portal aus, so wie eine Figur geht. */
function gang(): (x: number, z: number) => boolean {
  const S = 0.25, key = (i: number, j: number) => i * 1000 + j, da = new Set<number>(), offen: [number, number][] = [[Math.round(TUER.x / S), Math.round(-12.6 / S)]]; da.add(key(...offen[0]));
  while (offen.length) { const [i, j] = offen.pop()!, h = boden(i * S, j * S)!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + a, m = j + b, x = n * S, z = m * S, y = boden(x, z); if (y === null || da.has(key(n, m)) || Math.abs(y - h) > 0.45 || stoss(x, z, R, y)) continue; da.add(key(n, m)); offen.push([n, m]); } }
  return (x, z) => da.has(key(Math.round(x / S), Math.round(z / S)));
}

describe('Bonner Münster innen', () => {
  it('ist vom Portal aus überall zu Fuß erreichbar, auch Querarme, Hochchor und Westbau', () => {
    const da = gang(); for (const [x, z, name] of [[TUER.x, -9, 'Seitenschiff'], [-20, 0, 'Mittelgang'], [-20, 8, 'südliches Seitenschiff'], [-36, 2.5, 'unter der Orgel'], [5, 14, 'Südquerarm'], [5, -14, 'Nordquerarm'], [4, 1.5, 'Altarinsel'], [16, 0, 'Chor'], [31, 0, 'Altarraum'], [12.5, 0, 'über der Krypta']] as const) expect(da(x, z), name).toBe(true);
    for (const h of HINDERNISSE) { const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2; if (h.y1 > boden(x, z)! + 1) expect(da(x, z), `${x} ${z}`).toBe(false); }
  });
  it('hat Stufen im Portal, einen erhöhten Chor und keinen Boden draußen', () => {
    expect(boden(TUER.x, -13)).toBeLessThan(0); expect(boden(TUER.x, -11)).toBe(BODEN); expect(boden(-36, 0)).toBe(WESTCHOR); expect(boden(20, 0)).toBe(CHOR); expect(boden((TREPPE.x0 + TREPPE.x1) / 2, 3.5)).toBeCloseTo((BODEN + CHOR) / 2, 1); expect(boden(TUER.x, -14)).toBeNull(); expect(boden(20, 8)).toBeNull();
  });
  it('hält an Wänden, lässt durch die Tür und fängt den Blick ab', () => {
    expect(stoss(-10, SEITE - 0.1, R, BODEN)!.z).toBeCloseTo(SEITE - R, 2); expect(stoss(TUER.x, -12.4, R, 0.2)).toBeNull(); expect(stoss(0, 40, R, 0)).toBeUndefined();
    expect(strahl(-20, 2, 0, 0, 0, 1, 50)).toBeGreaterThan(3); expect(strahl(-20, 2, 8, 0, 0, 1, 50)).toBeCloseTo(SEITE - 8, 2); expect(strahl(-20, 2, 0, 0, -1, 0, 50)).toBeLessThan(2.1); expect(strahl(-20, 40, -30, 0, 0, 1, 50)).toBeNull();
  });
  it('baut alle Netze ohne kaputte Zahlen und in vernünftiger Größe', () => {
    const b = baueMuenster(); let n = 0; for (const t of [b.stein, b.bild, b.glas, b.boden]) { expect(t.pos.every(Number.isFinite)).toBe(true); expect(t.uv.every(Number.isFinite)).toBe(true); expect(t.col.every((v) => v >= 0 && v < 1.8)).toBe(true); n += t.idx.length / 3; } expect(n).toBeGreaterThan(20000); expect(n).toBeLessThan(140000); expect(JOCHE).toHaveLength(4);
  });
  it('öffnet die Tür für Herankommende, baut nur in der Nähe und gibt Fragen sonst weiter', () => {
    const scene = new THREE.Scene(), gefragt: number[] = [], sonst: Unten = { boden: () => (gefragt.push(1), -7), innen: () => false, stoss: () => undefined, strahl: () => 3 }, m = new Muenster(scene, sonst), l = LANDMARKS.find((q) => q.model === 'Muenster')!, f = frame(l), [x, z] = toWorld(f, TUER.x, -16), [ix, iz] = toWorld(f, -20, 0), y = l.y;
    m.update(1, x + 100, y, z + 100); expect(m.auf).toBe(0); const vorher = scene.children[0].children.length; m.update(1, x, y, z); expect(m.auf).toBe(1); expect(scene.children[0].children.length).toBe(vorher + 1); expect(m.in).toBe(false);
    m.update(1, ix, y + 0.5, iz); expect(m.in).toBe(true); expect(m.boden(ix, iz, y + 0.5)).toBeCloseTo(y + BODEN); expect(m.innen(ix, y + 1, iz)).toBe(true); expect(m.boden(ix, iz, y + 24)).toBe(-7); expect(gefragt).toHaveLength(1); // auf dem Dach steht man auf dem Dach
    const [wx, wz] = toWorld(f, -10, SEITE - 0.1), s = m.stoss(wx, wz, R, y + BODEN)!; expect(Math.hypot(s.x, s.z)).toBeCloseTo(0.25, 2); m.update(1, x + 400, y, z); expect(scene.children[0].children.length).toBe(vorher);
  });
});
