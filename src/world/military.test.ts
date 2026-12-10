import { runwayHint } from '../gameplay/flightWiring';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BASE_FLYABLES, BASE_PATROL, BASE_RUNWAY, BASE_SPOTS } from './military';
import { BASE } from './terrain';
import { generateChunk } from './city';
import { CHUNK_SIZE } from './dims';
import { Aircraft } from '../vehicles/aircraft';

function base() {
  const chunks = [];
  for (let cx = Math.floor((BASE.x0 - 8) / CHUNK_SIZE); cx <= Math.floor((BASE.x1 + 8) / CHUNK_SIZE); cx++)
    for (let cz = Math.floor((BASE.z0 - 8) / CHUNK_SIZE); cz <= Math.floor((BASE.z1 + 8) / CHUNK_SIZE); cz++) chunks.push({ cx, cz, d: generateChunk(cx, cz) });
  return chunks;
}

describe('Militärbasis mit Flugplatz', () => {
  const chunks = base();
  const colliders = chunks.flatMap((c) => c.d.colliders), buildings = chunks.flatMap((c) => c.d.buildings);
  const inBuilding = (x: number, z: number, r: number) => buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
  const blocked = (x: number, z: number, r: number) => colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r) || inBuilding(x, z, r);
  it('die Startbahn ist frei', () => {
    for (let x = BASE_RUNWAY.x0; x <= BASE_RUNWAY.x1; x += 2) expect(blocked(x, BASE_RUNWAY.z, BASE_RUNWAY.w / 2 - 1), `x=${x}`).toBe(false);
  });
  it('Fahrzeuge, Maschinen und Streifenwege stehen frei und nicht ineinander', () => {
    for (const s of BASE_SPOTS) expect(blocked(s.x, s.z, 1.6), `Stellplatz ${s.x},${s.z}`).toBe(false);
    for (const p of BASE_PATROL) expect(blocked(p.x, p.z, 0.4), `Streife ${p.x},${p.z}`).toBe(false);
    for (const f of BASE_FLYABLES) {
      expect(blocked(f.x, f.z, 5), f.name).toBe(false);
      for (const o of BASE_FLYABLES) if (o !== f) expect(Math.hypot(o.x - f.x, o.z - f.z), `${f.name}/${o.name}`).toBeGreaterThan(18);
      for (const s of BASE_SPOTS) expect(Math.hypot(s.x - f.x, s.z - f.z), f.name).toBeGreaterThan(9);
    }
  });
  it('jedes Teil liegt im Chunk, zu dem es gehört (sonst fehlt die Kollision)', () => {
    for (const { cx, cz, d } of chunks) for (const c of d.colliders.filter((c) => c.x > BASE.x0 && c.x < BASE.x1 && c.z > BASE.z0 && c.z < BASE.z1)) {
      expect([Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE)]).toEqual([cx, cz]);
    }
  });
  it('Panzerung: eine Militärmaschine übersteht drei Treffer, eine zivile keinen', () => {
    const make = () => new Aircraft('plane', 'x', { x: 0, y: 0, z: 0, heading: 0 }, 0x333333, { military: true });
    const civil = make();
    expect(civil.absorb()).toBe(false);
    const a = make(); a.armor = 3;
    const wait = () => { for (let i = 0; i < 50; i++) a.update(0.05, { throttle: 0, pitch: 0, turn: 0 }, -100, false); };
    for (let k = 0; k < 3; k++) { expect(a.absorb()).toBe(true); expect(a.absorb(), 'Schutzzeit').toBe(true); wait(); }
    expect(a.hits).toBe(3);
    expect(a.absorb()).toBe(false);
    expect(a.group).toBeInstanceOf(THREE.Group);
  });
});

it('auf dem Fliegerhorst bremst die Rollhilfe des anderen Flugplatzes nicht', () => {
  expect(runwayHint(3072, 181)).toBe('');
  expect(runwayHint(3234, 108)).toBe('');
});
