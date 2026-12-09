import { describe, expect, it } from 'vitest';
import { CELL, CHUNK_CELLS, generateChunk } from './city';
import { HUB_BUS_STOPS, HUB_CENTER, HUB_LOOPS, HUB_TAXIS, HUB_I, HUB_J, crossingXZ } from './hub';
import { TRAM_STOP_SPOTS } from './tramRoute';
import { busLoopDir } from '../traffic/trafficAI';

const chunk = () => generateChunk(Math.floor(HUB_I / CHUNK_CELLS), Math.floor(HUB_J / CHUNK_CELLS));

describe('Bahnhofsplatz am Hauptbahnhof', () => {
  it('Bushaltestellen liegen auf den Spuren rund um den Platz und stehen im Chunk', () => {
    const d = chunk();
    expect(HUB_BUS_STOPS).toHaveLength(4);
    for (const s of HUB_BUS_STOPS) {
      expect(d.busStops.some((b) => b.x === s.x && b.z === s.z && b.dx === s.dx && b.dz === s.dz)).toBe(true);
      // Abstand zur Platzmitte: knapp außerhalb des Blocks (Spur neben dem Bordstein)
      const off = Math.max(Math.abs(s.x - HUB_CENTER.x), Math.abs(s.z - HUB_CENTER.z));
      expect(off).toBeGreaterThan(24);
      expect(off).toBeLessThan(30);
    }
  });
  it('Linien 1 und 2 fahren an der Süd- und Westseite des Platzes entlang', () => {
    for (const L of HUB_LOOPS) {
      const south = busLoopDir(HUB_I - 0, HUB_J, L), west = busLoopDir(HUB_I - 1, HUB_J, L);
      expect(south).toEqual({ dx: -1, dz: 0 });
      expect(west).toEqual({ dx: 0, dz: -1 });
    }
    expect(crossingXZ(HUB_I, HUB_J).z).toBe(HUB_CENTER.z + 31);
  });
  it('Taxistand mit drei Wagen, Straßenbahn hält am Platz', () => {
    const d = chunk();
    expect(HUB_TAXIS).toHaveLength(3);
    expect(d.parking.filter((p) => p.model === 'taxi')).toHaveLength(3);
    const i = TRAM_STOP_SPOTS.findIndex((p) => Math.abs(p.x - HUB_CENTER.x) < 3 && Math.abs(p.z - (HUB_CENTER.z + 24 - 0.1)) < 3);
    expect(i).toBeGreaterThanOrEqual(0);
  });
  it('Platzmitte ist frei von Gebäuden, nur Reisezentrum und Brunnen stehen dort', () => {
    const d = chunk();
    const inside = (o: { x: number; z: number }) => Math.abs(o.x - HUB_CENTER.x) < 22 && Math.abs(o.z - HUB_CENTER.z) < 22;
    expect(d.buildings.filter(inside)).toHaveLength(1);
    expect(d.shops.filter(inside)).toHaveLength(0);
    expect(CELL).toBe(62);
  });
});
