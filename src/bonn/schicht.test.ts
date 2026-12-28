import { beforeAll, describe, expect, it } from 'vitest';
import { setBonnBase } from './region';
import { hofNah, klinikNah, randstelle, versetzt } from './schicht';
import { BonnTown, bonnSpot } from './town';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let town: BonnTown; beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); });

describe('Bonn: Einsatzorte der Schichten', () => {
  it('Stellen liegen rechts der Straßenmitte auf der Fahrbahn, der Bordstein rechts davon', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let da = 0;
    for (let i = 0; i < 300; i++) {
      const m = [[-9905, -404], [-8560, -850], [-6440, 5430], [-13950, 1840]][i % 4], p = bonnSpot(town, m[0], m[1], 120, 310, rnd); if (!p) continue; const r = randstelle(town, p.x, p.z); if (!r) continue; da++;
      expect(Math.hypot(r.tx, r.tz)).toBeCloseTo(1); expect(r.bord).toBeLessThan(9); const s = town.drive.snap(r.x, r.z, 20)!; expect(s.d).toBeLessThan(9);
      const b = versetzt(r, 6, 2); expect((b.x - r.x) * r.tx + (b.z - r.z) * r.tz).toBeCloseTo(6); expect(-(b.x - r.x) * r.tz + (b.z - r.z) * r.tx).toBeCloseTo(2);
    }
    expect(da).toBeGreaterThan(200);
  });
  it('Krankenhaus und Betriebshof liegen an einer Straße', () => {
    for (const [x, z] of [[-9905, -404], [-6440, 5430], [-13950, 1840]]) for (const f of [klinikNah, hofNah]) { const p = f(town, x, z); expect(town.drive.snap(p.x, p.z, 5)!.d).toBeLessThan(0.5); }
  });
});
