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

describe('Unfallstelle', () => {
  it('Beamte stellen Leitkegel auf und räumen sie nach dem Einsatz wieder weg', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(scene, vehicles);
    expect(police.report(30, 40, true)).toBe(true);
    let coneGroup: THREE.Object3D | undefined, coneSeen = false;
    for (let t = 0; t < 200; t += 0.1) {
      police.update(0.1, 0, 0, 0, 0, null);
      coneGroup = coneGroup ?? police.investigations.list.find((n) => n.cones)?.cones;
      if (coneGroup && !coneSeen) expect(coneGroup.parent).toBe(scene);
      coneSeen = coneSeen || police.investigations.list.some((n) => !!n.cones);
      if (police.investigations.list.length === 0) break;
    }
    expect(coneSeen).toBe(true);
    expect(police.investigations.active).toBe(0);
    expect(coneGroup!.children.length).toBe(24); // 8 Kegel mit je 3 Teilen
    expect(coneGroup!.parent).toBeNull(); // nach dem Einsatz weggeräumt
  });
  it('Einsatz bei einem Verbrechen stellt keine Kegel auf', () => {
    const police = new PoliceManager(new THREE.Scene(), []);
    police.report(30, 40);
    for (let t = 0; t < 60; t += 0.1) police.update(0.1, 0, 0, 0, 0, null);
    expect(police.investigations.list.every((n) => !n.cones)).toBe(true);
  });
});
