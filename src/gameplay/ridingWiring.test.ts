import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createRiding } from './ridingWiring';
import { TrainSystem } from '../trains/train';
import type { TramSystem } from '../trains/tram';
import type { ChunkManager } from '../world/chunkManager';
import { PlayerStats } from './health';
import { HUB, STATIONS, stationX } from '../world/rail';

function setup() {
  const trains = new TrainSystem(new THREE.Scene());
  const stats = new PlayerStats();
  stats.money = 100;
  const player = new THREE.Object3D();
  const pressed = new Set<string>();
  const banners: string[] = [];
  let stopped = 0;
  const ride = createRiding({
    trains: [trains], trams: {} as TramSystem, city: {} as ChunkManager, stats, player: () => player,
    keys: new Set(), pressed, banner: (t) => banners.push(t), hint: () => {}, stop: () => { stopped++; },
  });
  // Zugführer hält am Hauptbahnhof
  trains.manual = true; trains.speed = 0; trains.x = stationX(STATIONS[HUB]);
  return { trains, stats, player, pressed, banners, ride, stopped: () => stopped };
}

describe('Mitfahrt im Zug', () => {
  it('Schnellreise zum Bahnhof, an dem der Zug gerade steht, kostet nichts und lässt den Spieler im Zug', () => {
    const t = setup();
    expect(t.trains.atStation).toBe(STATIONS[HUB]);
    t.pressed.add(`Digit${HUB + 1}`);
    t.ride.train(t.trains.cars[0]);
    expect(t.stats.money).toBe(100);
    expect(t.stopped()).toBe(0);
    expect(t.banners.at(-1)).toMatch(/SCHON AM HAUPTBAHNHOF/);
  });
  it('Schnellreise zu einem anderen Bahnhof kostet 10 € und setzt den Spieler auf den Bahnsteig', () => {
    const t = setup();
    t.pressed.add('Digit1');
    t.ride.train(t.trains.cars[0]);
    expect(t.stats.money).toBe(90);
    expect(t.stopped()).toBe(1);
    expect(Math.abs(t.player.position.x - (stationX(STATIONS[0]) + 6))).toBeLessThan(0.01);
    expect(t.trains.manual).toBe(false);
  });
});
