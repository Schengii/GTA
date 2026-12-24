import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Vehicle } from '../vehicles/vehicle';
import { FLATBED_SPEC, attachFlatbed, bedOf, setBed } from './flatbedModel';
import { FlatbedRig } from './flatbedAnim';
import { towClip } from './towModels';
import { BED_FRONT, BED_PIVOT, BED_REAR, BED_SLIDE, BED_TILT, BED_TOP, bedPoint, flatReach, loadZ } from './flatbedDims';
import { planHook } from './towAnim';
import { VEHICLE_SPECS } from '../vehicles/vehicle';

function setup() {
  const scene = new THREE.Scene();
  const wreck = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0.3);
  wreck.damage(1000);
  const truck = new Vehicle(FLATBED_SPEC, 4, 14, Math.atan2(-4, -14));
  attachFlatbed(truck);
  const plan = planHook(truck, wreck, () => true, () => true, flatReach(wreck.spec.length));
  const rig = new FlatbedRig(scene, truck, wreck, plan);
  return { scene, truck, wreck, rig };
}
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('Bergungsfahrzeug mit Kippladefläche', () => {
  it('die gekippte, zurückgeschobene Fläche setzt mit der Hinterkante auf dem Boden auf', () => {
    const p = bedPoint(BED_REAR, BED_TOP, BED_TILT, BED_SLIDE);
    expect(p.y).toBeGreaterThan(-0.05);
    expect(p.y).toBeLessThan(0.3);
    expect(p.z).toBeLessThan(-FLATBED_SPEC.length / 2); // ragt hinter das Fahrzeug
    const flat = bedPoint(BED_REAR, BED_TOP, 0, 0);
    expect(flat.y).toBeCloseTo(BED_PIVOT.y + BED_TOP, 5);
    expect(flatReach(4.4)).toBeGreaterThan(FLATBED_SPEC.length / 2 + 2.2);
    expect(loadZ(4.4) + 2.2).toBeLessThan(BED_FRONT - 1); // vorn bleibt Platz für Haken und Winde
  });

  it('das Modell hat eine bewegliche Fläche; sie folgt Kippwinkel und Schiebeweg', () => {
    const truck = new Vehicle(FLATBED_SPEC, 4, 14, 0);
    attachFlatbed(truck);
    const b = bedOf(truck)!;
    expect(b).not.toBeNull();
    expect(truck.group.children).toContain(b.pivot);
    expect(b.slide.children).toHaveLength(2); // alles in einem Mesh mit Vertexfarben, dazu die Rücklichter
    setBed(truck, 0.3, 1);
    expect(b.pivot.rotation.x).toBeCloseTo(-0.3, 5);
    expect(b.slide.position.z).toBeCloseTo(-1, 5);
  });

  it('rangiert ohne Sprünge heran, kippt, zieht das Wrack hinauf und lässt es fest auf der Fläche stehen', () => {
    const { truck, wreck, rig } = setup();
    const b = bedOf(truck)!;
    let px = truck.x, pz = truck.z, maxStep = 0, maxTilt = 0, onBedSeen = false, maxWreckStep = 0, wx = wreck.x, wz = wreck.z, wy = wreck.group.position.y;
    let done = false;
    for (let i = 0; i < 4000 && !done; i++) {
      done = rig.hookUpdate(0.05);
      maxStep = Math.max(maxStep, Math.hypot(truck.x - px, truck.z - pz)); px = truck.x; pz = truck.z;
      maxTilt = Math.max(maxTilt, -b.pivot.rotation.x);
      if (!rig.maneuvering) maxWreckStep = Math.max(maxWreckStep, Math.hypot(wreck.x - wx, wreck.z - wz) + Math.abs(wreck.group.position.y - wy));
      wx = wreck.x; wz = wreck.z; wy = wreck.group.position.y;
      if (wreck.group.position.y > 0.9) onBedSeen = true;
      expect(Number.isFinite(wreck.x + wreck.z + wreck.group.position.y)).toBe(true);
    }
    expect(done).toBe(true);
    expect(maxStep).toBeLessThan(0.3);
    expect(maxTilt).toBeGreaterThan(BED_TILT * 0.95);
    expect(maxWreckStep).toBeLessThan(0.5);
    expect(onBedSeen).toBe(true);
    // Fläche wieder eingefahren, Wrack liegt mittig auf der Fläche
    expect(b.pivot.rotation.x).toBeCloseTo(0, 5);
    expect(b.slide.position.z).toBeCloseTo(0, 5);
    const want = bedPoint(loadZ(wreck.spec.length), BED_TOP, 0, 0);
    const s = Math.sin(truck.heading), c = Math.cos(truck.heading);
    const lz = (wreck.x - truck.x) * s + (wreck.z - truck.z) * c, lx = (wreck.x - truck.x) * c - (wreck.z - truck.z) * s;
    expect(lz).toBeCloseTo(want.z, 1);
    expect(Math.abs(lx)).toBeLessThan(0.05);
    expect(wreck.group.position.y).toBeCloseTo(truck.group.position.y + want.y, 1);
    expect(angle(wreck.heading, truck.heading) % Math.PI).toBeLessThan(0.05);
    expect(wreck.towedBy).toBe(truck);
    // auf der Fahrt bleibt es auf der Fläche
    truck.x += 30; truck.z += 10; truck.heading += 0.4; truck.sync();
    rig.haulUpdate();
    const lz2 = (wreck.x - truck.x) * Math.sin(truck.heading) + (wreck.z - truck.z) * Math.cos(truck.heading);
    expect(lz2).toBeCloseTo(want.z, 1);
  });

  it('beim Absetzen gleitet das Wrack nach hinten auf den Boden und die Fläche fährt wieder ein', () => {
    const { truck, wreck, rig } = setup();
    for (let i = 0; i < 4000; i++) if (rig.hookUpdate(0.05)) break;
    const x0 = (wreck.x - truck.x) * Math.sin(truck.heading) + (wreck.z - truck.z) * Math.cos(truck.heading);
    let t = 0, done = false;
    while (!done && t < 30) { done = rig.dropUpdate(0.05); t += 0.05; }
    expect(done).toBe(true);
    expect(t).toBeGreaterThanOrEqual(towClip('flaeche-ausfahren').dur + towClip('winde-ablassen').dur + towClip('flaeche-einfahren').dur - 0.1);
    const x1 = (wreck.x - truck.x) * Math.sin(truck.heading) + (wreck.z - truck.z) * Math.cos(truck.heading);
    expect(x1).toBeLessThan(x0 - 5); // weit hinter dem Fahrzeug
    expect(wreck.group.position.y).toBeLessThan(0.1); // steht auf dem Boden
    rig.dispose();
    expect(wreck.towedBy).toBeNull();
    expect(wreck.group.rotation.x).toBe(0);
  });
});
