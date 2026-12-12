import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChunkManager } from './chunkManager';
import { generateChunk, type Collider } from './city';
import { Vehicle, VEHICLE_SPECS, SOFT_MIN_SPEED } from '../vehicles/vehicle';
import { CONE_LIFE, DebrisField, TOPPLE_TIME } from '../gameplay/debris';

/** Chunks rund um den Ursprung mit weichen Hindernissen (Straßenschilder an jedem Block, Baustellenkegel nur manchmal). */
const chunks = () => { const out = []; for (let cx = -2; cx <= 2; cx++) for (let cz = -2; cz <= 2; cz++) out.push(generateChunk(cx, cz)); return out; };

describe('Schilder und Leitkegel umfahren', () => {
  it('Straßenschilder, Tempo- und Parkschilder und Baustellenkegel sind weich und zerbrechlich', () => {
    const all = chunks();
    const soft = all.flatMap((c) => c.colliders.filter((o) => o.soft).map((o) => ({ o, c })));
    expect(soft.some(({ o }) => o.soft === 'cone')).toBe(true);
    expect(soft.filter(({ o }) => o.soft === 'sign').length).toBeGreaterThan(20);
    for (const { o, c } of soft) {
      expect(o.br, 'zerbrechlich').toBeDefined();
      const [a, b] = o.br!;
      expect(b).toBeGreaterThan(a);
      expect(b).toBeLessThanOrEqual(c.props.length);
      // der Mast bzw. Kegel steht an der Stelle des Colliders
      expect(Math.hypot(c.props[a].x - o.x, c.props[a].z - o.z)).toBeLessThan(0.1);
      if (o.soft === 'sign') expect(o.plate).toBeDefined();
    }
    // Straßennamen verschwinden mit dem Mast: je Kennung zwei Beschriftungen am selben Ort
    const c0 = all.find((c) => c.colliders.some((o) => o.sign !== undefined))!;
    const sign = c0.colliders.find((o) => o.sign !== undefined && o.h > 3)!;
    const labels = c0.labels.filter((l) => l.sign === sign.sign);
    expect(labels.length).toBe(2);
    for (const l of labels) expect(Math.hypot(l.x - sign.x, l.z - sign.z)).toBeLessThan(1.2);
  });

  it('Landstraßenschilder im Umland sind ebenfalls umfahrbar, die Tafel hängt vor dem Mast', () => {
    let found = 0;
    for (let cx = 6; cx <= 14 && found < 3; cx++) for (let cz = -3; cz <= 3; cz++) {
      const c = generateChunk(cx, cz);
      if (c.kind !== 'wild') continue;
      for (const o of c.colliders.filter((q) => q.soft === 'sign')) {
        found++;
        expect(c.props[o.br![0]].h).toBeCloseTo(2.5);
        for (const l of c.labels.filter((q) => q.sign === o.sign)) expect(Math.hypot(l.x - o.x, l.z - o.z)).toBeCloseTo(0.08, 2);
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('pushOutCircle meldet weiche Hindernisse nur, wenn danach gefragt wird', () => {
    const world = new ChunkManager(new THREE.Scene(), 1);
    world.update(55, 55, 9);
    const o = world.collidersNear(55, 55, 200).find((q) => q.soft === 'sign')!;
    expect(o).toBeDefined();
    expect(world.pushOutCircle(o.x + 0.3, o.z, 0.5)).not.toBeNull(); // ohne Menge: fest wie bisher (Fußgänger, Parkplatzsuche)
    const hits = new Set<Collider>();
    const push = world.pushOutCircle(o.x + 0.3, o.z, 0.5, undefined, hits);
    expect(hits.has(o)).toBe(true);
    if (push) expect(Math.hypot(push.x, push.z)).toBeLessThan(0.5); // höchstens ein Nachbar wie die Laterne schiebt
  });

  it('smashProps wirft das Schild um, ohne die Laterne daneben umzuknicken', () => {
    const world = new ChunkManager(new THREE.Scene(), 1);
    world.update(55, 55, 9);
    const o = world.collidersNear(55, 55, 200).find((q) => q.soft === 'sign' && q.h > 3)!;
    const out = world.smashProps(o.x, o.z, 0.05, 0);
    expect(out.some((s) => s.soft === 'sign' && s.plate)).toBe(true);
    expect(out.some((s) => s.pole)).toBe(false);
    expect(o.r).toBeLessThan(0);
    expect(world.smashProps(o.x, o.z, 0.05, 0)).toHaveLength(0); // nur einmal
  });

  it('Auto fährt durch einen Leitkegel und verliert kaum Tempo; im Schritttempo schiebt es sich daran entlang', () => {
    const cone: Collider = { x: 0, z: 40, r: 0.22, h: 0.75, soft: 'cone', br: [0, 1] };
    const world = {
      pushOutCircle: (x: number, z: number, r: number, _y?: number, soft?: Set<Collider>) => {
        const dx = x - cone.x, dz = z - cone.z, min = r + cone.r, d = Math.hypot(dx, dz);
        if (d >= min) return null;
        if (soft) { soft.add(cone); return null; }
        return d < 1e-6 ? { x: min, z: 0 } : { x: (dx / d) * (min - d), z: (dz / d) * (min - d) };
      },
    } as never;
    const car = new Vehicle(VEHICLE_SPECS.sedan, 0, 30, 0), free = new Vehicle(VEHICLE_SPECS.sedan, 0, 30, 0);
    car.vz = 15; free.vz = 15;
    let hit = false;
    for (let i = 0; i < 30; i++) {
      car.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, world); hit ||= car.softHits.has(cone);
      free.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, { pushOutCircle: () => null } as never);
    }
    expect(hit).toBe(true);
    expect(car.z).toBeGreaterThan(cone.z + 1); // hindurch
    expect(Math.abs(car.x)).toBeLessThan(0.3); // nicht zur Seite geschoben
    expect(car.vz).toBeGreaterThan(free.vz * 0.9); // ein Kegel kostet nur SOFT_DRAG
    expect(car.lastImpact).toBe(0); // kein Schaden

    const slow = new Vehicle(VEHICLE_SPECS.sedan, 0, 36.5, 0);
    slow.vz = SOFT_MIN_SPEED * 0.5;
    for (let i = 0; i < 10; i++) slow.update(1 / 30, { throttle: 0, steer: 0, handbrake: false }, world);
    expect(slow.softHits.size).toBe(0);
  });

  it('Leitkegel fliegt weg und bleibt liegen, Schild kippt mit Tafel um', () => {
    const scene = new THREE.Scene(), d = new DebrisField(scene);
    d.fling(10, 0, 0.75, 0xe5671c, 0, 0, 15, 0.3, () => 0.5);
    expect(d.pieces).toHaveLength(1);
    for (let i = 0; i < 20; i++) d.update(0.05);
    const p = d.pieces[0].mesh.position;
    expect(p.x).toBeGreaterThan(14); // weg vom Auto bei x = 0
    expect(p.y).toBeGreaterThanOrEqual(0.3);
    for (let i = 0; i < 40; i++) d.update(0.05);
    expect(d.pieces).toHaveLength(1); // liegt noch (länger als Trümmerstücke)
    for (let i = 0; i < CONE_LIFE / 0.05; i++) d.update(0.05);
    expect(d.pieces).toHaveLength(0);

    d.topple(10, 0, 3.3, 0x6a7077, 0, 0, 0.3, [0x1f6b3a, 1.8, 0.26]);
    expect(d.poles[0].pivot.children).toHaveLength(2); // Mast und Tafel
    for (let i = 0; i < TOPPLE_TIME / 0.05 + 2; i++) d.update(0.05);
    const top = new THREE.Vector3(0, 3.3, 0).applyMatrix4((d.poles[0].pivot.updateMatrixWorld(true), d.poles[0].pivot.matrixWorld));
    expect(top.x).toBeGreaterThan(12.9);
    expect(top.y).toBeLessThan(0.6);
  });
});
