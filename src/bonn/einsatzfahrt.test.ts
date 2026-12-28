import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { driveRoute, toRoad } from '../traffic/autodrive';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { makeRng } from '../world/rng';
import { einsatzfahrt, einsatzWeg } from './einsatzfahrt';
import { Way, WayFlag } from './mapFormat';
import { bonnTown, setBonnBase } from './region';
import { BonnTown, bonnDrive, bonnSpawn } from './town';
import { BonnDriver, type BonnTraffic } from './traffic';
import { TrafficNet } from './trafficNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const ORTE: [string, number, number][] = [['Innenstadt', -9900, -390], ['Südstadt', -9700, 700], ['Beuel', -8650, -700], ['Plittersdorf', -6700, 3600], ['Godesberg', -6750, 4900], ['Endenich', -11500, 100], ['Tannenbusch', -12000, -2300], ['Kessenich', -9500, 1900]];
let town: BonnTown, net: TrafficNet; const wagen: Vehicle[] = [];
beforeAll(() => {
  setBonnBase(load('basis')); town = new BonnTown(load('karte')); net = new TrafficNet(town.drive, town.crossings);
  Object.assign(bonnTown, { map: town, drive: bonnDrive, spawn: bonnSpawn, einsatz: einsatzfahrt({ roads: net, vehicles: wagen, raeume: () => false } as unknown as BonnTraffic) }); return () => { bonnTown.einsatz = null; };
});
beforeEach(() => { wagen.length = 0; });
const neu = (x: number, z: number, heading: number, spec: VehicleSpec = VEHICLE_SPECS.ambulance) => { const v = new Vehicle(spec, x, z, heading); v.aiControlled = true; v.careful = true; wagen.push(v); return v; };
const zustand = () => ({ side: 0, stuckT: 0, reverseT: 0 });
const strasse = (x: number, z: number) => town.drive.snap(x, z, 300, (w) => w.cls >= Way.bundes && w.cls <= Way.wohn && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke)))!;

