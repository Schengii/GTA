import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { TowRig, planTow, planHook, legPose, YIELD_MAX } from './towAnim';
import { TRAIL_TURN } from './towLoad';
import { gearOf } from './towGear';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

/** Wrack bei (3, −7) mit Richtung 1,2; der Abschleppwagen kommt wie im Spiel darauf zugefahren (Standard: von schräg hinten). */
function setup(tx = 0, tz = 0) {
  const scene = new THREE.Scene();
  const truck = new Vehicle(VEHICLE_SPECS.pickup, tx, tz, Math.atan2(3 - tx, -7 - tz));
  const wreck = new Vehicle(VEHICLE_SPECS.sedan, 3, -7, 1.2);
  wreck.damage(1000);
  const rig = new TowRig(scene, truck, wreck);
  return { scene, truck, wreck, rig };
}
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Bis zum Ende der Anhänge-Szene laufen lassen; zählt Sprünge des Abschleppwagens. */
function runHook(rig: TowRig, truck: Vehicle, onStep?: () => void) {
  let px = truck.x, pz = truck.z, ph = truck.heading, maxStep = 0, maxTurn = 0;
  for (let i = 0; i < 2000; i++) {
    const done = rig.hookUpdate(0.05);
    maxStep = Math.max(maxStep, Math.hypot(truck.x - px, truck.z - pz)); maxTurn = Math.max(maxTurn, angle(truck.heading, ph));
    px = truck.x; pz = truck.z; ph = truck.heading;
    onStep?.();
    if (done) break;
  }
  return { maxStep, maxTurn };
}

describe('Abschleppen: Animation', () => {
  it('rangiert ohne Sprünge rückwärts vor das Wrack; das Wrack dreht sich nie, die Hubbrille hebt die eingehängte Seite', () => {
    const { rig, truck, wreck, scene } = setup();
    expect(scene.children.length).toBe(2); // Fahrer und Kollege
    const h0 = wreck.heading;
    const straps: number[] = [], sounds = new Set<string>();
    let sawMate = false, sawDriver = false, early = false;
    const r = runHook(rig, truck, () => {
      if (rig.driverVisible) sawDriver = true;
      if (rig.mateVisible) sawMate = true;
      straps.push(rig.straps); for (const s of rig.takeSounds()) sounds.add(s.kind);
      if (rig.tiltNow > 0.02 && rig.straps < 3) early = true; // erst zurren, dann heben
    });
    expect(r.maxStep).toBeLessThan(0.3); // höchstens 6 m/s, keine Teleports
    expect(r.maxTurn).toBeLessThan(0.15);
    expect(sawDriver).toBe(true);
    expect(sawMate).toBe(true);
    expect(early).toBe(false);
    expect(Math.max(...straps)).toBe(3); // zwei Radgurte und die Zusatzleuchte
    expect([...sounds].sort()).toEqual(['hook', 'hydraulic', 'ratchet']);
    expect(angle(wreck.heading, h0)).toBeLessThan(0.01); // Wrack nicht gedreht
    const f = rig.front(), a = rig.anchor();
    expect(Math.hypot(f.x - a.x, f.z - a.z)).toBeLessThan(0.05); // Achse liegt in der Gabel
    expect(rig.tiltNow).toBeGreaterThan(0.08); expect(rig.tiltNow).toBeLessThan(0.2);
    expect(rig.driverVisible).toBe(false); expect(rig.mateVisible).toBe(false); // beide sitzen wieder im Wagen
  });
  it('Wrack bleibt an seinem Platz, bis die Gabel greift; beim Anheben zieht sie es höchstens gut einen Meter heran', () => {
    const { rig, wreck, truck } = setup();
    let maxPull = 0;
    runHook(rig, truck, () => { maxPull = Math.max(maxPull, Math.hypot(wreck.x - 3, wreck.z + 7)); if (rig.straps < 2 && rig.t < 7) expect(Math.hypot(wreck.x - 3, wreck.z + 7)).toBeLessThan(0.02); });
    expect(maxPull).toBeLessThan(1.4);
  });
  it('kommt der Wagen von vorn, hängt er am Heck des Wracks ein (kein Wenden des Wracks)', () => {
    const { rig, truck, wreck } = setup(3 + Math.sin(1.2) * 7, -7 + Math.cos(1.2) * 7); // vor der Front des Wracks
    runHook(rig, truck);
    expect(rig.flipped).toBeCloseTo(Math.PI, 5);
    expect(angle(wreck.heading, 1.2)).toBeLessThan(0.01);
  });
  it('Rangierweg meidet Hindernisse: blockierte Seite wird umfahren, ganz blockiert hängt er ein, wo er steht', () => {
    const truck = new Vehicle(VEHICLE_SPECS.pickup, 0, 12, Math.PI), wreck = { x: 0, z: 0, heading: Math.PI };
    const left = planTow(truck, wreck, (x) => x < 1.2); // rechts von x=1,2 steht eine Wand
    expect(left.legs.length).toBeGreaterThan(0);
    for (const l of left.legs) for (let u = 0; u <= 1; u += 0.05) expect(legPose(l, u).x).toBeLessThan(1.2);
    expect(planTow(truck, wreck, () => false).legs).toEqual([]);
  });
  it('Fahrt: Wrack läuft wie ein Anhänger nach (fester Hakenabstand); Absetzen senkt es, Aufräumen entfernt alles', () => {
    const { rig, truck, wreck, scene } = setup();
    runHook(rig, truck);
    rig.haulUpdate(0.05);
    const gap = Math.hypot(wreck.x - truck.x, wreck.z - truck.z);
    expect(gap).toBeGreaterThan(4.5); expect(gap).toBeLessThan(6);
    // Kurve fahren: Wrack schwenkt nach, Mittenabstand bleibt beinahe gleich, keine Drehsprünge
    let ph = wreck.heading;
    for (let i = 0; i < 60; i++) {
      truck.heading += 0.03; truck.x += Math.sin(truck.heading) * 0.5; truck.z += Math.cos(truck.heading) * 0.5; truck.sync();
      rig.haulUpdate(0.05);
      expect(angle(wreck.heading, ph)).toBeLessThan(0.1); ph = wreck.heading;
      expect(Math.hypot(wreck.x - truck.x, wreck.z - truck.z)).toBeGreaterThan(gap - 0.6);
      const f = rig.front(), a = rig.anchor(); expect(Math.hypot(f.x - a.x, f.z - a.z)).toBeLessThan(0.12);
    }
    // Zur Seite geschobener Abschleppwagen: das Wrack schwenkt nach, statt sich in einem Schritt auszurichten
    truck.x += Math.cos(truck.heading) * 1.5; truck.z -= Math.sin(truck.heading) * 1.5; truck.sync();
    for (let i = 0; i < 20; i++) { rig.haulUpdate(0.05); expect(angle(wreck.heading, ph)).toBeLessThanOrEqual(TRAIL_TURN * 0.05 + 1e-6); ph = wreck.heading; }
    expect(wreck.towedBy).toBe(truck);
    let done = false;
    for (let t = 0; t < 20 && !done; t += 0.05) done = rig.dropUpdate(0.05);
    expect(done).toBe(true);
    expect(rig.tiltNow).toBeLessThan(0.1); // nur noch der Bordstein, auf dem die Vorderachse steht
    rig.dispose();
    expect(scene.children.length).toBe(0);
    expect(wreck.group.rotation.x).toBe(0);
    expect(wreck.towedBy).toBeNull();
    expect(wreck.group.children.some((c) => c.name === 'Radgurt')).toBe(false);
    expect(gearOf(truck)).not.toBeNull();
  });
});

