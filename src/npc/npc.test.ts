import { describe, expect, it } from 'vitest';
import { isOnBlock } from '../world/city';
import { NEIGHBORS, isCrossing, nodeCoord } from './pedGraph';
import { TrafficAI, intersectionCenter, laneOffset, laneTo, DIRS } from '../traffic/trafficAI';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

describe('Fußgängergraph', () => {
  it('alle Knoten liegen auf Gehwegen', () => {
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      expect(isOnBlock(nodeCoord(i), nodeCoord(j))).toBe(true);
    }
  });

  it('Überwege führen über die Straße, Gehwegkanten bleiben auf dem Block', () => {
    for (let n = -5; n <= 5; n++) {
      for (const [di] of NEIGHBORS.filter(([a]) => a !== 0)) {
        const a = nodeCoord(n), b = nodeCoord(n + di);
        const mid = (a + b) / 2;
        const z = nodeCoord(0);
        expect(isOnBlock(mid, z)).toBe(!isCrossing(n, di as 1 | -1));
      }
    }
  });
});

describe('Verkehrs-KI', () => {
  it('Rechtsverkehr: Spur liegt rechts von der Fahrtrichtung', () => {
    expect(laneOffset({ dx: 0, dz: 1 })).toEqual({ x: -3.5, z: 0 });
    expect(laneOffset({ dx: 1, dz: 0 })).toEqual({ x: 0, z: 3.5 });
  });

  it('Spurversatz richtet sich nach der Straßenbreite: 3,5 m auf Hauptstraßen, 2,25 m auf Nebenstraßen', () => {
    expect(laneTo(intersectionCenter(0, 1), { dx: 0, dz: 1 })).toEqual({ x: -3.5, z: 0 });
    expect(laneTo(intersectionCenter(2, 3), { dx: 0, dz: 1 })).toEqual({ x: -2.25, z: 0 });
  });

  it('Auto bleibt über mehrere Kreuzungen und Abbiegungen auf der Straße', () => {
    for (const d of DIRS) {
      const c = intersectionCenter(0, 0);
      const o = laneOffset(d);
      const v = new Vehicle(VEHICLE_SPECS.sedan, c.x - d.dx * 30 + o.x, c.z - d.dz * 30 + o.z, Math.atan2(d.dx, d.dz));
      const ai = new TrafficAI(v, c, d, 12);
      let offRoad = 0, travelled = 0;
      for (let i = 0; i < 120 * 30; i++) {
        const px = v.x, pz = v.z;
        ai.step(1 / 30, null, [], []);
        travelled += Math.hypot(v.x - px, v.z - pz);
        if (isOnBlock(v.x, v.z)) offRoad++;
      }
      expect(offRoad).toBe(0);
      expect(travelled).toBeGreaterThan(500); // ist tatsächlich gefahren (Zufallsabbiegungen können zurückführen)
    }
  });

  it('Anhalten mit gutem Grund (Einsatzfahrzeug, Ampel) zählt nicht als festgefahren', () => {
    const c = intersectionCenter(0, 0);
    const d = { dx: 0, dz: 1 };
    const o = laneOffset(d);
    const v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 60, 0);
    const ai = new TrafficAI(v, c, d, 14);
    for (let i = 0; i < 60 * 30; i++) { ai.yieldT = 1.4; ai.step(1 / 30, null, [], []); } // 60 s lang Platz machen
    expect(ai.stuck).toBe(false);
    expect(v.speed).toBeLessThan(0.5);
    ai.yieldT = 0;
    for (let i = 0; i < 6 * 30; i++) ai.step(1 / 30, null, [], []);
    expect(v.speed).toBeGreaterThan(3); // fährt nach der Durchfahrt des Einsatzwagens wieder los
  });

  it('bremst vor einem Hindernis', () => {
    const c = intersectionCenter(0, 0);
    const d = { dx: 0, dz: 1 };
    const o = laneOffset(d);
    const v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 100, 0);
    const blocker = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 40, 0);
    const opposite = new Vehicle(VEHICLE_SPECS.sedan, c.x - o.x, c.z - 40, 0); // auch Mitte und Gegenspur sind zu: kein Vorbeifahren
    const middle = new Vehicle(VEHICLE_SPECS.sedan, c.x, c.z - 40, 0);
    const ai = new TrafficAI(v, c, { dx: 0, dz: 1 }, 14);
    // 9 s: lang genug zum Anhalten, kürzer als der Stau-Auflöser (5 s Stillstand)
    for (let i = 0; i < 9 * 30; i++) ai.step(1 / 30, null, [blocker, opposite, middle], []);
    expect(v.z).toBeLessThan(blocker.z - blocker.spec.length / 2 - 1);
    expect(v.speed).toBeLessThan(1);
  });
});

import { CYCLE, pedMayCross, signalState } from '../traffic/signals';
describe('Fußgängerampel', () => {
  it('queren nur bei Rot der Querrichtung, nie bei Grün oder Gelb', () => {
    for (let t = 0; t < CYCLE; t += 0.25) {
      for (const axis of ['x', 'z'] as const) {
        if (pedMayCross(t, axis, 9)) expect(signalState(t, axis)).toBe('red');
      }
    }
  });
  it('beide Achsen haben Zeitfenster, die sich nicht überlappen', () => {
    let both = 0, xs = 0, zs = 0;
    for (let t = 0; t < CYCLE; t += 0.25) {
      const x = pedMayCross(t, 'x', 9), z = pedMayCross(t, 'z', 9);
      if (x) xs++;
      if (z) zs++;
      if (x && z) both++;
    }
    expect(xs).toBeGreaterThan(0);
    expect(zs).toBeGreaterThan(0);
    expect(both).toBe(0);
  });
});
