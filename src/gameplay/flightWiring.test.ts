import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFleet, createFlight, flightHint, flightInput, hullPoints, type FlightEnv } from './flightWiring';
import { Aircraft } from '../vehicles/aircraft';
import type { Vehicle } from '../vehicles/vehicle';

const keys = (...codes: string[]) => (c: string) => codes.includes(c);

describe('Fliegen: Eingabe und Anzeige', () => {
  it('Flugzeug: W gibt Gas, Leertaste zieht die Nase hoch; Hubschrauber steigt mit Leertaste', () => {
    expect(flightInput('plane', keys('KeyW', 'Space'))).toEqual({ throttle: 1, pitch: 1, turn: 0 });
    expect(flightInput('heli', keys('Space', 'KeyD'))).toEqual({ throttle: 1, pitch: 0, turn: 1 });
    expect(flightInput('heli', keys('KeyC', 'KeyW')).throttle).toBe(-1);
  });

  it('Anzeige zeigt Tempo, Höhe und gelandet den Ausstieg', () => {
    const a = { name: 'Test', kind: 'plane' as const, speed: 10, throttle: 0.5, y: 120 };
    expect(flightHint(a, 20, false)).toContain('36 km/h · Höhe 100 m · Gas 50 %');
    expect(flightHint(a, 20, true)).toContain('F: aussteigen');
    expect(flightHint({ ...a, kind: 'heli' }, 20, false)).toContain('Leertaste steigen');
  });

  it('Flugzeug hat Flügelspitzen als Prüfpunkte, Hubschrauber nicht', () => {
    expect(hullPoints('plane')).toHaveLength(5);
    expect(hullPoints('heli')).toHaveLength(3);
  });
});

describe('Fliegen: Absturz und Aussteigen', () => {
  const setup = (over: Partial<FlightEnv> = {}) => {
    const log: string[] = [];
    const player = new THREE.Object3D();
    const env: FlightEnv = {
      down: () => false, pressed: () => false, groundHeight: () => 0, solidAt: () => false, airHit: () => null,
      player: () => player, explode: () => log.push('boom'), damage: (n) => log.push('dmg' + n), banner: (s) => log.push(s),
      hint: () => {}, leave: () => log.push('leave'), ...over,
    };
    return { env, log, player, flight: createFlight(env) };
  };

  it('Gebäude im Weg: Absturz mit Explosion, Schaden und Ausstieg', () => {
    const { flight, log } = setup({ solidAt: () => true });
    const a = new Aircraft('heli', 'H', { x: 0, z: 0, y: 30, heading: 0 }, 0xffffff);
    a.y = 30;
    expect(flight.update(0.05, a)).toBe('crash');
    expect(log).toEqual(expect.arrayContaining(['boom', 'dmg999', 'leave', 'ABGESTÜRZT']));
  });

  it('Zusammenstoß mit dem Flugverkehr: beide explodieren', () => {
    const { flight, log } = setup({ airHit: () => ({ x: 1, y: 30, z: 1 }) });
    const a = new Aircraft('heli', 'H', { x: 0, z: 0, y: 30, heading: 0 }, 0xffffff);
    a.y = 30;
    expect(flight.update(0.05, a)).toBe('crash');
    expect(log.filter((l) => l === 'boom')).toHaveLength(2);
  });

  it('am Boden mit F: aussteigen neben dem Fluggerät', () => {
    const { flight, log, player } = setup({ pressed: (c) => c === 'KeyF' });
    const a = new Aircraft('heli', 'H', { x: 10, z: 10, y: 0.1, heading: 0 }, 0xffffff);
    expect(flight.update(0.05, a)).toBe('exit');
    expect(log).toContain('leave');
    expect(Math.hypot(player.position.x - 10, player.position.z - 10)).toBeCloseTo(4);
  });
});

describe('Eigene Flotte', () => {
  it('legt Boote und Flugzeuge an und speichert ihre Lage; Wracks entfallen', () => {
    const scene = new THREE.Object3D(), vehicles: Vehicle[] = [], aircraft: Aircraft[] = [];
    const fleet = createFleet(scene, vehicles, aircraft, () => 0);
    fleet.add('boat');
    fleet.add('heli', { x: 5, z: 6, heading: 1 });
    expect(vehicles).toHaveLength(1);
    expect(aircraft).toHaveLength(1);
    expect(fleet.save().find((f) => f.kind === 'heli')).toMatchObject({ x: 5, z: 6, heading: 1 });
    vehicles[0].wrecked = true;
    expect(fleet.save().map((f) => f.kind)).toEqual(['heli']);
  });
});
