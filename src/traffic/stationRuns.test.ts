import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { StationRuns, exitPath, policeDoor, type StationInfo } from './stationRuns';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { seedRandom } from '../testUtil';
import { POLICE_SPEC } from '../npc/police';
import { CELL } from '../world/dims';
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
    expect(runs.homeward(r, 1, 2)).toBe('taken');
    step(runs, 30);
    expect(parked).toEqual([r.v]);
    expect(Math.hypot(r.v.x - bay.x, r.v.z - bay.z)).toBeLessThan(1);
    expect(r.v.aiControlled).toBe(false);
  });
});
