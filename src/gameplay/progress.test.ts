import { describe, expect, it } from 'vitest';
import { DROP_CHANCE, PICKUP_LIFETIME, Pickups, emptyProgress, formatDistance, formatDuration, parseProgress, rollDrop } from './progress';

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('Drops', () => {
  it('60 % Chance: darüber nichts', () => {
    expect(rollDrop(seq(0.61))).toBeNull();
    expect(rollDrop(seq(DROP_CHANCE + 0.001))).toBeNull();
    expect(rollDrop(seq(0.2, 0.1, 0.5))).toMatchObject({ kind: 'money' });
  });
  it('Verteilung: etwa sechs von zehn, meist Geld, Waffen selten', () => {
    let n = 0, money = 0, weapon = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) { const d = rollDrop(); if (d) { n++; if (d.kind === 'money') money++; if (d.kind === 'weapon') weapon++; } }
    expect(n / N).toBeGreaterThan(0.57); expect(n / N).toBeLessThan(0.63);
    expect(money / n).toBeGreaterThan(0.64); expect(weapon / n).toBeLessThan(0.12);
  });
  it('Geld liegt zwischen 20 und 100', () => {
    for (let i = 0; i < 500; i++) { const d = rollDrop(seq(0, 0, Math.random())); if (d?.kind === 'money') { expect(d.amount).toBeGreaterThanOrEqual(20); expect(d.amount).toBeLessThanOrEqual(100); } }
  });
});

describe('Pickups', () => {
  it('wird in Reichweite eingesammelt, sonst nicht', () => {
    const p = new Pickups();
    p.add(10, 0, { kind: 'money', amount: 20 });
    expect(p.update(0.1, 0, 0)).toHaveLength(0);
    expect(p.update(0.1, 9.5, 0)).toHaveLength(1);
    expect(p.items).toHaveLength(0);
  });
  it('verfällt nach der Lebensdauer und meldet das Entfernen', () => {
    const p = new Pickups(); let removed = 0; p.onRemove.push(() => removed++);
    p.add(0, 0, { kind: 'money', amount: 10 });
    p.update(PICKUP_LIFETIME + 1, 50, 50);
    expect(p.items).toHaveLength(0); expect(removed).toBe(1);
  });
  it('höchstens 40 gleichzeitig', () => {
    const p = new Pickups();
    for (let i = 0; i < 60; i++) p.add(i, 0, { kind: 'money', amount: 10 });
    expect(p.items.length).toBe(40);
  });
});

describe('Statistik', () => {
  it('parseProgress ersetzt Ungültiges durch 0', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress({ kills: 5.7, deaths: -1, shots: 'x', playSeconds: 99.5 })).toMatchObject({ kills: 5, deaths: 0, shots: 0, playSeconds: 99.5 });
  });
  it('Formate', () => {
    expect(formatDuration(3725)).toBe('1 Std. 02 Min.');
    expect(formatDuration(125)).toBe('2 Min. 05 Sek.');
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(2450)).toBe('2,5 km');
  });
});
