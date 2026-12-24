import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PoliceManager } from './police';
import { investigationReady } from './investigationDesk';
import type { Vehicle } from '../vehicles/vehicle';

await investigationReady; // Tatortarbeit und Absperrung werden nachgeladen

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

  it('Unbeteiligter neben den Ermittlern wird nicht verhaftet (0 Sterne)', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    let busted = 0;
    police.onBusted.push(() => busted++);
    police.report(30, 40);
    // Spieler steht direkt am Tatort neben Wagen und Beamten
    let worked = false;
    for (let t = 0; t < 60; t += 0.1) { police.update(0.1, 0, 31, 41, 0, null); worked = worked || police.officers.some((o) => o.invest); }
    expect(worked).toBe(true);
    expect(busted).toBe(0);
  });
});

describe('Absperrung am Tatort', () => {
  for (const accident of [true, false]) it(`${accident ? 'Unfallstelle' : 'Tatort'}: Beamte bauen Kegel, Baken und Band auf, bücken sich dabei und räumen nach dem Einsatz ab`, () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(scene, vehicles);
    expect(police.report(30, 40, accident)).toBe(true);
    let group: THREE.Object3D | undefined, maxPlaced = 0, full = false, crouched = false;
    const packing: number[] = [];
    for (let t = 0; t < 260; t += 0.1) {
      police.update(0.1, 0, 0, 0, 0, null);
      const n = police.investigations.list[0];
      if (n?.cordon) {
        group = group ?? n.cordon.group;
        expect(group.parent).toBe(scene);
        maxPlaced = Math.max(maxPlaced, n.cordon.placedCount);
        if (n.cordon.done && maxPlaced === n.cordon.slots.length) full = true;
        if (n.phase === 'back') packing.push(n.cordon.placedCount);
        if (!n.cordon.done && n.cops.some((o) => o.human.group.children[0].position.y < -0.05)) crouched = true;
      }
      if (police.investigations.list.length === 0) break;
    }
    expect(full).toBe(true); // vollständig aufgestellt (nicht nur auf einmal eingeblendet)
    expect(crouched).toBe(true); // Beamte bücken sich beim Abstellen
    expect(police.investigations.active).toBe(0);
    for (let i = 1; i < packing.length; i++) expect(packing[i - 1] - packing[i]).toBeLessThanOrEqual(2); // Stück für Stück eingesammelt ...
    expect(packing[packing.length - 1]).toBe(0);
    expect(group!.parent).toBeNull(); // ... und weg, bevor der Streifenwagen abfährt
  });
});

describe('Beamter von einem KI-Wagen angefahren', () => {
  it('meldet keinen Angriff (keine Sterne für den Spieler), nur das Überfahren selbst', async () => {
    const { Vehicle, VEHICLE_SPECS } = await import('../vehicles/vehicle');
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    let hurt = 0, runOver = 0;
    police.onOfficerHurt.push(() => hurt++);
    police.onRunOver.push(() => runOver++);
    police.report(30, 40);
    for (let t = 0; t < 60 && !police.officers.some((o) => o.invest); t += 0.1) police.update(0.1, 0, 0, 0, 0, null);
    const o = police.officers.find((q) => q.invest)!;
    expect(o).toBeDefined();
    const car = new Vehicle(VEHICLE_SPECS.sedan, o.x, o.z, 0);
    car.aiControlled = true; car.vz = 10; car.sync(); car.group.position.y = o.human.group.position.y;
    vehicles.push(car);
    police.update(0.05, 0, 0, 0, 0, null);
    expect(runOver).toBeGreaterThanOrEqual(1); // beide Beamte stehen dicht beieinander
    expect(hurt).toBe(0);
    expect(o.state).toBe('down');
  });
});
