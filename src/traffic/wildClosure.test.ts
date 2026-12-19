import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { CountryTraffic, JAM_HONK_AFTER } from './countryTraffic';
import { DETOUR_MIN, detourCrossing, inStretch, mergeStretches, roadAt, stretchEnds, stretchesFor, wildClosure } from './wildClosure';

const X = ROAD_OFFSET, Z0 = 3000; // Nord-Süd-Landstraße weit im Umland

describe('Sperrung auf Landstraßen', () => {
  it('zwei Wracks hintereinander auf der Straße sperren sie zwischen den Wracks plus Abstand', () => {
    expect(roadAt(X + 1, Z0)).not.toBeNull();
    const s = stretchesFor([{ x: X + 1, z: Z0 }, { x: X - 1, z: Z0 + 40 }]);
    expect(s.length).toBe(1);
    expect(s[0].alongX).toBe(false);
    expect(s[0].from).toBeLessThan(Z0 - 60);
    expect(s[0].to).toBeGreaterThan(Z0 + 100);
    expect(inStretch(s[0], X, Z0 + 20)).toBe(true);
    expect(inStretch(s[0], X + 30, Z0 + 20)).toBe(false); // abseits der Fahrbahn
  });
  it('ein einzelnes Wrack sperrt nicht, außer es gehört zur Großschadenslage; weit auseinander liegende Wracks bilden keine Gruppe', () => {
    expect(stretchesFor([{ x: X, z: Z0 }]).length).toBe(0);
    expect(stretchesFor([{ x: X, z: Z0, force: true }]).length).toBe(1);
    expect(stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 300 }]).length).toBe(0);
    expect(stretchesFor([{ x: X + 40, z: Z0 }, { x: X + 40, z: Z0 + 10 }]).length).toBe(0); // im Gelände, nicht auf der Straße
  });
  it('ein bestehender Abschnitt bleibt, solange ein Wrack darin liegt, und wächst mit neuen Wracks', () => {
    const a = stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 30 }]);
    const stay = mergeStretches(a, [], [{ x: X, z: Z0 + 30 }]);
    expect(stay).toEqual(a);
    expect(mergeStretches(a, [], [])).toEqual([]);
    const grown = mergeStretches(a, stretchesFor([{ x: X, z: Z0 + 50 }, { x: X, z: Z0 + 90 }]), [{ x: X, z: Z0 + 30 }, { x: X, z: Z0 + 50 }, { x: X, z: Z0 + 90 }]);
    expect(grown.length).toBe(1);
    expect(grown[0].to).toBeGreaterThan(a[0].to);
    expect(grown[0].from).toBe(a[0].from);
  });
  it('Zufahrten stehen an beiden Enden und schauen in die Sperre', () => {
    const [s] = stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 30 }]);
    const [a, b] = stretchEnds(s);
    expect(a.dz).toBe(1); expect(b.dz).toBe(-1);
    expect(a.z).toBe(s.from); expect(b.z).toBe(s.to);
  });
  it('Umleitung an der letzten Kreuzung mit Mindestabstand vor der Sperre', () => {
    const entry = ROAD_OFFSET + 5 * WILD_ROAD_SPACING + 100;
    const c = detourCrossing(ROAD_OFFSET + 3.2 * WILD_ROAD_SPACING, 1, entry)!;
    expect(c).toBe(ROAD_OFFSET + 4 * WILD_ROAD_SPACING);
    expect(entry - c).toBeGreaterThanOrEqual(DETOUR_MIN);
    expect(detourCrossing(ROAD_OFFSET + 5.05 * WILD_ROAD_SPACING, 1, entry)).toBeNull(); // nächste Kreuzung hinter der Sperre
    expect(detourCrossing(ROAD_OFFSET + 6 * WILD_ROAD_SPACING, -1, ROAD_OFFSET + 5 * WILD_ROAD_SPACING - 100)).toBe(ROAD_OFFSET + 5 * WILD_ROAD_SPACING);
  });
});

