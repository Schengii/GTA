import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { TrainPassengers } from './passengers';
import { RAIL_Z, STATIONS, stationX } from '../world/rail';
import type { TrainSystem } from './train';
import { seedRandom } from '../testUtil';

let restore = () => {};
afterEach(() => restore());

/** Minimaler Zug: steht an einem Bahnhof oder fährt. */
function fakeTrain(x: number) {
  const t = { atStation: null as (typeof STATIONS)[number] | null, speed: 0, track: 0, trackZ: RAIL_Z, service: { stops: [0, 1, 2, 3, 4] }, cars: [{ x, spec: { length: 20 } }, { x: x + 21, spec: { length: 20 } }] };
  return { t, train: t as unknown as TrainSystem };
}

describe('Fahrgäste auf dem Bahnsteig', () => {
  const st = STATIONS[0], sx = stationX(st);

  it('Bahnsteig wird nahe am Spieler besetzt und weit weg geräumt', () => {
    restore = seedRandom(4);
    const scene = new THREE.Scene(), p = new TrainPassengers(scene), { train } = fakeTrain(sx);
    p.update(0.1, sx, RAIL_Z, train);
    expect(p.count).toBeGreaterThanOrEqual(2);
    expect(scene.children.length).toBe(p.count);
    p.update(0.1, sx + 2000, RAIL_Z, train);
    expect(p.count).toBe(0);
    expect(scene.children.length).toBe(0);
  });

  it('Zug hält: Wartende steigen ein, Aussteiger gehen; nach der Abfahrt kommen Nachzügler', () => {
    restore = seedRandom(9);
    const scene = new THREE.Scene(), p = new TrainPassengers(scene), { t, train } = fakeTrain(sx);
    p.update(0.1, sx, RAIL_Z, train);
    const waiting = p.count;
    t.atStation = st;
    for (let i = 0; i < 300; i++) p.update(0.1, sx, RAIL_Z, train); // 30 s Halt
    expect(p.count).toBeLessThan(waiting + 4); // Eingestiegene sind weg
    t.atStation = null; t.speed = 10;
    p.update(0.1, sx, RAIL_Z, train);
    t.speed = 0;
    for (let i = 0; i < 250; i++) p.update(0.1, sx, RAIL_Z, train); // Nachzügler nach 8 bis 18 s
    expect(p.count).toBeGreaterThan(0);
    expect(scene.children.length).toBe(p.count);
  });
});

describe('Fahrgäste und Linien', () => {
  it('an Bahnhöfen ohne Halt der Linie warten keine Fahrgäste', () => {
    const { t, train } = fakeTrain(0);
    t.service.stops = [0];
    const tp = new TrainPassengers(new THREE.Scene());
    const sx = stationX(STATIONS[1]);
    tp.update(0.1, sx, RAIL_Z, train);
    expect(tp.count).toBe(0);
  });
});
