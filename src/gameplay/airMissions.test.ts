import { describe, expect, it } from 'vitest';
import { AirMission, CONVOY_GOAL, CONVOY_REWARD, GROUNDED_GRACE, RANGE_LIMIT, RANGE_SPOTS, convoyX, parseAirRecord } from './airMissions';
import { inDesert } from './missions';

describe('Einsätze der Militärflugzeuge', () => {
  it('Konvoi: zerstört heißt Prämie und Zähler', () => {
    const rec = parseAirRecord(undefined), m = new AirMission('convoy', rec);
    expect(m.update(1, 1, convoyX(0, 1), true)).toBeNull();
    expect(m.update(1, 0, convoyX(0, 2), true)).toEqual({ won: true, reward: CONVOY_REWARD, record: false });
    expect(rec.convoys).toBe(1);
  });
  it('Konvoi: erreicht die Spitze das Ziel, ist er entkommen', () => {
    const m = new AirMission('convoy', parseAirRecord(null));
    expect(m.update(1, 2, CONVOY_GOAL, true)).toMatchObject({ won: false });
  });
  it('Zielflug: Rekord nur bei besserer Zeit, Prämie nach Zeit', () => {
    const rec = parseAirRecord({ best: 100 });
    expect(new AirMission('range', rec).update(80, 0, 0, true)).toEqual({ won: true, reward: 2000, record: true });
    expect(new AirMission('range', rec).update(120, 0, 0, true)).toEqual({ won: true, reward: 1200, record: false });
    expect(rec.best).toBe(80);
    expect(new AirMission('range', rec).update(RANGE_LIMIT, 3, 0, true)).toMatchObject({ won: false });
  });
  it('Abbruch erst nach einer Weile ohne Flugzeug', () => {
    const m = new AirMission('range', parseAirRecord(null));
    expect(m.update(GROUNDED_GRACE - 1, 3, 0, false)).toBeNull();
    expect(m.update(0.5, 3, 0, true)).toBeNull();
    expect(m.update(GROUNDED_GRACE + 1, 3, 0, false)).toMatchObject({ won: false });
  });
  it('alle Zielscheiben liegen in der Wüste; kaputte Spielstände ergeben leere Rekorde', () => {
    for (const s of RANGE_SPOTS) expect(inDesert(s.x, s.z)).toBe(true);
    expect(parseAirRecord({ best: -3, convoys: 'x' })).toEqual({ best: 0, convoys: 0 });
  });
});
