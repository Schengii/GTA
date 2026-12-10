import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROCKET_MAX, ROCKET_RELOAD, aimDir, lockTarget, createAirArms, muzzle, type AirArmsEnv } from './airWeapons';
import { Bullets } from './bullets';
import { Particles } from '../render/particles';
import type { Aircraft } from '../vehicles/aircraft';

function setup(hitAt?: number) {
  const scene = new THREE.Scene(), held = { fire: false, rocket: false }, boom: number[][] = [];
  const targets: { x: number; y: number; z: number }[] = [];
  const env: AirArmsEnv = {
    targets: () => targets, sight: () => true,
    scene, bullets: new Bullets(scene), particles: new Particles(scene), groundHeight: () => 0,
    trace: (_b, _x, _y, z, _dx, _dy, _dz, len) => (hitAt !== undefined && z <= hitAt && z + len >= hitAt ? { t: hitAt - z } : null),
    airHit: () => false, explode: (x, y, z) => boom.push([x, y, z]), sound: () => {}, shake: () => {},
    fireHeld: () => held.fire, rocketHeld: () => held.rocket,
  };
  const plane = { kind: 'plane', x: 0, y: 40, z: 0, heading: 0, pitch: 0, speed: 40, group: new THREE.Group() } as unknown as Aircraft;
  return { env, held, boom, plane, targets, arms: createAirArms(env) };
}

describe('Bordwaffen', () => {
  it('zielt entlang der Nase, beim Hubschrauber bei Vorwärtsneigung nach unten', () => {
    expect(aimDir({ kind: 'plane', heading: Math.PI / 2, pitch: 0 }).x).toBeCloseTo(1);
    expect(aimDir({ kind: 'plane', heading: 0, pitch: 0.3 }).y).toBeGreaterThan(0.25);
    expect(aimDir({ kind: 'heli', heading: 0, pitch: 0.25 }).y).toBeLessThan(-0.2);
    const l = muzzle({ kind: 'plane', x: 0, y: 0, z: 0, heading: 0 }, -1), r = muzzle({ kind: 'plane', x: 0, y: 0, z: 0, heading: 0 }, 1);
    expect(l.x).toBeCloseTo(-r.x);
  });
  it('erfasst nur Ziele knapp vor der Nase und schießt darauf hinunter', () => {
    const from = { x: 0, y: 20, z: 0 };
    expect(lockTarget(from, 0, [{ x: 2, y: 1, z: 50 }])).not.toBeNull();
    expect(lockTarget(from, 0, [{ x: 30, y: 1, z: 50 }, { x: 0, y: 1, z: -50 }, { x: 0, y: 1, z: 300 }])).toBeNull();
    const { held, plane, arms, targets, env } = setup();
    targets.push({ x: 0, y: 1, z: 60 });
    held.fire = true; arms.update(0.05, plane);
    expect(env.bullets.active[0].vy).toBeLessThan(0);
  });
  it('hält bei fahrenden Zielen vor und erfasst nichts hinter Wänden', () => {
    const { held, plane, arms, targets, env } = setup();
    targets.push({ x: 0, y: 40, z: 80, vx: 15, vz: 0 } as (typeof targets)[number]);
    held.fire = true; arms.update(0.05, plane);
    expect(env.bullets.active[0].vx).toBeGreaterThan(5);
    expect(lockTarget({ x: 0, y: 20, z: 0 }, 0, [{ x: 0, y: 1, z: 50 }], () => false)).toBeNull();
  });
  it('die Kanone feuert in festem Takt mit Spielergeschossen', () => {
    const { held, plane, arms, env } = setup();
    held.fire = true;
    for (let i = 0; i < 20; i++) arms.update(0.05, plane);
    expect(env.bullets.count).toBeGreaterThanOrEqual(8);
    expect(env.bullets.active.every((b) => b.owner === 'player')).toBe(true);
  });
  it('Raketen verbrauchen Vorrat, zünden am Hindernis und laden nach', () => {
    const { held, plane, arms, boom } = setup(60);
    held.rocket = true; arms.update(0.05, plane); held.rocket = false;
    expect(arms.ammo).toBe(ROCKET_MAX - 1);
    expect(arms.flying).toBe(1);
    for (let i = 0; i < 40 && arms.flying; i++) arms.update(0.05, null); // fliegt auch nach dem Aussteigen weiter
    expect(boom.length).toBe(1);
    expect(boom[0][2]).toBeCloseTo(60, 0);
    for (let t = 0; t < ROCKET_RELOAD + 0.2; t += 0.1) arms.update(0.1, null);
    expect(arms.ammo).toBe(ROCKET_MAX);
  });
  it('ohne Treffer zündet die Rakete am Boden', () => {
    const { held, plane, arms, boom } = setup();
    plane.pitch = -0.4;
    held.rocket = true; arms.update(0.05, plane); held.rocket = false;
    for (let i = 0; i < 100 && arms.flying; i++) arms.update(0.05, plane);
    expect(boom.length).toBe(1);
    expect(boom[0][1]).toBeLessThan(3);
  });
});