describe('Bonn: Einsatzfahrten', () => {
  it('Rettungswagen, Feuerwehr und Streife kommen überall an, ohne zu stehen oder zu springen', () => {
    const rnd = makeRng(4), zeiten: number[] = [];
    for (const [name, x, z] of ORTE) for (const spec of [VEHICLE_SPECS.ambulance, VEHICLE_SPECS.firetruck, VEHICLE_SPECS.sedan]) {
      wagen.length = 0; const ziel = strasse(x + rnd() * 200, z + rnd() * 200), s = bonnSpawn(town, ziel.x, ziel.z, [70, 100], () => true, rnd)!; expect(s, name).not.toBeNull();
      const v = neu(s.x, s.z, s.heading, spec), st = zustand(); let t = 0, d = Infinity, steht = 0;
      for (; t < 60; t += 0.05) { const a = v.x, b = v.z; d = driveRoute(v, st, ziel.x, ziel.z, 10, 0.05, null, wagen); expect(Math.hypot(v.x - a, v.z - b), name).toBeLessThan(2); if (d < 12 && v.speed < 1.5) break; if (v.speed < 0.3) steht += 0.05; }
      expect(d, `${name} ${spec.name}`).toBeLessThan(12); expect(steht, `${name} ${spec.name}`).toBeLessThan(5); zeiten.push(t);
    }
    zeiten.sort((a, b) => a - b); expect(zeiten[zeiten.length >> 1]).toBeLessThan(20);
  });
  it('fährt an einem liegengebliebenen Wagen vorbei und reiht sich am Unfallort hinter den anderen ein', () => {
    const l = net.graph.edges.findIndex((e, i) => { const w = net.graph.ways[e.way]; return e.len > 150 && w.w >= 70 && w.pl + w.pr === 0 && w.cls === Way.sammel && !(w.flags & WayFlag.einbahn) && net.good[i * 2]; }) * 2; expect(l).toBeGreaterThanOrEqual(0);
    const o = 1.7, at = (s: number) => { const p = net.at(l, s); return { x: p.x - p.tz * o, z: p.z + p.tx * o, h: Math.atan2(p.tx, p.tz) }; }, a = at(5), p = at(50), q = at(130), v = neu(a.x, a.z, a.h);
    const panne = new Vehicle(VEHICLE_SPECS.sedan, p.x, p.z, p.h); wagen.push(panne); const st = zustand(); let t = 0, d = Infinity; for (; t < 40; t += 0.05) { d = driveRoute(v, st, q.x, q.z, 10, 0.05, null, wagen); if (d < 12 && v.speed < 1.5) break; }
    expect(d).toBeLessThan(12); expect(panne.x).toBe(p.x); expect(Math.hypot(v.x - q.x, v.z - q.z)).toBeLessThan(13); v.anchored = true;
    const w = neu(a.x, a.z, a.h), st2 = zustand(); for (t = 0; t < 40; t += 0.05) { d = driveRoute(w, st2, q.x, q.z, 10, 0.05, null, wagen); if (d < 12 && w.speed < 1.5) break; } expect(d).toBeLessThan(12); expect(Math.hypot(v.x - w.x, v.z - w.z)).toBeGreaterThan(4);
  });
  it('wendet auf der Straße, wenn es in die andere Richtung geht', () => {
    const z = strasse(-9700, 700), w = einsatzWeg(net, z, { x: z.x + 150, z: z.z + 60 }, null)!, p = net.at(w.lanes[0], w.from), h = Math.atan2(p.tx, p.tz) + Math.PI, v = neu(p.x, p.z, h), st = { ...zustand(), aligned: true };
    let d = Infinity, groesste = 0; for (let t = 0; t < 60; t += 0.05) { const a = v.heading; d = driveRoute(v, st, z.x + 150, z.z + 60, 10, 0.05, null, wagen); groesste = Math.max(groesste, Math.abs(v.heading - a)); if (d < 12 && v.speed < 1.5) break; } expect(d).toBeLessThan(12); expect(groesste).toBeLessThan(0.3); // dreht sich, statt umzuspringen
  });
  it('darf gegen kleine Einbahnstraßen, das Navi des Spielers nicht; Startplätze liegen nah an der Fahrstrecke', () => {
    const e = net.graph.edges.findIndex((q) => { const w = net.graph.ways[q.way]; return q.len > 60 && w.cls === Way.wohn && q.back === Infinity && q.go < Infinity; }), a = net.at(e * 2, 50), b = net.at(e * 2, 10);
    expect(einsatzWeg(net, a, b, null)!.lanes).toEqual([e * 2 + 1]); const r = net.graph.route(a, b); expect(r.length === 0 || r.reduce((s, p, i) => (i ? s + Math.hypot(p.x - r[i - 1].x, p.z - r[i - 1].z) : 0), 0) > 60).toBe(true);
  });
  it('Einsatzort auf der A 562 an der Haltestelle Rheinaue: Der Wagen startet auf der Autobahn und nicht im Park darunter', () => {
    const O = [-7362.3, 2252.7], u = [-0.481, 0.877], ort = (a: number, b: number) => ({ x: O[0] + a * u[0] - b * u[1], z: O[1] + a * u[1] + b * u[0] }), g = town.drive, art = (e: number) => g.ways[g.edges[e].way].cls;
    for (const [a, b] of [[-10, 11], [10, -10], [0, 0]]) {
      const p = { ...ort(a, b), y: 16.6 }, z = g.ziele(p); expect(z.length).toBeGreaterThan(0); expect(art(z[0].edge)).toBeLessThanOrEqual(Way.schnell); for (const q of z) expect(Math.abs(g.hoehe!(g.ways[g.edges[q.edge].way], q.x, q.z) - 16.6)).toBeLessThan(3);
      bonnTown.ziel = () => 16.6; const s = bonnSpawn(town, p.x, p.z, [70, 100], () => true, makeRng(3)); bonnTown.ziel = undefined; expect(s).not.toBeNull(); expect(art(g.snap(s!.x, s!.z, 12)!.edge)).toBeLessThanOrEqual(Way.schnell); expect(Math.hypot(s!.x - p.x, s!.z - p.z)).toBeLessThan(260);
      const w = einsatzWeg(net, s!, p, s!.heading)!; expect(w.lanes.reduce((m, l) => m + g.edges[l >> 1].len, 0), 'kurze Anfahrt').toBeLessThan(1500);
    }
    const tief = g.ziele({ ...ort(-100, 0), y: 11.5 }); for (const q of tief) expect(g.hoehe!(g.ways[g.edges[q.edge].way], q.x, q.z)).toBeLessThan(14.6);
  });
  it('Zivilautos bleiben in engen Straßen nicht vor dem Blaulicht stehen, in breiten fahren sie rechts ran', () => {
    const auto = (eng: boolean) => { const l = net.graph.edges.findIndex((q, i) => { const w = net.graph.ways[q.way], f = w.w - w.pl - w.pr; return net.good[i * 2] && q.len > 80 && w.cls >= Way.sammel && (eng ? f < 48 : f > 65); }) * 2, p = net.at(l, 40), h = Math.atan2(p.tx, p.tz), d = new BonnDriver(new Vehicle(VEHICLE_SPECS.sedan, p.x, p.z, h), net, l, 40, makeRng(2)), b = net.at(l, 20); d.blaulicht(neu(b.x, b.z, h, VEHICLE_SPECS.firetruck)); return d; };
    expect(auto(true).yieldT).toBe(0); expect(auto(false).yieldT).toBeGreaterThan(1); const d = auto(false); d.platz('vor'); expect(d.yieldT).toBe(0); expect(d.flucht).toBeGreaterThan(1);
  });
});

describe('Spielstadt: Einsatzwagen neben der Straße', () => {
  it('fährt erst auf die nächste Straße, auf der Straße gilt die Spur', () => {
    expect(toRoad({ x: 55, z: 90 }, { x: 55, z: 117 })).toBeNull(); const p = toRoad({ x: 70, z: 90 }, { x: 117, z: 55 }); expect(p).not.toBeNull(); expect(p!.x).toBeCloseTo(55, 0); expect(p!.z).toBeLessThan(90);
  });
});
