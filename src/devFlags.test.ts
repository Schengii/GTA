import { describe, expect, it } from 'vitest';
import { manualTime, noRender, seededRandom } from './devFlags';

describe('devFlags', () => {
  it('liefert bei gleichem Startwert dieselbe Folge, bei anderem eine andere', () => {
    const a = seededRandom(5), b = seededRandom(5), c = seededRandom(6);
    const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    for (const v of sa) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); }
  });
  it('ohne Adressparameter (Node) wird nicht gesät und gezeichnet', () => {
    expect(noRender).toBe(false); expect(manualTime).toBe(false);
  });
});
