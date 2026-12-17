import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HeadBeam } from './headBeam';

describe('HeadBeam', () => {
  it('brennt nur nachts und wechselt mit dem Kopfwagen', () => {
    const a = new THREE.Group(), b = new THREE.Group(), beam = new HeadBeam();
    beam.update(a, 20, 1, 0.1);
    expect(beam.mesh.visible).toBe(false);
    beam.update(a, 20, 1, 0.9);
    expect(beam.mesh.visible).toBe(true); expect(beam.mesh.parent).toBe(a);
    beam.update(b, 20, -1, 0.9);
    expect(beam.mesh.parent).toBe(b); expect(beam.mesh.position.z).toBeLessThan(0);
    expect(a.children).not.toContain(beam.mesh);
  });
});
