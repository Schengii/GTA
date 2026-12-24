import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ChunkManager } from '../world/chunkManager';
import { generateChunk } from '../world/city';
import { PedestrianManager } from '../npc/pedestrians';
import { PoliceManager, OFFICER_HP } from '../npc/police';
import { createHuman } from '../npc/human';

function loadedWorld() {
  const world = new ChunkManager(new THREE.Scene(), 1);
  world.update(55, 55, 9);
  return world;
}

describe('Hindernisse (Kollider)', () => {
  it('jeder Chunk hat Masten, Stämme und Möbel mit sinnvollen Maßen', () => {
    for (const [cx, cz] of [[0, 0], [1, -2], [-2, 1]]) {
      const c = generateChunk(cx, cz);
      expect(c.colliders.length).toBeGreaterThan(40);
      for (const o of c.colliders) {
        expect(o.r).toBeGreaterThan(0.04);
        expect(o.r).toBeLessThan(1);
        expect(o.h).toBeGreaterThan(0.5);
      }
    }
  });

  it('schiebt Figuren und Fahrzeuge aus einem Mast heraus', () => {
    const world = loadedWorld();
    const mast = world.collidersNear(55, 55, 80).find((o) => o.h > 4)!;
    const pos = new THREE.Vector3(mast.x + 0.2, 0.25, mast.z);
    world.resolveCollisions(pos, 0.45);
    expect(Math.hypot(pos.x - mast.x, pos.z - mast.z)).toBeCloseTo(0.45 + mast.r, 5);
    const push = world.pushOutCircle(mast.x + 0.5, mast.z, 1.0)!;
    expect(push.x).toBeGreaterThan(0);
  });

  it('Springen über niedrige Hindernisse: Hydrant blockiert in der Luft nicht', () => {
    const world = loadedWorld();
    const low = world.collidersNear(55, 55, 120).find((o) => o.h < 1.1)!;
    const pos = new THREE.Vector3(low.x + 0.1, 0.25 + low.h + 0.3, low.z);
    world.resolveCollisions(pos, 0.45);
    expect(pos.x).toBeCloseTo(low.x + 0.1, 5);
  });
});

describe('Strahl gegen die Welt', () => {
  it('trifft Hauswand und Mast an der berechneten Stelle, verfehlt darüber', () => {
    const world = loadedWorld();
    const b = world.boxesNear(55, 55, 120)[0];
    const ray = { ox: b.x - b.w / 2 - 6, oy: 1.4, oz: b.z, dx: 1, dy: 0, dz: 0 };
    const hit = world.rayHit(ray, 60)!;
    expect(hit.kind).toBe('building');
    expect(hit.t).toBeCloseTo(6, 5);
    expect(world.rayHit({ ...ray, oy: 400 }, 60)).toBeNull();
    const mast = world.collidersNear(55, 55, 80).find((o) => o.h > 4)!;
    const m = world.rayHit({ ox: mast.x - 5, oy: 1.2, oz: mast.z, dx: 1, dy: 0, dz: 0 }, 20)!;
    expect(m.kind).toBe('prop');
    expect(m.t).toBeLessThanOrEqual(5 - mast.r + 1e-6); // davor kann ein Straßenbaum stehen
  });

  it('Reichweite begrenzt den Treffer', () => {
    const world = loadedWorld();
    const b = world.boxesNear(55, 55, 120)[0];
    expect(world.rayHit({ ox: b.x - b.w / 2 - 6, oy: 1.4, oz: b.z, dx: 1, dy: 0, dz: 0 }, 3)).toBeNull();
  });
});

