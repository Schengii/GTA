import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChunkManager } from './chunkManager';

const PX = 12, PZ = 62;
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
