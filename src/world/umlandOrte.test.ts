import { describe, expect, it } from 'vitest';
import './wild';
import { CHUNK_SIZE, generateChunk, type ChunkData } from './city';
import { HARBOR, ISLAND, NORTH_QUAY, QUAY_Y, harborDeckAt } from './harborSpot';
import { FISH_HALL, MASTER, STACKS, TAVERN } from './harborLayout';
import { HARBOR_BOARD, SITES, SITE_BOARDS, siteAt } from './sites';
import { siteCrews } from './siteCrews';
import { siteY, terrainHeight } from './terrain';

interface Area { id: string; x0: number; x1: number; z0: number; z1: number }
const AREAS: Area[] = [...SITES, { id: 'hafen', ...HARBOR }];
const cache = new Map<string, ChunkData[]>();
/** Alle Chunks, die den Ort berühren. */
function chunks(a: Area): ChunkData[] {
  let out = cache.get(a.id);
  if (!out) {
    out = [];
    for (let cx = Math.floor(a.x0 / CHUNK_SIZE); cx <= Math.floor(a.x1 / CHUNK_SIZE); cx++) for (let cz = Math.floor(a.z0 / CHUNK_SIZE); cz <= Math.floor(a.z1 / CHUNK_SIZE); cz++) out.push(generateChunk(cx, cz));
    cache.set(a.id, out);
  }
  return out;
}
const inside = (a: Area, p: { x: number; z: number }) => p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1;
/** Hindernis an (x, z) für einen Körper mit Halbmesser r, sonst null. */
function hit(ds: ChunkData[], x: number, z: number, r: number): string | null {
  for (const d of ds) {
    const b = d.buildings.find((q) => Math.abs(x - q.x) < q.w / 2 + r && Math.abs(z - q.z) < q.d / 2 + r && (q.y ?? 0) - terrainHeight(x, z) < 1.8);
    if (b) return `Haus ${b.x}/${b.z}`;
    const c = d.colliders.find((q) => q.r > 0 && Math.hypot(x - q.x, z - q.z) < q.r + r);
    if (c) return `Kreis ${c.x}/${c.z} r${c.r}`;
  }
  return null;
}

