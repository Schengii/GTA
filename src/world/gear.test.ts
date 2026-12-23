import { expect, it } from 'vitest';
import * as THREE from 'three';
import { vbox } from '../render/vcGeo';
import { Gear } from './gear';

it('Vorfeld-Ausstattung: nah ersetzt das Modell die einfachen Teile, fern liegen sie wieder vollständig im Index', () => {
  const g = new Gear(), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  g.p.push(vbox(1, 1, 1, 0, 0, 0, 0xffffff));
  let built = 0;
  for (const x of [0, 300]) g.add(x, 0, 2, (p) => p.push(vbox(1, 1, 1, x, 0, 0, 0xff0000), vbox(1, 1, 1, x, 1, 0, 0xff0000)), (k) => { built++; k.put('Fass', x, 0, 0); });
  g.p.push(vbox(1, 1, 1, 0, 0, 9, 0xffffff));
  const far = g.build(mat), all = far.geometry.attributes.position.count, box = all / 6;
  const drawn = () => Math.min(all, far.geometry.drawRange.count);
  g.update(150, 0);
  expect([drawn(), far.children.length, built]).toEqual([all, 0, 0]);
  g.update(10, 0);
  expect([drawn(), far.children.length, built]).toEqual([all - 2 * box, 1, 1]);
  // Der Rest bleibt an seinem Platz: erster und letzter Kasten gehören zu keiner Gruppe
  const idx = far.geometry.index!, pos = far.geometry.attributes.position;
  expect(pos.getZ(idx.getX(drawn() - 1))).toBeGreaterThan(8);
  g.update(50, 0); // im Umschaltspiel: bleibt nah
  expect(far.children[0].visible).toBe(true);
  g.update(290, 0);
  expect([drawn(), far.children[0].visible, far.children[1].visible, built]).toEqual([all - 2 * box, false, true, 2]);
  g.update(150, 0);
  expect(drawn()).toBe(all);
  g.update(10, 0);
  expect(built).toBe(2); // Modelle entstehen nur einmal
});
