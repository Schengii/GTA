import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AirTraffic } from './airTraffic';
import { AIRPORT_CENTER, RUNWAY } from '../world/airport';
import { airportY } from '../world/terrain';

describe('AirTraffic', () => {
  it('startet nur in der Nähe, Flugzeuge landen auf der Bahn und heben wieder ab', () => {
    const scene = new THREE.Scene();
    const at = new AirTraffic(scene);
    at.update(0.1, 0, 0);
    expect(at.count).toBe(0); // zu weit weg
    const y0 = airportY();
    let landed = false, airborneAfter = false, minY = Infinity;
    for (let t = 0; t < 400; t += 0.1) {
      at.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z);
      for (const p of at.positions) {
        expect(Number.isFinite(p.x + p.z)).toBe(true);
        if (Math.abs(p.z - RUNWAY.z) < 1 && p.x > RUNWAY.x0 && p.x < RUNWAY.x1) landed = true;
      }
      const plane = scene.children.find((c) => c.visible && c.position.y > y0 + 30);
      if (landed && plane) airborneAfter = true;
      for (const c of scene.children) if (c.visible) minY = Math.min(minY, c.position.y);
    }
    expect(at.count).toBeGreaterThan(0);
    expect(landed).toBe(true);
    expect(airborneAfter).toBe(true);
    expect(minY).toBeGreaterThan(y0 - 0.5); // nie unter der Bahn
    at.update(0.1, 5000, 5000);
    expect(at.count).toBe(0);
  });
});
