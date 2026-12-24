import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { FLATBED_SPEC, bedOf } from './flatbedModel';
import { FLAT_LIFT, SMALL_LIFT, cradleHalf, haulReach, hookDistance } from './towDims';
import { claimTow, dressTow, gearOf, stowingNow, tickStow, tiltShare } from './towGear';
import { LiftTow, hookedEnd, inTruck, liftDistance, truckPoint } from './towLoad';
import { towClip } from './towModels';
import { DUTY_PACE, dutyScene, dutySpot, parkOnBed, takeOffBed } from './towDuty';
import { TOW_SPEC } from './rescue';

const wreckAt = (x: number, z: number, h: number, spec: VehicleSpec = VEHICLE_SPECS.sedan) => { const w = new Vehicle(spec, x, z, h); w.damage(9999); w.burn = 0; w.sync(); return w; };
const MOVES = { 'brille-ausklappen': ['fold', 'fork', 'lift'], 'brille-unterfahren': ['reach', 'fork'], 'brille-anheben': ['reach', 'lift'], 'brille-absetzen': ['fork', 'lift'], 'flaeche-ausfahren': ['tilt', 'slide'], 'flaeche-einfahren': ['tilt', 'slide'], 'winde-aufziehen': ['pull', 'sway', 'slack'], 'winde-ablassen': ['pull'] };

describe('Abläufe aus Blender', () => {
  it.each(Object.entries(MOVES))('%s: Spuren vorhanden, ohne Sprünge', (name, tracks) => {
    const c = towClip(name);
    expect(c.dur).toBeGreaterThan(2);
    for (const track of tracks) {
      expect(c.has(track), track).toBe(true);
      for (let t = 0; t < c.dur; t += 0.05) expect(Math.abs(c.at(track, t + 0.05) - c.at(track, t)), `${track} ${t}`).toBeLessThan(track === 'sway' ? 0.5 : 0.2);
    }
  });
  it('Fläche und Winde kommen genau an: ausgefahren, oben, eingefahren', () => {
    const out = towClip('flaeche-ausfahren'), back = towClip('flaeche-einfahren'), up = towClip('winde-aufziehen'), down = towClip('winde-ablassen');
    for (const t of ['tilt', 'slide']) { expect(out.at(t, 0)).toBeCloseTo(0, 3); expect(out.at(t, out.dur)).toBeCloseTo(1, 3); expect(back.at(t, back.dur)).toBeCloseTo(0, 3); }
    expect([up.at('pull', 0), up.at('pull', up.dur), down.at('pull', 0), down.at('pull', down.dur)].map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 1, 1, 0]);
  });
});

describe('Hubbrille', () => {
  it('Maße: Auszug reicht unter die Achse, auf der Fahrt bleibt Luft zwischen Heck und Wrack', () => {
    for (const m of [SMALL_LIFT, FLAT_LIFT]) for (const spec of [VEHICLE_SPECS.sedan, VEHICLE_SPECS.suv, VEHICLE_SPECS.van]) for (const flip of [0, Math.PI]) {
      const e = hookedEnd(wreckAt(0, 0, 0, spec), flip);
      expect(hookDistance(m, e)).toBeGreaterThan(-m.tail + e.over);
      expect(haulReach(m, e)).toBeGreaterThanOrEqual(0);
      expect(cradleHalf(e.r)).toBeGreaterThan(0.1);
    }
  });
  it('greift die Achse, hebt sie an und gibt sie wieder frei', () => {
    const truck = new Vehicle(TOW_SPEC, -9, 50, 0); truck.sync();
    const w = wreckAt(-9, 0, 0); w.z = 50 - liftDistance(truck, w)(0); w.sync();
    const scene = new THREE.Scene(); scene.add(truck.group, w.group);
    const l = new LiftTow(truck, w, 0), play = (name: string, f: (t: number) => void) => { const d = towClip(name).dur; for (let t = 0; t < d; t += 0.05) f(t); f(d); };
    expect(scene.children.filter((c) => w.soot.includes(c as THREE.Mesh))).toHaveLength(2); // Rußfleck bleibt auf der Fahrbahn
    l.begin(); play('brille-ausklappen', (t) => l.unfold(t)); play('brille-unterfahren', (t) => l.under(t));
    const y0 = l.body.point(l.body.end.near, 0, 0).y;
    play('brille-anheben', (t) => l.raise(t, 0.05));
    expect(l.body.point(l.body.end.near, 0, 0).y - y0).toBeGreaterThan(0.25);
    expect(Math.abs(l.body.point(-l.body.end.far, 0, 0).y - y0)).toBeLessThan(0.05); // das andere Ende rollt auf der Straße
    expect(inTruck(truck, w.x, w.z).z + w.spec.length / 2).toBeLessThan(SMALL_LIFT.tail); // stößt nicht ans Heck
    play('brille-absetzen', (t) => l.lower(t, 0.05));
    l.dispose();
    expect(w.group.rotation.x).toBe(0);
    expect(scene.children).toHaveLength(2);
    const g = gearOf(truck)!;
    expect(stowingNow(g)).toBe(true);
    for (let t = 0; t < 4; t += 0.05) tickStow(0.05);
    expect(stowingNow(g)).toBe(false);
    expect(g.lift.fold).toBeCloseTo(SMALL_LIFT.rest.fold, 5);
  });
  it('neue Szene beim Einklappen: Technik springt sauber in die Ruhestellung', () => {
    const truck = new Vehicle(FLATBED_SPEC, 0, 0, 0), g = dressTow(truck);
    expect(dressTow(truck)).toBe(g); // nur einmal ausrüsten
    expect(bedOf(truck)).not.toBeNull();
    claimTow(g);
    expect(tiltShare(truck)).toBeCloseTo(0, 6);
    expect(g.lift.fold).toBeCloseTo(FLAT_LIFT.rest.fold, 5);
  });
});

