import { describe, expect, it } from 'vitest';
import { BUST_PENALTY, DEATH_PENALTY, PENALTY_KEEP, bailPrice, penaltyCap, penaltyLoss } from './health';

describe('Strafen bei Tod und Festnahme', () => {
  it('Obergrenze steigt mit dem Level, Festnahme kostet das 1,5-Fache', () => {
    expect([1, 2, 5, 10].map((l) => penaltyCap(l, false))).toEqual([300, 450, 900, 1650]);
    expect([1, 5].map((l) => penaltyCap(l, true))).toEqual([450, 1350]);
    expect(penaltyCap(40, false)).toBe(2000);
    expect(penaltyCap(40, true)).toBe(3000);
    expect(penaltyCap(0, false)).toBe(300);
  });

  it('Anfang bleibt mild, mit viel Geld spürbar', () => {
    expect(penaltyLoss(500, DEATH_PENALTY, penaltyCap(1, false), PENALTY_KEEP)).toBe(35);
    expect(penaltyLoss(100, BUST_PENALTY, penaltyCap(1, true), PENALTY_KEEP)).toBe(0);
    expect(penaltyLoss(6000, DEATH_PENALTY, penaltyCap(5, false), PENALTY_KEEP)).toBe(585);
    expect(penaltyLoss(6000, BUST_PENALTY, penaltyCap(5, true), PENALTY_KEEP)).toBe(877);
    expect(penaltyLoss(50000, BUST_PENALTY, penaltyCap(8, true), PENALTY_KEEP)).toBe(2025);
  });
});

describe('Kaution', () => {
  it('steigt mit den Sternen und bleibt im Bereich des Startgelds', () => {
    expect([1, 2, 3].map(bailPrice)).toEqual([200, 300, 400]);
    expect(bailPrice(0)).toBe(200);
  });
});
