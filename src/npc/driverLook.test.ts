import { describe, expect, it } from 'vitest';
import { LOOKS, driverLookFor } from './driverLook';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { POLICE_SPEC } from './police';
import { BANKVAN_SPEC, JEWELVAN_SPEC } from '../traffic/trafficManager';
import { WORK_SPEC } from '../traffic/repairCrew';
import { TOW_SPEC } from '../traffic/rescue';

describe('Fahrer gehören zum Fahrzeug', () => {
  it('Einsatz- und Arbeitsfahrzeuge haben ihre Berufsfigur', () => {
    expect(driverLookFor(POLICE_SPEC).shirt).toBe(LOOKS.police.shirt);
    expect(driverLookFor(VEHICLE_SPECS.ambulance).shirt).toBe(LOOKS.ambulance.shirt);
    expect(driverLookFor(VEHICLE_SPECS.firetruck).shirt).toBe(LOOKS.fire.shirt);
    expect(driverLookFor(VEHICLE_SPECS.garbage).shirt).toBe(LOOKS.works.shirt);
    expect(driverLookFor(WORK_SPEC).shirt).toBe(LOOKS.works.shirt);
    expect(driverLookFor(TOW_SPEC).shirt).toBe(LOOKS.tow.shirt);
    expect(driverLookFor(BANKVAN_SPEC).shirt).toBe(LOOKS.guard.shirt);
    expect(driverLookFor(JEWELVAN_SPEC).shirt).toBe(LOOKS.guard.shirt);
    for (const k of ['tank', 'jeep', 'apc'] as const) expect(driverLookFor(VEHICLE_SPECS[k]).shirt).toBe(LOOKS.army.shirt);
    expect(driverLookFor(VEHICLE_SPECS.bike).shirt).toBe(LOOKS.rider.shirt);
    expect(driverLookFor(VEHICLE_SPECS.taxi).shirt).toBe(LOOKS.taxi.shirt);
  });
  it('gewöhnliche Autos haben zufällige Zivilisten', () => {
    const shirts = new Set(Array.from({ length: 40 }, () => driverLookFor(VEHICLE_SPECS.sedan).shirt));
    expect(shirts.size).toBeGreaterThan(2);
  });
});

describe('Fahrertür und Einstiegspunkt', () => {
  it('Lieferwagen und Lkw haben die Tür weit vorn, Pkw nahe der Mitte, Motorrad keine', () => {
    const z = (k: keyof typeof VEHICLE_SPECS) => new Vehicle(VEHICLE_SPECS[k], 0, 0, 0).doorZ;
    expect(z('van')).toBeGreaterThan(1);
    expect(z('truck')).toBeGreaterThan(z('van'));
    expect(Math.abs(z('sedan'))).toBeLessThan(1.6);
    expect(z('bike')).toBe(0);
  });
  it('doorPoint liegt neben der Tür: links bei Fahrtrichtung +z ist +x, vorn bei +z', () => {
    const v = new Vehicle(VEHICLE_SPECS.van, 10, 20, 0);
    const p = v.doorPoint(1);
    expect(p.x).toBeCloseTo(10 + v.spec.width / 2 + 1, 5);
    expect(p.z).toBeCloseTo(20 + v.doorZ, 5);
    const q = new Vehicle(VEHICLE_SPECS.van, 10, 20, Math.PI / 2).doorPoint(1); // Fahrtrichtung +x: links ist -z, vorn +x
    expect(q.x).toBeCloseTo(10 + v.doorZ, 5);
    expect(q.z).toBeCloseTo(20 - (v.spec.width / 2 + 1), 5);
  });
});
