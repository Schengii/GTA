import { afterEach, describe, expect, it } from 'vitest';
import { tramComing, tramState } from './tramRoute';

afterEach(() => { tramState.list = []; });

describe('tramComing', () => {
  it('meldet eine fahrende Bahn nach Zeit, eine stehende nur mit Wartebereich', () => {
    tramState.list = [{ s: 100, speed: 8 }];
    expect(tramComing(130, 5)).toBe(true);
    expect(tramComing(190, 5)).toBe(false);
    tramState.list = [{ s: 100, speed: 0 }];
    expect(tramComing(110, 5)).toBe(false); // steht an der Haltestelle: hält niemanden auf
    expect(tramComing(110, 5, 20)).toBe(true); // wer selbst lange im Gleis stünde, wartet auch dann
    expect(tramComing(130, 5, 20)).toBe(false);
  });
  it('meldet eine Bahn, die gerade über dem Punkt steht', () => {
    tramState.list = [{ s: 100, speed: 0 }];
    expect(tramComing(95, 0)).toBe(true);
  });
});
