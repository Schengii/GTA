import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PedestrianManager } from './pedestrians';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { BOARD_T, EDGE_LEN, EXIT_T, bridgeAt, bridgePlanFor, bridgePlanOn, bridgePos, boardS } from './pedBridge';
import { nodeCoord } from './pedGraph';
import { OP_REACH, overpassAxis, overpassCenter } from '../world/overpass';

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

import { footbridgeAt, FB_DECK, FB_REACH } from '../world/footbridge';
describe('Passanten auf Fußgängerbrücken', () => {
  const list: { i: number; j: number }[] = [];
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) if (footbridgeAt(i, j)) list.push({ i, j });
  it('jede Treppen-Kante liefert einen Plan, Positionen schließen ohne Sprung an das Raster an', () => {
    expect(list.length).toBeGreaterThan(5);
    for (const { i, j } of list.slice(0, 12)) {
      for (const [from, to, dir] of [[2 * j, 2 * j + 1, 1], [2 * j + 3, 2 * j + 2, -1]] as const) {
        const plan = bridgePlanFor(2 * i, from, 2 * i, to);
        expect(plan, `${i},${j}`).not.toBeNull();
        expect(plan!.kind).toBe('foot');
        expect(plan!.dir).toBe(dir);
        const x0 = nodeCoord(2 * i), z0 = nodeCoord(from), z1 = nodeCoord(to);
        const b = bridgePos(plan!, boardS(plan!));
        expect(Math.hypot(b.x - x0, b.z - (z0 + (z1 - z0) * plan!.boardT))).toBeLessThan(0.1);
        expect(b.y).toBeCloseTo(0.25);
        expect(bridgePos(plan!, 0).y).toBeCloseTo(FB_DECK);
        const e = plan!.exit, ex = nodeCoord(e.ni) + (nodeCoord(e.ti) - nodeCoord(e.ni)) * plan!.exitT, ez = nodeCoord(e.nj) + (nodeCoord(e.tj) - nodeCoord(e.nj)) * plan!.exitT;
        const end = bridgePos(plan!, plan!.dir * FB_REACH);
        expect(Math.hypot(end.x - ex, end.z - ez)).toBeLessThan(0.1);
        // Höhe steigt auf dem Hinweg stetig in Stufen (nie mehr als eine Stufe pro Schritt von 0,2 m)
        let y = 0.25, worst = 0;
        for (let s = boardS(plan!); plan!.dir * s < 0; s += plan!.dir * 0.2) { const h = bridgePos(plan!, s).y; worst = Math.max(worst, Math.abs(h - y)); y = h; }
        expect(worst).toBeLessThanOrEqual(0.53);
      }
    }
  });
  it('Kanten ohne Brücke liefern keinen Fußplan', () => {
    const { i, j } = list[0];
    expect(bridgePlanFor(2 * i, 2 * j + 1, 2 * i, 2 * j)).toBeNull(); // von der Straße weg
    expect(bridgePlanFor(2 * i + 1, 2 * j, 2 * i + 1, 2 * j + 1)).toBeNull(); // rechter Blockrand
  });
});

describe('Passanten auf dem Brückendeck', () => {
  const c0 = overpasses().find((o) => o.axis === 'z' && Math.abs(o.i) < 12 && Math.abs(o.j) < 12)!, c = overpassCenter(c0.i, c0.j);
  it('findet Brücke und Plan nur auf dem Deck, nicht darunter', () => {
    for (const side of [-1, 1] as const) for (const dir of [-1, 1] as const) {
      const plan = bridgePlanOn(c0.i, c0.j, 'z', side, dir), q = bridgePos(plan, 4);
      expect([plan.side, plan.dir, plan.i, plan.j]).toEqual([side, dir, c0.i, c0.j]);
      expect(bridgeAt(q.x, q.z, q.y, dir)).toEqual({ plan, s: 4 });
      expect(bridgeAt(q.x, q.z, 0)).toBeNull();
    }
  });
  it('sind unterwegs, lassen sich oben überfahren und stehen oben wieder auf', () => {
    const m = new PedestrianManager(new THREE.Scene(), 30);
    for (let t = 0; t < 60; t++) m.update(0.05, c.x, c.z + 70, []);
    const up = m.peds.filter((p) => p.bridge?.plan.kind === 'road');
    expect(up.length).toBeGreaterThan(0);
    const p = up.find((q) => q.human.group.position.y > 1.5) ?? up[0], y = p.human.group.position.y;
    const v = new Vehicle(VEHICLE_SPECS.sedan, p.x, p.z, 0);
    v.group.position.y = y - 4.4; v.vz = 12; // Wagen eine Ebene tiefer trifft nicht
    m.update(0.01, c.x, c.z + 70, [v]);
    expect(p.state).toBe('walk');
    v.x = p.x; v.z = p.z; v.group.position.y = y;
    m.update(0.01, c.x, c.z + 70, [v]);
    expect(p.state).toBe('down');
    p.hp = 30; p.injured = false; p.vx = p.vz = 0;
    for (let t = 0; t < 40; t++) m.update(0.05, c.x, c.z + 70, []);
    expect(p.state).toBe('walk');
    expect(p.human.group.position.y).toBeGreaterThan(y - 1);
  });
});
