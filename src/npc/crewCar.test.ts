import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PoliceManager, CREW_PER_CAR, RECALL_DIST } from './police';
import type { Vehicle } from '../vehicles/vehicle';

function setup() {
  const vehicles: Vehicle[] = [];
  const police = new PoliceManager(new THREE.Scene(), vehicles);
  const car = police.makeCopCar(55, 55, 0);
  police.cops.push(car);
  /** Spieler steht 12 m vor dem Wagen. */
  const step = (sec: number, tx = 55, tz = 67, speed = 0, stars = 3) => { for (let t = 0; t < sec; t += 0.05) police.update(0.05, stars, tx, tz, speed, null); };
  const crew = () => police.officers.filter((o) => o.car === car.vehicle);
  return { police, car, step, crew };
}

describe('Streifenwagen ohne Fahrer', () => {
  // ohne zufällige Fußstreifen, die sonst die Obergrenze belegen (dann bliebe ein Beamter als Fahrer sitzen)
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.99); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('steht, solange Beamte draußen sind, und fährt erst nach dem Einsteigen weiter', () => {
    const { car, step, crew } = setup();
    step(3);
    expect(crew().length).toBe(CREW_PER_CAR);
    const at = { x: car.vehicle.x, z: car.vehicle.z };
    step(0.5, 55, 55 + RECALL_DIST + 20, 6); // Spieler läuft davon
    expect(Math.hypot(car.vehicle.x - at.x, car.vehicle.z - at.z)).toBeLessThan(0.5);
    step(16, 55, 55 + RECALL_DIST + 40, 6);
    expect(crew().length).toBe(0);
    expect(Math.hypot(car.vehicle.x - at.x, car.vehicle.z - at.z)).toBeGreaterThan(3);
  });

  it('bleibt stehen, wenn beide Beamten tot sind', () => {
    const { police, car, step, crew } = setup();
    step(3);
    for (const o of crew()) police.damageOfficer(o, 999);
    const at = { x: car.vehicle.x, z: car.vehicle.z };
    step(10, 55, 200, 12);
    expect(police.cops).not.toContain(car);
    expect(car.vehicle.aiControlled).toBe(false);
    expect(Math.hypot(car.vehicle.x - at.x, car.vehicle.z - at.z)).toBeLessThan(0.5);
  });
});
