import { describe, expect, it } from 'vitest';
import { BLOCK_MIN, NEIGHBOUR_R, SCORE_NODE, SCORE_PER_NEIGHBOUR, SCORE_PER_STUCK, SCORE_ROAD, STUCK_R, blockScore, pickClearFirst } from './clearOrder';

const w = { x: 0, z: 0 };

describe('blockScore', () => {
  it('Wrack neben der Fahrbahn versperrt nichts, auf der Fahrbahn und erst recht auf der Kreuzung schon', () => {
    expect(blockScore(w, null, [], [])).toBe(0);
    expect(blockScore(w, 'seg', [], [])).toBe(SCORE_ROAD);
    expect(blockScore(w, 'node', [], [])).toBe(SCORE_NODE);
    expect(SCORE_ROAD).toBeGreaterThanOrEqual(BLOCK_MIN);
  });
  it('Nachbar-Wracks und festgefahrene Einsatzwagen in der Nähe erhöhen den Wert, ferne nicht', () => {
    const near = { x: NEIGHBOUR_R - 1, z: 0 }, far = { x: NEIGHBOUR_R + 1, z: 0 };
    expect(blockScore(w, 'seg', [w, near, far], [])).toBe(SCORE_ROAD + SCORE_PER_NEIGHBOUR); // das Wrack selbst zählt nicht mit
    expect(blockScore(w, 'seg', [], [{ x: STUCK_R - 1, z: 0 }, { x: STUCK_R + 1, z: 0 }])).toBe(SCORE_ROAD + SCORE_PER_STUCK);
  });
});

describe('pickClearFirst', () => {
  it('nimmt den höchsten Wert, bei Gleichstand den nächsten', () => {
    expect(pickClearFirst([])).toBe(-1);
    expect(pickClearFirst([{ score: 0, d: 5 }, { score: 40, d: 90 }, { score: 40, d: 30 }])).toBe(2);
    expect(pickClearFirst([{ score: 0, d: 50 }, { score: 0, d: 20 }])).toBe(1);
  });
});
