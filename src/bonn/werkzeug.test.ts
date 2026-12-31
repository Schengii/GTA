// @ts-expect-error: Node-Typen sind im Projekt nicht eingebunden, die Tests laufen aber in Node
import fs from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { setCarData } from '../vehicles/carData';
import { Arbeiter, GRIFFE } from './werkzeug';

const TUT: [string, string][] = [['WT-schaufel', 'schaufeln'], ['WT-besen', 'fegen'], ['WT-rechen', 'rechen'], ['WT-hammer', 'hammern'], ['WT-ruettelplatte', 'ruetteln'], ['WT-laubblaeser', 'blasen'], ['WT-fahne', 'winken']];
/** Größter Abstand der Hände vom Griff und kleinster Abstand der Griffe von der Körperachse. */
function messen(name: string, tut: string) {
  const a = new Arbeiter(new THREE.Scene(), name, tut, 3), p = new THREE.Vector3(), q = new THREE.Vector3(); let ab = 0, eng = 9, wo = ''; a.stell(3, 1, -2, 0.7); a.t = 0;
  for (let i = 0; i < 110; i++) {
    a.update(0.05, i * 0.05, 5); a.h.group.updateMatrixWorld(true);
    GRIFFE[name].forEach((g, k) => { if (!g) return; a.werk.localToWorld(p.set(...g!)); a.h.group.getObjectByName(k ? 'elbowR' : 'elbowL')!.localToWorld(q.set(0, -0.3, 0)); const d = p.distanceTo(q); if (d > ab) { ab = d; wo = `${k ? 'R' : 'L'} bei ${a.t.toFixed(2)}`; } a.h.group.getObjectByName('spine')!.worldToLocal(p); if (p.y < 0.6) eng = Math.min(eng, Math.max(Math.hypot(p.x * 0.75, p.z), 0)); });
  }
  return { ab, eng, wo };
}
describe('Werkzeug der Bonner Trupps', () => {
  beforeAll(() => setCarData(Uint8Array.from(fs.readFileSync('src/bonn/werktag.bin')).buffer as ArrayBuffer));
  it.each(TUT)('%s: Hände bleiben beim Ablauf %s am Griff', (name, tut) => { const m = messen(name, tut); console.log(name, m); expect(m.ab).toBeLessThan(0.05); expect(m.eng).toBeGreaterThan(0.12); });
});
