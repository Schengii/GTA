import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PoliceManager } from './police';
import type { Vehicle } from '../vehicles/vehicle';

describe('Tatortarbeit', () => {
  it('Streifenwagen fährt zum Tatort, Beamte ermitteln, danach fahren sie weg', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    expect(police.report(30, 40)).toBe(true);
    expect(police.report(35, 45)).toBe(false); // gleicher Tatort
    const car = vehicles[0];
    expect(car).toBeDefined();
    let workers = 0, kneeled = false;
    for (let t = 0; t < 200; t += 0.1) {
      police.update(0.1, 0, 0, 0, 0, null);
      workers = Math.max(workers, police.officers.filter((o) => o.invest).length);
      if (police.investigations.list.length === 0) break;
    }
    expect(workers).toBe(2);
    expect(police.investigations.active).toBe(0);
    expect(police.officers.length).toBe(0); // wieder eingestiegen
    expect(police.cops.some((c) => c.vehicle === car)).toBe(true); // fährt als Streife zurück
    void kneeled;
  });

  it('gestohlener Einsatzwagen beendet den Einsatz', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    police.report(30, 40);
    expect(police.release(vehicles[0])).toBe(true);
    expect(police.investigations.active).toBe(0);
  });
});
