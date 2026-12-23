import { describe, expect, it } from 'vitest';
import { FIELD_DOOR, FIELD_FLYABLES, FIELD_PAVED, FIELD_RUNWAY, FIELD_RUNWAY2 } from './airfield';
import { addAirfield } from './airfieldBuild';
import { FIELD_GATE } from './siteLayout';
import { FIELD } from './terrain';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';

function field() {
  const chunks = [];
  for (let cx = Math.floor(FIELD.x0 / CHUNK_SIZE); cx <= Math.floor((FIELD.x1 + 20) / CHUNK_SIZE); cx++)
    for (let cz = Math.floor(FIELD.z0 / CHUNK_SIZE); cz <= Math.floor(FIELD.z1 / CHUNK_SIZE); cz++) chunks.push(generateChunk(cx, cz));
  return { colliders: chunks.flatMap((c) => c.colliders), buildings: chunks.flatMap((c) => c.buildings), shops: chunks.flatMap((c) => c.shops) };
}
type Box = { x0: number; x1: number; z0: number; z1: number };
const box = (x: number, z: number, w: number, d: number): Box => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
const hits = (a: Box, x: number, z: number, rx: number, rz: number) => x + rx > a.x0 && x - rx < a.x1 && z + rz > a.z0 && z - rz < a.z1;

describe('Stadtflughafen', () => {
  const d = field();
  const runways = [FIELD_RUNWAY, FIELD_RUNWAY2].map((r) => ({ x0: r.x0, x1: r.x1, z0: r.z - r.w / 2, z1: r.z + r.w / 2 }));
  it('auf Bahnen und Rollwegen steht nichts', () => {
    for (const a of [...runways, ...FIELD_PAVED.filter((p) => p.w < 20 || p.d < 20).map((p) => box(p.x, p.z, p.w, p.d))]) {
      expect(d.colliders.filter((c) => hits(a, c.x, c.z, c.r, c.r))).toEqual([]);
      expect(d.buildings.filter((b) => hits(a, b.x, b.z, b.w / 2, b.d / 2))).toEqual([]);
    }
  });
  it('jede Maschine steht frei und hat Abstand zur nächsten', () => {
    for (const f of FIELD_FLYABLES) {
      expect(d.colliders.filter((c) => Math.hypot(c.x - f.x, c.z - f.z) < c.r + 5), f.name).toEqual([]);
      expect(d.buildings.filter((b) => hits(box(b.x, b.z, b.w, b.d), f.x, f.z, 6, 6)), f.name).toEqual([]);
      for (const o of FIELD_FLYABLES) if (o !== f) expect(Math.hypot(o.x - f.x, o.z - f.z), `${f.name}/${o.name}`).toBeGreaterThan(14);
    }
    expect(new Set(FIELD_FLYABLES.map((f) => f.name)).size).toBe(FIELD_FLYABLES.length);
  });
  it('die Mauer ist rundum dicht und nur am Tor offen', () => {
    const open: string[] = [];
    const check = (x: number, z: number) => { if (!d.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.35)) open.push(`${x},${z}`); };
    for (let x = FIELD.x0; x <= FIELD.x1; x += 0.5) { check(x, FIELD.z0); check(x, FIELD.z1); }
    for (let z = FIELD.z0; z <= FIELD.z1; z += 0.5) { check(FIELD.x0, z); if (Math.abs(z - FIELD_GATE.z) > FIELD_GATE.half + 2) check(FIELD.x1, z); }
    expect(open).toEqual([]);
  });
  it('vom Tor führt ein freier Weg zum Terminal, dort und am Tower gibt es Eingänge', () => {
    for (let x = FIELD.x1 + 5; x >= FIELD_DOOR.x; x -= 1) expect(d.colliders.filter((c) => Math.hypot(c.x - x, c.z - FIELD_GATE.z) < c.r + 2), `x=${x}`).toEqual([]);
    expect(d.shops.map((s) => s.kind).sort()).toEqual(['airport', 'tower']);
  });
  it('baut nichts außerhalb seiner Chunks', () => {
    const empty = { props: [], glows: [], colliders: [] } as never;
    expect(() => addAirfield(empty, 40, 40)).not.toThrow();
  });
});
