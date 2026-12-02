import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, isOnBlock } from './city';
import { CURB_OFFSET, freeParkingSpot, parkingSpot } from './parking';

describe('Bordsteinparkplatz', () => {
  it('liegt auf der Fahrbahn, nicht auf dem Block', () => {
    for (const [x, z] of [[10, 24], [38, 24], [24, 8], [24, 40], [-100.3, 77], [200, -150.5]]) {
      const s = parkingSpot(x, z);
      expect(isOnBlock(s.x, s.z)).toBe(false);
    }
  });
  it('wählt die nächste Kante und die Fahrtrichtung der rechten Spur', () => {
    const b = CELL * 3; // Block (3,3) beginnt bei b
    const east = parkingSpot(b + 45, b + 20);
    expect(east).toEqual({ x: b + BLOCK + CURB_OFFSET, z: b + 20, heading: 0 });
    const west = parkingSpot(b + 3, b + 20);
    expect(west.heading).toBeCloseTo(Math.PI);
    expect(west.x).toBeCloseTo(b - CURB_OFFSET);
    const north = parkingSpot(b + 20, b + 2);
    expect(north.heading).toBeCloseTo(Math.PI / 2);
    expect(north.z).toBeCloseTo(b - CURB_OFFSET);
    const south = parkingSpot(b + 20, b + 46);
    expect(south.heading).toBeCloseTo(-Math.PI / 2);
    expect(south.z).toBeCloseTo(b + BLOCK + CURB_OFFSET);
  });
  it('funktioniert auch bei negativen Koordinaten', () => {
    const s = parkingSpot(-CELL + 45, -CELL + 10);
    expect(s.x).toBeCloseTo(-CELL + BLOCK + CURB_OFFSET);
  });
  it('weicht belegten Plätzen entlang des Bordsteins aus und parkt nie in der Kreuzung', () => {
    const b = CELL * 3;
    const taken: { x: number; z: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const s = freeParkingSpot(b + 45, b + 24, (x, z) => !taken.some((t) => Math.hypot(t.x - x, t.z - z) < 5.5))!;
      expect(s).not.toBeNull();
      expect(taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 5.5)).toBe(false);
      taken.push(s);
    }
    // Kein Platz mehr: alles belegt
    expect(freeParkingSpot(b + 45, b + 24, () => false)).toBeNull();
    // Tür dicht an der Kreuzung: Ausweichplatz bleibt innerhalb der Blockgrenzen
    const near = freeParkingSpot(b + 47, b + 46, () => true)!;
    const along = ((near.z % CELL) + CELL) % CELL; // Ostkante: Straße verläuft in z-Richtung
    expect(along).toBeGreaterThanOrEqual(3);
    expect(along).toBeLessThanOrEqual(BLOCK - 3);
  });
});
