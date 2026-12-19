import { describe, expect, it } from 'vitest';
import { ZOB_BAYS, ZOB_X0, ZOB_Z0 } from '../world/busStation';
import { BLOCK } from '../world/dims';
import { generateChunk, CHUNK_SIZE } from '../world/city';
import { ZOB_ARC_X, ZOB_LANE_Z, pathIn, pathOut } from './zobPaths';
import { BusService } from './busService';
import { TERMINAL_DWELL, dwellAt, nominalEta } from './busLines';
import { HUB_CENTER } from '../world/hub';

describe('Wege am Busbahnhof', () => {
  const data = generateChunk(Math.floor(ZOB_X0 / CHUNK_SIZE), Math.floor(ZOB_Z0 / CHUNK_SIZE));
  const inside = (p: { x: number; z: number }) => p.z > ZOB_Z0 - 4 && p.x > ZOB_X0 - 1 && p.x < ZOB_X0 + BLOCK + 1;
  it('Ein- und Ausfahrt liegen in jeder Bucht im Block und enden richtig', () => {
    ZOB_BAYS.forEach((b, k) => {
      const i = pathIn(k, ZOB_ARC_X - 5), o = pathOut(k);
      for (const p of [...i.pts, ...o.pts]) expect(inside(p), `Bucht ${k} ${p.x},${p.z}`).toBe(true);
      expect(i.rev).toBeGreaterThan(0);
      expect(Math.hypot(i.pts.at(-1)!.x - b.x, i.pts.at(-1)!.z - b.z)).toBeLessThan(0.1);
      expect(o.pts.at(-1)!.z).toBeCloseTo(ZOB_LANE_Z, 3);
      // Schritte nicht größer als 6 m (sonst ruckelt der Bus)
      for (const q of [i.pts, o.pts]) q.slice(1).forEach((p, n) => expect(Math.hypot(p.x - q[n].x, p.z - q[n].z)).toBeLessThan(6.5));
    });
  });
  it('Fahrwege schneiden keine festen Hindernisse', () => {
    for (let k = 0; k < ZOB_BAYS.length; k++) for (const p of [...pathIn(k, ZOB_ARC_X).pts, ...pathOut(k).pts]) {
      if (p.z < ZOB_Z0) continue; // Straße
      expect(data.colliders.filter((c) => c.r > 0 && Math.hypot(c.x - p.x, c.z - p.z) < c.r + 1.3), `Bucht ${k} ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toEqual([]);
    }
  });
});

describe('Linien am Busbahnhof', () => {
  it('Linien mit der Haltestelle am Tor halten dort länger', () => {
    const svc = new BusService();
    for (let i = 0; i < 40 && svc.ensureNear(HUB_CENTER.x, HUB_CENTER.z + 120); i++) { /* bauen */ }
    const term = [...svc.lines.values()].filter((l) => l.terminal !== undefined);
    expect(term.length).toBeGreaterThanOrEqual(1);
    for (const l of term) {
      expect(dwellAt(l, l.terminal!)).toBe(TERMINAL_DWELL);
      expect(l.events.find((e) => e.stop && Math.abs(e.s - l.stops[l.terminal!].s) < 1)!.delay).toBe(TERMINAL_DWELL);
      expect(nominalEta(l, l.terminal!, 0, 0)).toBeGreaterThanOrEqual(0);
    }
  });
});
