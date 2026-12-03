import { describe, expect, it } from 'vitest';
import { STEP_MAX, STEPS_MAX, frameSteps } from './timestep';

describe('Teilschritte je Bild (frameSteps)', () => {
  it('60 FPS: ein Schritt mit der Bildzeit', () => {
    expect(frameSteps(1 / 60)).toEqual({ n: 1, h: 1 / 60 });
  });
  it('15 FPS: zwei Schritte, Spielzeit gleich der echten Zeit (vorher Zeitlupe auf 0,05 s)', () => {
    const { n, h } = frameSteps(1 / 15);
    expect(n).toBe(2);
    expect(n * h).toBeCloseTo(1 / 15, 9);
    expect(h).toBeLessThanOrEqual(STEP_MAX);
  });
  it('genau 0,05 s bleibt ein Schritt; lange Aussetzer werden gekappt; null oder negativ: nichts', () => {
    expect(frameSteps(0.05).n).toBe(1);
    const { n, h } = frameSteps(3);
    expect(n).toBe(STEPS_MAX);
    expect(n * h).toBeCloseTo(STEP_MAX * STEPS_MAX, 9);
    expect(frameSteps(0)).toEqual({ n: 0, h: 0 });
    expect(frameSteps(-1)).toEqual({ n: 0, h: 0 });
    expect(frameSteps(NaN)).toEqual({ n: 0, h: 0 });
  });
});
