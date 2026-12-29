import * as THREE from 'three';
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { signalState } from '../traffic/signals';
import { makeRng } from '../world/rng';
import { turnOf } from './trafficNet';
import { HaltKind, type MapWay, Way, WayFlag } from './mapFormat';
import { bonnTown, inBonn, setBonnBase, setBonnGround } from './region';
import { BonnTown } from './town';
import { BonnDriver, BonnTraffic } from './traffic';
import { Route, TrafficNet, cruiseOf, laneOffsets } from './trafficNet';
import type { ChunkManager } from '../world/chunkManager';
import type { ParkedCars } from '../vehicles/parkedCars';
import { ParkedFar } from './parkedFar';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let town: BonnTown, net: TrafficNet;
beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); bonnTown.map = town; net = new TrafficNet(town.drive, town.crossings); });
const lanesAt = (x: number, z: number, r: number, len = 25) => { const g = net.graph, out: number[] = []; net.good.forEach((v, l) => { const n = g.nodes[net.start(l)]; if (v && g.edges[l >> 1].len > len && Math.hypot(n.x - x, n.z - z) < r) out.push(l); }); return out; };
const way = (o: Partial<MapWay>): MapWay => ({ cls: Way.wohn, flags: 0, lanes: 0, speed: 30, w: 60, pl: 0, pr: 0, name: '', pts: [], ...o });

describe('Bonn: Verkehrsnetz', () => {
  it('Fahrstreifen liegen rechts der Mitte, in Einbahnstraßen auf der ganzen Breite und neben Parkstreifen', () => {
    expect(laneOffsets(way({}), false)).toEqual([1.5]); expect(laneOffsets(way({}), true)).toEqual([1.5]);
    expect(laneOffsets(way({ flags: WayFlag.einbahn, lanes: 2, w: 70 }), false)).toEqual([-1.75, 1.75]);
    const bus = WayFlag.einbahn | WayFlag.busgegen; expect(laneOffsets(way({ flags: bus }), false)).toEqual([1.5]); expect(laneOffsets(way({ flags: bus }), true)).toEqual([1.5]); // der Bus kommt entgegen
    expect(laneOffsets(way({ flags: bus, lanes: 3, w: 90 }), false)).toEqual([0, 3]); expect(laneOffsets(way({ flags: bus, w: 40 }), false)).toEqual([0]);
    expect(laneOffsets(way({ lanes: 4, w: 140, cls: Way.haupt }), false)).toEqual([1.75, 5.25]);
    expect(laneOffsets(way({ w: 80, pr: 20 }), false)[0]).toBeCloseTo(0.5); expect(laneOffsets(way({ w: 80, pr: 20 }), true)[0]).toBeCloseTo(2.5); // rechts parken Autos: beide Spuren rücken nach links
    expect(cruiseOf(way({ w: 45 }))).toBeLessThan(cruiseOf(way({ w: 70 }))); expect(cruiseOf(way({ cls: Way.spiel }))).toBeLessThan(4);
  });
  it('das Netz hängt zusammen: über 1000 km Fahrstreifen, jedes Stück geht weiter oder führt aus der Stadt', () => {
    let km = 0; net.good.forEach((v, l) => { if (!v) return; km += net.graph.edges[l >> 1].len / 1000; expect(net.next(l).length > 0 || net.open(net.end(l)), `${l}`).toBe(true); }); expect(km).toBeGreaterThan(1000);
    let leer = 0, gross = 0; net.graph.edges.forEach((e, i) => { const w = net.graph.ways[e.way], n = net.graph.nodes[e.a]; if (w.cls > Way.sammel || !inBonn(n.x, n.z)) return; gross += e.len; if (!net.good[i * 2] && !net.good[i * 2 + 1]) leer += e.len; }); expect(leer / gross).toBeLessThan(0.03); // Autobahnen und Hauptstraßen, auch die aus der Stadt hinaus
  });
  it('Haltelinien finden ihre Straße; Ampeln einer Kreuzung schalten in zwei Gruppen', () => {
    let on = 0; const hubs = new Map<number, Set<string>>(); for (let l = 0; l < net.graph.edges.length * 2; l++) for (const s of net.rules.on(l)) { on++; if (s.kind <= HaltKind.ohneMast) (hubs.get(s.hub) ?? hubs.set(s.hub, new Set()).get(s.hub)!).add(s.axis); }
    expect(on).toBeGreaterThan(town.data.halts.filter((h) => h.kind !== HaltKind.zu).length * 0.95); expect(hubs.size).toBeGreaterThan(150); expect([...hubs.values()].filter((v) => v.size === 2).length).toBeGreaterThan(100);
    const h = town.data.halts.find((q) => q.kind === HaltKind.ampel)!; expect(h).toBeDefined();
  });
  it('Fahrlinien sind glatt: keine Knicke über 30 Grad, Kreuzungen in richtiger Folge', () => {
    const rnd = makeRng(3), all = lanesAt(-9905, -404, 5000); let sharp = 0, m = 0, raus = 0;
    for (let k = 0; k < 120; k++) {
      const r = new Route(net, all[Math.floor(rnd() * all.length)], 2, k % 5 === 0, rnd); r.extend(600); m += r.s; const p = r.pts; if (r.s < 600) { expect(inBonn(p[p.length - 1].x, p[p.length - 1].z)).toBe(false); raus++; }
      for (let i = 2; i < p.length; i++) { const a = { x: p[i - 1].x - p[i - 2].x, z: p[i - 1].z - p[i - 2].z }, b = { x: p[i].x - p[i - 1].x, z: p[i].z - p[i - 1].z }; if (Math.hypot(a.x, a.z) > 0.3 && Math.hypot(b.x, b.z) > 0.3 && Math.abs(turnOf(a, b)) > 0.53) sharp++; expect(p[i].s).toBeGreaterThan(p[i - 1].s); }
      for (let i = 0; i < r.gates.length; i++) { expect(r.gates[i].stop).toBeLessThan(r.gates[i].s); if (i) expect(r.gates[i].s).toBeGreaterThan(r.gates[i - 1].s); }
    }
    expect(sharp / (m / 1000)).toBeLessThan(0.3); expect(raus).toBeLessThan(40); // je Kilometer; manche fahren aus der Stadt
  });
});