describe('Orte im Umland und Hafen', () => {
  it('jeder Ort hat seine begehbaren Häuser', () => {
    const want: Record<string, string[]> = { rast: ['food', 'hotel', 'kiosk'], dorf: ['church', 'food', 'kiosk'], hof: ['house'], camp: ['kiosk'], saege: ['office'], kies: ['office'], hafen: ['food', 'food', 'office'] };
    for (const a of AREAS) expect(chunks(a).flatMap((d) => d.shops).filter((s) => inside(a, s)).map((s) => s.kind).sort(), a.id).toEqual(want[a.id]);
  });
  it('der Weg zu jeder Tür ist frei', () => {
    for (const a of AREAS) for (const s of chunks(a).flatMap((d) => d.shops).filter((q) => inside(a, q))) {
      for (let t = 0.2; t < 3.1; t += 0.2) for (const w of [-0.3, 0, 0.3]) expect(hit(chunks(a), s.x + s.nx * t + (s.nz ? w : 0), s.z + s.nz * t + (s.nx ? w : 0), 0.3), `${a.id} ${s.kind} ${s.x}/${s.z} t=${t.toFixed(1)}`).toBeNull();
    }
  });
  it('geparkte Autos stehen frei und auf dem Boden des Ortes', () => {
    for (const a of AREAS) for (const p of chunks(a).flatMap((d) => d.parking).filter((q) => inside(a, q))) {
      const s = Math.sin(p.heading), c = Math.cos(p.heading);
      for (const along of [-2, -1, 0, 1, 2]) expect(hit(chunks(a), p.x + s * along, p.z + c * along, 0.9), `${p.id} ${along}`).toBeNull();
      expect(p.y!).toBeCloseTo(a.id === 'hafen' ? QUAY_Y : siteY(a.id as 'dorf'), 1);
    }
  });
  it('vor jeder Auftragstafel ist Platz für den Marker und den Auftraggeber', () => {
    for (const a of AREAS) {
      const b = a.id === 'hafen' ? HARBOR_BOARD : SITE_BOARDS[a.id as 'dorf'];
      expect(inside(a, b), a.id).toBe(true);
      for (const t of [1.2, 2.2, 3.2]) expect(hit(chunks(a), b.x + Math.sin(b.ry) * t, b.z + Math.cos(b.ry) * t, 0.35), `${a.id} ${t}`).toBeNull();
    }
  });
  it('alles Feste liegt auf der Fläche des Ortes, Gebäude stehen auf dem eingeebneten Boden', () => {
    for (const a of SITES) {
      for (const d of chunks(a)) for (const b of d.buildings) if (siteAt(b.x, b.z)?.id === a.id) {
        expect(b.x - b.w / 2, `${a.id} ${b.x}`).toBeGreaterThanOrEqual(a.x0 - 0.5); expect(b.x + b.w / 2).toBeLessThanOrEqual(a.x1 + 0.5);
        expect(b.z - b.d / 2).toBeGreaterThanOrEqual(a.z0 - 0.5); expect(b.z + b.d / 2).toBeLessThanOrEqual(a.z1 + 0.5);
      }
      for (const [x, z] of [[a.x0 + 3, a.z0 + 3], [a.x1 - 3, a.z1 - 3], [(a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2]]) expect(Math.abs(terrainHeight(x, z) - siteY(a.id)), a.id).toBeLessThan(0.4);
    }
  });
  it('die Leute stehen und gehen nicht durch Hindernisse', () => {
    for (const c of siteCrews()) {
      const a = AREAS.find((q) => q.id === c.id)!;
      expect(c.roles.length, c.id).toBeGreaterThan(0);
      for (const r of c.roles) r.route.forEach((p, i) => {
        expect(inside(a, p), `${c.id} ${p.x}/${p.z}`).toBe(true);
        if (r.pose === 'sit' || r.route.length < 2) return; // wer sitzt oder an einem Tresen steht, berührt sein Möbel
        const q = r.route[(i + 1) % r.route.length], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5);
        for (let k = 1; k < n; k++) {
          const x = p.x + ((q.x - p.x) * k) / n, z = p.z + ((q.z - p.z) * k) / n;
          expect(chunks(a).some((d) => d.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && (b.y ?? 0) < terrainHeight(x, z) + 1.5)), `${c.id} ${x.toFixed(1)}/${z.toFixed(1)}`).toBe(false);
        }
      });
    }
  });
});

describe('Hafen', () => {
  it('Kais tragen, das Becken ist tief genug für Schiffe', () => {
    expect(harborDeckAt(200, 860)).toBe(QUAY_Y); expect(harborDeckAt(250, 1000)).toBe(QUAY_Y);
    expect(harborDeckAt(150, 946)).toBeNull();
    for (const [x, z] of [[150, 946], [380, 946], [262, 1060]]) expect(terrainHeight(x, z)).toBeLessThan(-5);
  });
  it('Hallen, Wirtshaus und Containerstapel stehen auf den Kais und überlappen sich nicht', () => {
    const boxes = [FISH_HALL, MASTER, TAVERN];
    for (const b of boxes) { expect(b.x - b.w / 2).toBeGreaterThan(NORTH_QUAY.x0); expect(b.x + b.w / 2).toBeLessThan(NORTH_QUAY.x1); expect(b.z + b.d / 2).toBeLessThan(NORTH_QUAY.z1); }
    for (const s of STACKS) {
      const on = [NORTH_QUAY, ISLAND].some((r) => s.x > r.x0 && s.x < r.x1 && s.z > r.z0 && s.z < r.z1);
      expect(on, `${s.x}/${s.z}`).toBe(true);
      for (const b of boxes) expect(Math.abs(s.x - b.x) < b.w / 2 + 6 && Math.abs(s.z - b.z) < b.d / 2 + 1.2, `${s.x}/${s.z}`).toBe(false);
    }
  });
});
