import { describe, it, expect } from 'vitest';
import { statRows } from './statRows';
import { emptyProgress } from '../gameplay/progress';

describe('Statistikzeilen', () => {
  it('liefert alle Zeilen mit Geld, Level und Aufträgen', () => {
    const rows = statRows({ ...emptyProgress(), kills: 3, xp: 0 }, 250, 900, 7);
    const m = new Map(rows);
    expect(rows).toHaveLength(14);
    expect(m.get('Aktuelles Geld')).toBe('$250');
    expect(m.get('Geld eingenommen')).toBe('$900');
    expect(m.get('Aufträge erledigt')).toBe('7');
    expect(m.get('Getötete Passanten')).toBe('3');
    expect(m.get('Level')).toMatch(/^1 /);
  });
});
