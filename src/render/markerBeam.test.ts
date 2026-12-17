import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BEAM_FADE_FAR, BEAM_FADE_NEAR, MARKER_R, questMarker } from './markerBeam';

describe('Zielmarker', () => {
  it('ist ein Mesh mit geteilter Geometrie und eigener Farbe', () => {
    const a = questMarker(0xff0000), b = questMarker(0x00ff00);
    expect(a.geometry).toBe(b.geometry);
    a.material.color.setHex(0x0000ff);
    expect(b.material.color.getHex()).toBe(0x00ff00);
    expect(a.geometry.index!.count / 3).toBeLessThan(150);
  });
  it('reicht über die Dächer, der Ring entspricht dem Zielradius, nah am Ziel bleibt der Strahl aus', () => {
    const box = new THREE.Box3().setFromBufferAttribute(questMarker(0xffffff).geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(box.max.y).toBeGreaterThan(60);
    expect(box.max.x).toBeCloseTo(MARKER_R, 1);
    expect(BEAM_FADE_NEAR).toBeGreaterThan(MARKER_R * 2);
    expect(BEAM_FADE_FAR).toBeGreaterThan(BEAM_FADE_NEAR);
  });
});
