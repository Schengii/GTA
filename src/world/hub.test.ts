import { describe, expect, it } from 'vitest';
import { CELL, CHUNK_CELLS, generateChunk } from './city';
import { HUB_BUS_STOPS, HUB_CENTER, HUB_LOOPS, HUB_TAXIS, HUB_I, HUB_J, crossingXZ } from './hub';
import { TRAM_STOP_SPOTS } from './tramRoute';
import { busLoopDir } from '../traffic/trafficAI';
import { canLeave, segmentFrom } from './network';
import { ZOB_BAYS, ZOB_BUS_STOPS, ZOB_CENTER, ZOB_I, ZOB_J } from './busStation';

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
  it('jede Haltestelle an Platz und Busbahnhof wird von einer Linie angefahren', () => {
    for (const s of [...HUB_BUS_STOPS, ...ZOB_BUS_STOPS]) {
      const served = HUB_LOOPS.some((L) => {
        for (let i = L.i0; i <= L.i0 + L.n; i++) for (let j = L.j0; j <= L.j0 + L.n; j++) {
          const d = busLoopDir(i, j, L);
          if (!d || d.dx !== s.dx || d.dz !== s.dz) continue;
          const a = crossingXZ(i, j), ahead = (s.x - a.x) * d.dx + (s.z - a.z) * d.dz, lat = Math.abs((s.x - a.x) * d.dz - (s.z - a.z) * d.dx);
          if (ahead > 0 && ahead < CELL && lat < 4) return true;
        }
        return false;
      });
      expect(served, `Halt ${s.x},${s.z}`).toBe(true);
    }
    expect(crossingXZ(HUB_I, HUB_J).z).toBe(HUB_CENTER.z + 31);
  });
  it('alle Buslinien laufen auf befahrbaren Straßen ohne Sackgassen', () => {
    for (const L of HUB_LOOPS) {
      let steps = 0;
      for (let i = L.i0; i <= L.i0 + L.n; i++) for (let j = L.j0; j <= L.j0 + L.n; j++) {
        const d = busLoopDir(i, j, L);
        if (!d) continue;
        steps++;
        expect(canLeave(i, j, d.dx, d.dz), `Linie ${L.i0},${L.j0},${L.n} an ${i},${j}`).toBe(true);
        expect(segmentFrom(i, j, d.dx, d.dz).type).not.toBe('deadend');
      }
      expect(steps).toBe(4 * L.n);
    }
  });
  it('Taxistand mit acht Wagen ohne Überschneidung, Straßenbahn hält am Platz', () => {
    const d = chunk();
    expect(HUB_TAXIS).toHaveLength(8);
    const taxis = d.parking.filter((p) => p.model === 'taxi');
    expect(taxis).toHaveLength(8);
    for (const t of taxis) { // Wagen liegt quer (Länge entlang x): kein Pfosten, Baum oder zweites Taxi darin
      expect(d.colliders.filter((c) => Math.abs(c.x - t.x) < 2.2 + c.r && Math.abs(c.z - t.z) < 1 + c.r)).toEqual([]);
      expect(taxis.filter((o) => o !== t && Math.abs(o.x - t.x) < 4.8 && Math.abs(o.z - t.z) < 2.4)).toEqual([]);
    }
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

describe('Busbahnhof südlich des Hauptbahnhofs', () => {
  const d = () => generateChunk(Math.floor(ZOB_I / CHUNK_CELLS), Math.floor(ZOB_J / CHUNK_CELLS));
  it('vier Bussteige mit verschiedenen Bussen, nichts steht in den Buchten', () => {
    const data = d();
    expect(new Set(ZOB_BAYS.map((b) => b.model)).size).toBe(3);
    for (const b of ZOB_BAYS) {
      expect(data.parking.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 3)).toBe(false); // die Busse kommen von den Linien
      expect(data.colliders.filter((c) => Math.abs(c.x - b.x) < 1.5 + c.r && Math.abs(c.z - b.z) < 6 + c.r)).toEqual([]);
      expect(data.buildings.filter((o) => Math.abs(o.x - b.x) < o.w / 2 + 1.3 && Math.abs(o.z - b.z) < o.d / 2 + 5.5)).toEqual([]);
    }
  });
  it('Haltestellen liegen an den Straßen des Blocks', () => {
    const data = d();
    for (const s of ZOB_BUS_STOPS) {
      expect(data.busStops.some((b) => b.x === s.x && b.z === s.z)).toBe(true);
      const off = Math.max(Math.abs(s.x - ZOB_CENTER.x), Math.abs(s.z - ZOB_CENTER.z));
      expect(off).toBeGreaterThan(24);
      expect(off).toBeLessThan(30);
    }
  });
});

describe('Ausfahrten frei', () => {
  it('jedes Taxi kann geradeaus nach Westen vom Platz, jeder Bus geradeaus nach Norden aus der Bucht', () => {
    const d = chunk();
    for (const t of HUB_TAXIS) expect(d.colliders.filter((c) => c.x < t.x && c.x > HUB_CENTER.x - 24 && Math.abs(c.z - t.z) < 1.1 + c.r), `Taxi ${t.x},${t.z}`).toEqual([]);
    const z = generateChunk(Math.floor(ZOB_I / CHUNK_CELLS), Math.floor(ZOB_J / CHUNK_CELLS));
    for (const b of ZOB_BAYS) expect(z.colliders.filter((c) => c.z < b.z && c.z > ZOB_CENTER.z - 24 && Math.abs(c.x - b.x) < 1.3 + c.r), `Bucht ${b.x}`).toEqual([]);
  });
});
