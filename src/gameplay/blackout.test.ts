import { describe, expect, it } from 'vitest';
import { FIRST_MIN, GAP_MAX, GAP_MIN, OUTAGE_MAX, OUTAGE_MIN, createBlackout, seededRng } from './blackout';

describe('Stromausfall', () => {
  it('eigener Zufallsstrom ist reproduzierbar und liegt in [0, 1)', () => {
    const a = seededRng(5), b = seededRng(5);
    for (let i = 0; i < 100; i++) { const x = a(); expect(x).toBe(b()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it('kein Ausfall vor der Startzeit, danach Ausfall und Rückkehr mit Meldung', () => {
    const grid = { out: false }, bo = createBlackout(() => 0, grid);
    for (let t = 0; t < FIRST_MIN - 1; t++) expect(bo.update(1)).toBeNull();
    expect(grid.out).toBe(false);
    let msg: string | null = null;
    for (let t = 0; t < 3 && !msg; t++) msg = bo.update(1);
    expect(msg).toContain('STROMAUSFALL');
    expect(grid.out).toBe(true);
    expect(bo.left).toBeGreaterThanOrEqual(OUTAGE_MIN - 0.001);
    let back: string | null = null;
    for (let t = 0; t < OUTAGE_MAX + 5 && !back; t++) back = bo.update(1);
    expect(back).toContain('WIEDER');
    expect(grid.out).toBe(false);
    expect(bo.left).toBeGreaterThanOrEqual(GAP_MIN);
    expect(bo.left).toBeLessThanOrEqual(GAP_MAX);
  });
  it('reset und force', () => {
    const grid = { out: false }, bo = createBlackout(() => 0.5, grid);
    bo.force(true);
    expect(grid.out).toBe(true);
    bo.reset();
    expect(grid.out).toBe(false);
    expect(bo.out).toBe(false);
  });
});
