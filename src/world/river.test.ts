import { describe, expect, it } from 'vitest';
import { CELL, BLOCK, CHUNK_CELLS, generateChunk } from './city';
import { RIVER_I, RIVER_J0, RIVER_J1, RIVER_W, inCityRiver, riverBlockWater, riverBlocks } from './river';
import { RAIL_J, RAIL_Z } from './rail';
import { isCityChunk } from './terrain';

const chunkOf = (i: number, j: number) => generateChunk(Math.floor(i / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS));

describe('Stadtfluss', () => {
  it('liegt komplett in Stadt-Chunks', () => {
    for (let j = RIVER_J0; j <= RIVER_J1; j++) expect(isCityChunk(Math.floor(RIVER_I / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS)), `j=${j}`).toBe(true);
  });
  it('Wasser liegt im Block, Brücken (Straßenlücken) und Gleisdamm sind trocken', () => {
    const w = riverBlockWater(0);
    expect(inCityRiver((w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2)).toBe(true);
    expect(w.x1 - w.x0).toBe(RIVER_W);
    expect(inCityRiver((w.x0 + w.x1) / 2, BLOCK + 3)).toBe(false); // Straße zwischen Block 0 und 1
    expect(inCityRiver(w.x0 - 2, (w.z0 + w.z1) / 2)).toBe(false); // Promenade
    expect(inCityRiver((w.x0 + w.x1) / 2, RAIL_Z)).toBe(false);
    expect(inCityRiver((w.x0 + w.x1) / 2, (RIVER_J1 + 1) * CELL + 20)).toBe(false);
    expect(inCityRiver((w.x0 + w.x1) / 2, RIVER_J0 * CELL - 20)).toBe(false);
  });
  it('Karte: zwei Wasserflächen im Gleisblock, sonst eine je Block', () => {
    expect(riverBlocks()).toHaveLength(RIVER_J1 - RIVER_J0 + 1 + 1);
  });
  it('Flussblöcke haben Wasser, Kaimauern mit Hindernissen und keine Gebäude oder Läden', () => {
    for (let j = RIVER_J0; j <= RIVER_J1; j++) {
      const d = chunkOf(RIVER_I, j);
      const w = riverBlockWater(j), mx = (w.x0 + w.x1) / 2, mz = j * CELL + BLOCK / 2;
      const inBlock = (o: { x: number; z: number }) => o.x > RIVER_I * CELL + 1.2 && o.x < RIVER_I * CELL + BLOCK - 1.2 && o.z > j * CELL + 1.2 && o.z < j * CELL + BLOCK - 1.2;
      expect(d.props.some((p) => p.color === 0x2c6a8c && Math.abs(p.x - mx) < 0.01), `Wasser j=${j}`).toBe(true);
      expect(d.colliders.some((c) => Math.abs(c.x - (w.x0 - 0.35)) < 0.01 && c.z > j * CELL && c.z < j * CELL + BLOCK), `Mauer j=${j}`).toBe(true);
      if (j !== RAIL_J) { expect(d.buildings.filter(inBlock), `Gebäude j=${j}`).toHaveLength(0); expect(d.shops.filter(inBlock)).toHaveLength(0); expect(d.parking.filter(inBlock)).toHaveLength(0); }
    }
  });
  it('jedes Ufer hat einen Einstieg ohne Hindernisse', () => {
    for (let j = RIVER_J0; j <= RIVER_J1; j++) {
      const d = chunkOf(RIVER_I, j), w = riverBlockWater(j), zm = (w.z0 + w.z1) / 2;
      if (j === RAIL_J) continue;
      for (const sx of [w.x0 - 0.35, w.x1 + 0.35]) expect(d.colliders.filter((c) => Math.abs(c.x - sx) < 0.01 && Math.abs(c.z - zm) < 2.5), `j=${j}`).toHaveLength(0);
    }
  });
  it('Straße über den Fluss bleibt frei (keine Hindernisse auf der Fahrbahn der Brücke)', () => {
    for (let j = RIVER_J0; j < RIVER_J1; j++) {
      const d = chunkOf(RIVER_I, j);
      const zr = j * CELL + BLOCK + 7; // Straßenmitte
      const bad = d.colliders.filter((c) => c.x > RIVER_I * CELL + 8 && c.x < RIVER_I * CELL + BLOCK - 8 && Math.abs(c.z - zr) < 5.5 - c.r);
      expect(bad, `Brücke j=${j}`).toHaveLength(0);
    }
  });
  it('bestehende Stadt außerhalb der Spalte bleibt gleich (Chunk ohne Fluss unverändert deterministisch)', () => {
    const a = generateChunk(-1, 0), b = generateChunk(-1, 0);
    expect(JSON.stringify(a.buildings)).toBe(JSON.stringify(b.buildings));
  });
});
