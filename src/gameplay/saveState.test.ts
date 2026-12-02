import { describe, expect, it } from 'vitest';
import { parseSave, serializeSave } from './save';
import { saveToState, snapshotToSave, type GameSnapshot } from './saveState';
import { emptyHome } from './home';
import { emptyProgress } from './progress';

const base = (): GameSnapshot => ({
  money: 1234, bank: 500, health: 150, earned: 9000, armor: 40, rapid: true, timeOfDay: 0.42, missionsCompleted: 7,
  x: -120.5, z: 88.25, story: 3, side: 12, owned: ['sedan', 'bike'], weapons: { owned: ['pistol'], ammo: { pistol: [12, 60] } },
  progress: { ...emptyProgress(), kills: 5, xp: 400 }, home: emptyHome(), fleet: [{ kind: 'boat', x: 10, z: 20, heading: 1.5 }], canisters: 2,
});

describe('Spielstand-Zustand', () => {
  it('Rundlauf: Zustand → JSON → Zustand bleibt gleich', () => {
    const s = base();
    const parsed = parseSave(serializeSave(snapshotToSave(s)));
    expect(parsed).not.toBeNull();
    const { maxHealth, ...back } = saveToState(parsed!);
    expect(back).toEqual(s);
    expect(maxHealth).toBeGreaterThanOrEqual(200);
  });

  it('Gesundheit wird beim Speichern auf mindestens 1 gesetzt', () => {
    expect(snapshotToSave({ ...base(), health: 0 }).health).toBe(1);
  });

  it('alte Stände ohne Zusatzfelder bekommen Vorgaben', () => {
    const old = parseSave(JSON.stringify({ v: 1, money: 10, health: 100, timeOfDay: 0.5, missionsCompleted: 0, x: 0, z: 0, story: 0, armor: 0, rapid: false, side: 0, owned: [] }));
    const r = saveToState(old!);
    expect(r.bank).toBe(0);
    expect(r.canisters).toBe(0);
    expect(r.fleet).toEqual([]);
    expect(r.progress).toEqual(emptyProgress());
    expect(r.home.properties).toContain('home');
  });

  it('Level bestimmt die maximale Gesundheit', () => {
    const low = saveToState(parseSave(serializeSave(snapshotToSave({ ...base(), progress: { ...emptyProgress(), xp: 0 } })))!);
    const high = saveToState(parseSave(serializeSave(snapshotToSave({ ...base(), progress: { ...emptyProgress(), xp: 100000 } })))!);
    expect(high.maxHealth).toBeGreaterThan(low.maxHealth);
  });
});
