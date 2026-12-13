import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, ACH_REWARD, achCount, achRows, achUnlocked, unlockAchievements, type AchState } from './achievements';

const fresh = (): AchState => ({ distance: 0, kills: 0, racesWon: 0, dutyJobs: 0, pickups: 0, holdups: 0, heists: 0, carsSold: 0, photoMask: 0, stuntMask: 0, fishMask: 0, achMask: 0, fitness: 0 });

describe('Erfolge', () => {
  it('höchstens 30 Erfolge (Zahlengrenze der Bitmaske), eindeutige Kennungen', () => {
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(30);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
  it('neuer Stand: nichts freigeschaltet', () => {
    const s = fresh();
    expect(unlockAchievements(s)).toEqual({ names: [], reward: 0 });
    expect(achCount(s.achMask)).toBe(0);
  });
  it('schaltet erfüllte Erfolge einmal frei und zahlt je Erfolg', () => {
    const s = fresh();
    s.distance = 1200; s.racesWon = 1;
    const r = unlockAchievements(s);
    expect(r.names).toEqual(['Erste Meile', 'Raser']);
    expect(r.reward).toBe(2 * ACH_REWARD);
    expect(unlockAchievements(s)).toEqual({ names: [], reward: 0 }); // nicht doppelt
    expect(achCount(s.achMask)).toBe(2);
  });
  it('Bitmasken zählen Arten: Fische, Fotos, Stunts', () => {
    const s = fresh();
    s.fishMask = 0b1111; s.photoMask = 0b11111; s.stuntMask = 0b111;
    expect(unlockAchievements(s).names).toEqual(expect.arrayContaining(['Angler', 'Fotograf', 'Stuntman']));
    expect(unlockAchievements(s).names).not.toContain('Meisterangler');
    s.fishMask = 0xff;
    expect(unlockAchievements(s).names).toEqual(['Meisterangler']);
  });
  it('Anzeige: Häkchen und Fortschritt, Stand nie über dem Ziel', () => {
    const s = fresh();
    s.distance = 400; s.heists = 7;
    unlockAchievements(s);
    const rows = achRows(s);
    expect(rows).toHaveLength(ACHIEVEMENTS.length);
    expect(rows.find((r) => r.label.includes('Erste Meile'))!.hint).toContain('(400/1000)');
    expect(rows.find((r) => r.label.includes('Meisterdieb'))!.label.startsWith('✓')).toBe(true);
    expect(achUnlocked(s, ACHIEVEMENTS.findIndex((a) => a.id === 'meisterdieb'))).toBe(true);
    for (const a of ACHIEVEMENTS) { const [h, g] = a.progress({ ...fresh(), distance: 1e9, kills: 1e9, racesWon: 1e9, pickups: 1e9, heists: 1e9, dutyJobs: 1e9 }); expect(h).toBeLessThanOrEqual(g); }
  });
});
