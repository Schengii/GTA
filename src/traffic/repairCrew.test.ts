import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RepairCrew, CREW_DELAY } from './repairCrew';
import type { Vehicle } from '../vehicles/vehicle';

describe('Bautrupp', () => {
  it('richtet eine umgefahrene Laterne erst nach der Wartezeit wieder auf und räumt danach alles ab', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    let restored = 0, sparks = 0, sawTruck = false, sawWorkers = false, restoredAt = -1;
    const crew = new RepairCrew(scene, vehicles, { spark: () => sparks++ });
    crew.report(60, 40, () => { restored++; });
    let t = 0;
    for (; t < 300; t += 0.1) {
      crew.update(0.1, 0, 0, null);
      if (vehicles.some((v) => v.spec.name === 'Baustellenwagen')) sawTruck = true;
      if (crew.active && crew.active.workers.length > 0) sawWorkers = true;
      if (restored && restoredAt < 0) restoredAt = t;
      if (restored && !crew.active && sawTruck) break;
    }
    expect(restoredAt).toBeGreaterThan(CREW_DELAY);
    expect(restored).toBe(1);
    expect(sawTruck).toBe(true);
    expect(sawWorkers).toBe(true);
    expect(sparks).toBeGreaterThan(0);
    expect(crew.active).toBeNull();
    expect(vehicles.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });

  it('Aufträge in Spielerferne werden nach langer Zeit stillschweigend erledigt', () => {
    const scene = new THREE.Scene();
    let restored = 0;
    const crew = new RepairCrew(scene, [], { spark: () => {} });
    crew.report(5000, 5000, () => { restored++; });
    for (let t = 0; t < 500; t += 1) crew.update(1, 0, 0, null);
    expect(restored).toBe(1);
    expect(scene.children.length).toBe(0);
  });
});
