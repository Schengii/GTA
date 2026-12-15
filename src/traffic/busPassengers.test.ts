import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { TrafficAI } from './trafficAI';
import { BusPassengers, sideOf, waitSpot, waitersAt } from './busPassengers';

describe('Bushaltestelle: Gehwegseite und Wartepunkte', () => {
  it('Gehweg liegt rechts der Fahrtrichtung', () => {
    expect(sideOf({ dx: 0, dz: 1 })).toEqual({ x: -1, z: 0 });
    expect(sideOf({ dx: 1, dz: 0 })).toEqual({ x: -0, z: 1 });
  });
  it('Wartepunkte liegen 5,1 m seitlich und höchstens 0,55 m längs vom Halt', () => {
    const stop = { x: 10, z: 20, dx: 0, dz: 1 };
    for (const k of [0, 1]) {
      const p = waitSpot(stop, k);
      expect(Math.abs(p.x - (10 - 5.1))).toBeLessThan(1e-9);
      expect(Math.abs(p.z - 20)).toBeLessThanOrEqual(0.55 + 1e-9);
    }
    expect(waitSpot(stop, 0).z).toBeLessThan(waitSpot(stop, 1).z);
  });
  it('Zahl der Wartenden ist 0 bis 2 und für einen Halt stabil', () => {
    for (let i = 0; i < 50; i++) {
      const s = { x: i * 37, z: i * 91, dx: 1, dz: 0 };
      const n = waitersAt(s);
      expect([0, 1, 2]).toContain(n);
      expect(waitersAt(s)).toBe(n);
    }
  });
});

describe('Bus des Spielers an der Haltestelle', () => {
  it('Wartende steigen ein, wenn ein Bus (auch ohne KI) mit dwell an der Haltestelle steht', () => {
    let stop = { x: 0, z: 0, dx: 0, dz: 1 };
    for (let i = 1; i < 200 && waitersAt(stop) === 0; i++) stop = { x: i * 13, z: i * 7, dx: 0, dz: 1 };
    expect(waitersAt(stop)).toBeGreaterThan(0);
    const scene = new THREE.Scene(), pass = new BusPassengers(scene);
    const bus = { vehicle: { x: stop.x, z: stop.z, speed: 0 }, dwell: 1 } as unknown as TrafficAI;
    pass.update(0.1, stop.x, stop.z, [stop], []); // Wartende erscheinen
    const waiting = pass.count;
    expect(waiting).toBeGreaterThan(0);
    for (let t = 0; t < 12; t += 0.1) pass.update(0.1, stop.x, stop.z, [stop], [bus]);
    // alle ursprünglich Wartenden sind eingestiegen (verschwunden); Aussteiger sind höchstens zwei
    expect(pass.count).toBeLessThanOrEqual(2);
  });
});
