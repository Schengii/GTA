import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TrainSystem } from './train';
import { CELL, BLOCK } from '../world/dims';
import { RAIL_I0, RAIL_I1, RAIL_J, RAIL_Z, STATIONS, crossingAt, gapX, railState, railStopDistance, stationX } from '../world/rail';
import { generateChunk } from '../world/city';

describe('Bahnstrecke', () => {
  it('Gleisblöcke sind frei von Gebäuden, außer dem Bahnhofsgebäude, und tragen Schienen', () => {
    for (const cx of [-1, 0, 1]) {
      const d = generateChunk(cx, Math.floor(RAIL_Z / (CELL * 4)));
      for (let a = 0; a < 4; a++) {
        const i = cx * 4 + a, bx = i * CELL, bz = RAIL_J * CELL;
        const st = STATIONS.find((s) => s.i === i);
        const inRow = d.buildings.filter((b) => b.x > bx && b.x < bx + BLOCK && b.z > bz && b.z < bz + BLOCK);
        expect(inRow.length).toBe(st ? (st.name === 'Hauptbahnhof' ? 5 : 2) : 0);
        expect(d.props.some((p) => Math.abs(p.z - (RAIL_Z - 0.72)) < 0.01 && p.x > bx && p.x < bx + BLOCK)).toBe(true);
      }
    }
  });
  it('Bahnübergang: Haltelinie nur bei geschlossener Schranke, nur für Nord-Süd-Verkehr', () => {
    const k = 0, x = gapX(k);
    expect(railStopDistance(x, RAIL_Z - 40, 0, 1)).toBeNull();
    railState.closed.add(k);
    const d = railStopDistance(x, RAIL_Z - 40, 0, 1)!;
    expect(d).toBeGreaterThan(20);
    expect(railStopDistance(x, RAIL_Z + 40, 0, -1)).toBeGreaterThan(20);
    expect(railStopDistance(x, RAIL_Z - 3, 0, 1)).toBeNull(); // schon hinter der Haltelinie
    expect(railStopDistance(x, RAIL_Z - 40, 1, 0)).toBeNull();
    railState.closed.clear();
    expect(crossingAt(x, RAIL_Z)).toBe(0);
    expect(crossingAt(x + 40, RAIL_Z)).toBeNull();
  });
});

describe('Zug', () => {
  it('hält am Bahnhof, fährt zum nächsten, wendet am Ende und schließt davor den Bahnübergang', () => {
    const t = new TrainSystem(new THREE.Scene());
    expect(t.x).toBe(stationX(STATIONS[1]));
    const visited = new Set<number>();
    let closedSeen = false, maxX = -Infinity, minX = Infinity;
    for (let i = 0; i < 20000; i++) {
      t.update(0.1, 0, 0, 0);
      if (t.atStation) visited.add(t.target);
      if (railState.closed.size > 0) closedSeen = true;
      maxX = Math.max(maxX, t.x); minX = Math.min(minX, t.x);
    }
    expect([...visited].sort()).toEqual([0, 1, 2]);
    expect(closedSeen).toBe(true);
    expect(maxX).toBeLessThanOrEqual(stationX(STATIONS[2]) + 1);
    expect(minX).toBeGreaterThanOrEqual(stationX(STATIONS[0]) - 1);
    expect(RAIL_I0).toBeLessThan(STATIONS[0].i);
    expect(RAIL_I1).toBeGreaterThanOrEqual(STATIONS[2].i);
  });
  it('schiebt Fahrzeuge aus dem Zug heraus und meldet einen Aufprall', () => {
    const t = new TrainSystem(new THREE.Scene());
    const v = { x: t.x, z: RAIL_Z + 0.3, vx: 0, vz: 0, lastImpact: 0, spec: { width: 2, length: 4.4 } } as never as import('../vehicles/vehicle').Vehicle;
    t.collide([v], null, () => {});
    expect(Math.abs(v.z - RAIL_Z)).toBeGreaterThan(2);
    const foot = { x: t.x, z: RAIL_Z };
    let hit = false;
    t.collide([], foot, () => { hit = true; });
    expect(hit).toBe(true);
    expect(Math.abs(foot.z - RAIL_Z)).toBeGreaterThan(1.5);
  });
});

describe('Zugführer-Modus', () => {
  it('Gas beschleunigt, Bremse hält an, Prellbock begrenzt, Abgeben setzt den Fahrplan fort', () => {
    const t = new TrainSystem(new THREE.Scene());
    t.dwell = 0; t.manual = true;
    t.input = 1;
    for (let i = 0; i < 100; i++) t.update(0.1, 0, 0, 0);
    expect(t.speed).toBeGreaterThan(8);
    t.input = -1;
    for (let i = 0; i < 400; i++) t.update(0.1, 0, 0, 0);
    expect(t.speed).toBe(0);
    t.input = 1; t.dir = 1;
    for (let i = 0; i < 6000; i++) t.update(0.1, 0, 0, 0);
    expect(t.x).toBeLessThanOrEqual(stationX(STATIONS[2]) + 0.6);
    t.input = -1;
    for (let i = 0; i < 300; i++) t.update(0.1, 0, 0, 0);
    t.releaseManual();
    expect(t.manual).toBe(false);
    expect(t.atStation?.name).toBe('Ostbahnhof');
    expect(t.dwell).toBeGreaterThan(0);
  });
});

import { pedMustWaitForTrain, RAIL_Z as RZ } from '../world/rail';
describe('Fußgänger und Zug', () => {
  const car = [{ x: 100, z: RZ, hl: 10 }];
  it('wartet vor einem stehenden Wagen, geht aber nicht davon weg', () => {
    expect(pedMustWaitForTrain(100, RZ - 5, 1, car, 0)).toBe(true); // zum Gleis hin
    expect(pedMustWaitForTrain(100, RZ - 5, -1, car, 0)).toBe(false); // vom Gleis weg
    expect(pedMustWaitForTrain(100, RZ - 1.5, 1, car, 0)).toBe(false); // schon auf dem Band
    expect(pedMustWaitForTrain(100, RZ - 20, 1, car, 0)).toBe(false); // noch weit weg
  });
  it('neben dem Zug darf man queren, vor einem nahenden Zug nicht', () => {
    expect(pedMustWaitForTrain(130, RZ + 13, -1, car, 0)).toBe(false); // 30 m neben dem Wagen, Zug steht
    expect(pedMustWaitForTrain(130, RZ + 13, -1, car, 12)).toBe(true); // fährt: in drei Sekunden da
    expect(pedMustWaitForTrain(200, RZ + 13, -1, car, 12)).toBe(false); // weit genug weg
  });
  it('ohne Zug nie warten', () => {
    expect(pedMustWaitForTrain(100, RZ - 5, 1, [], 0)).toBe(false);
  });
});
