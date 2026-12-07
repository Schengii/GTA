import { describe, expect, it } from 'vitest';
import { labelSpot, type LabelBox } from './labelSpot';

describe('Beschriftung von Kartenzielen', () => {
  it('steht rechts vom Punkt, wenn Platz ist', () => {
    expect(labelSpot(100, 100, 50, 400, [])).toEqual({ x: 112, y: 100 });
  });
  it('weicht am rechten Rand nach links aus statt abgeschnitten zu werden', () => {
    const p = labelSpot(380, 100, 80, 400, []);
    expect(p.x + 80).toBeLessThanOrEqual(398);
    expect(p.x).toBeLessThan(380);
  });
  it('überdeckt keine schon gesetzte Beschriftung', () => {
    const placed: LabelBox[] = [];
    const a = labelSpot(100, 100, 120, 400, placed);
    const b = labelSpot(180, 102, 80, 400, placed); // Punkt mitten in der ersten Beschriftung
    const [ba, bb] = placed;
    expect(ba.x < bb.x + bb.w && bb.x < ba.x + ba.w && ba.y < bb.y + bb.h && bb.y < ba.y + ba.h).toBe(false);
    expect(a).not.toEqual(b);
  });
  it('bleibt immer in der Karte, auch wenn nichts frei ist', () => {
    const placed: LabelBox[] = [{ x: 0, y: 0, w: 400, h: 400 }];
    const p = labelSpot(395, 5, 60, 400, placed);
    expect(p.x).toBeGreaterThanOrEqual(2); expect(p.x + 60).toBeLessThanOrEqual(398);
  });
});
