import { expect, it } from 'vitest';
import type * as THREE from 'three';
import { sampleMeshes, toGeometry } from './bonnScene';
import { MeshOut } from './mesh';
import { partMat, roofMat, wallMat } from './materials';

/** Drei Attribute oder vier: Three.js übersetzt je nach Größe der Farbe ein anderes Programm. Passt das Probestück nicht, steht das Bild bei der Einfahrt nach Bonn sekundenlang. */
it('Probestücke der Kacheln haben Farben wie die gebauten Netze', () => {
  const m = new MeshOut({ color: ['u8n', 3] }); for (let i = 0; i < 3; i++) m.vert(i, 0, 0, 0, 1, 0, 9, 9, 9); m.tri(0, 1, 2);
  const echt = toGeometry(m.done()).getAttribute('color').itemSize, proben = sampleMeshes().children as THREE.Mesh[];
  for (const mat of [wallMat, roofMat, partMat]) expect(proben.find((q) => q.material === mat)!.geometry.getAttribute('color').itemSize).toBe(echt);
});
