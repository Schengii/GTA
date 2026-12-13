import { describe, expect, it } from 'vitest';
import { LIE_ANGLE, makeDowned, stepDowned } from './bikeFall';
import { VEHICLE_SPECS, Vehicle, collideVehicles } from './vehicle';

const run = (v: Vehicle, s: number) => { for (let i = 0; i < s / 0.05; i++) v.update(0.05, { throttle: 0, steer: 0, handbrake: true }, null); };
/** Auto fährt von hinten auf ein stehendes Zweirad zu. */
function crash(speed: number, spec = VEHICLE_SPECS.scooter) {
  const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), bike = new Vehicle(spec, 0, 2.7, 0);
  car.vz = speed;
  return { car, bike };
}

describe('Zweirad-Sturz', () => {
  it('kippt, rutscht in Stoßrichtung und bleibt liegen', () => {
    const d = makeDowned(0, 0, 10);
    let z = 0, last = stepDowned(d, 0.05);
    for (let i = 0; i < 60; i++) { last = stepDowned(d, 0.05); z += last.dz; }
    expect(Math.abs(last.lean)).toBeCloseTo(LIE_ANGLE);
    expect(z).toBeGreaterThan(1);
    expect(last.rest).toBe(true);
  });

  for (const spec of [VEHICLE_SPECS.scooter, VEHICLE_SPECS.bike]) it(`${spec.name}: ein Auto wirft es um und bremst dabei kaum`, () => {
    const { car, bike } = crash(10, spec);
    collideVehicles(car, bike);
    expect(bike.downed).not.toBeNull();
    expect(car.vz).toBeGreaterThan(8.5);
    const z = bike.z;
    run(bike, 3);
    expect(bike.z).toBeGreaterThan(z + 1);
  });

  it('sachtes Antippen schiebt nur', () => {
    const { car, bike } = crash(1.5);
    collideVehicles(car, bike);
    expect(bike.downed).toBeNull();
    expect(bike.vz).toBeGreaterThan(0.5);
  });

  it('das vom Spieler gefahrene Zweirad stürzt nicht', () => {
    const { car, bike } = crash(10);
    collideVehicles(car, bike, bike);
    expect(bike.downed).toBeNull();
  });

  it('über eine liegende Maschine fährt man hinweg, und sie lässt sich wieder aufstellen', () => {
    const { car, bike } = crash(10);
    collideVehicles(car, bike);
    run(bike, 3);
    car.x = bike.x; car.z = bike.z; car.vz = 8;
    collideVehicles(car, bike);
    expect(car.vz).toBe(8);
    expect(car.z).toBe(bike.z);
    bike.standUp();
    expect(bike.downed).toBeNull();
  });
});
