import { describe, expect, it } from 'vitest';
import { PAY_PER_HIT, RANGE_TIME, RANGE_X, RANGE_Y, RANGE_Z, ShootingRange, rayTarget } from './shootingRange';

/** Strahl vom Punkt (0, 1.5, z0) genau auf die Mitte der Scheibe i. */
const aimAt = (i: number, z0 = 0) => {
  const dx = RANGE_X - 0, dy = RANGE_Y - 1.5, dz = RANGE_Z[i] - z0, l = Math.hypot(dx, dy, dz);
  return [0, 1.5, z0, dx / l, dy / l, dz / l] as const;
};

describe('Schießstand', () => {
  it('trifft Scheiben nur an der linken Wand und innerhalb des Radius', () => {
    expect(rayTarget(...aimAt(1))).toBe(1);
    expect(rayTarget(0, 1.5, 0, 1, 0, 0)).toBeNull(); // nach rechts
    expect(rayTarget(0, 1.5, 0, -1, 0.6, 0)).toBeNull(); // über die Scheiben hinweg
  });

  it('zählt nur die leuchtende Scheibe, wechselt danach und endet nach der Zeit', () => {
    const r = new ShootingRange(() => 0);
    r.start();
    expect(r.lit).toBe(0);
    expect(r.shoot(...aimAt(1))).toBe('wrong');
    expect(r.shoot(...aimAt(0))).toBe('hit');
    expect(r.lit).not.toBe(0);
    expect(r.hits).toBe(1);
    expect(r.shots).toBe(2);
    let ended = false;
    for (let t = 0; t < RANGE_TIME + 1 && !ended; t += 0.5) ended = r.update(0.5);
    expect(ended).toBe(true);
    expect(r.active).toBe(false);
    expect(r.shoot(...aimAt(0))).toBeNull();
  });

  it('zahlt je Treffer, beim neuen Rekord doppelt', () => {
    const r = new ShootingRange(() => 0);
    r.start();
    for (let k = 0; k < 5; k++) r.shoot(...aimAt(r.lit));
    expect(r.result(10)).toEqual({ hits: 5, shots: 5, record: false, pay: 5 * PAY_PER_HIT });
    expect(r.result(4).pay).toBe(5 * PAY_PER_HIT * 2);
  });
});
