import { describe, it, expect } from 'vitest';
import { angleDelta } from './angle';

describe('angleDelta', () => {
  it('liefert die kürzeste Drehung im Bereich −π bis π', () => {
    expect(angleDelta(0, 1)).toBeCloseTo(1);
    expect(angleDelta(1, 0)).toBeCloseTo(-1);
    expect(angleDelta(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-0.2);
    expect(angleDelta(-3, 3)).toBeCloseTo(6 - 2 * Math.PI);
  });
});
