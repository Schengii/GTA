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
    // Türflügel schwingen nach hinten außen, nie durch den Patientenraum
    for (const k of [0.2, 0.5, 0.8]) {
      amb.setGate(k); amb.group.updateMatrixWorld(true);
      for (const g of (amb as unknown as { gates: THREE.Group[] }).gates) expect(new THREE.Box3().setFromObject(g, true).max.z).toBeLessThan(amb.z - amb.spec.length / 2 + 0.12);
    }
    amb.setGate(0);
    const leaf = () => Math.abs((amb as unknown as { gates: THREE.Group[] | null }).gates?.[0].rotation.y ?? 0);
    let doorsOpen = 0;
    const phases: string[] = [];
    let t = 0, inWreck = 0, onStretcherHigh = false;
    while (t < 120 && !crew.update(0.05)) {
      t += 0.05;
      if (phases.at(-1) !== crew.phase) phases.push(crew.phase);
      doorsOpen = Math.max(doorsOpen, leaf());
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
    expect(doorsOpen).toBeGreaterThan(1.8); // Hecktüren schwangen auf ...
    expect(leaf()).toBeCloseTo(0); // ... und sind wieder zu
    expect(amb.damageLook!.ajar).toBe(false);
    expect(scene.children.filter((o) => o.name === 'stretcher')).toHaveLength(0);
  });

  it('zwei Opfer: das erste kommt auf den Liegeplatz, die Trage rollt noch einmal hinaus', () => {
    const scene = new THREE.Scene(), amb = new Vehicle(VEHICLE_SPECS.ambulance, 0, 0, 0); scene.add(amb.group);
    const lie = (x: number, z: number, r: number, dead = false) => { const h = createHuman({ shirt: 1, pants: 2, skin: 3 }); h.fall(1); h.group.position.set(x, 0, z); h.group.rotation.y = r; scene.add(h.group); return { h, x, z, dead }; };
    const a = lie(3, -9, 0.4), b = lie(-4, -8, 2.2, true), rest = [b];
    const crew = new StretcherCrew(scene, amb, a, () => 0, () => [], undefined, { more: () => rest.shift() ?? null });
    let t = 0, jump = 0, stowed = false; const last = crew.medics.map(() => new THREE.Vector3());
    while (t < 200 && !crew.update(0.05)) {
      t += 0.05;
      crew.medics.forEach((m, k) => { if (m.group.visible && last[k].lengthSq() > 0) jump = Math.max(jump, m.group.position.distanceTo(last[k])); if (m.group.visible) last[k].copy(m.group.position); });
      if (crew.phase === 'stow') stowed = true;
      if (crew.current === b && crew.phase === 'treat') { const r = amb.racks[0]; expect(a.h.group.position.x).toBeCloseTo(r[0], 1); expect(a.h.group.position.y).toBeCloseTo(r[1] + amb.group.position.y, 1); } // liegt auf der Bank
    }
    expect(stowed).toBe(true);
    expect(crew.loaded).toEqual([a, b]);
    expect(t).toBeLessThan(110);
    expect(jump).toBeLessThan(0.3); // niemand springt
    expect(a.h.group.visible || b.h.group.visible).toBe(false);
  });
});
