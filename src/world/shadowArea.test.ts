import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChunkManager, SHADOW_BIT, VIEW_BIT, castOrder, viewOrder } from './chunkManager';

const PX = 12, PZ = 62;
let last: ChunkManager;
function setup(withLight: boolean) {
  const scene = new THREE.Scene(), world = new ChunkManager(scene, 1);
  if (withLight) {
    const sun = new THREE.DirectionalLight();
    sun.position.set(PX + 28, 60, PZ + 20); sun.target.position.set(PX, 0, PZ);
    const c = sun.shadow.camera;
    c.left = c.bottom = -55; c.right = c.top = 55; c.far = 220; c.updateProjectionMatrix();
    world.shadowLight = sun;
  }
  world.update(PX, PZ, 25);
  last = world;
  return scene.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && o.castShadow);
}
/** Instanzzahl, die im Schattendurchgang gezeichnet wird. */
function shadowCount(m: THREE.InstancedMesh) {
  const total = m.count, hooks = m as unknown as { onBeforeShadow(): void; onAfterShadow(): void };
  hooks.onBeforeShadow(); const n = m.count; hooks.onAfterShadow();
  expect(m.count).toBe(total);
  return n;
}

describe('Schattenbereich der zusammengelegten Meshes', () => {
  it('zeichnet im Schattendurchgang deutlich weniger Instanzen', () => {
    const casters = setup(true);
    const total = casters.reduce((s, m) => s + m.count, 0), shadow = casters.reduce((s, m) => s + shadowCount(m), 0);
    expect(shadow).toBeGreaterThan(0);
    expect(shadow).toBeLessThan(total * 0.75);
  });
  it('lässt keine Instanz nahe am Spieler aus', () => {
    const casters = setup(true);
    const mtx = new THREE.Matrix4(), p = new THREE.Vector3();
    let near = 0;
    for (const m of casters) {
      const n = shadowCount(m);
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, mtx); p.setFromMatrixPosition(mtx);
        if (Math.hypot(p.x - PX, p.z - PZ) > 55) continue;
        near++; expect(i).toBeLessThan(n);
      }
    }
    expect(near).toBeGreaterThan(0);
  });
  it('ohne Licht wirft jede sichtbare Instanz Schatten', () => {
    const casters = setup(false);
    expect(casters.length).toBeGreaterThan(0);
    for (const m of casters) expect(shadowCount(m)).toBe(m.count);
  });
});

describe('Blickfeld der zusammengelegten Meshes', () => {
  const look = (dx: number, dz: number) => {
    const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 450);
    cam.position.set(PX, 6, PZ); cam.lookAt(PX + dx, 4, PZ + dz);
    return cam;
  };
  const merged = () => setup(true);
  const drawn = (list: THREE.InstancedMesh[]) => list.reduce((s, m) => s + m.count, 0);

  it('zeichnet nach cull() weniger, aber alles im Blick und alle Schattenwerfer', () => {
    const casters = merged(), before = drawn(casters), shadowBefore = casters.reduce((s, m) => s + shadowCount(m), 0);
    const cam = look(0, 100);
    last.cull(cam);
    expect(drawn(casters)).toBeLessThan(before * 0.85);
    expect(casters.reduce((s, m) => s + shadowCount(m), 0)).toBe(shadowBefore);
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const mtx = new THREE.Matrix4(), p = new THREE.Vector3();
    let inView = 0;
    for (const m of casters) {
      expect(shadowCount(m)).toBeLessThanOrEqual(m.count);
      const cap = m.userData.cap as number;
      for (let i = m.count; i < cap; i++) { // nicht gezeichnete Plätze dürfen nichts enthalten, was im Blick liegt
        m.getMatrixAt(i, mtx);
        if (mtx.elements[0] === 1 && mtx.elements[12] === 0 && mtx.elements[14] === 0) continue; // ungenutzter Platz
        p.setFromMatrixPosition(mtx);
        if (Math.hypot(p.x - PX, p.z - PZ) < 330 && f.containsPoint(p)) inView++;
      }
    }
    expect(inView).toBe(0);
  });

  it('Umdrehen holt die andere Seite zurück', () => {
    const casters = merged();
    last.cull(look(0, 100));
    const north = drawn(casters);
    last.cull(look(0, -100));
    last.cull(look(0, 100));
    expect(drawn(casters)).toBe(north);
  });
});

describe('Meshes ohne Schatten', () => {
  it('Reihenfolge: Schattenwerfer nach Schattenbereich, sonst nur nach Blick', () => {
    expect([0, SHADOW_BIT, VIEW_BIT, SHADOW_BIT | VIEW_BIT].map(castOrder)).toEqual([2, 0, 1, 0]);
    expect([0, SHADOW_BIT, VIEW_BIT, SHADOW_BIT | VIEW_BIT].map(viewOrder)).toEqual([2, 2, 0, 0]);
  });

  it('bei tiefer Sonne fehlt nichts im Blick, Chunks nur im Schattenbereich fallen weg', () => {
    const scene = new THREE.Scene(), world = new ChunkManager(scene, 1);
    const sun = new THREE.DirectionalLight();
    sun.position.set(PX + 62, 19, PZ + 27); sun.target.position.set(PX, 0, PZ); // Morgensonne
    const c = sun.shadow.camera;
    c.left = c.bottom = -55; c.right = c.top = 55; c.far = 220; c.updateProjectionMatrix();
    world.shadowLight = sun;
    world.update(PX, PZ, 25);
    const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 450);
    cam.position.set(PX, 6, PZ); cam.lookAt(PX - 100, 4, PZ); cam.updateMatrixWorld(); // Blick von der Sonne weg
    world.cull(cam);
    const plain = scene.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && !o.castShadow && o.userData.cap !== undefined);
    expect(plain.length).toBeGreaterThan(0);
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const mtx = new THREE.Matrix4(), p = new THREE.Vector3();
    let hidden = 0, missing = 0;
    for (const m of plain) for (let i = m.count; i < (m.userData.cap as number); i++) {
      m.getMatrixAt(i, mtx);
      if (mtx.elements[0] === 1 && mtx.elements[12] === 0 && mtx.elements[14] === 0) continue;
      p.setFromMatrixPosition(mtx);
      hidden++;
      if (Math.hypot(p.x - PX, p.z - PZ) < 330 && f.containsPoint(p)) missing++;
    }
    expect(missing).toBe(0);
    expect(hidden).toBeGreaterThan(0);
  });
});
