import { describe, expect, it, vi } from 'vitest';
import { PlayerStats } from './health';
import { emptyProgress, parseProgress } from './progress';
import { buy } from './shopBuy';
import { SHOPS, type ShopCtx } from './shops';
import { nearClerkAt } from './interiorActions';
import { FITNESS_MAX, FITNESS_STEP, READ_XP, VISIT_COOLDOWN, blessedTerms, fitnessBonus, visit } from './wellness';

const ctx = (money = 1000) => {
  const stats = new PlayerStats();
  stats.money = money;
  return { progress: emptyProgress(), stats, gainXp: vi.fn(), save: vi.fn() };
};

describe('Studio, Bibliothek, Kirche', () => {
  it('Training hebt das Höchstleben, einmal je Spieltag und höchstens fünfmal', () => {
    const c = ctx(), base = c.stats.maxHealth;
    expect(visit('gym', 80, c).ok).toBe(true);
    expect(c.stats.maxHealth).toBe(base + FITNESS_STEP);
    expect(c.stats.money).toBe(920);
    expect(visit('gym', 80, c).ok).toBe(false);
    expect(c.stats.money).toBe(920);
    for (let i = 1; i < FITNESS_MAX; i++) { c.progress.playSeconds += VISIT_COOLDOWN; expect(visit('gym', 80, c).ok).toBe(true); }
    c.progress.playSeconds += VISIT_COOLDOWN;
    expect(visit('gym', 80, c).msg).toContain('Bestform');
    expect(fitnessBonus(c.progress)).toBe(FITNESS_MAX * FITNESS_STEP);
  });
  it('Lesen bringt XP, ohne Geld und mit Sperrfrist', () => {
    const c = ctx(0);
    expect(visit('library', 0, c).ok).toBe(true);
    expect(c.gainXp).toHaveBeenCalledWith(READ_XP);
    expect(visit('library', 0, c).ok).toBe(false);
    expect(c.gainXp).toHaveBeenCalledTimes(1);
  });
  it('Segen halbiert den Verlust und lässt sich nicht stapeln', () => {
    const c = ctx();
    expect(blessedTerms(c.progress, 0.1, 300)).toEqual({ penalty: 0.1, cap: 300 });
    expect(visit('church', 150, c).ok).toBe(true);
    expect(visit('church', 150, c).ok).toBe(false);
    expect(c.stats.money).toBe(850);
    expect(blessedTerms(c.progress, 0.1, 300)).toEqual({ penalty: 0.05, cap: 150 });
  });
  it('ohne Geld passiert nichts', () => {
    const c = ctx(10);
    expect(visit('gym', 80, c).ok).toBe(false);
    expect(visit('church', 150, c).ok).toBe(false);
    expect([c.progress.fitness, c.progress.blessed, c.stats.money]).toEqual([0, 0, 10]);
  });
  it('der Kauf läuft über das Ladenmenü, der Stand übersteht das Speichern', () => {
    const c = ctx();
    const shopCtx = { stats: c.stats, visit: (k, price) => visit(k, price, c) } as Partial<ShopCtx> as ShopCtx;
    for (const kind of ['gym', 'library', 'church'] as const) expect(buy(kind, 0, shopCtx).ok).toBe(true);
    expect(c.stats.money).toBe(1000 - SHOPS.gym.items[0].price - SHOPS.church.items[0].price);
    expect(parseProgress(JSON.parse(JSON.stringify(c.progress)))).toEqual(c.progress);
  });
  it('hinten im Raum lässt sich die Aktion öffnen, in Wohnhaus und Schule nicht', () => {
    for (const kind of ['gym', 'library', 'church'] as const) expect(nearClerkAt(kind, -2)).toBe(true);
    for (const kind of ['house', 'school', 'kinder'] as const) expect(nearClerkAt(kind, -2)).toBe(false);
  });
});
