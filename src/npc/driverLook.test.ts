import { describe, expect, it } from 'vitest';
import { LOOKS, driverLookFor } from './driverLook';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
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
  });
  it('gewöhnliche Autos haben zufällige Zivilisten', () => {
    const shirts = new Set(Array.from({ length: 40 }, () => driverLookFor(VEHICLE_SPECS.sedan).shirt));
    expect(shirts.size).toBeGreaterThan(2);
  });
});
