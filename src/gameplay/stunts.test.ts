import { describe, expect, it } from 'vitest';
import { FIRST_BONUS, hasStunt, StuntTracker, stuntCount, stuntMessage, stuntReward, type StuntSample } from './stunts';

/** Simuliert einen Flug: `air` Sekunden in der Luft, Weite `dist` entlang x, dann Landung. */
function fly(t: StuntTracker, air: number, dist: number, rampId: number | null = 3) {
  const dt = 0.05, n = Math.round(air / dt) + 1;
  let r = null;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const s: StuntSample = { airborne: true, x: k * dist, z: 0, y: 3 + 4 * k * (1 - k), rampId };
    expect(t.update(s, dt)).toBeNull();
  }
  r = t.update({ airborne: false, x: dist, z: 0, y: 0, rampId: null }, dt);
  return r;
}

describe('Stunt-Sprünge: Wertung', () => {
  it('kurze Hüpfer zählen nicht', () => {
    const t = new StuntTracker();
    expect(fly(t, 0.3, 6)).toBeNull();
    expect(stuntReward(6, 0.3)).toBe(0);
  });

  it('erster Sprung über die Zielweite: Bonus, Bit gesetzt; zweiter ohne Bonus', () => {
    const t = new StuntTracker(0, () => 24);
    const a = fly(t, 1.5, 32)!;
    expect(a.first).toBe(true);
    expect(a.reward).toBe(stuntReward(32, a.air) + FIRST_BONUS);
    expect(a.height).toBeCloseTo(1, 1);
    expect(hasStunt(t.mask, 3)).toBe(true);
    const b = fly(t, 1.5, 32)!;
    expect(b.first).toBe(false);
    expect(b.reward).toBe(stuntReward(32, b.air));
  });

  it('zu kurz für die Rampe: Geld ja, geschafft nein', () => {
    const t = new StuntTracker(0, () => 24);
    const r = fly(t, 1.0, 18)!;
    expect(r.first).toBe(false);
    expect(r.reward).toBeGreaterThan(0);
    expect(t.mask).toBe(0);
  });

  it('Sprung ohne Rampe (Hügelkuppe) bringt nie den Bonus', () => {
    const t = new StuntTracker();
    const r = fly(t, 1.2, 40, null)!;
    expect(r.first).toBe(false);
    expect(t.mask).toBe(0);
  });

  it('reset bricht den Flug ab', () => {
    const t = new StuntTracker();
    t.update({ airborne: true, x: 0, z: 0, y: 3, rampId: 1 }, 0.05);
    expect(t.inAir).toBe(true);
    t.reset();
    expect(t.update({ airborne: false, x: 30, z: 0, y: 0, rampId: null }, 0.05)).toBeNull();
  });

  it('zählt Bits und schreibt die Meldung', () => {
    expect(stuntCount(0)).toBe(0);
    expect(stuntCount(2 ** 0 + 2 ** 5 + 2 ** 19)).toBe(3);
    expect(stuntMessage({ rampId: 2, dist: 33.6, height: 2, air: 1.55, first: true, reward: 400 }, 4, 20)).toBe('EINZIGARTIGER SPRUNG 4/20 · 34 m · 1,6 s Luft · +400 €');
    expect(stuntMessage({ rampId: null, dist: 9, height: 0.5, air: 0.7, first: false, reward: 0 }, 0, 20)).toBe('STUNT-SPRUNG · 9 m · 0,7 s Luft');
  });
});
