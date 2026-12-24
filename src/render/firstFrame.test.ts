import { describe, expect, it } from 'vitest';
import { programsReady, settled } from './firstFrame';

describe('Erstes Bild', () => {
  it('wartet, bis alle Programme übersetzt sind, und meldet den Fortschritt', async () => {
    let done = 0;
    const list = [0, 1, 2, 3].map((i) => ({ isReady: () => done > i })), seen: number[] = [];
    await programsReady(() => list, (k) => { seen.push(k); done++; }, 1000, 1);
    expect(seen).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
  it('zählt Programme mit, die erst unterwegs dazukommen, und solche ohne Abfrage als fertig', async () => {
    const list: { isReady?: () => boolean }[] = [{ isReady: () => false }];
    let n = 0, last = 0;
    await programsReady(() => list, (k) => { last = k; if (++n === 2) { list[0] = {}; list.push({ isReady: () => n > 3 }); } }, 1000, 1);
    expect([n, last]).toEqual([5, 1]);
  });
  it('gibt nach der Höchstzeit auf (Treiber meldet nie fertig)', async () => {
    let n = 0;
    await programsReady(() => [{ isReady: () => false }], () => { n++; }, 5, 1);
    expect(n).toBe(5);
  });
  it('Startteile: gescheiterte halten nicht auf, langsame nur bis zur Höchstzeit', async () => {
    await settled([Promise.reject(new Error('weg')), Promise.resolve(1), undefined], 1000);
    const t = Date.now();
    await settled([new Promise(() => {})], 20);
    expect(Date.now() - t).toBeLessThan(500);
  });
});
