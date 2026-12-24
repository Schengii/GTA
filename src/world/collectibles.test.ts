import { describe, expect, it } from 'vitest';
import { generateChunk, groundHeight, isOnBlock } from './city';
import { CHUNK_SIZE } from './dims';
import { COLLECTIBLE_COUNT, collectibleAt, collectibles, foundCount, isFound, markFound, pickupReward, PKG_REWARD } from './collectibles';
import { isCityChunk, SEA_LEVEL } from './terrain';

describe('Päckchen (Sammelobjekte)', () => {
  const list = collectibles();

  it(`${COLLECTIBLE_COUNT} Stück, fortlaufend nummeriert, mit Abstand zueinander`, () => {
    expect(list.length).toBe(COLLECTIBLE_COUNT);
    list.forEach((c, i) => expect(c.id).toBe(i));
    for (const a of list) for (const b of list) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(60);
  });

  it('Stadt-Päckchen liegen auf dem Gehweg, nie in einem Gebäude', () => {
    const city = list.filter((c) => isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE)));
    expect(city.length).toBeGreaterThanOrEqual(30);
    for (const c of city) {
      expect(isOnBlock(c.x, c.z)).toBe(true);
      const d = generateChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE));
      for (const b of d.buildings) expect(Math.abs(c.x - b.x) < b.w / 2 + 0.6 && Math.abs(c.z - b.z) < b.d / 2 + 0.6, `Päckchen ${c.id} im Gebäude`).toBe(false);
      for (const o of d.colliders) expect(o.r > 0 && Math.hypot(c.x - o.x, c.z - o.z) < o.r + 0.4, `Päckchen ${c.id} (${c.x}, ${c.z}) in einem Hindernis`).toBe(false);
      expect(Math.abs(c.y - groundHeight(c.x, c.z, c.y)), `Höhe von Päckchen ${c.id}`).toBeLessThan(0.1);
    }
  });

  it('Umland-Päckchen liegen über dem Wasser', () => {
    for (const c of list) expect(c.y).toBeGreaterThan(SEA_LEVEL);
  });

  it('Bits über beide Zahlen, Zählung und Fund in Reichweite', () => {
    let [a, b] = [0, 0];
    [a, b] = markFound(a, b, 3); [a, b] = markFound(a, b, 30); [a, b] = markFound(a, b, 30);
    expect(isFound(a, b, 3) && isFound(a, b, 30) && !isFound(a, b, 4)).toBe(true);
    expect(foundCount(a, b)).toBe(2);
    expect(a).toBeLessThan(2 ** 25); expect(b).toBeLessThan(2 ** 25);
    const c = list[7];
    expect(collectibleAt(c.x + 1, c.y, c.z, 0, 0)?.id).toBe(7);
    expect(collectibleAt(c.x + 4, c.y, c.z, 0, 0)).toBeNull();
    expect(collectibleAt(c.x, c.y + 6, c.z, 0, 0)).toBeNull(); // Brücke darüber
    const [fa, fb] = markFound(0, 0, 7);
    expect(collectibleAt(c.x, c.y, c.z, fa, fb)).toBeNull();
  });

  it('Bonus je Zehnerstufe', () => {
    expect(pickupReward(9)).toEqual({ money: PKG_REWARD, xp: 15, stage: false });
    expect(pickupReward(10).money).toBe(PKG_REWARD + 1000);
    expect(pickupReward(50).money).toBe(PKG_REWARD + 5000);
  });
});
