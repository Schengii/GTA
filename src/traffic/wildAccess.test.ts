import { CHUNK_SIZE } from '../world/dims';
import { TUNNEL_HALF, TUNNEL_X, TUNNEL_Z } from '../world/terrain';
import { generateChunk } from '../world/city';
import { describe, expect, it } from 'vitest';
import { areaRoute, hwAbfahrt, isWild, nearestWildRoad, wildRoute, wildSolid, wildSpawnSpot } from './wildAccess';
import { BASE, HW_Z, ROAD_OFFSET, WILD_ROAD_SPACING } from '../world/terrain';

const free = () => true;
let n = 0;
const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);

describe('Einsatzfahrten im Umland', () => {
  it('startet auf der Landstraße, wenn eine in Reichweite liegt', () => {
    const x = ROAD_OFFSET + 7 * WILD_ROAD_SPACING + 30, z = 700;
    expect(isWild(x, z)).toBe(true);
    const s = wildSpawnSpot(x, z, [70, 100], free, rnd)!;
    expect(nearestWildRoad(s.x, s.z).d).toBeLessThan(1);
    const d = Math.hypot(s.x - x, s.z - z);
    expect(d).toBeGreaterThan(60);
    expect(d).toBeLessThanOrEqual(101);
  });
  it('startet auf der Autobahn auf der Fahrbahn des Unfalls, zwischen Schutzwand und Leitplanke', () => {
    wildSolid.hit = (_x, z, r) => Math.abs(z - HW_Z) < 0.5 + r || Math.abs(Math.abs(z - HW_Z) - 10.8) < 0.4 + r; // Schutzwand in der Mitte, Leitplanken am Rand
    try {
      for (const seite of [-1, 1]) for (let i = 0; i < 20; i++) {
        const s = wildSpawnSpot(1600, HW_Z + seite * 4, [70, 100], free, rnd)!, d = (s.z - HW_Z) * seite;
        expect(d).toBeGreaterThan(4); expect(d).toBeLessThan(7); expect((1600 - s.x) * seite).toBeGreaterThan(60); // von hinten, in Fahrtrichtung
      }
    } finally { wildSolid.hit = null; }
  });
  it('rückt auf der Autobahn in Fahrtrichtung ab, statt zu wenden', () => {
    const v = { x: 1590, z: HW_Z - 5 }, w = { x: 1600, z: HW_Z - 4 };
    for (const origin of [{ x: 1690, z: HW_Z - 5.65 }, { x: 1620, z: HW_Z + 37 }]) { const z = hwAbfahrt(w, v, origin)!; expect(z.x).toBeLessThan(v.x - 100); expect(HW_Z - z.z).toBeCloseTo(5.65); }
    expect(hwAbfahrt(w, v, { x: 1500, z: HW_Z - 5.65 })).toBeNull(); // Startpunkt liegt schon voraus
    expect(hwAbfahrt({ x: 1600, z: HW_Z + 40 }, { x: 1600, z: HW_Z + 30 }, { x: 1650, z: HW_Z + 60 })).toBeNull(); // Einsatz neben der Autobahn
  });
  it('bleibt auf der Basis innerhalb der Mauer', () => {
    for (let i = 0; i < 20; i++) {
      const s = wildSpawnSpot(3190, 120, [70, 100], free, rnd)!;
      expect(s.x).toBeGreaterThan(BASE.x0); expect(s.x).toBeLessThan(BASE.x1);
      expect(s.z).toBeGreaterThan(BASE.z0); expect(s.z).toBeLessThan(BASE.z1);
    }
  });
  it('fährt auf der Straße bis auf Höhe des Ziels und biegt dann ins Gelände ab', () => {
    const x = ROAD_OFFSET + 7 * WILD_ROAD_SPACING;
    expect(wildRoute({ x, z: 800 }, x + 40, 700)).toEqual([{ x, z: 700 }, { x: x + 40, z: 700 }]);
    expect(wildRoute({ x: x + 60, z: 800 }, x + 40, 700)).toEqual([{ x: x + 40, z: 700 }]);
  });

  it('am Tunnel startet kein Wagen oben auf dem Berg', () => {
    const outside = (z: number) => Math.abs(z - TUNNEL_Z) > TUNNEL_HALF;
    for (let i = 0; i < 40; i++) {
      const south = wildSpawnSpot(TUNNEL_X, TUNNEL_Z + 135, [70, 100], () => true)!;
      expect(Math.abs(south.x - TUNNEL_X) > 15 || outside(south.z)).toBe(true);
      const inside = wildSpawnSpot(TUNNEL_X, TUNNEL_Z + 20, [70, 100], () => true)!;
      expect(inside.x).toBe(TUNNEL_X);
      expect(outside(inside.z) && inside.z > TUNNEL_Z).toBe(true);
    }
  });
});

