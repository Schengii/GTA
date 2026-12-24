import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { StationRuns, exitPath, fixedStations, policeDoor, stationTypeOf, type StationInfo } from './stationRuns';
import type { Responder } from './responder';
import { SMALL_TOW_SPEC, TOW_SPEC } from './rescue';
import { WORK_SPEC } from './repairCrew';
import { FIRE_COMMAND_SPEC } from '../vehicles/fireFleet';
import { FLATBED_SPEC } from './flatbedModel';
import { EMS_LOTS, FIRE_LOTS, SCRAP_LOTS } from '../world/city';
import { generateChunk } from '../world/city';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { seedRandom } from '../testUtil';
import { POLICE_SPEC } from '../npc/police';
import { CELL, CHUNK_SIZE } from '../world/dims';
import { ROAD_CENTER } from './trafficAI';

let restore = () => {};
afterEach(() => restore());

const free = () => false;
// Block 0: Mitte (24, 24), Straßen bei x/z = ROAD_CENTER + k·CELL
const fireStation: StationInfo = { x: 40, z: 24, big: false, kind: 'fire' };

function setup(stations: StationInfo[], player = { x: 24, z: 24 }) {
  restore = seedRandom(3);
  const vehicles: Vehicle[] = [], parked: Vehicle[] = [];
  const runs = new StationRuns(new THREE.Scene(), vehicles, {
    stations: () => stations, blocked: free, player: () => player,
    isIdle: () => false, takeIdle: () => {}, park: (v) => parked.push(v),
  });
  return { runs, vehicles, parked, player };
}
const step = (runs: StationRuns, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) runs.update(0.05); };

describe('Ausrücken aus der Wache', () => {
  it('findet den kürzesten Weg zur Straße und endet auf der Spur Richtung Ziel', () => {
    const p = exitPath(40, 24, 40, 200, free, [[-1, 0], [1, 0]])!;
    const end = p.pts.at(-1)!;
    expect(Math.abs(end.x - ROAD_CENTER)).toBeLessThan(4);
    expect(p.dz).toBe(1);
    expect(end.z).toBeGreaterThan(24);
  });

  it('gibt auf, wenn jede Richtung verbaut ist', () => {
    expect(exitPath(40, 24, 40, 200, () => true, [[-1, 0], [1, 0]])).toBeNull();
  });

  it('Feuerwehr rollt aus dem Tor auf die Straße und fährt später wieder hinein', () => {
    const { runs, vehicles } = setup([fireStation]);
    const r = runs.depart(VEHICLE_SPECS.firetruck, 40, 160)!;
    expect(r).not.toBeNull();
    expect(r.v.staged).toBe(true);
    step(runs, 20);
    expect(r.v.staged).toBe(false);
    expect(Math.hypot(r.v.x - r.origin.x, r.v.z - r.origin.z)).toBeLessThan(1);
    expect(runs.homeward(r, 60, 1)).toBe('keep'); // noch unterwegs
    expect(runs.homeward(r, 1, 2)).toBe('taken');
    step(runs, 30);
    expect(vehicles).toHaveLength(0); // im Tor verschwunden
  });

  it('niemand in der Nähe: keine Ausfahrt und keine Heimfahrt', () => {
    const { runs, player } = setup([fireStation], { x: 900, z: 900 });
    expect(runs.depart(VEHICLE_SPECS.firetruck, 40, 160)).toBeNull();
    player.x = 24; player.z = 24;
    const r = runs.depart(VEHICLE_SPECS.firetruck, 40, 160)!;
    step(runs, 20);
    player.x = 900;
    expect(runs.homeward(r, 1, 2)).toBe('no');
  });

  it('Streife: Besatzung kommt aus der Tür, Wagen parkt nach dem Einsatz wieder in der Bucht', () => {
    const bay = { x: 30, z: 40, heading: Math.PI };
    const st: StationInfo = { x: 30, z: 30, big: false, bays: [bay] };
    const { runs, parked } = setup([st]);
    const r = runs.depart(POLICE_SPEC, 200, 40 + CELL)!;
    expect(r).not.toBeNull();
    expect(Math.hypot(policeDoor(st).x - bay.x, policeDoor(st).z - bay.z)).toBeLessThan(10);
    step(runs, 1);
    expect(Math.hypot(r.v.x - bay.x, r.v.z - bay.z)).toBeLessThan(0.1); // wartet auf die Besatzung
    step(runs, 25);
    expect(r.v.staged).toBe(false);
    expect(runs.homeward(r, 60, 1)).toBe('keep'); // sucht sich den Platz an der Wache
    expect(runs.homeward(r, 1, 2)).toBe('taken');
    step(runs, 30);
    expect(parked).toEqual([r.v]);
    expect(Math.hypot(r.v.x - bay.x, r.v.z - bay.z)).toBeLessThan(1);
    expect(r.v.aiControlled).toBe(false);
  });

  it('Tor fährt erst hoch, dann rollt der Wagen, danach geht es wieder zu', () => {
    const { runs } = setup([fireStation]), r = runs.depart(VEHICLE_SPECS.firetruck, 40, 160)!, x0 = r.v.x;
    const gate = [...runs.gates.values()][0];
    step(runs, 0.8);
    expect(gate.k).toBeGreaterThan(0.2);
    expect(Math.abs(r.v.x - x0)).toBeLessThan(0.1);
    step(runs, 2);
    expect(gate.k).toBe(1);
    expect(Math.abs(r.v.x - x0)).toBeGreaterThan(1);
    step(runs, 20);
    expect(runs.gates.size).toBe(0);
  });
});

