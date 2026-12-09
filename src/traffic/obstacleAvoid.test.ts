import { describe, expect, it } from 'vitest';
import { passOffset, passTarget, passedPoint, scanAhead } from './obstacleAvoid';

/** Kreis-Hindernis bei (0, 10) mit Radius 1,2 plus Halbbreite 1. */
const pole = (x: number, z: number) => Math.hypot(x, z - 10) < 2.2;

describe('Hindernisse im Fahrweg (KI-Verkehr)', () => {
  it('scanAhead findet das Hindernis vor dem Wagen, nicht daneben', () => {
    const d = scanAhead(pole, 0, 0, 0, 2.5, 20);
    expect(d).toBeGreaterThan(7);
    expect(d).toBeLessThan(9);
    expect(scanAhead(pole, 5, 0, 0, 2.5, 20)).toBe(Infinity);
    expect(scanAhead(pole, 0, 0, Math.PI, 2.5, 20)).toBe(Infinity); // Blick weg
  });
  it('passOffset: links vorbei, wenn frei; nie rechts (Gehweg); null, wenn links zu', () => {
    expect(passOffset(pole, 0, 0, 0, 2.5, 8)).toBe(-2.4); // links = +x bei Blick nach +z (Seitenachse rechts = -x)
    const wallLeft = (x: number, z: number) => pole(x, z) || x > 1.5;
    expect(passOffset(wallLeft, 0, 0, 0, 2.5, 8)).toBeNull();
    const both = (x: number, z: number) => pole(x, z) || Math.abs(x) > 1.5;
    expect(passOffset(both, 0, 0, 0, 2.5, 8)).toBeNull();
  });
  it('passTarget liegt neben und hinter dem Hindernis, passedPoint erkennt das Überholen', () => {
    const t = passTarget(0, 10, 0, -2.4);
    expect(t.x).toBeCloseTo(2.4);
    expect(t.z).toBeCloseTo(14);
    expect(passedPoint(0, 5, 0, 0, 10, 3)).toBe(false);
    expect(passedPoint(0, 14, 0, 0, 10, 3)).toBe(true);
  });

  it('langer Wagen: Ausweichen nur, wenn die Gasse auch für seine Länge frei ist (Mittelstreifen-Mast hinter dem Hindernis)', () => {
    // Hindernis in der eigenen Spur bei z = 10, dahinter links (x = +2,9, die Seitenachse ist rechts positiv) ein Mast bei z = 17
    const blocked = (x: number, z: number) => (Math.abs(x) < 1.5 && Math.abs(z - 10) < 1) || (Math.abs(x - 2.9) < 1.5 && Math.abs(z - 17) < 1);
    expect(passOffset(blocked, 0, 0, 0, 2, 8)).not.toBeNull(); // Pkw (Standard 5 m): der Mast liegt außerhalb der Prüfstrecke
    expect(passOffset(blocked, 0, 0, 0, 2, 8, 12)).toBeNull(); // Bus: Prüfstrecke reicht bis hinter den Mast, kein Ausweichen
  });
});
