import { describe, it, expect } from 'vitest';
import { statRows } from './statRows';
import { emptyProgress } from '../gameplay/progress';

describe('Statistikzeilen', () => {
  it('liefert alle Zeilen mit Geld, Level und Aufträgen', () => {
    const rows = statRows({ ...emptyProgress(), kills: 3, xp: 0, stuntMask: 2 ** 0 + 2 ** 4, bestJump: 31, pkgA: 2 ** 3, pkgB: 2 ** 1, dutyJobs: 4 }, 250, 900, 7);
    const m = new Map(rows);
    expect(rows).toHaveLength(25);
    expect(m.get('Krafttraining')).toBe('0 / 5');
    expect(m.get('Aktuelles Geld')).toBe('250 €');
    expect(m.get('Geld eingenommen')).toBe('900 €');
    expect(m.get('Aufträge erledigt')).toBe('7');
    expect(m.get('Getötete Passanten')).toBe('3');
    expect(m.get('Level')).toMatch(/^1 /);
    expect(m.get('Stunt-Sprünge')).toBe('2 / 28');
    expect(m.get('Weitester Sprung')).toBe('31 m');
    expect(m.get('Päckchen gefunden')).toBe('2 / 50');
    expect(m.get('Einsätze im Dienstwagen')).toBe('4');
    expect(m.get('Beste Fahrkunst-Kombo')).toBe('0 €');
  });
});