describe('Lebenspunkte', () => {
  it('Passanten halten zwei Pistolentreffer aus, fliehen nach dem ersten', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 5);
    for (let i = 0; i < 12; i++) peds.update(0.1, 55, 55, []);
    const p = peds.peds[0];
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.9); // nicht wütend, sondern fliehend
    expect(peds.damage(p, 25, 1, 0)).toBe('hit');
    rnd.mockRestore();
    expect(p.state).toBe('walk');
    expect(p.panic).toBeGreaterThan(0);
    expect(peds.damage(p, 25, 1, 0)).toBe('killed');
    expect(p.state).toBe('down');
    expect(peds.damage(p, 25, 1, 0)).toBe('hit'); // schon am Boden: nicht erneut "killed"
  });

  it('Polizisten brauchen zwei Treffer, ein Kopfschuss reicht', () => {
    const police = new PoliceManager(new THREE.Scene(), []);
    const mk = () => {
      return { human: createHuman({ shirt: 1, pants: 2, skin: 3 }), hp: OFFICER_HP, x: 0, z: 0, state: 'run' as const, downT: 0, shootCd: 1, side: 0, node: [0, 0] as [number, number] };
    };
    const o = mk();
    expect(police.damageOfficer(o, 25)).toBe('hit');
    expect(police.damageOfficer(o, 25)).toBe('killed');
    expect(o.state).toBe('down');
    const o2 = mk();
    expect(police.damageOfficer(o2, 120)).toBe('killed');
  });
});

describe('Nahkampf-Folgen', () => {
  const advance = (peds: PedestrianManager, secs: number) => { for (let t = 0; t < secs; t += 0.1) peds.update(0.1, 55, 55, []); };

  it('Niederschlag: Passant liegt und steht dann wieder auf', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 3);
    advance(peds, 1.2);
    const p = peds.peds[0];
    expect(peds.damage(p, 24, 1, 0, { stun: 1.5, knock: 4, anger: 0 })).toBe('hit');
    expect(p.state).toBe('down');
    advance(peds, 1.0);
    expect(p.state).toBe('down');
    advance(peds, 1.0);
    expect(p.state).toBe('walk');
    expect(p.hp).toBeGreaterThan(0);
  });

  it('wütender Passant läuft auf den Spieler zu und schlägt zu', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 1);
    advance(peds, 1.0);
    const p = peds.peds[0];
    p.x = 55 + 12; p.z = 55;
    expect(peds.damage(p, 5, 1, 0, { anger: 1 })).toBe('hit');
    expect(p.angry).toBe(true);
    const dmg: number[] = [];
    peds.onAttack.push((d) => dmg.push(d));
    advance(peds, 6);
    expect(Math.hypot(p.x - 55, p.z - 55)).toBeLessThan(1.7);
    expect(dmg.length).toBeGreaterThan(1);
    expect(dmg[0]).toBeGreaterThan(0);
  });

  it('wütender Passant gibt auf, wenn der Spieler weit weg ist', () => {
    const peds = new PedestrianManager(new THREE.Scene(), 1);
    advance(peds, 1.0);
    const p = peds.peds[0];
    peds.damage(p, 5, 1, 0, { anger: 1 });
    peds.update(0.1, 500, 500, []);
    expect(peds.peds.includes(p)).toBe(false);
  });

  it('niedergeschlagener Polizist steht wieder auf, ein toter nicht', () => {
    const police = new PoliceManager(new THREE.Scene(), []);
    const mk = () => ({ human: createHuman({ shirt: 1, pants: 2, skin: 3 }), hp: OFFICER_HP, x: 0, z: 0, state: 'run' as 'run' | 'down', downT: 0, shootCd: 1, side: 0, node: [0, 0] as [number, number], stun: undefined as number | undefined });
    const o = mk();
    expect(police.damageOfficer(o, 24, { stun: 2 })).toBe('hit');
    expect(o.state).toBe('down');
    expect(o.hp).toBeGreaterThan(0);
    const dead = mk();
    expect(police.damageOfficer(dead, 200, { stun: 2 })).toBe('killed');
    expect(dead.hp).toBeLessThanOrEqual(0);
  });
});

