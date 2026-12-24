import { expect, it } from 'vitest';
import { PACKAGE_REACH, buildPackageMesh, updatePackageMesh } from './collectibleMesh';
import { collectibles, markFound } from './collectibles';

it('zeichnet nur nahe, noch nicht gefundene Päckchen', () => {
  const list = collectibles(), mesh = buildPackageMesh(list), c = list[0];
  const near = list.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) <= PACKAGE_REACH).length;
  updatePackageMesh(mesh, list, 0, 0, 0, c.x, c.z);
  expect(mesh.count).toBe(near); expect(near).toBeGreaterThan(0); expect(near).toBeLessThan(list.length / 2);
  const [a, b] = markFound(0, 0, c.id);
  updatePackageMesh(mesh, list, a, b, 0, c.x, c.z);
  expect(mesh.count).toBe(near - 1);
  updatePackageMesh(mesh, list, 0, 0, 0, 99999, 99999);
  expect(mesh.count).toBe(0);
});
