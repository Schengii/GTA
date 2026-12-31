import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE, generateChunk } from '../world/city';
import { SITES } from '../world/sites';
import { SEA_LEVEL, terrainHeight } from '../world/terrain';
import { harborDeckAt } from '../world/harborSpot';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { LAND_LOOKS, landStrands } from './landJobs';
import { cellPos, type Pt } from './story';

const STRANDS = landStrands(), JOBS = STRANDS.flatMap((s) => s.chapters);
const cache = new Map<string, ReturnType<typeof generateChunk>>();
function blocked(x: number, z: number, r: number) {
  for (let cx = Math.floor((x - 40) / CHUNK_SIZE); cx <= Math.floor((x + 40) / CHUNK_SIZE); cx++) for (let cz = Math.floor((z - 40) / CHUNK_SIZE); cz <= Math.floor((z + 40) / CHUNK_SIZE); cz++) {
    const k = `${cx},${cz}`, d = cache.get(k) ?? generateChunk(cx, cz);
    cache.set(k, d);
    if (d.colliders.some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + r) || d.buildings.some((b) => Math.hypot(Math.max(0, Math.abs(b.x - x) - b.w / 2), Math.max(0, Math.abs(b.z - z) - b.d / 2)) < r)) return true;
  }
  return false;
}

describe('Umland-Aufträge', () => {
  it('jeder Ort und der Hafen haben mindestens zwei Aufträge mit eigener Kennung', () => {
    expect(STRANDS.map((s) => s.id).sort()).toEqual([...SITES.map((s) => s.id), 'hafen'].sort());
    for (const s of STRANDS) expect(s.chapters.length, s.id).toBeGreaterThanOrEqual(2);
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(JOBS.length);
    const tags = JOBS.map((j) => new Set(j.objectives.flatMap((o) => ('tag' in o ? [o.tag] : [])))).flatMap((s) => [...s]);
    expect(new Set(tags).size).toBe(tags.length);
  });
  it('Auftraggeber haben ein Aussehen und stehen frei neben der Tafel, der Standplatz davor ist frei', () => {
    for (const s of STRANDS) {
      const c = s.chapters[0];
      expect(LAND_LOOKS[c.intro[0].who], c.intro[0].who).toBeTruthy();
      expect(blocked(c.contact!.x, c.contact!.z, 0.3), `${s.id} Auftraggeber`).toBe(false);
      expect(blocked(s.x, s.z, 0.6), `${s.id} Tafel`).toBe(false);
      expect(Math.hypot(c.contact!.x - s.x, c.contact!.z - s.z)).toBeGreaterThan(1);
    }
  });
  it('bereitgestellte Fahrzeuge stehen in voller Länge frei, Boote schwimmen', () => {
    for (const j of JOBS) for (const o of j.objectives) {
      if (o.type === 'steal') {
        const p = cellPos(o), spec = VEHICLE_SPECS[o.spec];
        if (o.spec === 'boat') { expect(terrainHeight(p.x, p.z), j.id).toBeLessThan(SEA_LEVEL - 1); continue; }
        for (let d = -spec.length / 2 + 1; d <= spec.length / 2 - 0.9; d += 0.8) expect(blocked(p.x, p.z + d, spec.width / 2), `${j.id} ${d}`).toBe(false);
      }
      if (o.type === 'goto' && o.boat) expect(terrainHeight(cellPos(o).x, cellPos(o).z), j.id).toBeLessThan(SEA_LEVEL - 1);
    }
  });
  it('das Boot kommt auf geradem Weg von Ziel zu Ziel', () => {
    const j = JOBS.find((c) => c.id === 'hafen-lotse')!, stops = j.objectives.map((o) => cellPos(o as Pt));
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1], b = stops[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2);
      let dry = 0;
      for (let k = 0; k <= n; k++) { const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n; if (terrainHeight(x, z) > SEA_LEVEL - 0.6 || harborDeckAt(x, z) !== null) dry++; }
      expect(dry, `Etappe ${i}`).toBe(0);
    }
  });
  it('Zeitgrenzen sind zu schaffen: Weg im Rechtecknetz mit 60 % der Höchstgeschwindigkeit', () => {
    for (const j of JOBS) j.objectives.forEach((o, i) => {
      if (!o.timeLimit || o.type !== 'deliver') return;
      const car = j.objectives.slice(0, i).find((q) => q.type === 'steal' && q.tag === o.tag)!, a = cellPos(car as Pt), b = cellPos(o);
      const way = Math.abs(a.x - b.x) + Math.abs(a.z - b.z), v = car.type === 'steal' ? VEHICLE_SPECS[car.spec].maxSpeed : 20;
      expect(o.timeLimit, `${j.id}: ${Math.round(way)} m`).toBeGreaterThan(way / (v * 0.6));
    });
  });
});