describe('Bonn: Fahrer', () => {
  const put = (lane: number, from: number, rnd: () => number, spec: VehicleSpec = VEHICLE_SPECS.sedan) => { const a = net.at(lane, from), v = new Vehicle(spec, a.x, a.z, Math.atan2(a.tx, a.tz)), d = new BonnDriver(v, net, lane, from, rnd), o = d.route.legs[0].off; v.x = a.x - a.tz * o; v.z = a.z + a.tx * o; return d; };
  it('30 Wagen in der Innenstadt: keiner stößt an, keiner steckt fest, alle bleiben auf ihrer Linie', () => {
    const rnd = makeRng(11), all = lanesAt(-9905, -404, 420), S = VEHICLE_SPECS, ds: BonnDriver[] = []; const kinds = [S.sedan, S.hatch, S.van, S.bike, S.truck];
    for (let k = 0; k < 500 && ds.length < 30; k++) { const l = all[Math.floor(rnd() * all.length)], a = net.at(l, 5); if (ds.every((d) => Math.hypot(d.vehicle.x - a.x, d.vehicle.z - a.z) > 16)) ds.push(put(l, 5, rnd, kinds[k % 5])); }
    const vs = ds.map((d) => d.vehicle); let way = 0, off = 0, n = 0, hits = 0;
    for (let t = 0; t < 60; t += 0.05) {
      for (const d of ds) { const { x, z } = d.vehicle; d.step(0.05, null, vs, [], t); way += Math.hypot(d.vehicle.x - x, d.vehicle.z - z); n++; if (Math.abs((d as unknown as { path: { lateral: number } }).path.lateral) > 1.5) off++; }
      if (Math.round(t * 20) % 10 === 0) for (let i = 0; i < vs.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(vs[i].x - vs[j].x, vs[i].z - vs[j].z) < 1.5) hits++;
    }
    expect(hits).toBe(0); expect(ds.filter((d) => d.stuck)).toHaveLength(0); expect(off / n).toBeLessThan(0.02); const kmh = (way / ds.length / 60) * 3.6; expect(kmh).toBeGreaterThan(14); expect(kmh).toBeLessThan(45);
  });
  it('hält bei Rot an der Haltelinie und fährt bei Grün weiter', () => {
    const g = net.graph; let lane = -1, at = 0, axis: 'x' | 'z' = 'z'; for (let l = 0; l < net.good.length && lane < 0; l++) { const s = net.rules.on(l).find((q) => q.kind === HaltKind.ampel); if (s && net.good[l] && s.s > 60 && net.way(l).cls <= Way.sammel) { lane = l; at = s.s; axis = s.axis; } } void g;
    const d = put(lane, at - 35, makeRng(5)), v = d.vehicle; let t = 0; while (signalState(t, axis) !== 'red') t += 0.5; const t0 = t; let stood = 0;
    for (; signalState(t, axis) === 'red'; t += 0.05) { d.step(0.05, null, [v], [], t); if (v.speed < 0.2) stood++; } expect(t - t0).toBeGreaterThan(10); expect(stood).toBeGreaterThan(40); const gap = 35 - d.s - v.spec.length / 2; expect(gap).toBeGreaterThan(-0.2); expect(gap).toBeLessThan(4);
    const s = d.s; for (let k = 0; k < 120; k++, t += 0.05) d.step(0.05, null, [v], [], t); expect(d.s - s).toBeGreaterThan(12);
  });
  it('bremst für den Vordermann und für einen Fußgänger auf der Fahrbahn', () => {
    const lane = lanesAt(-9905, -404, 1500, 140).find((l) => !net.rules.on(l).length)!, a = put(lane, 5, makeRng(9)), b = put(lane, 60, makeRng(9)); b.vehicle.wrecked = false; const vs = [a.vehicle, b.vehicle];
    for (let k = 0; k < 160; k++) a.step(0.05, null, [a.vehicle, b.vehicle], []); expect(Math.hypot(a.vehicle.x - b.vehicle.x, a.vehicle.z - b.vehicle.z)).toBeGreaterThan(4.2); void vs;
    const c = put(lane, 5, makeRng(9)), p = net.at(lane, 50), o = c.route.legs[0].off, ped = { x: p.x - p.tz * o, z: p.z + p.tx * o }; for (let k = 0; k < 160; k++) c.step(0.05, null, [c.vehicle], [ped]); expect(Math.hypot(c.vehicle.x - ped.x, c.vehicle.z - ped.z)).toBeGreaterThan(2.4); expect(c.vehicle.speed).toBeLessThan(0.5);
  });
});

