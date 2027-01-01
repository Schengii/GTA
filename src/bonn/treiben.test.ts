import { beforeAll, describe, expect, it } from 'vitest';
import { BONN_BUERO } from '../gameplay/bountyWiring';
import { Business, supplyPickup } from '../gameplay/business';
import { completionParts } from '../gameplay/completion';
import { emptyProgress } from '../gameplay/progress';
import { CHUNK_SIZE } from '../world/dims';
import { LAND_LEN, RAMP_COUNT, RAMP_LEN, RUN_LEN, ramps } from '../world/ramps';
import { buildTile, type BonnBuilt } from './build';
import { bonnBelag, bonnHeight, bonnTown, bonnWasser, inBonn, setBonnBase, setBonnGround } from './region';
import { SIGHTS } from './sights';
import { solidHit } from './solids';
import { bonnDatei } from './testdaten';
import { BonnTown, bonnSpot } from './town';

const kacheln = new Map<string, BonnBuilt>();
const kachel = (x: number, z: number) => { const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), k = `${cx}_${cz}`; let b = kacheln.get(k); if (!b) { b = buildTile(bonnDatei(k), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); kacheln.set(k, b); } return b; };
beforeAll(() => { setBonnBase(bonnDatei('basis')); bonnTown.map = new BonnTown(bonnDatei('karte')); bonnTown.spot = bonnSpot; return () => { bonnTown.map = null; bonnTown.spot = null; }; });

describe('Nebenbeschäftigungen in Bonn', () => {
  it('Rampen stehen auf ebener Wiese, Anlauf und Landezone sind frei von Häusern, Bäumen, Straßen und Wasser', () => {
    const bonn = ramps().slice(RAMP_COUNT); expect(bonn).toHaveLength(8);
    for (const r of bonn) { const n = `Rampe ${r.id}`, s = Math.sin(r.heading), c = Math.cos(r.heading), felder = new Set<BonnBuilt>(); expect(inBonn(r.x, r.z), n).toBe(true); expect(SIGHTS.every((q) => Math.hypot(q.x - r.x, q.z - r.z) > 90), n).toBe(true);
      for (let a = -RAMP_LEN / 2 - RUN_LEN; a <= RAMP_LEN / 2 + LAND_LEN; a += 4) for (const w of [-6, -3, 0, 3, 6]) { const x = r.x + s * a - c * w, z = r.z + c * a + s * w, b = kachel(x, z), y = bonnHeight(x, z);
        expect(Math.abs(y - r.base), `${n} bei ${a}`).toBeLessThan(Math.abs(a) <= RAMP_LEN / 2 ? 0.4 : 2.4); expect(bonnBelag(x, z), n).not.toBe(0); expect(bonnWasser(x, z), n).toBeNull(); expect(solidHit(b.solids, x, y + 1, z, 1), n).toBe(false); felder.add(b); }
      for (const b of felder) for (const q of b.things.colliders) { const dx = q.x - r.x, dz = q.z - r.z, a = dx * s + dz * c, w = Math.abs(-dx * c + dz * s) - q.r; if (q.r > 0 && a > -RAMP_LEN / 2 - RUN_LEN && a < RAMP_LEN / 2 + LAND_LEN) expect(w, `${n}: Baum oder Mast bei ${a.toFixed(0)}`).toBeGreaterThan(3.5); } }
  }, 90_000);

  it('Kopfgeldbüro sitzt außen an einer Hauswand, davor liegt der Gehweg frei', () => {
    const { x, z, nx, nz, y } = BONN_BUERO, b = kachel(x, z); expect(Math.hypot(nx, nz)).toBeCloseTo(1, 2);
    for (const q of [-1.4, 0, 1.4]) { const px = x + nz * q, pz = z - nx * q; expect(solidHit(b.solids, px - nx * 0.4, y + 1.5, pz - nz * 0.4, 0.05)).toBe(true); for (const d of [0.6, 1.1, 2.5]) { expect(solidHit(b.solids, px + nx * d, y + 1.5, pz + nz * d, 0.3)).toBe(false); expect(Math.abs(bonnHeight(px + nx * d, pz + nz * d) - y)).toBeLessThan(0.3); } }
  });

  it('Ware liegt an einer Bonner Straße, nicht in der alten Stadt', () => {
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const [x, z] of [[-10678, -811], [-6432, 5195], [-8900, -807]]) for (let i = 0; i < 20; i++) { const q = supplyPickup(rnd, x, z), d = Math.hypot(q.x - x, q.z - z); expect(inBonn(q.x, q.z)).toBe(true); expect(d).toBeGreaterThan(150); expect(d).toBeLessThan(900); }
  });

  it('Bonner Rampen und Gaststätte senken den Gesamtfortschritt nicht', () => {
    const progress = { ...emptyProgress(), stuntMask: 2 ** 28 - 1 }, t = completionParts({ story: 0, storyTotal: 10, progress, businessKinds: 6, properties: [] }), von = (k: string) => t.find((q) => q.key === k)!;
    expect([von('stunts').done, von('stunts').total, von('business').done, von('business').total]).toEqual([20, 20, 5, 5]);
    const b = new Business(); expect(b.buy('tavern', -10678, -811, 50000, () => {}).ok).toBe(true); expect(Business.parse(JSON.parse(JSON.stringify(b.toJSON()))).ownsKind('tavern')).toBe(true);
  });
});
