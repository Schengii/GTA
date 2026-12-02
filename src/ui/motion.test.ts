import { describe, expect, it } from 'vitest';
import { REDUCED_SHAKE, prefersReducedMotion, shakeFactor } from './motion';

describe('Bewegung reduzieren', () => {
  it('dämpft das Kamerabeben um mindestens die Hälfte', () => {
    expect(shakeFactor(false)).toBe(1);
    expect(shakeFactor(true)).toBe(REDUCED_SHAKE);
    expect(REDUCED_SHAKE).toBeLessThanOrEqual(0.5);
  });

  it('ohne Browser (Node) gilt: keine Reduzierung', () => {
    expect(prefersReducedMotion()).toBe(false);
  });
});
