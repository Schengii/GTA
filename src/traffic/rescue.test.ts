import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RescueService } from './rescue';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

describe('Feuerwehr und Abschleppdienst', () => {
  it('Wrack brennt, wird gelöscht und abgeschleppt', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    expect(wreck.wrecked).toBe(true);
    vehicles.push(wreck);
    let sprays = 0;
    const rescue = new RescueService(scene, vehicles, { skip: () => false, spray: () => sprays++, smoke: () => {} });
    let extinguishedAt = -1, removedAt = -1, sawFire = false, sawTow = false;
    for (let t = 0; t < 400; t += 0.1) {
      rescue.update(0.1, 0, 0, null);
      if (wreck.burn > 100) sawFire = true;
      if (vehicles.some((v) => v.spec.name === 'Abschleppwagen')) sawTow = true;
      if (extinguishedAt < 0 && sawFire && wreck.burn === 0) extinguishedAt = t;
      if (removedAt < 0 && !vehicles.includes(wreck)) { removedAt = t; break; }
    }
    expect(sawFire).toBe(true);
    expect(sprays).toBeGreaterThan(0);
    expect(extinguishedAt).toBeGreaterThan(0);
    expect(sawTow).toBe(true);
    expect(removedAt).toBeGreaterThan(extinguishedAt);
  });

  it('übersprungene Fahrzeuge (Spielerwagen) bleiben unberührt', () => {
    const vehicles: Vehicle[] = [];
    const wreck = new Vehicle(VEHICLE_SPECS.sedan, 20, 30, 0);
    wreck.damage(1000);
    vehicles.push(wreck);
    const rescue = new RescueService(new THREE.Scene(), vehicles, { skip: (v) => v === wreck, spray: () => {}, smoke: () => {} });
    for (let t = 0; t < 30; t += 0.1) rescue.update(0.1, 0, 0, null);
    expect(rescue.active).toBe(0);
    expect(vehicles.length).toBe(1);
  });
});
