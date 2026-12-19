import { describe, expect, it } from 'vitest';
import { generateChunk } from './city';
import { BLOCK, CELL } from './dims';
import { FIXTURE_REACH, GLOW_CAP, LAMP_CAP, NEON_WORDS, NIGHT_REACH, SIGN_CAP, nightSpots } from './nightSpots';

const mod = (v: number) => ((v % CELL) + CELL) % CELL;
const chunks = [-2, -1, 0, 1, 2].flatMap((i) => [-1, 0, 1].map((j) => generateChunk(i, j)));

describe('Nachtbeleuchtung an Häusern', () => {
  it('Leuchten hängen an der eigenen Wand, über dem Gehweg und nicht in Nachbarhäusern', () => {
    let lamps = 0, neons = 0;
    for (const c of chunks) {
      const s = nightSpots(c.buildings);
      lamps += s.lamps.length; neons += s.neons.length;
      for (const l of s.lamps) {
        expect(c.buildings.some((b) => Math.abs(Math.abs(l.x - b.x) - (l.nx ? b.w / 2 : 99)) < 0.01 || Math.abs(Math.abs(l.z - b.z) - (l.nz ? b.d / 2 : 99)) < 0.01)).toBe(true);
        const x = l.x + l.nx * 0.5, z = l.z + l.nz * 0.5;
        expect(c.buildings.some((b) => (b.y ?? 0) < 4 && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)).toBe(false);
        expect(mod(x)).toBeLessThan(BLOCK); expect(mod(z)).toBeLessThan(BLOCK);
      }
      for (const n of s.neons) { expect(n.word).toBeLessThan(NEON_WORDS.length); expect(n.y).toBeGreaterThan(5.5); expect(mod(n.x)).toBeLessThan(BLOCK); expect(mod(n.z)).toBeLessThan(BLOCK); }
    }
    expect(lamps / chunks.length).toBeGreaterThan(15);
    expect(neons / chunks.length).toBeGreaterThan(1);
  });
  it('die Instanzpuffer reichen im Umkreis jeder Stelle der Innenstadt', () => {
    const all = chunks.map((c) => nightSpots(c.buildings)), lamps = all.flatMap((s) => s.lamps), neons = all.flatMap((s) => s.neons);
    for (let x = -300; x <= 480; x += 30) for (let z = -120; z <= 300; z += 30) {
      const near = (r: number) => (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z) <= r, n = neons.filter(near(NIGHT_REACH)).length;
      expect(lamps.filter(near(FIXTURE_REACH)).length).toBeLessThan(LAMP_CAP);
      expect(n).toBeLessThan(SIGN_CAP);
      expect((lamps.filter(near(NIGHT_REACH)).length + n) * 2).toBeLessThan(GLOW_CAP);
    }
  });
  it('gleiche Daten ergeben dieselben Lagen, ohne Zufallsstrom', () => {
    expect(nightSpots(chunks[7].buildings)).toEqual(nightSpots(chunks[7].buildings));
  });
});
