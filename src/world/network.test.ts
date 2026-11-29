import { describe, it, expect } from 'vitest';
import { segment, segmentFrom, canLeave, canEnter, exitsFor, nodeKind, isMainLine, yieldsTo } from './network';

const N = 24;
const key = (i: number, j: number) => `${i},${j}`;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

describe('Straßennetz', () => {
  it('ist deterministisch', () => {
    for (let k = -10; k < 10; k++) expect(segment('x', k, 3 * k + 1)).toEqual(segment('x', k, 3 * k + 1));
  });

  it('Hauptstraßen sind durchgehend main', () => {
    for (let p = -20; p < 20; p++) {
      expect(segment('x', 3, p).type).toBe('main');
      expect(segment('z', -6, p).type).toBe('main');
    }
  });

  it('Abschnitte an Hauptstraßen sind immer zweispurige Nebenstraßen', () => {
    for (let line = -12; line < 12; line++) {
      if (isMainLine(line)) continue;
      for (let p = -30; p < 30; p++) {
        if (((p % 3) + 3) % 3 !== 1) expect(segment('z', line, p).type).toBe('side');
      }
    }
  });

  it('alle Kreuzungen sind erreichbar und zurück erreichbar (stark zusammenhängend)', () => {
    const total = (2 * N + 1) ** 2;
    const reach = (fwd: boolean) => {
      const seen = new Set<string>([key(0, 0)]);
      const stack: [number, number][] = [[0, 0]];
      while (stack.length) {
        const [i, j] = stack.pop()!;
        for (const [dx, dz] of DIRS) {
          const ok = fwd
            ? canLeave(i, j, dx, dz) && canEnter(i + dx, j + dz, dx, dz)
            : canLeave(i + dx, j + dz, -dx, -dz) && canEnter(i, j, -dx, -dz);
          const ni = i + dx, nj = j + dz;
          if (!ok || Math.abs(ni) > N || Math.abs(nj) > N || seen.has(key(ni, nj))) continue;
          seen.add(key(ni, nj));
          stack.push([ni, nj]);
        }
      }
      return seen.size;
    };
    expect(reach(true)).toBe(total);
    expect(reach(false)).toBe(total);
  });

  it('es gibt Einbahnstraßen, Sackgassen und gesperrte Abschnitte', () => {
    const types = new Set<string>();
    for (let line = -12; line < 12; line++) for (let p = -12; p < 12; p++) types.add(segment('x', line, p).type);
    for (const t of ['main', 'side', 'oneway', 'deadend', 'closed']) expect(types.has(t)).toBe(true);
  });

  it('Einbahnstraße: nur eine Richtung befahrbar', () => {
    let found = 0;
    for (let line = -12; line < 12; line++) for (let p = -12; p < 12; p++) {
      const s = segment('x', line, p);
      if (s.type !== 'oneway') continue;
      found++;
      expect(canLeave(p, line, 1, 0)).toBe(s.dir === 1);
      expect(canLeave(p + 1, line, -1, 0)).toBe(s.dir === -1);
    }
    expect(found).toBeGreaterThan(0);
  });

  it('exitsFor liefert nur befahrbare Richtungen und wendet höchstens als Notlösung', () => {
    for (let i = -10; i < 10; i++) for (let j = -10; j < 10; j++) {
      for (const [dx, dz] of DIRS) {
        const ex = exitsFor(i, j, dx, dz);
        expect(ex.length).toBeGreaterThan(0);
        for (const [x, z] of ex) if (!(x === -dx && z === -dz)) expect(canLeave(i, j, x, z)).toBe(true);
      }
    }
  });

  it('Ampeln nur an Kreuzungen zweier Hauptstraßen; Nebenstraße weicht der Hauptstraße', () => {
    expect(nodeKind(0, 0)).toBe('signal');
    expect(nodeKind(3, 6)).toBe('signal');
    expect(nodeKind(1, 0)).toBe('priority');
    expect(yieldsTo(0, 1, 0, 1)).toBe(false);
    expect(yieldsTo(1, 0, 0, 1)).toBe(true);
    expect(yieldsTo(0, 0, 0, 1)).toBe(false);
  });
});

import { chooseTurnNet } from '../traffic/trafficAI';
describe('chooseTurnNet', () => {
  it('wählt nur erlaubte Ausfahrten und nie eine Sackgasse oder gesperrte Straße', () => {
    for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) for (const [dx, dz] of DIRS) {
      if (!canEnter(i, j, dx, dz)) continue;
      for (const r of [0, 0.3, 0.7, 0.95]) {
        const t = chooseTurnNet(i, j, { dx, dz }, r);
        expect(canLeave(i, j, t.dx, t.dz)).toBe(true);
        expect(segmentFrom(i, j, t.dx, t.dz).type).not.toBe('deadend');
      }
    }
  });
});
