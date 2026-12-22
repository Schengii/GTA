import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, CHUNK_CELLS, FBI_BLOCK, generateChunk } from './city';
import { overpassAxis } from './overpass';
import { FBI } from './fbiHq';

const cx = FBI_BLOCK.i * CELL + BLOCK / 2, cz = FBI_BLOCK.j * CELL + BLOCK / 2;
const d = generateChunk(Math.floor(FBI_BLOCK.i / CHUNK_CELLS), Math.floor(FBI_BLOCK.j / CHUNK_CELLS));
const inBlock = (o: { x: number; z: number }) => Math.abs(o.x - cx) < BLOCK / 2 && Math.abs(o.z - cz) < BLOCK / 2;

describe('FBI-Hauptquartier', () => {
  it('steht auf dem Block, ohne Überführung an den Ecken, mit Schildern zur Straße (Süden)', () => {
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) expect(overpassAxis(FBI_BLOCK.i + a, FBI_BLOCK.j + b)).toBeNull();
    const fbi = d.labels.filter((l) => inBlock(l) && l.text.startsWith('FBI'));
    expect(fbi.length).toBeGreaterThan(3);
    const south = fbi.find((l) => l.text === 'FBI HAUPTQUARTIER')!;
    expect(south.ry).toBe(0); // blickt nach +z, zur Straße
    expect(south.z).toBeGreaterThan(cz - 8);
    expect(fbi.filter((l) => l.ry === Math.PI / 2).every((l) => l.x > cx)).toBe(true); // Ostschild an der Ostseite
    expect(fbi.filter((l) => l.ry === -Math.PI / 2).every((l) => l.x < cx)).toBe(true);
  });
  it('nichts anderes steht im Block; die Mittelachse vom Tor zum Eingang ist frei', () => {
    const foreign = d.buildings.filter((b) => inBlock(b) && b.w > 4 && Math.abs(b.z - (cz - 12)) > 8);
    expect(foreign).toEqual([]);
    const front = cz - 12 + FBI.podiumD / 2, gate = cz + 22.6;
    for (let z = front + 1; z < gate + 2; z += 0.5) {
      const hitB = d.buildings.some((b) => Math.abs(b.x - cx) < b.w / 2 + 0.9 && Math.abs(b.z - z) < b.d / 2);
      const hitC = d.colliders.some((c) => Math.abs(c.x - cx) < c.r + 0.9 && Math.abs(c.z - z) < c.r);
      expect(hitB || hitC, `z=${z}`).toBe(false);
    }
  });
  it('ist von Zaun umgeben; das Tor liegt zur Straße und ist breit genug für einen SUV', () => {
    const posts = d.colliders.filter((c) => inBlock(c) && Math.abs(c.z - (cz + 22.6)) < 0.2);
    expect(posts.length).toBeGreaterThan(8);
    const mid = posts.filter((c) => Math.abs(c.x - cx) < FBI.gate / 2 - 0.5);
    expect(mid.length).toBe(0); // offen in der Mitte
    expect(FBI.gate).toBeGreaterThan(2.15 + 2.5); // SUV-Breite plus Luft
  });
  it('hat keine Hinterhofmöbel an der Front, und die Flaggen verdecken das Schild nicht', () => {
    expect((d.yards ?? []).filter(inBlock)).toEqual([]);
    const sign = d.labels.find((l) => l.text === 'FBI HAUPTQUARTIER')!, flags = d.props.filter((p) => inBlock(p) && p.w === 1.3 && p.h === 0.8);
    expect(flags.length).toBe(2);
    for (const f of flags) expect(Math.abs(f.x - sign.x) - f.w / 2).toBeGreaterThan(sign.w / 2);
  });
  it('hat einen begehbaren Haupteingang in der Mitte der Südfront', () => {
    expect(d.shops.filter((s) => s.kind === 'fbi')).toEqual([{ x: cx, z: cz - 3.8, nx: 0, nz: 1, kind: 'fbi' }]);
  });
});
