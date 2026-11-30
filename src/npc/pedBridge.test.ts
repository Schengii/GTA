import { describe, expect, it } from 'vitest';
import { BOARD_T, EDGE_LEN, EXIT_T, bridgePlanFor, bridgePos, boardS } from './pedBridge';
import { nodeCoord } from './pedGraph';
import { OP_REACH, overpassAxis } from '../world/overpass';

/** Alle Überführungen in einem Gebiet. */
function overpasses() {
  const out: { i: number; j: number; axis: 'x' | 'z' }[] = [];
  for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) { const a = overpassAxis(i, j); if (a) out.push({ i, j, axis: a }); }
  return out;
}

describe('Passanten auf Überführungen', () => {
  it('Überführungen existieren', () => { expect(overpasses().length).toBeGreaterThan(3); });
  it('Konstanten: Kantenlänge und Ein-/Ausstieg passen zusammen', () => {
    expect(EDGE_LEN).toBeCloseTo(46.5);
    expect(BOARD_T + EXIT_T).toBeCloseTo(1);
    expect(BOARD_T).toBeGreaterThan(0);
  });
  for (const axis of ['z', 'x'] as const) it(`Achse ${axis}: jede Rampenkante liefert einen Plan, und Position springt nicht`, () => {
    const list = overpasses().filter((o) => o.axis === axis).slice(0, 6);
    expect(list.length).toBeGreaterThan(0);
    for (const o of list) {
      const cols = axis === 'z' ? [2 * o.i + 1, 2 * o.i + 2] : [2 * o.j + 1, 2 * o.j + 2];
      const jj = axis === 'z' ? o.j : o.i;
      for (const col of cols) for (const [from, to, dir] of [[2 * jj, 2 * jj + 1, 1], [2 * jj + 3, 2 * jj + 2, -1]] as const) {
        const [ni, nj, ti, tj] = axis === 'z' ? [col, from, col, to] : [from, col, to, col];
        const plan = bridgePlanFor(ni, nj, ti, tj);
        expect(plan, `${o.i},${o.j} ${axis} ${col}`).not.toBeNull();
        expect(plan!.dir).toBe(dir);
        // Position auf der Kante bei BOARD_T gegen Position auf der Brücke bei Betreten
        const x0 = nodeCoord(ni), z0 = nodeCoord(nj), x1 = nodeCoord(ti), z1 = nodeCoord(tj);
        const gx = x0 + (x1 - x0) * BOARD_T, gz = z0 + (z1 - z0) * BOARD_T;
        const b = bridgePos(plan!, boardS(plan!));
        expect(Math.hypot(b.x - gx, b.z - gz)).toBeLessThan(0.05);
        expect(b.y).toBeCloseTo(0.25);
        // Mitte der Brücke ist oben, Ausstieg liegt wieder auf der Kante zum Ausstiegsknoten
        expect(bridgePos(plan!, 0).y).toBeGreaterThan(3);
        const e = plan!.exit, ex = nodeCoord(e.ni) + (nodeCoord(e.ti) - nodeCoord(e.ni)) * EXIT_T, ez = nodeCoord(e.nj) + (nodeCoord(e.tj) - nodeCoord(e.nj)) * EXIT_T;
        const end = bridgePos(plan!, plan!.dir * OP_REACH);
        expect(Math.hypot(end.x - ex, end.z - ez)).toBeLessThan(0.05);
      }
    }
  });
  it('Kanten ohne Überführung oder in falscher Richtung liefern keinen Plan', () => {
    expect(bridgePlanFor(0, 0, 0, 1)).toBeNull();
    const o = overpasses().find((q) => q.axis === 'z')!;
    expect(bridgePlanFor(2 * o.i + 1, 2 * o.j + 1, 2 * o.i + 1, 2 * o.j)).toBeNull(); // von der Kreuzung weg
    expect(bridgePlanFor(2 * o.i + 1, 2 * o.j, 2 * o.i + 1, 2 * o.j - 1)).toBeNull(); // vom Rampenende weg
  });
});
