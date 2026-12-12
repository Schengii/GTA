import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TUNE_LOOK_NAME, aeroSpots, applyTuneLook, buildTuneLook } from './tuneLook';
import { carShape } from './carBody';
import { vanShape } from './heavyBody';
import { VEHICLE_SPECS } from './vehicle';

const spec = VEHICLE_SPECS.sedan;
const count = (e: number, a: number, r: number) => buildTuneLook(spec, { engine: e, armor: a, tires: r }).children.length;

describe('Sichtbares Tuning', () => {
  it('ohne Tuning keine Teile, mit jeder Stufe mehr', () => {
    expect(count(0, 0, 0)).toBe(0);
    expect(count(1, 0, 0)).toBeLessThan(count(2, 0, 0));
    expect(count(2, 0, 0)).toBeLessThan(count(3, 0, 0));
    expect(count(0, 1, 0)).toBeLessThan(count(0, 2, 0));
    expect(count(0, 0, 1)).toBeGreaterThan(0);
    expect(count(0, 0, 2)).toBe(count(0, 0, 1));
    expect(count(0, 0, 3)).toBe(count(0, 0, 2) + 1); // Unterbodenlicht
  });
  it('Motorrad, Bus, Panzer und Boot bekommen nichts', () => {
    for (const kind of ['bike', 'bus', 'tank', 'boat'] as const) expect(buildTuneLook({ ...spec, kind }, { engine: 3, armor: 3, tires: 3 }).children.length).toBe(0);
  });
  it('Neu anwenden ersetzt die alte Gruppe', () => {
    const car = new THREE.Group();
    applyTuneLook(car, spec, { engine: 3, armor: 0, tires: 0 });
    const n = car.getObjectByName(TUNE_LOOK_NAME)!.children.length;
    applyTuneLook(car, spec, { engine: 1, armor: 0, tires: 0 });
    expect(car.children.filter((c) => c.name === TUNE_LOOK_NAME)).toHaveLength(1);
    expect(car.getObjectByName(TUNE_LOOK_NAME)!.children.length).toBeLessThan(n);
    applyTuneLook(car, spec, { engine: 0, armor: 0, tires: 0 });
    expect(car.getObjectByName(TUNE_LOOK_NAME)).toBeUndefined();
  });
  it('Teile liegen am Fahrzeug: Rohre hinten, Rammbügel vorn', () => {
    const g = buildTuneLook(spec, { engine: 1, armor: 2, tires: 0 });
    expect(g.children.some((c) => c.position.z < -spec.length / 2)).toBe(true);
    expect(g.children.some((c) => c.position.z > spec.length / 2)).toBe(true);
  });
  it('steiles Heck und Kastenwagen tragen den Flügel auf dem Dach, Stufenheck auf dem Kofferraum', () => {
    for (const k of ['hatch', 'wagon', 'suv'] as const) {
      expect(aeroSpots(VEHICLE_SPECS[k])!.wing).toMatchObject({ roof: true, y: carShape(VEHICLE_SPECS[k]).roofY });
    }
    expect(aeroSpots(VEHICLE_SPECS.van)!.wing).toMatchObject({ roof: true, y: vanShape(VEHICLE_SPECS.van).roof });
    for (const k of ['sedan', 'sport', 'taxi', 'muscle', 'pickup'] as const) expect(aeroSpots(VEHICLE_SPECS[k])!.wing.roof).toBe(false);
  });
  it('die Lufthutze liegt vor der Frontscheibe und vor der Nase', () => {
    for (const k of ['sedan', 'sport', 'hatch', 'wagon', 'suv', 'pickup', 'muscle'] as const) {
      const { z, len } = aeroSpots(VEHICLE_SPECS[k])!.scoop, s = VEHICLE_SPECS[k];
      expect(z - len / 2).toBeGreaterThanOrEqual(carShape(s).zWinFoot - 1e-6);
      expect(z + len / 2).toBeLessThan(s.length / 2);
      expect(len).toBeGreaterThan(0.2);
    }
  });
  it('LKW, Wohnmobil und Militärmodelle bekommen weder Flügel noch Hutze', () => {
    for (const k of ['truck', 'firetruck', 'garbage', 'camper', 'jeep', 'apc'] as const) expect(aeroSpots(VEHICLE_SPECS[k])).toBeNull();
  });
});