describe('Abschleppen: Notweg (wenden)', () => {
  const truck = new Vehicle(VEHICLE_SPECS.pickup, 0, 12, 0), wreck = { x: 0, z: 0, heading: Math.PI };
  const walled = () => false; // Wände ringsum: kein Rangierweg, nur noch der Notweg
  const car = (cx: number, cz: number) => (x: number, z: number, r: number) => Math.hypot(x - cx, z - cz) > r + 1;

  it('ohne Fahrzeuge im Weg wird gewendet', () => {
    expect(planHook(truck, wreck, walled, () => true)!.legs.length).toBe(2);
  });
  it('ein Wagen auf der Wendestrecke wird nicht durchfahren: andere Strecke oder warten', () => {
    const clear = car(0, 14);
    const pick = planHook(truck, wreck, walled, clear);
    for (const l of pick?.legs ?? []) for (let u = 0; u <= 1; u += 0.02) {
      const p = legPose(l, u);
      if (Math.hypot(p.x - truck.x, p.z - truck.z) >= 1) expect(clear(p.x, p.z, 0.75)).toBe(true);
    }
  });
  it('rundum zugestellt: kein Plan', () => {
    expect(planHook(truck, wreck, walled, () => false)).toBeNull();
  });
});

describe('Abschleppen: Rangieren wartet auf Fahrzeuge', () => {
  /** Rig, bei dem sich nach dem Start etwas in den Weg schieben lässt. */
  function blocked() {
    const truck = new Vehicle(VEHICLE_SPECS.pickup, 0, 0, Math.atan2(3, -7)), wreck = new Vehicle(VEHICLE_SPECS.sedan, 3, -7, 1.2);
    const from = { x: truck.x, z: truck.z };
    const state = { on: false };
    // zugestellt ist alles außerhalb eines Kreises um den Startplatz, sobald `on`
    const rig = new TowRig(new THREE.Scene(), truck, wreck, () => true, undefined, (x, z) => !state.on || Math.hypot(x - from.x, z - from.z) < truck.spec.length / 2);
    return { truck, rig, state, from };
  }
  it('hält an, statt hineinzufahren, und fährt nach YIELD_MAX trotzdem weiter', () => {
    const { truck, rig, state, from } = blocked();
    state.on = true;
    for (let t = 0; t < YIELD_MAX - 1; t += 0.05) rig.hookUpdate(0.05);
    expect(Math.hypot(truck.x - from.x, truck.z - from.z)).toBeLessThan(1);
    runHook(rig, truck);
    expect(rig.maneuvering).toBe(false);
  });
  it('freie Bahn: er wartet nicht', () => {
    const { truck, rig, from } = blocked();
    for (let t = 0; t < 2; t += 0.05) rig.hookUpdate(0.05);
    expect(Math.hypot(truck.x - from.x, truck.z - from.z)).toBeGreaterThan(1);
  });
});
