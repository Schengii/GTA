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

describe('AirTraffic: Kollision', () => {
  const run = () => {
    const at = new AirTraffic(new THREE.Scene());
    for (let t = 0; t < 8; t += 0.1) at.update(0.1, AIRPORT_CENTER.x, AIRPORT_CENTER.z);
    const pl = (at as unknown as { planes: { x: number; y: number; z: number; s: number; group: THREE.Group; speed: number }[] }).planes.find((q) => q.group.visible)!;
    return { at, pl };
  };
  it('trifft einen Körper an der Position der Maschine, nicht weit davon', () => {
    const { at, pl } = run();
    expect(at.hit(pl.x, pl.y + 1, pl.z, 3)).not.toBeNull();
    expect(at.hit(pl.x + 80, pl.y, pl.z, 3)).toBeNull();
    expect(at.hit(pl.x, pl.y + 60, pl.z, 3)).toBeNull();
  });
  it('Zusammenstoß zerstört die Maschine, sie kehrt erst später zurück', () => {
    const { at, pl } = run();
    const n = at.count;
    expect(at.hit(pl.x, pl.y, pl.z, 3, true)).not.toBeNull();
    expect(at.count).toBe(n - 1);
    expect(at.hit(pl.x, pl.y, pl.z, 3)).toBeNull();
  });
  it('Bodengefahr nur für tief rollende oder fliegende Maschinen', () => {
    const { at, pl } = run();
    const y0 = airportY();
    pl.y = y0 + 60; pl.speed = 50;
    expect(at.groundHazard(pl.x, pl.z, 2)).toBe(false); // hoch oben
    pl.y = y0 + 0.12; pl.speed = 30;
    expect(at.groundHazard(pl.x, pl.z, 2)).toBe(true);
    pl.speed = 0;
    expect(at.groundHazard(pl.x, pl.z, 2)).toBe(false); // steht
  });
});