describe('Bonn: Verwaltung des Verkehrs', () => {
  it('setzt Wagen außer Sicht ein, räumt ferne weg und gibt übernommene frei', () => {
    const zufall = vi.spyOn(Math, 'random').mockImplementation(makeRng(21)); onTestFinished(() => zufall.mockRestore()); // sonst fehlt je nach Lauf im letzten Schritt gerade ein Wagen
    const flat = { h: new Float32Array(65 * 65).fill(12), raise: new Uint8Array(496 * 496) }; for (let i = -43; i <= -37; i++) for (let j = -5; j <= 1; j++) setBonnGround(i, j, flat);
    const scene = new THREE.Scene(), cars: Vehicle[] = [], T = new BonnTraffic(scene, cars, town), x = -9905, z = -404, look = { x, z, dx: 0, dz: 1 };
    for (let k = 0; k < 700; k++) { const n = T.count; T.update(0.05, x, z, null, [], [], k * 0.05, 12, 0, look); if (T.count > n) { const v = cars[cars.length - 1]; expect(Math.hypot(v.x - x, v.z - z)).toBeGreaterThan(75); } }
    const voll = T.count; expect(voll).toBe(T.ziel(12)); expect(voll).toBeGreaterThanOrEqual(12); expect(voll).toBeLessThanOrEqual(22); expect(cars).toHaveLength(voll); expect(cars.every((v) => v.aiControlled)).toBe(true);
    expect(T.release(cars[0])).toBe(true); expect(T.count).toBe(voll - 1); expect(cars[0].aiControlled).toBe(false); expect(T.release(cars[0])).toBe(false);
    T.update(0.05, x + 4000, z, null, [], [], 30, 12, 0, look); expect(T.count).toBe(0); expect(cars).toHaveLength(1); for (let i = -43; i <= -37; i++) for (let j = -5; j <= 1; j++) setBonnGround(i, j, null);
  });
});

describe('Bonn: Verkehrsmenge', () => {
  it('auf großen Straßen fahren mehr Wagen als in ruhigen Vierteln, aber nie über der Obergrenze', () => {
    const T = new BonnTraffic(new THREE.Scene(), [], town) as unknown as { planen(x: number, z: number): void; ziel(n: number): number; voll: number; soll: number[] };
    T.planen(-8900, 1650); const b9 = T.ziel(20), wohn = T.soll[Way.wohn]; expect(b9).toBeGreaterThan(28); expect(b9).toBeLessThanOrEqual(36); expect(T.soll[Way.bundes]).toBeGreaterThan(wohn * 4);
    T.voll = 1.2; expect(T.ziel(20)).toBe(24); expect(T.ziel(0)).toBe(0); T.voll = 1.8;
    T.planen(4000, 0); expect(T.ziel(20)).toBe(20); // keine Straßen: Grundwert
  });
});

describe('Abgestellte Autos aus der Ferne', () => {
  it('stehen nur auf den Plätzen in Bonn, nicht als Geister in der alten Stadt', () => {
    const plaetze = (id: string) => ({ chunkCount: 1, parkingNear: () => Array.from({ length: 30 }, (_, i) => ({ id: `${id}${i}`, x: i * 3, z: 40, heading: 0, seed: i * 7, len: 5.2, y: 1 })) }) as unknown as ChunkManager, nah = { version: 0, covers: (id: string) => id.endsWith('9') } as unknown as ParkedCars;
    for (const [id, n] of [['0,0,1,', 0], ['bonn:', 27]] as const) { const f = new ParkedFar(new THREE.Scene()); for (let i = 0; i < 30; i++) f.update(0, 0, plaetze(id), nah); expect(f.count, id).toBe(n); }
  });

  it('die Zufahrt zur Autobahn des Spiels gehört in beiden Richtungen zum Netz', () => {
    const da = net.graph.near(-2990, 241, 10).flatMap((e) => [e * 2, e * 2 + 1]).filter((l) => net.good[l] && Math.abs(net.at(l, 1).tx) > 0.99); expect(da.length).toBe(2);
    const west = da.find((l) => net.at(l, 1).tx < 0)!, seen = new Set([west]), offen = [west]; while (offen.length && seen.size < 400) for (const m of net.next(offen.pop()!)) if (!seen.has(m)) { seen.add(m); offen.push(m); } expect(seen.size).toBeGreaterThan(300); // von dort geht es weiter in die Stadt
  });
});
