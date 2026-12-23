import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LIFT, RescueHeli, type HeliPhase } from './rescueHeli';
import { loadAircraftModels } from '../vehicles/modelLoader';
import { rescueHeliModel } from '../vehicles/aircraftModels';

describe('Rettungshubschrauber', () => {
  it('holt den Patienten, liefert ihn auf dem Dach des Krankenhauses ab und fliegt dann weg', () => {
    const pad = { x: -152, z: -73, y: 22.5 };
    const h = new RescueHeli(new THREE.Scene(), { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, pad);
    const seen: HeliPhase[] = []; let onPad = 0, minPadDist = Infinity;
    for (let i = 0; i < 20000 && !h.done; i++) {
      h.update(0.05, true);
      if (seen[seen.length - 1] !== h.phase) seen.push(h.phase);
      if (h.phase === 'unload') { onPad++; minPadDist = Math.min(minPadDist, Math.hypot(h.x - pad.x, h.z - pad.z)); expect(h.y).toBeCloseTo(pad.y, 1); }
      expect(Number.isFinite(h.x + h.y + h.z)).toBe(true);
    }
    expect(h.done).toBe(true);
    expect(seen).toEqual(expect.arrayContaining(['land', 'load', 'lift', 'away', 'hover', 'pad', 'unload', 'rise', 'leave', 'done']));
    expect(onPad * 0.05).toBeGreaterThan(8); // gut 9 s Übergabe
    expect(minPadDist).toBeLessThan(1);
  });
  it('rollt auf dem Dach eine Trage mit zwei Sanitätern aus dem Heck und räumt sie danach ab', () => {
    const pad = { x: -152, z: -73, y: 22.5 };
    const scene = new THREE.Scene();
    const h = new RescueHeli(scene, { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, pad);
    let n0 = 0, nUnload = 0, nAfter = 0, moved = 0;
    for (let i = 0; i < 20000 && !h.done; i++) {
      if (h.phase === 'hover') n0 = scene.children.length;
      h.update(0.05, true);
      if (h.phase === 'unload') { nUnload = scene.children.length; moved = 1; }
      if (h.phase === 'rise') nAfter = scene.children.length;
    }
    expect(nUnload - n0).toBe(3); // Trage + zwei Sanitäter
    expect(nAfter).toBe(n0);
    expect(moved).toBe(1);
  });
  it('Türschalen schwingen nach hinten außen und schließen bündig mit dem Heck ab', () => {
    const m = rescueHeliModel(), h = new RescueHeli(new THREE.Scene(), { x: 0, z: 0 }, { x: 0, z: 9 }, () => 0, null, () => [], { x: 0, z: 0 }, { dust: () => {} }, null);
    const doors: THREE.Object3D[] = [];
    m.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && Math.abs(o.position.x) > 0.8) doors.push(o); });
    expect(doors.length).toBe(2);
    const box = () => { m.group.updateMatrixWorld(true); return doors.map((d) => new THREE.Box3().setFromObject(d, true)); };
    for (const b of box()) expect(b.min.z).toBeCloseTo(-h.spec.length / 2, 1);
    for (const k of [0.15, 0.4, 0.7]) { m.setGate(k); for (const b of box()) expect(b.max.z).toBeLessThan(-1.6); } // nie durch die Kabine
    m.setGate(1);
    for (const b of box()) expect(Math.min(Math.abs(b.min.x), Math.abs(b.max.x))).toBeGreaterThan(0.6); // Öffnung frei
    expect(h.gateSpec!.y0).toBeGreaterThan(0.5);
  });
  it('Türen nur am Boden offen, die Trage steht am Ende der Übergabe im Aufzughaus', async () => {
    await loadAircraftModels();
    const pad = { x: -152, z: -73, y: 22.5 }, scene = new THREE.Scene();
    const h = new RescueHeli(scene, { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, pad);
    const gate = () => (h as unknown as { gate: number }).gate, open = new Set<HeliPhase>();
    let bed: THREE.Vector3 | null = null;
    for (let i = 0; i < 20000 && !h.done; i++) {
      h.update(0.05, true);
      if (gate() > 0.01) open.add(h.phase);
      if (h.phase === 'unload') bed = scene.children.find((c) => c.name === 'stretcher')!.position.clone();
    }
    expect([...open].sort()).toEqual(['load', 'unload']);
    expect(bed!.x).toBeLessThan(pad.x + LIFT.x - 1);
    expect(bed!.z).toBeCloseTo(pad.z + LIFT.z, 1);
  });
  it('ohne Krankenhaus fliegt er nach dem Abheben einfach weg', () => {
    const h = new RescueHeli(new THREE.Scene(), { x: 300, z: 200 }, { x: 0, z: 0 }, () => 0, null, () => [], { x: 300, z: 200 }, { dust: () => {} }, null);
    for (let i = 0; i < 20000 && !h.done; i++) h.update(0.05, true);
    expect(h.done).toBe(true);
  });
});
