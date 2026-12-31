import * as THREE from 'three';
import { expect, it } from 'vitest';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { TaxiFares } from './taxiFares';

it('ein Fahrgast steigt auch weit weg von seinem Einstieg wieder aus', () => {
  const T = new TaxiFares(new THREE.Scene()), v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), ai = { vehicle: v, yieldT: 0 }, da = new Set<string>(); let weit = 0;
  for (let i = 0; i < 4000 && !da.has('leave'); i++) { // bremst, solange der Fahrgast es verlangt, sonst 10 m/s
    const tempo = ai.yieldT > 0 ? 0 : 10; ai.yieldT = Math.max(0, ai.yieldT - 0.05); v.vx = 0; v.vz = tempo; v.z += tempo * 0.05; T.update(0.05, v.x + 25, v.z, [ai], i * 0.05); const f = T.fares[0]; if (!f) continue; da.add(f.phase); if (f.phase === 'ride') weit = Math.max(weit, Math.hypot(f.human.group.position.x - v.x, f.human.group.position.z - v.z));
  }
  expect(weit).toBeGreaterThan(200); expect([...da]).toEqual(expect.arrayContaining(['board', 'ride', 'halt', 'exit', 'leave']));
});