describe('Wege in der Militärbasis', () => {
  // Mauern, Gebäude und Geräte aus den Chunk-Daten, wie `ChunkManager.pushOutCircle`
  const chunks = new Map<string, ReturnType<typeof generateChunk>>();
  for (let cx = Math.floor((BASE.x0 - 20) / CHUNK_SIZE); cx <= Math.floor((BASE.x1 + 20) / CHUNK_SIZE); cx++) for (let cz = Math.floor((BASE.z0 - 20) / CHUNK_SIZE); cz <= Math.floor((BASE.z1 + 20) / CHUNK_SIZE); cz++) chunks.set(`${cx},${cz}`, generateChunk(cx, cz));
  const solid = [...chunks.values()];
  // Raster aus 8-m-Feldern, je Feld alles bis 4 m daneben (die Abfragen nutzen r ≤ 3): ohne Raster dauert jede Suche unter Last zu lange
  const cells = new Map<string, ((x: number, z: number, r: number) => boolean)[]>(), REACH = 4;
  const put = (x: number, z: number, hx: number, hz: number, test: (x: number, z: number, r: number) => boolean) => {
    for (let i = Math.floor((x - hx - REACH) / 8); i <= Math.floor((x + hx + REACH) / 8); i++) for (let j = Math.floor((z - hz - REACH) / 8); j <= Math.floor((z + hz + REACH) / 8); j++) { const k = `${i},${j}`, l = cells.get(k); if (l) l.push(test); else cells.set(k, [test]); }
  };
  for (const d of solid) {
    for (const c of d.colliders) if (c.r > 0) put(c.x, c.z, c.r, c.r, (x, z, r) => Math.hypot(c.x - x, c.z - z) < c.r + r);
    for (const b of d.buildings) put(b.x, b.z, b.w / 2, b.d / 2, (x, z, r) => Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.z - z) < b.d / 2 + r);
  }
  const hit = (x: number, z: number, r: number) => { if (r > REACH) throw new Error('Raster zu grob'); return !!cells.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`)?.some((t) => t(x, z, r)); };
  const clear = (a: { x: number; z: number }, b: { x: number; z: number }) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let k = 0; k <= n; k++) if (hit(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 1.1)) return false; return true; };

  it('führt von jedem Startpunkt frei zum Ziel, auch durch ein Tor hinaus', () => {
    let s = 3; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let k = 0; k < 40; k++) {
      const start = wildSpawnSpot(3150, 118, [100, 130], (x, z) => !hit(x, z, 3), rnd)!;
      expect(start).not.toBeNull();
      for (const to of [{ x: 3150, z: 118 }, { x: BASE.x0 - 14, z: 115 }]) {
        const route = areaRoute(start, to, hit)!;
        for (let i = 0; i < route.length - 1; i++) expect(clear(i ? route[i - 1] : start, route[i]), `${JSON.stringify(start)} ${JSON.stringify(route)}`).toBe(true);
        expect(route.length).toBeLessThan(14);
      }
    }
  });

  it('findet auch aus einer Halle heraus', () => {
    const route = areaRoute({ x: 3097, z: 148 }, { x: 3150, z: 118 }, hit)!;
    expect(route.length).toBeGreaterThan(2);
    const out = route.findIndex((p) => !hit(p.x, p.z, 1.1));
    for (let i = out + 1; i < route.length - 1; i++) expect(clear(route[i - 1], route[i]), JSON.stringify(route)).toBe(true);
  });

  it('startet nie in oder dicht an einem Gebäude', () => {
    wildSolid.hit = hit;
    let s = 9; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    for (let k = 0; k < 200; k++) { const p = wildSpawnSpot(3150, 118, [70, 130], () => true, rnd); expect(p).not.toBeNull(); expect(hit(p!.x, p!.z, 3)).toBe(false); }
    wildSolid.hit = null;
  });

  it('gilt nur für die ummauerten Anlagen', () => {
    expect(areaRoute({ x: 2400, z: 600 }, { x: 2500, z: 600 }, hit)).toBeNull();
  });
});
