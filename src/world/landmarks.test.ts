import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { generateChunk, groundHeight } from './city';
import { CHUNK_SIZE } from './dims';
import { FERRIS, LIGHTHOUSE, TOWER_FOOT, TV_TOWER } from './landmarkSpots';
import { hazeAt, pullIn } from '../render/farObject';
import { Landmarks } from './landmarks';

const chunkAt = (x: number, z: number) => generateChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));
const sky = { night: 1, rain: 0, fog: new THREE.Color(0x222233), power: 1, view: 1 };

describe('Wahrzeichen', () => {
  it('Fernsehturm steht im Park, ohne Haus, mit geschlossenem Hindernisring', () => {
    const d = chunkAt(TV_TOWER.x, TV_TOWER.z);
    expect(d.blocks.some((b) => b.park && b.x === TV_TOWER.x && b.z === TV_TOWER.z)).toBe(true);
    for (const b of d.buildings) expect(Math.abs(b.x - TV_TOWER.x) > b.w / 2 + 6 || Math.abs(b.z - TV_TOWER.z) > b.d / 2 + 6).toBe(true);
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2, x = TV_TOWER.x + Math.cos(a) * (TOWER_FOOT - 0.6), z = TV_TOWER.z + Math.sin(a) * (TOWER_FOOT - 0.6);
      expect(d.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.35)).toBe(true);
    }
  });
  it('Riesenrad steht auf dem Strand, Leuchtturm im flachen Wasser, beide freigeräumt', () => {
    expect(Math.abs(groundHeight(FERRIS.x, FERRIS.z, 1) - FERRIS.ground)).toBeLessThan(0.5);
    expect(groundHeight(LIGHTHOUSE.x, LIGHTHOUSE.z, 0)).toBeLessThan(0);
    expect(chunkAt(FERRIS.x, FERRIS.z).props.some((p) => Math.hypot(p.x - FERRIS.x, p.z - FERRIS.z) < 6)).toBe(false);
  });
  it('ferne Bauwerke bleiben innerhalb der Sichtweite und im Dunst erkennbar', () => {
    expect(pullIn(100, 330)).toBe(1);
    expect(pullIn(1500, 330) * 1500).toBeCloseTo(330);
    expect(hazeAt(1500, 0)).toBeLessThan(0.8);
    expect(hazeAt(1500, 1)).toBe(1);
  });
  it('Winkel zur Kamera bleibt beim Heranholen gleich', () => {
    const scene = new THREE.Scene(), marks = new Landmarks(scene, []), cam = new THREE.Vector3(-500, 3, -900);
    marks.update(0.1, cam, sky, true);
    const p = scene.children[0].position.clone().sub(cam).normalize(), q = new THREE.Vector3(TV_TOWER.x, 0.25, TV_TOWER.z).sub(cam).normalize();
    expect(p.distanceTo(q)).toBeLessThan(1e-6);
  });
});
