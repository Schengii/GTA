import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from './difficulty';
import { PlayerStats } from './health';
import { Wanted } from './wanted';
import { changeSetting, parseSettings, settingRows } from '../ui/settings';

describe('Schwierigkeitsgrad', () => {
  it('normal ändert nichts, leicht schont, schwer härtet', () => {
    expect(DIFFICULTIES[1]).toMatchObject({ damage: 1, cooling: 1, loss: 1 });
    for (const k of ['damage', 'loss'] as const) expect(DIFFICULTIES[0][k]).toBeLessThan(1), expect(DIFFICULTIES[2][k]).toBeGreaterThan(1);
    expect(DIFFICULTIES[0].cooling).toBeGreaterThan(DIFFICULTIES[2].cooling);
  });
  it('der Schadensfaktor gilt für Leben und Weste', () => {
    const hit = (scale: number, armor: number) => { const s = new PlayerStats(); s.damageScale = scale; s.armor = armor; s.damage(50); return [s.maxHealth - s.health, 100 * (armor > 0 ? 1 : 0) - s.armor]; };
    expect(hit(2, 0)[0]).toBeCloseTo(2 * hit(1, 0)[0]);
    expect(hit(0.5, 100)[1]).toBeCloseTo(0.5 * hit(1, 100)[1]);
  });
  it('die Fahndung kühlt je nach Grad schneller oder langsamer ab', () => {
    const cooled = (scale: number) => { const w = new Wanted(); w.coolScale = scale; w.crime(40); const h = w.heat; for (let i = 0; i < 400; i++) w.update(0.1, false); return h - w.heat; };
    expect(cooled(DIFFICULTIES[0].cooling)).toBeGreaterThan(cooled(1));
    expect(cooled(DIFFICULTIES[2].cooling)).toBeLessThan(cooled(1));
  });
  it('die Einstellung steht zuerst im Menü, wird gelesen und bleibt in ihren Grenzen', () => {
    let s = parseSettings(null);
    expect(s.difficulty).toBe(1);
    expect(settingRows(s)[0]).toMatchObject({ key: 'difficulty', value: 'normal' });
    s = changeSetting(changeSetting(s, 'difficulty', 1), 'difficulty', 1);
    expect(s.difficulty).toBe(2);
    expect(parseSettings(JSON.stringify(s)).difficulty).toBe(2);
    expect(parseSettings('{"difficulty":7}').difficulty).toBe(1);
  });
});
