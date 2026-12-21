import { describe, expect, it } from 'vitest';
import { forecourtLeg, homeLeg } from './taskForce';
import { fbiForecourt, FBI } from '../world/fbiHq';
import { BLOCK, CELL } from '../world/dims';
import { FBI_BLOCK } from '../world/city';

const cx = FBI_BLOCK.i * CELL + BLOCK / 2, cz = FBI_BLOCK.j * CELL + BLOCK / 2;

describe('FBI-Wagen rücken vom Vorplatz aus', () => {
  it('Stellplätze liegen im Zaun, hinter den Fahnenmasten, Nase zum Gebäude', () => {
    const f = fbiForecourt(cx, cz);
    for (const b of f.bays) {
      expect(Math.abs(b.x - cx)).toBeLessThan(FBI.fence);
      expect(b.z).toBeGreaterThan(cz - 4 + 6); // hinter den Mästen (frontZ + 5,5)
      expect(b.z).toBeLessThan(f.gate.z);
      expect(b.heading).toBeCloseTo(Math.PI);
    }
  });

  it('der Weg führt rückwärts aus der Bucht, durchs Tor und auf die Spur in Fahrtrichtung', () => {
    for (const along of [1, -1] as const) for (const bay of [0, 1] as const) {
      const leg = forecourtLeg(cx, cz, bay, along);
      const f = fbiForecourt(cx, cz);
      expect(leg.rev).toBe(1);
      expect(leg.pts[0].z).toBeGreaterThan(f.bays[bay].z); // zurück, weg vom Gebäude
      expect(leg.pts.some((p) => p.x === cx && Math.abs(p.z - f.gate.z) < 2)).toBe(true); // durch die Toröffnung
      const last = leg.pts[leg.pts.length - 1];
      expect(Math.sign(last.x - cx)).toBe(along);
      expect(Math.abs(last.z - f.roadZ)).toBeLessThan(5); // auf der Fahrbahn
      expect(Math.sin(leg.end)).toBeCloseTo(along); // Blick längs der Straße
    }
  });

  it('der Heimweg führt durchs Tor auf den eigenen Stellplatz, Nase zum Gebäude', () => {
    const f = fbiForecourt(cx, cz);
    for (const bay of [0, 1] as const) {
      const leg = homeLeg(cx, cz, bay, { x: cx + 9, z: f.roadZ });
      expect(leg.rev).toBe(0); // vorwärts
      expect(leg.pts.some((p) => p.x === cx && Math.abs(p.z - f.gate.z) < 2)).toBe(true);
      expect(leg.pts[leg.pts.length - 1]).toEqual({ x: f.bays[bay].x, z: f.bays[bay].z });
      expect(leg.end).toBeCloseTo(Math.PI);
    }
  });
});