import { officerMode, officersForStars, OFFICER_PUNCH_DAMAGE } from '../npc/police';
describe('Polizei: Schwierigkeit nach Sternen', () => {
  it('officerMode: 1 Stern Nahkampf, ab 2 bewaffnet', () => {
    expect(officerMode(0)).toBe('none');
    expect(officerMode(1)).toBe('melee');
    expect(officerMode(2)).toBe('armed');
    expect(officerMode(5)).toBe('armed');
    expect(officersForStars(1)).toBe(1);
  });

  const simulate = (stars: number, seconds: number) => {
    const police = new PoliceManager(new THREE.Scene(), []);
    let shots = 0, punches = 0;
    police.onOfficerFire.push(() => shots++);
    police.onOfficerMelee.push((d) => { punches++; expect(d).toBe(OFFICER_PUNCH_DAMAGE); });
    for (let t = 0; t < seconds; t += 0.1) police.update(0.1, stars, 55, 55, 0, null);
    return { shots, punches, officers: police.officers.length };
  };

  it('1 Stern: Polizisten schlagen, schießen aber nie', () => {
    const r = simulate(1, 40);
    expect(r.shots).toBe(0);
    expect(r.punches).toBeGreaterThan(0);
  });

  it('3 Sterne: Polizisten schießen', () => {
    const r = simulate(3, 40);
    expect(r.shots).toBeGreaterThan(0);
  });

  it('0 Sterne: keine Polizisten', () => {
    expect(simulate(0, 10).officers).toBe(0);
  });
});

describe('Hindernisraster', () => {
  it('collidersAround liefert alle Kreise im Umkreis, genau wie die Vollsuche, auch nach dem Wechsel der Chunks', () => {
    const world = new ChunkManager(new THREE.Scene(), 1);
    const brute = (x: number, z: number, r: number) => {
      let n = 0;
      for (const c of (world as unknown as { chunks: Map<string, { colliders: { x: number; z: number }[] }> }).chunks.values()) for (const o of c.colliders) if (Math.hypot(o.x - x, o.z - z) < r) n++;
      return n;
    };
    for (const [px, pz] of [[55, 55], [600, 300], [55, 55]]) { // hin, weg (Chunks werden entladen), zurück
      world.update(px, pz, 9);
      for (let i = 0; i < 300; i++) {
        const x = px - 150 + Math.random() * 300, z = pz - 150 + Math.random() * 300, r = 1 + Math.random() * 12;
        expect(world.collidersAround(x, z, r).filter((o) => Math.hypot(o.x - x, o.z - z) < r).length).toBe(brute(x, z, r));
      }
    }
  });
  it('pushOutCircle und resolveCollisions schieben aus einem Mast heraus wie zuvor', () => {
    const world = loadedWorld();
    const near = world.collidersNear(55, 55, 120), o = near.find((q) => q.r > 0.15 && (q.y ?? 0.25) <= 0.3 && !near.some((p) => p !== q && Math.hypot(p.x - q.x, p.z - q.z) < 2.5))!; // frei stehend, sonst schiebt der Nachbar mit
    const push = world.pushOutCircle(o.x + 0.1, o.z, 0.6, 0.25);
    expect(push).not.toBeNull();
    expect(Math.hypot(o.x + 0.1 + push!.x - o.x, o.z + push!.z - o.z)).toBeGreaterThanOrEqual(o.r + 0.6 - 0.05);
  });
});

import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
describe('Polizei: überfahren, stehlen, zurückparken', () => {
  it('ein schnelles Auto überfährt einen Polizisten', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    car.vx = 0; car.vz = 14; // heading 0 = +z
    const police = new PoliceManager(new THREE.Scene(), [car]);
    const o = (police as unknown as { spawnOfficerAt(x: number, z: number, post: boolean): { hp: number; state: string } }).spawnOfficerAt(0, 1, true);
    let killed: boolean | null = null;
    police.onRunOver.push((_o, _v, k) => { killed = k; });
    police.update(0.05, 1, 100, 100, 0, null);
    expect(killed).toBe(true);
    expect(o.state).toBe('down');
  });

  it('ein stehendes Auto verletzt niemanden', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    const police = new PoliceManager(new THREE.Scene(), [car]);
    const o = (police as unknown as { spawnOfficerAt(x: number, z: number, post: boolean): { state: string } }).spawnOfficerAt(0, 1, true);
    police.update(0.05, 1, 100, 100, 0, null);
    expect(o.state).toBe('run');
  });

  it('geparkter Wachen-Streifenwagen lässt sich stehlen', () => {
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    car.disposable = true;
    const police = new PoliceManager(new THREE.Scene(), [car]);
    police.idle.push({ v: car, key: 'x', kind: 'car' });
    expect(police.release(car)).toBe(true);
    expect(police.idle.length).toBe(0);
    expect(car.disposable).toBe(false);
  });
});
