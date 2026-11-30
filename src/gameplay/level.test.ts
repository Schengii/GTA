import { describe, expect, it } from 'vitest';
import { MAX_LEVEL, addXp, levelInfo, levelOf, levelReward, maxHealthFor, xpForReward, xpTo } from './level';
import { emptyProgress, parseProgress } from './progress';

describe('Spieler-Level', () => {
  it('Stufen wachsen mit den XP und enden bei der Höchststufe', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(99)).toBe(1);
    expect(levelOf(100)).toBe(2);
    expect(levelOf(299)).toBe(2);
    expect(levelOf(300)).toBe(3);
    expect(levelOf(1e9)).toBe(MAX_LEVEL);
    for (let l = 2; l <= MAX_LEVEL; l++) expect(xpTo(l)).toBeGreaterThan(xpTo(l - 1));
  });
  it('levelInfo: Fortschritt in der Stufe', () => {
    const i = levelInfo(150);
    expect(i.level).toBe(2);
    expect(i.into).toBe(50);
    expect(i.need).toBe(200);
    expect(i.fraction).toBeCloseTo(0.25);
    expect(levelInfo(1e9)).toMatchObject({ level: MAX_LEVEL, need: 0, fraction: 1 });
  });
  it('addXp meldet jede erreichte Stufe, auch mehrere auf einmal', () => {
    const d = { xp: 0 };
    expect(addXp(d, 50)).toEqual([]);
    expect(addXp(d, 60)).toEqual([2]);
    expect(addXp(d, 600)).toEqual([3, 4]);
    expect(addXp(d, 0)).toEqual([]);
    expect(addXp(d, -5)).toEqual([]);
    expect(d.xp).toBe(710);
  });
  it('Leben und Prämie wachsen mit der Stufe', () => {
    expect(maxHealthFor(1)).toBe(200);
    expect(maxHealthFor(10)).toBe(236);
    expect(levelReward(3)).toBeGreaterThan(levelReward(2));
    expect(xpForReward(4000)).toBeGreaterThan(xpForReward(400));
    expect(xpForReward(1)).toBeGreaterThanOrEqual(10);
  });
  it('XP stehen in der Statistik und überstehen Speichern und Laden', () => {
    const p = emptyProgress();
    addXp(p, 420);
    expect(parseProgress(JSON.parse(JSON.stringify(p))).xp).toBe(420);
    expect(parseProgress({ xp: -3 }).xp).toBe(0);
    expect(parseProgress({}).xp).toBe(0);
  });
});

import { priceFactor, MAX_LEVEL as ML } from './level';
import { buy } from './shops';
import { PlayerStats } from './health';
describe('Treuerabatt', () => {
  it('Faktor sinkt je Stufe, ist gedeckelt und senkt den Ladenpreis', () => {
    expect(priceFactor(1)).toBe(1);
    expect(priceFactor(11)).toBeCloseTo(0.95);
    expect(priceFactor(ML)).toBeCloseTo(0.855);
    expect(priceFactor(999)).toBe(priceFactor(ML));
    const mk = (f: number) => { const s = new PlayerStats(); s.money = 1000; s.health = 10; buy('hospital', 0, { stats: s, repair: () => 'none', recolor: () => false, priceFactor: f }); return 1000 - s.money; };
    expect(mk(1)).toBe(40);
    expect(mk(0.5)).toBe(20);
  });
});
