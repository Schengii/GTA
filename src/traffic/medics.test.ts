import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { MedicService } from './medics';
import { PedestrianManager } from '../npc/pedestrians';
import type { Vehicle } from '../vehicles/vehicle';

describe('Rettungsdienst', () => {
  it('Schwer verletzte bleiben liegen, der Rettungswagen bringt sie ins Krankenhaus', () => {
    const scene = new THREE.Scene();
    const peds = new PedestrianManager(scene, 2);
    for (let t = 0; t < 1.5; t += 0.1) peds.update(0.1, 55, 55, []);
    const p = peds.peds[0];
    expect(peds.damage(p, 31, 1, 0, { anger: 0 })).toBe("hit"); // 4 Leben übrig
    expect(p.injured).toBe(true);
    for (let t = 0; t < 20; t += 0.1) peds.update(0.1, 55, 55, []);
    expect(p.state).toBe('down'); // steht nicht von selbst auf
    const vehicles: Vehicle[] = [];
    const hospital = { x: p.x + 120, z: p.z };
    const svc = new MedicService(scene, vehicles, peds, { hospitals: () => [hospital] });
    let amb = false;
    for (let t = 0; t < 400; t += 0.1) {
      peds.update(0.1, p.x, p.z, vehicles);
      svc.update(0.1, p.x, p.z, null);
      if (vehicles.some((v) => v.spec.name === 'Krankenwagen')) amb = true;
      if (svc.patients.length) break;
    }
    expect(amb).toBe(true);
    expect(peds.peds.includes(p)).toBe(false); // eingeladen
    expect(svc.patients.length).toBe(1);
    expect(svc.patientsAt(hospital.x, hospital.z).length).toBe(1);
    expect(svc.takePatient(hospital.x, hospital.z)).toBe(true);
    expect(svc.patients.length).toBe(0);
  });
});
