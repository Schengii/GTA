import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { StretcherCrew, buildStretcher, detour, segmentHitsBox, HIGH_Y, LOW_Y, type CrewBox } from './stretcher';
import { createHuman } from '../npc/human';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

describe('Trage', () => {
  it('Liegefläche fährt zwischen tief und hoch, Beine wachsen mit', () => {
    const s = buildStretcher();
    s.userData.setLift(0); const low = s.userData.top.position.y;
    s.userData.setLift(1); const high = s.userData.top.position.y;
    expect(high - low).toBeCloseTo(HIGH_Y - LOW_Y, 5);
  });
  it('Umweg: Strecke durch ein Auto führt an dessen Ecken vorbei, freie Strecke bleibt gerade', () => {
    const car: CrewBox = { x: 0, z: 0, heading: 0.4, hl: 2.3, hw: 0.9 };
    expect(segmentHitsBox(-5, 0, 5, 0, car)).toBe(true);
    expect(segmentHitsBox(-5, 6, 5, 6, car)).toBe(false);
    expect(detour({ x: -5, z: 6 }, { x: 5, z: 6 }, [car])).toEqual([{ x: 5, z: 6 }]);
    const path = [{ x: -5, z: 0 }, ...detour({ x: -5, z: 0 }, { x: 5, z: 0 }, [car])];
    expect(path.length).toBeGreaterThan(2);
    for (let i = 1; i < path.length; i++) expect(segmentHitsBox(path[i - 1].x, path[i - 1].z, path[i].x, path[i].z, car, 1)).toBe(false);
  });
});

describe('Sanitäter mit Trage', () => {
  it('holen die Trage, versorgen, laden den Verletzten ein, ohne durchs Wrack zu gehen, und räumen auf', () => {
    const scene = new THREE.Scene();
    const amb = new Vehicle(VEHICLE_SPECS.ambulance, 10, -12, 0); scene.add(amb.group);
    const wreck: CrewBox = { x: 0, z: 0, heading: 0, hl: 2.3, hw: 0.9 };
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 }); h.fall(1); h.animate(0, 0.016);
    // liegt rechts neben dem Wrack, parallel (Füße zum Heck, Kopf nach vorn = +z)
    const patient = { h, x: -2.9, z: -0.9 }; h.group.position.set(patient.x, 0, patient.z); h.group.rotation.y = Math.PI; scene.add(h.group);
    const crew = new StretcherCrew(scene, amb, patient, () => 0, () => [wreck], { x: 0, z: 0 });
    const doorsBefore = amb.group.children.length;
    const phases: string[] = [];
    let t = 0, inWreck = 0, onStretcherHigh = false;
    while (t < 120 && !crew.update(0.05)) {
      t += 0.05;
      if (phases.at(-1) !== crew.phase) phases.push(crew.phase);
      const st = crew.stretcher.position;
      if (crew.stretcher.visible && segmentHitsBox(st.x, st.z, st.x + 0.01, st.z, wreck, 0.2)) inWreck++;
      for (const m of crew.medics) if (m.group.visible && segmentHitsBox(m.group.position.x, m.group.position.z, m.group.position.x + 0.01, m.group.position.z, wreck, 0.1)) inWreck++;
      if (crew.phase === 'back' && h.group.position.y > HIGH_Y - 0.05) onStretcherHigh = true;
    }
    expect(phases).toEqual(['doors', 'out', 'approach', 'turn', 'treat', 'lower', 'lift', 'raise', 'back', 'align', 'load', 'board', 'done']);
    expect(t).toBeLessThan(70);
    expect(inWreck).toBe(0);
    expect(onStretcherHigh).toBe(true); // liegt auf der hochgefahrenen Trage
    expect(h.group.visible).toBe(false); // eingeladen
    expect(crew.medics.every((m) => !m.group.visible)).toBe(true); // eingestiegen
    crew.dispose();
    expect(amb.group.children.length).toBe(doorsBefore - 2); // Flügeltüren wieder entfernt
    expect(scene.children.filter((o) => o.name === 'stretcher')).toHaveLength(0);
  });
});
