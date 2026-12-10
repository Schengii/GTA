import { describe, expect, it } from 'vitest';
import { FIRST_STAR_GRACE, Wanted } from './wanted';

const run = (w: Wanted, seconds: number) => { for (let i = 0; i < Math.round(seconds * 10); i++) w.update(0.1, false, true); };

describe('Schonfrist für den ersten Stern', () => {
  it('hält den ersten Stern, bis die Streife ankommen konnte, danach verfällt er wie bisher', () => {
    const w = new Wanted();
    w.atLeast(6);
    run(w, FIRST_STAR_GRACE - 1);
    expect(w.stars).toBe(1);
    run(w, 4);
    expect(w.heat).toBe(0);
  });

  it('beginnt mit jeder neuen Fahndung von vorn', () => {
    const w = new Wanted();
    w.atLeast(6);
    run(w, FIRST_STAR_GRACE + 10);
    w.update(0.1, false, true);
    w.atLeast(6);
    run(w, 10);
    expect(w.stars).toBe(1);
    w.clear();
    expect(w.stars).toBe(0);
  });
});
