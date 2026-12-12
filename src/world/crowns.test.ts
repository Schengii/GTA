import { describe, it, expect } from 'vitest';
import { addCrown, CROWN_KINDS, CROWN_MIN_Y } from './crowns';
import { generateChunk, type ChunkData } from './city';

const empty = () => ({ towers: [], roofs: [{}], gables: [], glows: [], antennas: [{}] }) as unknown as ChunkData;
const roof = (y: number) => ({ x: 0, z: 0, w: 12, d: 10, y, color: 0x888888 });

describe('Dachabschlüsse', () => {
  it('lässt niedrige Gebäude unverändert', () => {
    for (let k = 0; k < CROWN_KINDS; k++) {
      const d = empty();
      addCrown(d, roof(CROWN_MIN_Y), k, 0, 0);
      expect([d.towers.length, d.roofs.length, d.gables.length, d.glows.length, d.antennas.length]).toEqual([0, 1, 0, 0, 1]);
    }
  });
  it('ergibt je Hash eine andere Form mit wenigen Teilen', () => {
    const shapes = new Set<string>();
    for (let k = 0; k < CROWN_KINDS; k++) {
      const d = empty();
      addCrown(d, roof(60), k, 0, 0);
      const parts = [d.towers.length, d.roofs.length, d.gables.length, d.glows.length, d.antennas.length];
      expect(parts.reduce((a, b) => a + b)).toBeLessThanOrEqual(6);
      shapes.add(parts.join());
    }
    expect(shapes.size).toBe(CROWN_KINDS);
  });
  it('sitzt auf keinem Teil unterhalb des Dachs', () => {
    for (let k = 0; k < CROWN_KINDS; k++) {
      const d = empty();
      addCrown(d, roof(60), k, 0, 0);
      for (const p of [...d.towers, ...d.gables]) expect(p.y).toBeGreaterThanOrEqual(60);
    }
  });
  it('kommt im Zentrum in mehreren Formen vor', () => {
    let gables = 0, spires = 0;
    for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) {
      const d = generateChunk(cx, cz);
      gables += d.gables.filter((g) => g.y > CROWN_MIN_Y).length;
      spires += d.antennas.filter((a) => a.h === 9).length;
    }
    expect(gables).toBeGreaterThan(0);
    expect(spires).toBeGreaterThan(0);
  });
});