describe('Abschleppdienst des Spielers', () => {
  const free = () => true;
  it('lädt nur, wenn das Heck zum Wrack zeigt', () => {
    const truck = new Vehicle(FLATBED_SPEC, 0, 0, 0), small = new Vehicle(TOW_SPEC, 0, 0, 0);
    for (const t of [truck, small]) {
      expect(dutySpot(t, wreckAt(0, 8, 0))).toBeNull(); // davor
      expect(dutySpot(t, wreckAt(5, 0, 0))).toBeNull(); // daneben
      expect(dutySpot(t, wreckAt(0.8, -7.5, 0.3))).not.toBeNull();
    }
    expect(dutySpot(truck, wreckAt(0, -8, Math.PI - 0.2))!.flip).toBe(Math.PI);
    const close = dutySpot(truck, wreckAt(0, -6, 0))!; // zu dicht für die Rampe: Der Wagen rückt vor
    expect(close.legs[0].len).toBeGreaterThan(2);
    expect(dutySpot(truck, wreckAt(0, -10, 0))!.legs).toEqual([]);
  });
  it.each([['Kippfläche', FLATBED_SPEC, -8.6], ['Hubbrille', TOW_SPEC, -6]] as const)('%s: Aufladen und Absetzen laufen ohne Fahrer durch', (_n, spec, z) => {
    const scene = new THREE.Scene(), truck = new Vehicle(spec, 0, 0, 0), w = wreckAt(0.4, z, 0.2);
    scene.add(truck.group, w.group); truck.sync(); dressTow(truck);
    const n = scene.children.length, rig = dutyScene(scene, truck, w, dutySpot(truck, w)!, free);
    let t = 0, x = w.x, zz = w.z, jump = 0, share = 0;
    while (!rig.hookUpdate(0.05 * DUTY_PACE) && t < 60) { t += 0.05; jump = Math.max(jump, Math.hypot(w.x - x, w.z - zz)); x = w.x; zz = w.z; expect(rig.share).toBeGreaterThanOrEqual(share); share = rig.share; }
    expect(t).toBeGreaterThan(12); expect(t).toBeLessThan(28);
    expect(share).toBeGreaterThan(0.85);
    expect(jump).toBeLessThan(0.3);
    let drop = rig;
    if (spec === FLATBED_SPEC) {
      const y = w.group.position.y, wx = w.x, wz = w.z;
      rig.dispose(); parkOnBed(bedOf(truck)!.slide, w, rig.flip);
      const p = w.group.getWorldPosition(new THREE.Vector3());
      expect(p.distanceTo(new THREE.Vector3(wx, y, wz))).toBeLessThan(0.06); // springt beim Umhängen nicht
      takeOffBed(scene, truck, w, rig.flip);
      expect(Math.hypot(w.x - wx, w.z - wz)).toBeLessThan(0.06);
      drop = dutyScene(scene, truck, w, { flip: rig.flip, legs: [] }, free);
    } else rig.haulUpdate(0.05);
    for (t = 0; !drop.dropUpdate(0.05) && t < 40;) t += 0.05;
    expect(t).toBeLessThan(20);
    drop.dispose();
    expect(w.group.position.y).toBeLessThan(0.1);
    expect(w.towedBy).toBeNull();
    expect(scene.children.length).toBeLessThanOrEqual(n); // keine Reste (Leute, Seil, Haken, Ruß)
    expect(inTruck(truck, w.x, w.z).z).toBeLessThan(truckPoint(truck, 0, 0, -4).z);
  });
});
