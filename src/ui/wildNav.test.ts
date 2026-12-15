import { describe, it, expect, afterEach } from 'vitest';
import { HW_Z, ROAD_OFFSET, WILD_ROAD_SPACING as SP } from '../world/terrain';
import { inStretch, stretchesFor, wildClosure } from '../traffic/wildClosure';
import { isWild } from '../traffic/wildAccess';
import { navPath, pathLength } from './navRoute';
import { snapRoad, wildRoute } from './wildNav';

const X = ROAD_OFFSET, Z0 = -3000;
const axisAligned = (path: { x: number; z: number }[]) => path.slice(1, -1).every((p, i, a) => i === 0 || p.x === a[i - 1].x || p.z === a[i - 1].z);

describe('Navi im Umland', () => {
  afterEach(() => { wildClosure.stretches = []; });
  it('legt Punkte auf die nächste Landstraße oder die Autobahn', () => {
    expect(snapRoad({ x: X + 20, z: Z0 + 7 })).toMatchObject({ ns: true, line: X });
    expect(snapRoad({ x: 1500, z: HW_Z + 8 })).toMatchObject({ ns: false, line: HW_Z });
  });
  it('auf derselben Straße fährt die Route geradeaus', () => {
    const p = wildRoute({ x: X + 2, z: Z0 }, { x: X - 3, z: Z0 - 900 });
    expect(pathLength(p)).toBeLessThan(910);
    expect(p.length).toBeLessThanOrEqual(4);
  });
  it('zu einem Ziel im Gelände: über die Straßen, nur der letzte Meter ist Luftlinie', () => {
    const from = { x: X + 1, z: Z0 }, to = { x: X + 2 * SP + 70, z: Z0 - 2 * SP - 40 };
    const p = wildRoute(from, to);
    expect(p[0]).toEqual(from); expect(p[p.length - 1]).toEqual(to);
    expect(axisAligned(p)).toBe(true);
    const manhattan = Math.abs(to.x - from.x) + Math.abs(to.z - from.z);
    expect(pathLength(p)).toBeLessThan(manhattan + 120);
  });
  it('umfährt eine Vollsperrung auf der Straße über eine Parallelstraße', () => {
    const [s] = stretchesFor([{ x: X, z: Z0 - 300 }, { x: X, z: Z0 - 340 }]);
    expect(s).toBeDefined();
    const from = { x: X + 2, z: Z0 }, to = { x: X + 2, z: Z0 - 900 };
    const direct = wildRoute(from, to, []);
    const around = wildRoute(from, to, [s]);
    expect(pathLength(direct)).toBeLessThan(910);
    expect(pathLength(around)).toBeGreaterThan(pathLength(direct) + SP); // mindestens eine Straße daneben und zurück
    for (let i = 1; i < around.length; i++) for (let k = 0; k <= 20; k++) {
      const a = around[i - 1], b = around[i], x = a.x + ((b.x - a.x) * k) / 20, z = a.z + ((b.z - a.z) * k) / 20;
      if (Math.abs(x - X) < 1 || Math.abs(z - Z0) < 1) expect(inStretch(s, x, z) && Math.abs(x - X) < 6).toBe(false);
    }
  });
  it('navPath: Stadt→Umland führt über den Stadtrand, die Sperre wird aus wildClosure gelesen', () => {
    const from = { x: 55, z: 55 }, to = { x: X + 1, z: -4200 };
    expect(isWild(to.x, to.z)).toBe(true);
    const p = navPath(from.x, from.z, to.x, to.z, null);
    expect(p[0]).toEqual(from); expect(p[p.length - 1]).toEqual(to);
    expect(p.length).toBeGreaterThan(2);
    expect(p.some((q) => isWild(q.x, q.z))).toBe(true);
    const [s] = stretchesFor([{ x: X, z: -3600 }, { x: X, z: -3640 }]);
    wildClosure.stretches = [s];
    const q = navPath(from.x, from.z, to.x, to.z, null);
    expect(pathLength(q)).toBeGreaterThan(pathLength(p) + SP);
  });
});
