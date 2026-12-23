import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SPIKE_AHEAD, SPIKE_COOLDOWN, SPIKE_FLIGHT, SpikeStrips, onStrip, planSpiker } from './spikeStrips';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

const dir = { x: 0, z: 1 };

describe('planSpiker', () => {
  it('wählt erst ab 4 Sternen, bei zügiger Fahrt und ohne Pause', () => {
    const cops = [{ x: 3, z: 110 }];
    expect(planSpiker(3, 0, { x: 0, z: 0 }, dir, 20, cops)).toBeNull();
    expect(planSpiker(4, 5, { x: 0, z: 0 }, dir, 20, cops)).toBeNull();
    expect(planSpiker(4, 0, { x: 0, z: 0 }, dir, 3, cops)).toBeNull();
    expect(planSpiker(4, 0, { x: 0, z: 0 }, null, 20, cops)).toBeNull();
    expect(planSpiker(4, 0, { x: 0, z: 0 }, dir, 20, cops)).toBe(cops[0]);
  });
  it('braucht einen Streifenwagen weit genug vor dem Spieler, nicht daneben oder dahinter', () => {
    expect(planSpiker(5, 0, { x: 0, z: 0 }, dir, 20, [{ x: 0, z: -40 }, { x: 4, z: 15 }, { x: 90, z: 100 }, { x: 0, z: 400 }])).toBeNull();
    expect(planSpiker(5, 0, { x: 0, z: 0 }, dir, 20, [{ x: 0, z: 60 }, { x: 2, z: 115 }])!.z).toBe(115); // der nähere zu 110 m
  });
});

describe('Band-Lage', () => {
  it('onStrip: quer zur Fahrtrichtung, Länge und Breite', () => {
    const s = { x: 0, z: 10, dx: 0, dz: 1 };
    expect(onStrip(s, 3, 10)).toBe(true); // 3 m seitlich, auf dem Band
    expect(onStrip(s, 5, 10)).toBe(false); // jenseits der halben Länge
    expect(onStrip(s, 0, 11.5)).toBe(false); // vor dem Band
    const diag = { x: 0, z: 0, dx: 1, dz: 0 }; // Fahrt nach +x: Band liegt entlang z
    expect(onStrip(diag, 0, 3)).toBe(true);
    expect(onStrip(diag, 3, 0)).toBe(false);
  });
});

describe('SpikeStrips', () => {
  it('Wurf, Landung, Reifen platt: sichtbar und wirksam, später wieder voll', () => {
    const scene = new THREE.Scene(), strips = new SpikeStrips(scene);
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0); // Fahrt nach +z
    car.vz = 20;
    let thrown = 0, hit = 0;
    strips.onThrow.push(() => thrown++); strips.onHit.push((_v, n) => { hit += n; });
    strips.update(SPIKE_COOLDOWN, 3, [car], () => false); // Pause läuft ab
    expect(strips.ready).toBe(true);
    strips.throwFrom({ x: 3, z: SPIKE_AHEAD - 8, y: 1.4 }, { x: 0, z: SPIKE_AHEAD, dx: 0, dz: 1 });
    strips.update(0.01, 5, [car], () => false);
    expect(strips.ready).toBe(false); // Pause nach dem Wurf
    expect(thrown).toBe(1);
    expect(strips.strips[0].t).toBeLessThan(SPIKE_FLIGHT); // noch in der Luft: trifft nichts
    expect(strips.strips[0].group.position.y).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) strips.update(0.05, 5, [car], () => false);
    expect(strips.strips[0].group.position.y).toBeLessThan(0.1); // gelandet
    expect(hit).toBe(0); // der Wagen ist noch weit weg
    car.z = SPIKE_AHEAD - (car.wheelWorld(0).z - car.z); car.vz = 20; // ein Radpaar steht auf dem Band
    strips.update(0.05, 5, [car], () => false);
    expect(hit).toBeGreaterThan(0);
    expect(car.flatCount).toBe(hit);
    expect(car.flat).toBeGreaterThan(0);
    // sichtbar platt: Räder werden kleiner, Karosserie sackt ab
    for (let i = 0; i < 40; i++) car.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, null);
    const wheel = (car as unknown as { spinners: THREE.Mesh[] }).spinners.find((_, i) => (car as unknown as { tireHit: boolean[] }).tireHit[i])!;
    const intact = (car as unknown as { spinners: THREE.Mesh[] }).spinners.find((_, i) => !(car as unknown as { tireHit: boolean[] }).tireHit[i]);
    const low = (m: THREE.Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.min.y * m.scale.y; };
    expect(car.wheelLook((car as unknown as { tireHit: boolean[] }).tireHit.indexOf(true))).toBe('flat');
    if (intact) expect(low(wheel)).toBeGreaterThan(low(intact) + 0.05);
    // dasselbe Band trifft einen Wagen nicht zweimal
    const n = car.flatCount;
    strips.update(0.05, 5, [car], () => false);
    expect(car.flatCount).toBe(n);
    // Luft wird später wieder voll (Reifen gewechselt)
    car.flat = 0;
    for (let i = 0; i < 120; i++) car.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, null);
    expect(car.flatCount).toBe(0);
  });
  it('Polizeiwagen und Fahrzeuge ohne Fahrt bleiben heil; ohne Sterne verschwindet das Band', () => {
    const scene = new THREE.Scene(), strips = new SpikeStrips(scene);
    const cop = new Vehicle(VEHICLE_SPECS.sedan, 0, SPIKE_AHEAD, 0); cop.vz = 20;
    const parked = new Vehicle(VEHICLE_SPECS.sedan, 0, SPIKE_AHEAD, 0);
    strips.throwFrom({ x: 3, z: SPIKE_AHEAD - 5 }, { x: 0, z: SPIKE_AHEAD, dx: 0, dz: 1 });
    for (let i = 0; i < 20; i++) strips.update(0.05, 4, [cop, parked], (v) => v === cop);
    expect(cop.flatCount + parked.flatCount).toBe(0);
    for (let i = 0; i < 200; i++) strips.update(0.05, 0, [], () => false);
    expect(strips.strips.length).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});

describe('Reifen platt: Rad und Karosserie bleiben über der Fahrbahn', () => {
  it('kein Rad sinkt unter die Fahrbahn, auch mit vier platten Reifen', () => {
    for (const hit of [(x: number) => x > 0, () => true]) {
      const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
      car.puncture((x) => hit(x));
      for (let i = 0; i < 60; i++) car.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, null);
      car.group.updateMatrixWorld(true);
      const spinners = (car as unknown as { spinners: THREE.Object3D[] }).spinners;
      expect(car.flatCount).toBeGreaterThan(0);
      for (const w of spinners) {
        const box = new THREE.Box3().setFromObject(w);
        expect(box.min.y).toBeGreaterThan(-0.03); // Unterkante höchstens ein paar Zentimeter unter der Fahrbahn
      }
    }
  });
  it('zieht zur Seite der platten Räder', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    expect(car.flatPull).toBe(0);
    car.puncture((x) => x > 0);
    expect(car.flatPull).toBeGreaterThan(0);
    const other = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    other.puncture((x) => x < 0);
    expect(other.flatPull).toBeLessThan(0);
  });
});
