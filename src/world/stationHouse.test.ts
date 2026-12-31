import { describe, expect, it } from 'vitest';
import { BLOCK, CELL, CHUNK_CELLS, generateChunk } from './city';
import { HUB, RAIL_J, RAIL_Z, STATIONS, STATION_HOUSES } from './rail';
import { stationHouse } from './stationHouse';

const small = STATIONS.filter((_, k) => k !== HUB), front = RAIL_Z - 13;
const chunkOf = (i: number) => generateChunk(Math.floor(i / CHUNK_CELLS), Math.floor(RAIL_J / CHUNK_CELLS));

describe('Empfangsgebäude der kleinen Bahnhöfe', () => {
  it('jeder Bahnhof hat ein eigenes Gebäude, der Hauptbahnhof und andere Blöcke keins aus diesem Baukasten', () => {
    const sizes = small.map((s) => stationHouse(s.i)!.tris);
    expect(new Set(sizes).size).toBe(4); // vier verschiedene Bauten
    for (const n of sizes) { expect(n).toBeGreaterThan(400); expect(n).toBeLessThan(9000); }
    expect(stationHouse(STATIONS[HUB].i)).toBeNull();
    expect(stationHouse(2)).toBeNull();
    expect(Object.keys(STATION_HOUSES).sort()).toEqual(small.map((s) => s.name).sort());
  });
  it('steht in seinem Block, ragt nicht über den Bahnsteig und passt zu den Hindernissen', () => {
    for (const s of small) {
      const g = stationHouse(s.i)!.build(), cx = s.i * CELL + BLOCK / 2;
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.min.x).toBeGreaterThan(cx - BLOCK / 2); expect(b.max.x).toBeLessThan(cx + BLOCK / 2);
      expect(b.min.z).toBeGreaterThan(RAIL_Z - BLOCK / 2); // Straße im Norden bleibt frei
      expect(b.max.z).toBeLessThan(RAIL_Z - 5.9); // hinter der Bahnsteigkante
      const p = g.getAttribute('position'), solid = STATION_HOUSES[s.name].solid;
      for (let k = 0; k < p.count; k++) { // in Kopfhöhe steht nichts Sichtbares weit vor den festen Körpern
        const y = p.getY(k);
        if (y < 0.5 || y > 2) continue;
        const x = p.getX(k) - cx, z = p.getZ(k) - front;
        const near = solid.some(([sx, sz, w, d]) => Math.abs(x - sx) < w / 2 + 0.6 && Math.abs(z - sz) < d / 2 + 0.6) || (STATION_HOUSES[s.name].posts ?? []).some(([px, pz]) => Math.hypot(x - px, z - pz) < 0.6);
        expect(near, `${s.name} ${x.toFixed(1)}/${z.toFixed(1)}`).toBe(true);
      }
    }
  });
  it('die Hallentür ist frei und das Namensschild hängt auf beiden Seiten', () => {
    for (const s of small) {
      const d = chunkOf(s.i), cx = s.i * CELL + BLOCK / 2, door = d.shops.find((q) => q.kind === 'station' && Math.abs(q.x - cx) < 1)!;
      expect(door, s.name).toBeDefined();
      for (let a = 0.2; a < 2.4; a += 0.2) for (const w of [-0.4, 0, 0.4]) {
        const x = door.x + w, z = door.z + a;
        expect(d.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.35 && Math.abs(z - b.z) < b.d / 2 + 0.35)).toBe(false);
        expect(d.colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 0.35), `${s.name} a=${a}`).toBe(false);
      }
      expect(d.labels.filter((l) => l.style === 'shoprail' && l.text === s.name.toUpperCase() && Math.abs(l.x - cx) < 1).length).toBe(2);
    }
  });
});
