import { describe, expect, it } from 'vitest';
import { cordonPushOut } from './cordon';

describe('cordonPushOut (Spieler aus der Absperrung)', () => {
  it('lässt Punkte außerhalb in Ruhe', () => {
    expect(cordonPushOut(0, 0, 5, 3, 0, 7, 0, 1, 0.6)).toBeNull();
  });

  it('schiebt zur nächsten Seite hinaus, höchstens um step', () => {
    const q = cordonPushOut(0, 0, 5, 3, 0, 0, 2.5, 1, 0.6)!;
    expect(q.x).toBeCloseTo(0, 6);
    expect(q.z).toBeCloseTo(3.5, 6);
    const r = cordonPushOut(0, 0, 5, 3, 0, 0, 3.4, 1, 0.6)!;
    expect(r.z).toBeCloseTo(3.6, 6); // nur bis zum Rand
  });

  it('beachtet die Drehung', () => {
    const rot = Math.PI / 2; // lange Seite liegt dann entlang z
    expect(cordonPushOut(0, 0, 5, 3, rot, 0, 4, 1, 0.6)).not.toBeNull();
    expect(cordonPushOut(0, 0, 5, 3, rot, 4, 0, 1, 0.6)).toBeNull();
    const q = cordonPushOut(0, 0, 5, 3, rot, 2.5, 0, 10, 0.6)!;
    expect(Math.abs(q.x)).toBeCloseTo(3.6, 6);
  });
});
