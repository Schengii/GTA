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

  it('zwei Arbeiter tragen Schranken, Schild und Werkzeug heran, richten den Mast nach und nach auf und verstauen alles wieder', () => {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [], mast = { lift: 0, dx: 1, dz: 0 };
    let restored = 0, down = 0, held = 0, steps = 0, last = 0;
    const crew = new RepairCrew(scene, vehicles, { spark: () => {} });
    crew.report(60, 40, () => { restored++; }, mast);
    for (let t = 0, seen = false; t < 300; t += 0.05) {
      crew.update(0.05, 0, 0, null);
      const a = crew.active;
      if (a) seen = true; else if (seen) break;
      if (!a) continue;
      down = Math.max(down, a.gear.filter((g) => g.state === 'down').length);
      held = Math.max(held, a.gear.filter((g) => g.state === 'held').length);
      if (a.phase === 'setup') expect(a.t).toBeLessThan(45); // nicht nur durch die Frist fertig
      expect(mast.lift - last).toBeLessThan(0.1); // ruckfrei
      if (mast.lift > last) steps++;
      last = mast.lift;
      if (!restored) expect(a.phase === 'work' || mast.lift === 0).toBe(true);
    }
    expect(restored).toBe(1);
    expect(down).toBe(6); // vier Schranken, Schild, Werkzeugkiste
    expect(held).toBeGreaterThanOrEqual(3);
    expect(steps).toBeGreaterThan(20);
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
