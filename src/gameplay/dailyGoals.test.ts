import { describe, expect, it } from 'vitest';
import { GAME_DAY, claimGoals, dayOf, goalViews, goalsForDay, rollDay, type GoalState } from './dailyGoals';

const fresh = (): GoalState => ({ playSeconds: 0, goalDay: 0, goalClaim: 0, goalBase0: 0, goalBase1: 0, goalBase2: 0, distance: 0, kills: 0, racesWon: 0, dutyJobs: 0, pickups: 0, holdups: 0, photoMask: 0, stuntMask: 0 });
const bump = (s: GoalState, m: string, n: number) => { (s as unknown as Record<string, number>)[m] += n; };

describe('Tagesziele', () => {
  it('drei verschiedene Ziele, stabil je Tag', () => {
    for (let d = 1; d < 40; d++) {
      const g = goalsForDay(d);
      expect(g).toHaveLength(3);
      expect(new Set(g.map((x) => x.metric)).size).toBe(3);
      expect(goalsForDay(d)).toEqual(g);
    }
  });
  it('Tageszahl steigt alle 600 s', () => {
    expect(dayOf(0)).toBe(1);
    expect(dayOf(GAME_DAY - 1)).toBe(1);
    expect(dayOf(GAME_DAY)).toBe(2);
  });
  it('misst den Zuwachs seit Tagesbeginn und zahlt einmal aus', () => {
    const s = fresh();
    s.distance = 100000; s.kills = 50; // alter Stand zählt nicht
    expect(rollDay(s)).toBe(true);
    expect(rollDay(s)).toBe(false);
    expect(claimGoals(s).total).toBe(0);
    const views = goalViews(s);
    expect(views.every((v) => v.have === 0)).toBe(true);
    for (const v of views) bump(s, v.def.metric === 'photos' ? 'photoMask' : v.def.metric === 'stunts' ? 'stuntMask' : v.def.metric, v.def.metric === 'photos' || v.def.metric === 'stunts' ? 1 : v.def.target);
    const r = claimGoals(s);
    expect(r.total).toBe(views.reduce((a, v) => a + v.def.reward, 0));
    expect(r.texts).toHaveLength(3);
    expect(claimGoals(s).total).toBe(0); // schon ausgezahlt
  });
  it('neuer Tag setzt Basiswerte und Auszahlung zurück', () => {
    const s = fresh();
    rollDay(s);
    s.goalClaim = 7;
    s.playSeconds = GAME_DAY + 1;
    expect(rollDay(s)).toBe(true);
    expect(s.goalClaim).toBe(0);
    expect(s.goalDay).toBe(2);
  });
});
