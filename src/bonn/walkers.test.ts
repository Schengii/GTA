import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { PedestrianManager, sidewalkPoint } from '../npc/pedestrians';
import { footHeading } from '../npc/police';
import { makeRng } from '../world/rng';
import { Way } from './mapFormat';
import { bonnTown, setBonnBase } from './region';
import { BonnTown } from './town';
import { WalkNet } from './walkNet';
import { BonnWalk } from './walkers';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
/** Welt ohne Hindernisse, alle Chunks geladen. */
const city = { has: () => true, pushOutCircle: () => null, seatNear: () => null, resolveCollisions: () => {} } as unknown as ChunkManager;
let town: BonnTown, walk: BonnWalk;
beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); walk = bonnTown.walk = new BonnWalk(new WalkNet(town.foot), town.crossings, city); });

describe('Passanten in Bonn', () => {
  it('laufen auf Gehwegen und in der Fußgängerzone, ohne zu springen', () => {
    const real = Math.random; Math.random = makeRng(3); try {
      const m = new PedestrianManager(new THREE.Scene(), 20), x = -9950, z = -400; for (let i = 0; i < 60; i++) m.update(0.05, x, z, [], i * 0.05, city); expect(m.peds.length).toBeGreaterThan(15);
      const last = new Map(m.peds.map((p) => [p, { x: p.human.group.position.x, z: p.human.group.position.z }])), start = new Map(last); let road = 0, n = 0, sprung = 0;
      for (let i = 0; i < 1800; i++) {
        m.update(0.05, x, z, [], 3 + i * 0.05, city); for (const p of m.peds) { const g = p.human.group.position, l = last.get(p); if (l && Math.hypot(g.x - l.x, g.z - l.z) > 0.32) sprung++; last.set(p, { x: g.x, z: g.z }); if (!start.has(p)) start.set(p, { x: g.x, z: g.z });
          if (i % 20 === 0) { n++; for (const e of town.drive.near(g.x, g.z, 1)) { const w = town.drive.ways[town.drive.edges[e].way]; if (w.cls <= Way.wohn && !(w.flags & 6) && town.drive.project(e, g.x, g.z).d < w.w / 20 - 0.4) { road++; break; } } } }
      }
      const weit = m.peds.filter((p) => { const s = start.get(p)!; return Math.hypot(p.x - s.x, p.z - s.z) > 15; }).length; expect(sprung).toBe(0); expect(road / n).toBeLessThan(0.12); expect(weit / m.peds.length).toBeGreaterThan(0.5);
    } finally { Math.random = real; }
  });
  it('fliehen vor einer Gefahr und finden danach auf den Gehweg zurück', () => {
    const real = Math.random; Math.random = makeRng(8); try {
      const m = new PedestrianManager(new THREE.Scene(), 12), x = -9950, z = -400; for (let i = 0; i < 100; i++) m.update(0.05, x, z, [], i * 0.05, city); const p = m.peds.find((q) => q.pause === undefined)!, q = { x: p.x + 4, z: p.z }; m.alarm(q.x, q.z, 30, 6); const d0 = Math.hypot(p.x - q.x, p.z - q.z);
      for (let i = 0; i < 100; i++) m.update(0.05, x, z, [], 5 + i * 0.05, city); expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(d0 + 5);
      m.damage(p, 5, 1, 0, { stun: 1, knock: 4, anger: 0 }); for (let i = 0; i < 80; i++) m.update(0.05, x, z, [], 10 + i * 0.05, city); expect(p.state).toBe('walk'); const s = walk.net.snap(p.x, p.z)!; expect(s.d).toBeLessThan(3);
    } finally { Math.random = real; }
  });
  it('an der Ampel gehen sie nur, wenn die Autos Rot haben; ohne Ampel warten sie auf eine Lücke', () => {
    const r = town.crossings, g = town.foot; let both = 0;
    for (let e = 0; e < g.edges.length && both < 40; e++) { const q = g.edges[e], w = g.ways[q.way]; if (w.cls > Way.sammel || q.len < 10) continue; const [ax, az, bx, bz] = [q.pts[0], q.pts[1], q.pts[2], q.pts[3]], l = Math.hypot(bx - ax, bz - az), axis = r.lightAt(ax, az, (bx - ax) / l, (bz - az) / l); if (!axis) continue; let ja = 0; for (let t = 0; t < 40; t += 0.5) if (walk.mayCross({ x: ax, z: az, cross: e }, ax, az, 6, t, [])) ja++; expect(ja).toBeGreaterThan(5); expect(ja).toBeLessThan(45); both++; }
    expect(both).toBe(40); const e = g.edges.findIndex((q, i) => g.ways[q.way].cls === Way.wohn && q.len > 60 && !r.lightAt(g.edges[i].pts[0], g.edges[i].pts[1], 0, 1) && !r.lightAt(g.edges[i].pts[0], g.edges[i].pts[1], 1, 0)), q = g.edges[e], a = { x: q.pts[0], z: q.pts[1] }, l = Math.hypot(q.pts[2] - a.x, q.pts[3] - a.z), ux = (q.pts[2] - a.x) / l, uz = (q.pts[3] - a.z) / l;
    const auto = (d: number, v: number) => ({ x: a.x + ux * d, z: a.z + uz * d, vx: ux * v, vz: uz * v, speed: Math.abs(v), group: { position: { y: 0 } } }) as unknown as Vehicle, y = (v: Vehicle) => { v.group.position.y = 1e9; return v; };
    expect(walk.mayCross({ ...a, cross: e }, a.x, a.z, 5, 0, [])).toBe(true); expect(walk.mayCross({ ...a, cross: e }, a.x, a.z, 5, 0, [y(auto(20, -10))])).toBe(true); // auf der Brücke darüber
  });
  it('Polizisten zu Fuß folgen den Wegen bis zum Spieler, auch aus einem abgeschnittenen Hof', () => {
    for (const [x, z] of [[-9849, -458], [-9950, -520], [-9800, -300]]) { const o = { x, z } as Parameters<typeof footHeading>[0]; let t = 0; for (; t < 90 && Math.hypot(o.x + 9900, o.z + 390) > 3; t += 0.1) { const h = footHeading(o, -9900, -390, 0.1); o.x += Math.sin(h) * 0.46; o.z += Math.cos(h) * 0.46; } expect(t, `${x},${z}`).toBeLessThan(90); }
  });
  it('Standplätze liegen auf dem Gehweg', () => { const p = sidewalkPoint(-9950, -400), s = walk.net.snap(p.x, p.z)!; expect(s.d).toBeLessThan(0.5); expect(Math.hypot(p.x + 9950, p.z + 400)).toBeLessThan(40); });
});