describe('Heimfahrt von Wagen, die nicht am Standort gestartet sind', () => {
  const leaver = (runs: { vehicles: Vehicle[] }, spec: typeof POLICE_SPEC, x: number, z: number): Responder => {
    const v = new Vehicle(spec, x, z, 0); v.aiControlled = true; runs.vehicles.push(v);
    return { v, origin: { x, z }, side: 0, stuckT: 0, reverseT: 0, leaving: true, age: 0 };
  };
  it('jede Wagenart kennt ihren Standort', () => {
    expect([VEHICLE_SPECS.firetruck, FIRE_COMMAND_SPEC, VEHICLE_SPECS.ambulance, POLICE_SPEC, TOW_SPEC, SMALL_TOW_SPEC, FLATBED_SPEC, WORK_SPEC, VEHICLE_SPECS.sedan].map(stationTypeOf)).toEqual(['fire', 'fire', 'ambulance', 'police', 'tow', 'tow', 'tow', 'works', null]);
  });
  it('feste Standorte liegen dort, wo die Stadt sie baut', () => {
    const all = fixedStations();
    expect(all).toHaveLength(FIRE_LOTS.length + EMS_LOTS.length + SCRAP_LOTS.length);
    for (const s of all.filter((o) => o.kind !== 'scrap')) {
      const real = (generateChunk(Math.floor(s.x / CHUNK_SIZE), Math.floor(s.z / CHUNK_SIZE)).stations ?? []).find((q) => q.kind === s.kind);
      expect(real, `${s.kind} ${s.x},${s.z}`).toBeDefined();
      expect(Math.hypot(real!.x - s.x, real!.z - s.z)).toBeLessThan(0.1);
    }
  });
  it.each([['Abschleppwagen', TOW_SPEC], ['Baustellenwagen', WORK_SPEC], ['großer Abschleppwagen', FLATBED_SPEC]])('%s parkt auf dem Schrottplatz und rückt von dort wieder aus', (_n, spec) => {
    const yard = fixedStations().find((s) => s.kind === 'scrap')!, env = setup([], { x: yard.x + 20, z: yard.z + 30 });
    const r = leaver(env, spec as typeof POLICE_SPEC, yard.x + 90, yard.z + 19);
    expect(env.runs.homeward(r, 60, 1)).toBe('keep');
    expect(Math.hypot(r.origin.x - yard.x, r.origin.z - yard.z)).toBeLessThan(30); // fährt vor das Tor
    r.v.x = r.origin.x; r.v.z = r.origin.z;
    expect(env.runs.homeward(r, 1, 12)).toBe('taken');
    step(env.runs, 30);
    expect(env.vehicles).toEqual([r.v]); // steht sichtbar auf dem Hof
    expect(Math.max(Math.abs(r.v.x - yard.x), Math.abs(r.v.z - yard.z))).toBeLessThan(10);
    expect(r.v.aiControlled).toBe(false);
    if (spec === FLATBED_SPEC) return;
    const again = env.runs.depart(spec, yard.x + 100, yard.z + 60)!;
    expect(again.v).toBe(r.v);
    step(env.runs, 30);
    expect(Math.abs(r.v.z - yard.z)).toBeGreaterThan(13); // wieder auf der Straße
  });
  it('zwei Heimkehrer nehmen verschiedene Stellplätze', () => {
    const env = setup([fireStation]), a = leaver(env, VEHICLE_SPECS.firetruck, 60, 100), b = leaver(env, VEHICLE_SPECS.firetruck, 60, 130);
    for (const r of [a, b]) expect(env.runs.homeward(r, 60, 1)).toBe('keep');
    expect(Math.hypot(a.origin.x - b.origin.x, a.origin.z - b.origin.z)).toBeGreaterThan(3);
  });
  it('ohne Standort fährt er weiter, bis ihn niemand mehr sieht', () => {
    const env = setup([], { x: 0, z: 0 }), r = leaver(env, POLICE_SPEC, 60, 0);
    for (let t = 1; t < 60; t++) expect(env.runs.homeward(r, 20, t)).toBe('keep');
    expect(Math.hypot(r.origin.x, r.origin.z)).toBeGreaterThan(200);
    r.v.x = 300;
    expect(env.runs.homeward(r, 20, 61)).toBe('no');
  });
});
