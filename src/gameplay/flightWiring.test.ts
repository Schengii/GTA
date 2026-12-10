import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TAXI_CAP, TAXI_SAFE, createFleet, createFlight, flightHint, flightInput, goalHint, hullPoints, runwayHint, type FlightEnv } from './flightWiring';
import { RUNWAY } from '../world/airport';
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

  it('Zielanzeige: Pfeil nach Blickrichtung und Entfernung', () => {
    const a = { x: 0, z: 0, heading: 0 }; // Blick nach +z
    expect(goalHint(a, { x: 0, z: 2500 })).toBe('Ziel 2.5 km ↑ geradeaus');
    expect(goalHint(a, { x: 300, z: 0 })).toContain('← links'); // +x liegt bei heading 0 links
    expect(goalHint(a, { x: -300, z: 0 })).toContain('→ rechts');
    expect(goalHint(a, { x: 0, z: -400 })).toBe('Ziel 400 m ↓ hinter dir');
    expect(goalHint({ ...a, heading: Math.PI / 2 }, { x: 500, z: 100 })).toContain('↑');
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

describe('Fliegen: Rollen am Boden', () => {
  const env = (solid: boolean, log: string[]): FlightEnv => ({
    down: () => false, pressed: () => false, groundHeight: () => 0, solidAt: () => solid, airHit: () => null,
    player: () => new THREE.Object3D(), explode: () => log.push('boom'), damage: (n) => log.push('dmg' + n), banner: (s) => log.push(s),
    hint: (s) => log.push(s), leave: () => log.push('leave'),
  });
  const plane = (speed: number) => {
    const a = new Aircraft('plane', 'P', { x: 0, z: 0, y: 0, heading: 0 }, 0xffffff);
    a.speed = speed; a.throttle = 1;
    return a;
  };

  it('langsam gegen ein Hindernis: anstoßen ohne Absturz, Flugzeug steht', () => {
    const log: string[] = [];
    const a = plane(TAXI_SAFE - 3);
    expect(createFlight(env(true, log)).update(0.05, a)).toBeNull();
    expect(a.speed).toBe(0);
    expect(a.throttle).toBe(0);
    expect(log).not.toContain('boom');
    expect(log.some((s) => s.startsWith('Hindernis'))).toBe(true);
  });

  it('schnell gegen ein Hindernis: Absturz', () => {
    const log: string[] = [];
    expect(createFlight(env(true, log)).update(0.05, plane(TAXI_SAFE + 10))).toBe('crash');
    expect(log).toContain('ABGESTÜRZT');
  });

  it('Startbahn-Hinweis neben der Bahn, nicht auf ihr', () => {
    expect(runwayHint(2030, -470)).toContain('nach Süden');
    expect(runwayHint(2100, RUNWAY.z)).toBe('');
    expect(runwayHint(0, 0)).toBe('');
  });
});

describe('Fliegen: Rollhilfe', () => {
  it('neben der Landebahn rollt das Flugzeug mit Vollgas höchstens TAXI_CAP', () => {
    const env: FlightEnv = {
      down: (c) => c === 'KeyW', pressed: () => false, groundHeight: () => 0, solidAt: () => false, airHit: () => null,
      player: () => new THREE.Object3D(), explode: () => {}, damage: () => {}, banner: () => {}, hint: () => {}, leave: () => {},
    };
    const a = new Aircraft('plane', 'P', { x: 2030, z: -470, y: 0, heading: Math.PI / 2 }, 0xffffff);
    const f = createFlight(env);
    for (let i = 0; i < 200; i++) f.update(0.05, a);
    expect(a.speed).toBeLessThanOrEqual(TAXI_CAP + 0.01);
    expect(a.speed).toBeGreaterThan(TAXI_CAP - 1);
  });
});
