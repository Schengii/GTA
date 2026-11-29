import { describe, expect, it } from 'vitest';
import { interiorBoxes, pushOutOfBoxes, ROOM } from './interior';

describe('Innenraum: Möbelkollision', () => {
  it('jede Art außer ohne Möbel hat Körper innerhalb des Raums', () => {
    for (const k of ['food', 'gun', 'garage', 'dealer', 'home'] as const) {
      const boxes = interiorBoxes(k);
      expect(boxes.length).toBeGreaterThan(0);
      for (const b of boxes) { expect(Math.abs(b.x) + b.hx).toBeLessThanOrEqual(ROOM.hx + 0.01); expect(Math.abs(b.z) + b.hz).toBeLessThanOrEqual(ROOM.hz + 0.01); }
    }
  });
  it('schiebt aus einem Tisch heraus und lässt freie Stellen unberührt', () => {
    const cx = 1000, cz = -500;
    const free = pushOutOfBoxes(cx, cz + 4.5, cx, cz, 'food');
    expect(free).toEqual({ x: cx, z: cz + 4.5 });
    const inside = pushOutOfBoxes(cx - 5.8, cz + 0.4, cx, cz, 'food');
    const moved = Math.hypot(inside.x - (cx - 5.8), inside.z - (cz + 0.4));
    expect(moved).toBeGreaterThan(1);
    expect(pushOutOfBoxes(inside.x, inside.z, cx, cz, 'food')).toEqual(inside); // danach stabil
  });
  it('Autos im Autohaus blockieren', () => {
    const p = pushOutOfBoxes(-4.6, -1.3, 0, 0, 'dealer');
    expect(Math.abs(p.x + 4.6) + Math.abs(p.z + 1.3)).toBeGreaterThan(0.5);
  });
});
