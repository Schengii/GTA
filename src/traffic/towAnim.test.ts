import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { TowRig, hitchPose, HOOK_TIME, DROP_TIME, TOW_TILT, TOW_HITCH, T_BACK } from './towAnim';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

function setup() {
  const scene = new THREE.Scene();
  const truck = new Vehicle(VEHICLE_SPECS.pickup, 0, 0, 0);
  const wreck = new Vehicle(VEHICLE_SPECS.sedan, 3, -7, 1.2);
  wreck.damage(1000);
  const rig = new TowRig(scene, truck, wreck);
  return { scene, truck, wreck, rig };
}

describe('Abschleppen: Animation', () => {
  it('Fahrer läuft zum Wrack, kniet, kehrt zurück; danach zieht die Winde das Wrack heran und hebt die Front', () => {
    const { rig, truck, wreck, scene } = setup();
    expect(scene.children.length).toBe(3); // Fahrer, Seil, Haken
    let sawCrouchTime = 0, sawDriver = false;
    for (let t = 0; t < HOOK_TIME + 0.2; t += 0.05) {
      const done = rig.hookUpdate(0.05);
      if (rig.driverVisible) sawDriver = true;
      if (rig.t > 1.5 && rig.t < 2.5) sawCrouchTime += 0.05;
      if (done) break;
    }
    expect(sawDriver).toBe(true);
    expect(sawCrouchTime).toBeGreaterThan(0.8);
    const h = hitchPose(truck);
    expect(wreck.x).toBeCloseTo(h.x, 1);
    expect(wreck.z).toBeCloseTo(h.z, 1);
    expect(wreck.heading).toBeCloseTo(h.h, 1);
    expect(rig.tiltNow).toBeCloseTo(TOW_TILT, 2);
    expect(wreck.group.rotation.x).toBeCloseTo(-TOW_TILT, 2);
    expect(rig.driverVisible).toBe(false); // sitzt wieder im Wagen
  });
  it('Wrack bleibt bis zum Winden an seinem Platz', () => {
    const { rig, wreck } = setup();
    for (let t = 0; t < T_BACK - 0.2; t += 0.05) rig.hookUpdate(0.05);
    expect(wreck.x).toBeCloseTo(3, 3);
    expect(wreck.z).toBeCloseTo(-7, 3);
  });
  it('Fahrt: Wrack hängt im festen Abstand hinter dem Wagen; Absetzen senkt die Front, Aufräumen entfernt alles', () => {
    const { rig, truck, wreck, scene } = setup();
    for (let t = 0; t < HOOK_TIME + 0.1; t += 0.05) rig.hookUpdate(0.05);
    rig.haulUpdate();
    expect(Math.hypot(wreck.x - truck.x, wreck.z - truck.z)).toBeCloseTo(TOW_HITCH, 2);
    let done = false;
    for (let t = 0; t < DROP_TIME + 0.2 && !done; t += 0.05) done = rig.dropUpdate(0.05);
    expect(done).toBe(true);
    expect(rig.tiltNow).toBeCloseTo(0, 2);
    rig.dispose();
    expect(scene.children.length).toBe(0);
    expect(wreck.group.rotation.x).toBe(0);
  });
});
