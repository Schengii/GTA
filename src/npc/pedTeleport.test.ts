import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { PedestrianManager } from './pedestrians';

/**
 * Passanten springen nicht: Panik, Anruf mit anschließender Zeugenrolle, Niederschlag mit Aufstehen und Hilfe am Opfer
 * enden mit der Rückkehr aufs Gehwegraster (`reanchor`). Die Figur darf sich je Schritt (0,05 s) höchstens 0,35 m bewegen
 * (7 m/s; Rennen in Panik 4,2 m/s, Sprung zur Seite 6,5 m/s).
 */
describe('Passanten teleportieren sich nicht', () => {
  for (const seed of [4, 9, 17]) it(`Zufallsstart ${seed}`, () => {
    const restore = seedRandom(seed);
    const peds = new PedestrianManager(new THREE.Scene(), 24);
    for (let t = 0; t < 5; t += 0.05) peds.update(0.05, 55, 55, []);
    const last = new Map<object, { x: number; z: number }>();
    const jumps: string[] = [];
    let tt = 0;
    for (let k = 0; k < 6; k++) {
      peds.alarm(55 + k * 10, 55, 60, 7);
      const ws = peds.peds.filter((p) => p.state === 'walk' && !p.bridge && !p.help);
      if (ws[0]) peds.witnessCrime(ws[0].x + 20, ws[0].z, 40, true); // Anruf, danach Zeuge
      if (ws[1]) peds.damage(ws[1], 5, 1, 0); // niedergeschlagen, steht wieder auf
      if (ws[2]) ws[2].help = { x: ws[2].x + 6, z: ws[2].z + 2, mode: 'aid', t: 3 }; // hilft einem Opfer
      for (const p of peds.peds) if (p.help?.mode === 'witness') peds.question(p, null); // Zeugen entlassen
      for (let t = 0; t < 8; t += 0.05) {
        tt += 0.05;
        peds.update(0.05, 55, 55, []);
        for (const p of peds.peds) {
          const g = p.human.group.position, prev = last.get(p);
          const d = prev ? Math.hypot(g.x - prev.x, g.z - prev.z) : 0;
          if (d > 0.35 && p.state === 'walk') jumps.push(`${tt.toFixed(2)} s: ${d.toFixed(2)} m (${p.help?.mode ?? 'gehen'})`);
          last.set(p, { x: g.x, z: g.z });
        }
      }
    }
    restore();
    expect(jumps).toEqual([]);
  }, 20_000);
});
