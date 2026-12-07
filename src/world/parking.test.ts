import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, isOnBlock } from './city';
import { ROAD } from './dims';
import { TRACK_HALF } from './tramRoute';
import { CURB_OFFSET, clearCurbSpot, curbClear, freeParkingSpot, parkingSpot } from './parking';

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
  it('steht am Bordstein rechts neben der Fahrspur, fern von Mittellinie und Straßenbahngleis', () => {
    for (const [x, z] of [[10, 24], [38, 24], [24, 8], [24, 40], [-100.3, 77], [200, -150.5]]) {
      const s = parkingSpot(x, z);
      const along = Math.abs(Math.sin(s.heading)) > 0.5; // Straße in x-Richtung
      const across = along ? s.z : s.x;
      const center = Math.floor(across / CELL) * CELL + BLOCK + ROAD / 2; // Mitte der Straße, auf der das Auto steht
      const d = Math.abs(across - center);
      expect(d).toBeGreaterThan(ROAD / 2 - 2); // höchstens 2 m vom Bordstein
      expect(d - 1.1).toBeGreaterThan(TRACK_HALF + 2); // Lieferwagen (2,1 m breit) weit weg vom Gleis
      // Rechtsverkehr: die rechte Spur der Fahrtrichtung liegt auf derselben Seite wie der Parkplatz
      const lane = { x: -Math.cos(s.heading) * 3.5, z: Math.sin(s.heading) * 3.5 };
      expect(Math.sign(along ? lane.z : lane.x)).toBe(Math.sign(across - center));
    }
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
  it('meidet Leitkegel und Poller am Fahrbahnrand (Baustelle)', () => {
    const b = CELL * 3;
    const base = parkingSpot(b + 45, b + 24);
    // Kegelreihe 0,9 m vom Bordstein im Abstand 4 m über die ganze Blocklänge, wie in characterStreets
    const curbX = b + BLOCK, cones = Array.from({ length: 7 }, (_, k) => ({ x: curbX + 0.9, z: b + 12 + k * 4 }));
    const blocked = (x: number, z: number, r: number) => cones.some((c) => Math.hypot(c.x - x, c.z - z) < r + 0.22);
    expect(curbClear(base, blocked)).toBe(false);
    const s = freeParkingSpot(b + 45, b + 24, () => true, blocked);
    if (s) expect(curbClear(s, blocked)).toBe(true); // ausgewichen oder kein Platz
    const fixed = clearCurbSpot(base.x, b + 24, 0, blocked);
    expect(curbClear(fixed, blocked)).toBe(true);
    expect(Math.abs(fixed.z - (b + 24))).toBeGreaterThan(5); // aus der Kegelreihe herausgerückt
  });
});
