import { describe, expect, it } from 'vitest';
import { PlayerStats } from './health';
import { Wanted, starsForHeat } from './wanted';
import { copsForStars } from '../npc/police';

describe('Fahndung', () => {
  it('Sterne wachsen mit der Hitze', () => {
    expect(starsForHeat(0)).toBe(0);
    expect(starsForHeat(1)).toBe(1);
    expect(starsForHeat(5)).toBe(3);
    expect(starsForHeat(14)).toBe(5);
  });
  it('kühlt ohne Sichtkontakt ab, nicht mit', () => {
    const w = new Wanted();
    w.crime(5);
    w.update(30, true);
    expect(w.heat).toBe(5);
    w.update(30, false);
    expect(w.heat).toBeLessThan(5);
  });
  it('Polizeistärke ist begrenzt', () => {
    expect(copsForStars(0)).toBe(0);
    expect(copsForStars(5)).toBe(8);
  });
});

describe('Spielerzustand', () => {
  it('Schaden mit Abklingzeit, Tod, Strafe', () => {
    const s = new PlayerStats();
    expect(s.damage(30, 1)).toBe(true);
    expect(s.damage(30, 1)).toBe(false);
    s.update(1.1);
    s.damage(100);
    expect(s.dead).toBe(true);
    expect(s.penalty(0.1)).toBe(50);
    s.respawn();
    expect(s.health).toBe(100);
  });
});

import { atmosphereAt, formatClock, sunDirection } from '../render/daynight';
describe('Tag und Nacht', () => {
  it('Mittag hell, Mitternacht dunkel, Übergang stetig', () => {
    expect(atmosphereAt(0.5).night).toBe(0);
    expect(atmosphereAt(0).night).toBe(1);
    expect(atmosphereAt(0.5).sunIntensity).toBeGreaterThan(atmosphereAt(0.05).sunIntensity);
    expect(Math.abs(atmosphereAt(0.2499).sunIntensity - atmosphereAt(0.2501).sunIntensity)).toBeLessThan(0.01);
  });
  it('Uhrzeit und Sonnenrichtung', () => {
    expect(formatClock(0.5)).toBe('12:00');
    expect(sunDirection(0.5).y).toBeGreaterThan(0.9);
    expect(sunDirection(0).y).toBeGreaterThan(0);
  });
});
