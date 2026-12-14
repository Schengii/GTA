import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CordonBuild, type CordonWalker, type WalkFn } from './cordon';
import { createHuman } from '../npc/human';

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
    expect(p.count).toBe(8 * 4); // acht Abschnitte in einem Mesh
    let sum = 0; for (let i = 0; i < p.count; i += 4) sum += Math.hypot(p.getX(i + 2) - p.getX(i), p.getZ(i + 2) - p.getZ(i));
    expect(sum).toBeCloseTo(c.length, 1); // lückenlos rundherum
    for (const g of c.guardSpots) expect(Math.hypot(g.x - 10, g.z - 20)).toBeGreaterThan(Math.hypot(6, 4)); // außerhalb
    c.dispose();
    expect(c.group.parent).toBeNull();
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