describe('Überlandverkehr bei Sperrung', () => {
  let restore = () => {};
  afterEach(() => { restore(); wildClosure.stretches = []; });
  it('kein Auto fährt in die gesperrte Strecke ein; sie biegen ab oder wenden', () => {
    restore = seedRandom(11);
    const [s] = stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 40 }]);
    wildClosure.stretches = [s];
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
    const traffic = new CountryTraffic(scene, vehicles, 14);
    // ein Auto kommt aus dem Süden auf die Sperre zu
    const v = new Vehicle(VEHICLE_SPECS.sedan, X + 2.5, s.from - 260, 0);
    v.aiControlled = true; v.vx = 0; v.vz = 16; vehicles.push(v); scene.add(v.group);
    (traffic as unknown as { drivers: unknown[] }).drivers.push({ vehicle: v, alongZ: true, sign: 1, cruise: 20, line: X, lane: 2.5 });
    let inside = 0;
    for (let t = 0; t < 120; t += 0.1) {
      traffic.update(0.1, X, Z0 - 600, null, []);
      for (const o of vehicles) if (!o.wrecked && inStretch(s, o.x, o.z)) inside++;
    }
    expect(inside).toBe(0);
  });
  it('wer vor der Sperre im Stau steht, hupt nach einer Weile, aber nicht sofort und nicht ohne Sperre', () => {
    const run = (withStretch: boolean) => {
      const [s] = stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 40 }]);
      wildClosure.stretches = withStretch ? [s] : [];
      const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
      const traffic = new CountryTraffic(scene, vehicles, 14), horns: number[] = [];
      traffic.onHorn = () => horns.push(t);
      const front = new Vehicle(VEHICLE_SPECS.sedan, X - 2.5, Z0 - 600, 0); // steht quer im Weg (Pannenwagen)
      const beside = new Vehicle(VEHICLE_SPECS.sedan, X + 2.5, Z0 - 600, 0); // Gegenspur ebenfalls zu, sonst fährt er vorbei
      const v = new Vehicle(VEHICLE_SPECS.sedan, X - 2.5, Z0 - 615, 0);
      v.aiControlled = true; vehicles.push(front, beside, v); scene.add(front.group, v.group);
      (traffic as unknown as { drivers: unknown[] }).drivers.push({ vehicle: v, alongZ: true, sign: 1, cruise: 20, line: X, lane: 2.5 });
      let t = 0;
      for (; t < 80; t += 0.1) { front.vx = front.vz = 0; traffic.update(0.1, X, Z0 - 700, null, []); }
      return horns;
    };
    const horns = run(true);
    expect(horns.length).toBeGreaterThanOrEqual(1);
    expect(horns[0]).toBeGreaterThanOrEqual(JAM_HONK_AFTER);
    expect(run(false)).toEqual([]);
  });
  it('nach langem Stau steigt mancher Fahrer aus und steigt bei Freigabe der Strecke wieder ein', () => {
    const [s] = stretchesFor([{ x: X, z: Z0 }, { x: X, z: Z0 + 40 }]);
    let exited = 0;
    for (let k = 0; k < 9 && exited === 0; k++) {
      wildClosure.stretches = [s];
      const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
      const traffic = new CountryTraffic(scene, vehicles, 14);
      const front = new Vehicle(VEHICLE_SPECS.sedan, X - 2.5, Z0 - 600 - k * 0.7, 0);
      const beside = new Vehicle(VEHICLE_SPECS.sedan, X + 2.5, Z0 - 600 - k * 0.7, 0);
      const v = new Vehicle(VEHICLE_SPECS.sedan, X - 2.5, Z0 - 615 - k * 0.7, 0);
      v.aiControlled = true; vehicles.push(front, beside, v); scene.add(front.group, v.group);
      const drivers = (traffic as unknown as { drivers: { out?: unknown }[] }).drivers;
      drivers.push({ vehicle: v, alongZ: true, sign: 1, cruise: 20, line: X, lane: 2.5 } as never);
      const before = scene.children.length;
      for (let t = 0; t < 60; t += 0.1) { front.vx = front.vz = 0; traffic.update(0.1, X, Z0 - 700, null, []); }
      if (!drivers[0].out) continue;
      exited++;
      expect(scene.children.length).toBe(before + 1); // die Figur steht in der Szene
      wildClosure.stretches = [];
      traffic.update(0.1, X, Z0 - 700, null, []);
      expect(drivers[0].out).toBeUndefined();
      expect(scene.children.length).toBe(before);
    }
    expect(exited).toBeGreaterThan(0);
  });
});
