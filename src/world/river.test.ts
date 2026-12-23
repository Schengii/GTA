import { Mesher } from '../render/mesher';
import * as THREE from 'three';
import { RiverScene, bridge, moorings, quay, quayDetail, quayRailNear } from './riverScene';
import { overpassHeight } from './overpass';
import { describe, expect, it } from 'vitest';
import { CELL, BLOCK, CHUNK_CELLS, generateChunk, groundHeight } from './city';
import { RIVER_I, RIVER_J0, RIVER_J1, RIVER_W, RIVER_FLOOR, BRIDGE_INSET, riverBridge, inCityRiver, riverBlockWater, riverBlocks } from './river';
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
  it('Karte: eine Wasserfläche je Block, im Gleisblock nur nördlich des Damms', () => {
    expect(riverBlocks()).toHaveLength(RIVER_J1 - RIVER_J0 + 1);
  });
  it('Flussblöcke haben Wasser, Kaimauern mit Hindernissen und keine Gebäude oder Läden', () => {
    for (let j = RIVER_J0; j <= RIVER_J1; j++) {
      const d = chunkOf(RIVER_I, j);
      const w = riverBlockWater(j), mx = (w.x0 + w.x1) / 2;
      const inBlock = (o: { x: number; z: number }) => o.x > RIVER_I * CELL + 1.2 && o.x < RIVER_I * CELL + BLOCK - 1.2 && o.z > j * CELL + 1.2 && o.z < j * CELL + BLOCK - 1.2;
      expect(groundHeight(mx, w.z0 + 2), `Wasser j=${j}`).toBe(RIVER_FLOOR);
      const zm = w.z0 + 6; // nichts liegt auf dem Wasser (Platten würden es verdecken)
      expect(d.props.filter((p) => Math.abs(p.x - mx) < p.w / 2 && Math.abs(p.z - zm) < p.d / 2 && p.y < 1), `frei j=${j}`).toHaveLength(0);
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
  it('Treppe führt ohne Sprung vom Ufer ins Wasser, Schwimmer kommen unter den Brücken durch, oben trägt die Straße', () => {
    const w = riverBlockWater(0), zm = (w.z0 + w.z1) / 2;
    let last = groundHeight(w.x0 - 0.1, zm);
    expect(last).toBeCloseTo(0.25);
    for (let d = 0; d < 5; d += 0.1) { const h = groundHeight(w.x0 + d, zm); expect(last - h).toBeLessThan(0.35); last = h; }
    expect(last).toBe(RIVER_FLOOR);
    const mx = (w.x0 + w.x1) / 2, street = [0, 1, 2, 3, -2, -3].map((j) => j * CELL + BLOCK + 7).find((z) => overpassHeight(mx, z) <= 0)!;
    expect(groundHeight(mx, street, -2.2)).toBe(RIVER_FLOOR); expect(groundHeight(mx, street, 0)).toBe(0); expect(groundHeight(mx, street)).toBe(0);
    expect(groundHeight(mx, RIVER_J0 * CELL - 5, -2.2)).toBeGreaterThan(-0.1); // Flussende ist zu
    expect(riverBridge(RAIL_J)).toBe(false);
  });
  it('Bauwerk: Bögen liegen unter der Straße und über dem Wasser, Boote liegen im Fluss und nicht auf der Treppe', () => {
    const m = new Mesher(); bridge(m); const g = m.build(); g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeLessThanOrEqual(0.27);
    const q = new Mesher(); quay(q, BRIDGE_INSET, BLOCK - BRIDGE_INSET); quayDetail(q, BRIDGE_INSET, BLOCK - BRIDGE_INSET);
    expect(q.tris).toBeLessThan(3200);
    const { row, tour } = moorings();
    expect(tour.length).toBeGreaterThan(0);
    for (const b of [...row, ...tour]) { expect(inCityRiver(b.x, b.z)).toBe(true); expect(groundHeight(b.x, b.z)).toBe(RIVER_FLOOR); }
  });
  it('feine Fassungen: jedes Boot liegt genau in einem der beiden Meshes, fern bleibt alles einfach', () => {
    const { row, tour } = moorings(), rs = new RiverScene(new THREE.Scene()), of = (n: string) => rs.group.children.find((c) => c.name === n) as THREE.InstancedMesh, t = row[0];
    rs.update(t.x, t.z, 1);
    expect(of('boote-nah').count).toBeGreaterThan(0); expect(of('boote').count + of('boote-nah').count).toBe(row.length);
    expect(of('ausflugsschiffe').count + of('ausflugsschiffe-nah').count).toBe(tour.length);
    expect(of('gelaender-nah').count).toBeGreaterThan(0); expect(of('gelaender').count + of('gelaender-nah').count).toBe(of('treppen').count);
    rs.update(t.x + 300, t.z, 1);
    expect(of('boote-nah').count).toBe(0); expect(of('gelaender-nah').count).toBe(0);
    const g = quayRailNear(BRIDGE_INSET, BLOCK - BRIDGE_INSET);
    expect((g.index?.count ?? g.attributes.position.count) / 3).toBeLessThan(22_000);
  });
});
