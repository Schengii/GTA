import { describe, expect, it } from 'vitest';
import { BITE_WINDOW, FISH, WAIT_MIN, WALK_AWAY, createFishing, fishCount, pickFish } from './fishing';

describe('Angeln', () => {
  const run = (f: ReturnType<typeof createFishing>, sec: number, reel = false, x = 0, z = 0, mask = 0) => {
    let last = {} as ReturnType<typeof f.update>;
    for (let t = 0; t < sec; t += 0.1) { last = f.update(0.1, reel, x, z, mask); if (last.msg) break; }
    return last;
  };
  it('ohne Wasser wird nicht ausgeworfen', () => {
    const f = createFishing(() => 0);
    expect(f.cast(0, 0, false)).toContain('kein Wasser');
    expect(f.state).toBe('idle');
  });
  it('Biss nach der Wartezeit, rechtzeitiges Einholen fängt einen Fisch mit Bit in der Maske', () => {
    const f = createFishing(() => 0);
    f.cast(0, 0, true);
    expect(f.state).toBe('wait');
    run(f, WAIT_MIN + 0.15);
    expect(f.state).toBe('bite');
    expect(f.hint()).toContain('BISS');
    const r = f.update(0.1, true, 0, 0, 0);
    expect(r.money).toBe(FISH[0].value);
    expect(r.mask).toBe(1);
    expect(r.msg).toContain('neue Art');
    expect(f.state).toBe('idle');
  });
  it('zu früh oder zu spät einholen fängt nichts', () => {
    const f = createFishing(() => 0.5);
    f.cast(0, 0, true);
    expect(f.update(0.1, true, 0, 0, 0).msg).toContain('Zu früh');
    f.cast(0, 0, true);
    run(f, 6.3);
    expect(f.state).toBe('bite');
    const r = run(f, BITE_WINDOW + 0.5);
    expect(r.msg).toContain('entkommen');
    expect(r.money).toBeUndefined();
  });
  it('Weggehen bricht ab', () => {
    const f = createFishing(() => 0.5);
    f.cast(0, 0, true);
    expect(f.update(0.1, false, WALK_AWAY + 1, 0, 0).msg).toContain('abgebrochen');
    expect(f.state).toBe('idle');
  });
  it('Artenwahl nach Gewicht deckt alle Arten ab, selten zahlt mehr', () => {
    expect(pickFish(0)).toBe(0);
    expect(pickFish(0.999999)).toBe(FISH.length - 1);
    expect(FISH.length).toBeLessThanOrEqual(8);
    expect(fishCount(0b10110)).toBe(3);
    expect(FISH[FISH.length - 1].value).toBeGreaterThan(FISH[0].value * 10);
  });
});
