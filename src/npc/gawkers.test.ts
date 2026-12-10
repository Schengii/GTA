import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { GAWK_MAX, GAWK_STAND, PedestrianManager } from './pedestrians';

const X = 55, Z = 55;
describe('Schaulustige am Wrack', () => {
  let restore = () => {};
  beforeEach(() => { restore = seedRandom(1); });
  afterEach(() => restore());

  function scene() {
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, X, Z, []);
    peds.peds.forEach((p, i) => { p.x = X + 14 + i; p.z = Z; p.bridge = undefined; p.panic = 0; p.help = undefined; });
    return peds;
  }
  const gawking = (peds: PedestrianManager) => peds.peds.filter((p) => p.help?.mode === 'gawk');
  const run = (peds: PedestrianManager, secs: number) => { for (let t = 0; t < secs; t += 0.1) peds.update(0.1, X, Z, []); };

  it('höchstens GAWK_MAX bleiben stehen, auch bei wiederholtem Aufruf', () => {
    const peds = scene();
    expect(peds.gather(X, Z)).toBe(GAWK_MAX);
    peds.gather(X, Z);
    expect(gawking(peds)).toHaveLength(GAWK_MAX);
  });

  it('stellen sich außerhalb der Absperrung auf, auch wenn das Wrack am Bordstein liegt', () => {
    for (let dx = -12; dx <= 12; dx += 3) for (let dz = -12; dz <= 12; dz += 3) {
      const peds = scene(), x = X + dx, z = Z + dz;
      peds.peds.forEach((p, i) => { p.x = x + 14 + i; p.z = z; });
      peds.gather(x, z);
      for (const p of gawking(peds)) expect(Math.hypot(p.help!.stand!.x - x, p.help!.stand!.z - z)).toBeGreaterThanOrEqual(GAWK_STAND);
    }
  });

  it('gehen nach einer Weile weiter und kommen nicht zurück', () => {
    const peds = scene(), first = (peds.gather(X, Z), gawking(peds));
    run(peds, 40);
    expect(gawking(peds)).toHaveLength(0);
    peds.gather(X, Z);
    for (const p of gawking(peds)) expect(first).not.toContain(p);
  });

  it('fliehen bei Gefahr', () => {
    const peds = scene();
    peds.gather(X, Z);
    peds.alarm(X, Z, 40, 5);
    expect(gawking(peds)).toHaveLength(0);
  });

  it('stehen nicht im Weg, wenn jemand eine Tat melden soll', () => {
    const peds = scene();
    peds.gather(X, Z);
    expect(peds.witnessCrime(X, Z, 40, true)).toBe(true);
  });
});
