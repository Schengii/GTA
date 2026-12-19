import { describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three';
import { sampleChunkMeshes } from './chunkManager';

describe('Probestücke für das Vorübersetzen der Shader', () => {
  it('enthalten alle drei Beläge und das Umland und verbrauchen keinen Spielzufall', () => {
    const random = vi.spyOn(Math, 'random');
    const sample = sampleChunkMeshes();
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    const keys = new Set<string>();
    sample.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m)) keys.add(m.customProgramCacheKey()); });
    for (const key of ['gta-paving-0', 'gta-paving-1', 'gta-paving-2', 'gta-terrain', 'gta-crown-leaf', 'gta-crown-pine', 'gta-crown-bark', 'gta-crown-bush']) expect([...keys], key).toContain(key);
    expect(() => sample.dispose()).not.toThrow();
  });
});
