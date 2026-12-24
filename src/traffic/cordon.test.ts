import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CordonBuild, type CordonWalker, type WalkFn } from './cordon';
import { createHuman } from '../npc/human';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';

const walker = (x: number, z: number): CordonWalker => {
  const human = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96 });
  human.group.position.set(x, 0, z);
  return { human, x, z };
};
const walk: WalkFn = (w, tx, tz, dt) => {
  const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz);
  if (d < 0.3) { w.human.animate(0, dt); return true; }
  const s = Math.min(d, 2 * dt);
  w.x += (dx / d) * s; w.z += (dz / d) * s;
  w.human.group.position.set(w.x, 0, w.z); w.human.group.rotation.y = Math.atan2(dx, dz);
  w.human.animate(2, dt);
  return false;
};

describe('Absperrung mit Aufbau', () => {
  it('Baken an Ecken und Seitenmitten, Kegel dazwischen, Start an der Ecke beim Streifenwagen', () => {
    const c = new CordonBuild(0, 0, 0, 5.5, 5.5, 0, { x: 9, z: 9 });
    expect(c.slots.filter((s) => s.post)).toHaveLength(8);
    expect(c.slots.filter((s) => !s.post).length).toBeGreaterThanOrEqual(12);
    expect(c.slots[0]).toMatchObject({ x: 5.5, z: 5.5, post: true });
    expect(c.length).toBeCloseTo(44, 5);
    // Abstand benachbarter Plätze höchstens 2,8 m
    for (let i = 0; i < c.slots.length; i++) { const a = c.slots[i], b = c.slots[(i + 1) % c.slots.length]; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(2.8); }
  });

  it('zwei Beamte stellen alles in unter 25 s auf, Band ist geschlossen, danach Wache außen', () => {
    const scene = new THREE.Scene();
    const c = new CordonBuild(10, 20, 0, 6, 4, 0.3, { x: 20, z: 25 });
    scene.add(c.group);
    const ws = [walker(17, 25), walker(18, 25)];
    let t = 0, maxPlaced = 0, crouched = false;
    while (t < 40) {
      ws.forEach((w, k) => c.drive(k as 0 | 1, w, 0.05, walk));
      c.update(0.05); t += 0.05;
      expect(c.placedCount).toBeGreaterThanOrEqual(maxPlaced); maxPlaced = c.placedCount;
      if (ws.some((w) => w.human.group.children[0].position.y < -0.05)) crouched = true; // bückt sich beim Abstellen
      if (c.done && ws.every((w, k) => Math.hypot(w.x - c.guardSpots[k].x, w.z - c.guardSpots[k].z) < 0.4)) break;
    }
    expect(c.done).toBe(true);
    expect(t).toBeLessThan(25);
    expect(crouched).toBe(true);
    const tape = c.group.getObjectByName('tape') as THREE.Mesh, p = tape.geometry.attributes.position;
    expect(p.count).toBe(8 * 14); // acht Abschnitte zu je sechs Teilstücken in einem Mesh
    let sum = 0; for (let i = 0; i < p.count; i += 14) sum += Math.hypot(p.getX(i + 12) - p.getX(i), p.getZ(i + 12) - p.getZ(i));
    expect(sum).toBeCloseTo(c.length, 1); // lückenlos rundherum
    for (const g of c.guardSpots) expect(Math.hypot(g.x - 10, g.z - 20)).toBeGreaterThan(Math.hypot(6, 4)); // außerhalb
    c.dispose();
    expect(c.group.parent).toBeNull();
  });

  it('Material kommt aus dem Kofferraum, liegt in den Händen und wird am Ende wieder eingeräumt', () => {
    const scene = new THREE.Scene(), car = new Vehicle(VEHICLE_SPECS.sedan, 14, 4, 0.4);
    const c = new CordonBuild(0, 0, 0, 5, 5, 0, { x: car.x, z: car.z }, car);
    scene.add(c.group);
    const ws = [walker(12.6, 4), walker(15.4, 4)], base = car.group.children.length;
    const cones = c.group.children.filter((o): o is THREE.InstancedMesh => (o as THREE.InstancedMesh).isInstancedMesh && o.name !== 'faltsignale')[0], m = new THREE.Matrix4(), at = new THREE.Vector3();
    let lid = false, carried = 0, t = 0;
    const look = () => { for (let i = 0; i < cones.count; i++) { cones.getMatrixAt(i, m); at.setFromMatrixPosition(m); if (m.elements[0] || m.elements[2]) if (at.y > 0.4 && ws.some((w) => Math.hypot(w.x - at.x, w.z - at.z) < 0.8)) carried++; } };
    while (t < 45 && !(c.done && t > 5)) { ws.forEach((w, k) => c.drive(k as 0 | 1, w, 0.05, walk)); c.update(0.05); t += 0.05; if (car.group.children.length > base) lid = true; look(); }
    expect(c.done).toBe(true);
    expect(lid).toBe(true); // Klappe ging auf
    expect(carried).toBeGreaterThan(20); // Kegel in den Händen zu sehen
    for (let k = 0; k < 40; k++) c.update(0.05);
    expect(car.group.children.length).toBe(base); // Klappe wieder zu
    let last = c.placedCount, packed = false; t = 0;
    while (t < 60 && !packed) { packed = c.pack(ws, 0.05, walk); c.update(0.05); t += 0.05; expect(c.placedCount).toBeLessThanOrEqual(last); expect(last - c.placedCount).toBeLessThanOrEqual(2); last = c.placedCount; }
    expect(packed).toBe(true);
    expect(c.placedCount).toBe(0);
    expect(t).toBeLessThan(35);
    expect((c as unknown as { covered: number[] }).covered).toEqual([0, 0]); // kein Bandrest bleibt hängen
    for (const w of ws) expect(Math.hypot(w.x - car.x, w.z - car.z)).toBeLessThan(5); // beide stehen am Kofferraum
    c.dispose();
  });

  it('Leuchten blinken: nach dem Aufstellen wechseln Lampen zwischen an und aus', () => {
    const c = new CordonBuild(0, 0, 0, 5, 5);
    c.placeAll();
    const lamps = c.group.children.find((o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).geometry.type === 'CylinderGeometry') as THREE.InstancedMesh;
    const seen = new Set<string>();
    const col = new THREE.Color();
    for (let i = 0; i < 40; i++) { c.update(0.05); lamps.getColorAt(0, col); seen.add(col.getHexString()); }
    expect(seen.size).toBe(2);
  });
});
