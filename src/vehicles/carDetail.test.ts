import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { blenderCar, carGeometries, profiledCar } from './carBody';
import { CarDetail, GLYPHS, occupants, plateText, type DetailCar } from './carDetail';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';

const ME = { shirt: 1, skin: 2, hair: 3 };
const car = (spec: VehicleSpec, ai = true) => { const v = new Vehicle(spec, 12, 34, 0); v.aiControlled = ai; return v; };
const cars = Object.values(VEHICLE_SPECS).filter((s) => profiledCar(s as VehicleSpec)) as VehicleSpec[];
const wear = (v: Vehicle) => (v as unknown as { wear: { hurt: { value: THREE.Vector4 } } }).wear.hurt.value;

describe('Karosserie (carBody)', () => {
  it('alle Pkw: gültige Zahlen, im Maß der Spezifikation, ohne Räder höchstens 4600 Dreiecke, aus Blender 13000 (Feinheiten und Reste extra)', () => {
    for (const s of cars) {
      const g = carGeometries(s);
      let tris = 0;
      const box = new THREE.Box3();
      for (const p of g.parts) {
        const a = p.g.attributes.position.array, n = p.g.attributes.normal.array;
        expect(a.every(Number.isFinite) && n.every(Number.isFinite), `${s.name} ${p.mat}`).toBe(true);
        if (!/[+!~]$/.test(p.part ?? '')) tris += a.length / 9;
        p.g.computeBoundingBox(); box.union(p.g.boundingBox!);
      }
      expect(tris, s.name).toBeLessThan(blenderCar(s) ? 13_000 : 4600);
      expect(box.max.z, s.name).toBeLessThan(s.length / 2 + 0.12);
      expect(box.min.z, s.name).toBeGreaterThan(-s.length / 2 - 0.16);
      expect(box.max.x, s.name).toBeLessThan(s.width / 2 + 0.16); // Außenspiegel
      expect(box.min.y, s.name).toBeGreaterThan(0.15); // Bodenfreiheit unter Ölwanne und Auspuff
    }
  });
  it('jedes Modell hat Scheiben, Scheinwerfer, Rückleuchten, zwei Kennzeichen und Platz für den Fahrer', () => {
    for (const s of cars) {
      const g = carGeometries(s), mats = g.parts.map((p) => p.mat);
      for (const m of ['paint', 'glass', 'head', 'tail']) expect(mats, s.name).toContain(m);
      expect(g.plates.map((p) => p.rear)).toEqual([false, true]);
      expect(g.seat.s, s.name).toBeGreaterThan(0.7);
      expect(g.blink).toHaveLength(2);
    }
  });
  it('Fronten unterscheiden sich je Modell', () => {
    const head = (s: VehicleSpec) => { const b = carGeometries(s).parts.find((p) => p.mat === 'head')!.g; b.computeBoundingBox(); const v = b.boundingBox!; return [v.max.x / s.width, v.max.y - v.min.y].map((q) => q.toFixed(2)).join(); };
    expect(new Set([VEHICLE_SPECS.sedan, VEHICLE_SPECS.hatch, VEHICLE_SPECS.suv, VEHICLE_SPECS.sport, VEHICLE_SPECS.muscle, VEHICLE_SPECS.cabrio].map((s) => head(s as VehicleSpec))).size).toBe(6);
  });
});

describe('Schaden am Lack', () => {
  it('ein neuer Wagen ist heil, ein Frontalaufprall verbeult nur vorn, Reparatur glättet alles', () => {
    const v = car(VEHICLE_SPECS.sedan);
    expect(wear(v).toArray()).toEqual([0, 0, 0, 0]);
    v.hit = { x: 0, z: 1 }; v.damage(30); // Fahrtrichtung +z
    expect(wear(v).x).toBeGreaterThan(0.5);
    expect([wear(v).y, wear(v).z, wear(v).w]).toEqual([0, 0, 0]);
    v.hit = { x: 1, z: 0 }; v.damage(10);
    expect(wear(v).z).toBeGreaterThan(0.1);
    expect(wear(v).w).toBe(0);
    v.repair();
    expect(wear(v).toArray()).toEqual([0, 0, 0, 0]);
  });
  it('Schaden ohne Richtung (Schüsse) verteilt sich rundum', () => {
    const v = car(VEHICLE_SPECS.sedan);
    v.damage(20);
    expect(new Set(wear(v).toArray()).size).toBe(1);
    expect(wear(v).x).toBeGreaterThan(0);
  });
});

describe('Fahrer und Kennzeichen', () => {
  it('Kennzeichen: acht druckbare Zeichen, stabil, Behörden ohne Buchstabenpaar', () => {
    for (let t = 0; t < 5000; t += 37) {
      const s = plateText(t);
      expect(s).toHaveLength(8);
      expect([...s].every((c) => GLYPHS.includes(c))).toBe(true);
      expect(plateText(t)).toBe(s);
    }
    expect(plateText(5, 'police')).toMatch(/^S-\d \d{3} $/);
    expect(new Set(Array.from({ length: 400 }, (_, i) => plateText(i * 31))).size).toBeGreaterThan(300);
  });
  it('geparkte und ausgebrannte Wagen sind leer, der Spielerwagen trägt seine Farben', () => {
    const v = car(VEHICLE_SPECS.sedan, false);
    expect(occupants(v, null, ME)).toHaveLength(0);
    expect(occupants(v, v, ME)).toEqual([{ ...ME, side: 1 }]);
    v.aiControlled = true;
    expect(occupants(v, null, ME).length).toBeGreaterThan(0);
    v.damage(999);
    expect(occupants(v, null, ME)).toHaveLength(0);
  });
  it('Streife zu zweit; aussteigende Beamte fehlen im Wagen, zuerst der Beifahrer', () => {
    const v = car({ ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', style: 'police' });
    expect(occupants(v, null, ME)).toHaveLength(2);
    v.crewOut = 1;
    expect(occupants(v, null, ME).map((o) => o.side)).toEqual([1]);
    v.crewOut = 2;
    expect(occupants(v, null, ME)).toHaveLength(0);
  });
  it('zeichnet nur nahe Wagen, Kennzeichen auch an Lieferwagen und Bus', () => {
    const scene = new THREE.Scene(), d = new CarDetail(scene);
    const list: DetailCar[] = [car(VEHICLE_SPECS.sedan), car(VEHICLE_SPECS.van), car(VEHICLE_SPECS.bus)];
    d.update(list, null, { x: 12, z: 30 }, ME);
    expect(d.counts.people).toBeGreaterThan(0);
    expect(d.counts.plates).toBe(6);
    d.update(list, null, { x: 500, z: 30 }, ME);
    expect(d.counts).toEqual({ people: 0, plates: 0, holes: 0 });
  });
});
