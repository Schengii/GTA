import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createHuman } from './human';

const meshes = (h: ReturnType<typeof createHuman>) => { const l: THREE.Mesh[] = []; h.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); }); return l; };

describe('Figur: ferne Darstellung', () => {
  it('zeigt fern genau ein Mesh und nah wieder sechs', () => {
    const h = createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xf0c8a0 });
    expect(meshes(h).filter((m) => m.visible).length).toBe(6);
    h.setFar(true);
    expect(meshes(h).filter((m) => m.visible).length).toBe(1);
    h.setFar(false);
    expect(meshes(h).filter((m) => m.visible).length).toBe(6);
  });
  it('gehaltener Gegenstand bleibt in der Ferne sichtbar', () => {
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 });
    const gun = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    h.hold(gun); h.setFar(true);
    expect(gun.visible).toBe(true);
  });
});
