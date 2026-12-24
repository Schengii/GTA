import { describe, expect, it } from 'vitest';
import { Vehicle } from '../vehicles/vehicle';
import { POLICE_SPEC } from '../npc/police';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { driveToKerb, kerbSpot } from './kerbPark';
import { ROAD_CENTER } from './trafficAI';
import { CELL } from '../world/dims';

const line = ROAD_CENTER + 2 * CELL, mid = ROAD_CENTER + CELL / 2; // Straße entlang x, Mitte eines Abschnitts

describe('Halten am Straßenrand (kerbPark)', () => {
  for (const [name, h, sx] of [['ostwärts', Math.PI / 2, 1], ['westwärts', -Math.PI / 2, -1]] as const) it(`${name}: steht rechts am Rand, gerade und neben der Spur eines Feuerwehrwagens`, () => {
    const v = new Vehicle(POLICE_SPEC, mid - sx * 42, line + sx * 2.25, h);
    v.vx = sx * 9;
    const spot = kerbSpot(v, mid + sx * 12, line, 9, null, [v])!;
    expect(spot).not.toBeNull();
    const st = { side: 0, stuckT: 0, reverseT: 0 };
    let t = 0;
    while (t < 12 && !driveToKerb(v, st, spot, 0.05, null, [v])) t += 0.05;
    expect(t).toBeLessThan(9);
    const right = (v.z - line) * sx;
    expect(right).toBeGreaterThan(5);
    expect(right).toBeLessThan(6.2);
    expect(Math.abs(Math.sin(v.heading) - sx)).toBeLessThan(0.02);
    // breiter Wagen auf der Spur einer Nebenstraße (2,25 m neben der Mitte) passt vorbei
    expect(right - v.spec.width / 2).toBeGreaterThan(2.25 + VEHICLE_SPECS.firetruck.width / 2);
  });

  it('kein Platz: Rand belegt, Ort an einer anderen Straße oder Wagen in der Kurve', () => {
    const v = new Vehicle(POLICE_SPEC, mid - 42, line + 2.25, Math.PI / 2);
    const wall = Array.from({ length: 12 }, (_, i) => new Vehicle(VEHICLE_SPECS.sedan, mid - 24 + i * 5, line + 5.6, Math.PI / 2));
    expect(kerbSpot(v, mid + 12, line, 9, null, [v, ...wall])).toBeNull();
    expect(kerbSpot(v, mid + 12, line + CELL, 9, null, [v])).toBeNull();
    v.heading = Math.PI / 4;
    expect(kerbSpot(v, mid + 12, line, 9, null, [v])).toBeNull();
  });
});
