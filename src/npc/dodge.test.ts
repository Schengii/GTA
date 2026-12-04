import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { DODGE_CHANCE, DODGE_SPEED, DODGE_TIME, PedestrianManager, dodgeFor } from './pedestrians';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';

/** Sucht eine Lage (x um 0, z fest), bei der der Hash Sprung bzw. Erstarren ergibt. */
function spot(jump: boolean, z = 10) {
  for (let k = 10; k < 400; k++) {
    const x = k * 0.013;
    const r = dodgeFor(x, z, 0, 0, 0, 20, 1.9, 4.6);
    if (r && (r.vx !== 0) === jump) return x;
  }
  throw new Error('keine passende Lage');
}

describe('Passanten springen vor Autos zur Seite', () => {
  it('nur bei Tempo, vor dem Wagen in der Fahrlinie und kurz vor dem Aufprall', () => {
    const x = spot(true);
    expect(dodgeFor(x, 10, 0, 0, 0, 20, 1.9, 4.6)).not.toBeNull(); // 7,7 m vor der Front, 0,4 s bei 20 m/s
    expect(dodgeFor(x, 20, 0, 0, 0, 20, 1.9, 4.6)).toBeNull(); // 17,7 m: knapp 0,9 s, noch nicht
    expect(dodgeFor(x, 10, 0, 0, 0, 4, 1.9, 4.6)).toBeNull(); // langsam
    expect(dodgeFor(x, -20, 0, 0, 0, 20, 1.9, 4.6)).toBeNull(); // hinter dem Wagen
    expect(dodgeFor(x + 4, 10, 0, 0, 0, 20, 1.9, 4.6)).toBeNull(); // neben der Fahrlinie
    expect(dodgeFor(x, 60, 0, 0, 0, 20, 1.9, 4.6)).toBeNull(); // noch weit weg
  });

  it('springt weg von der Fahrlinie, zur Seite, auf der man steht', () => {
    const x = spot(true);
    const r = dodgeFor(x, 10, 0, 0, 0, 20, 1.9, 4.6)!;
    expect(Math.hypot(r.vx, r.vz)).toBeCloseTo(DODGE_SPEED, 5);
    expect(r.t).toBe(DODGE_TIME);
    expect(r.vx).toBeGreaterThan(0); // steht rechts (+x) der Fahrlinie eines Wagens nach +z
    const l = dodgeFor(-x, 10, 0, 0, 0, 20, 1.9, 4.6);
    if (l && l.vx !== 0) expect(l.vx).toBeLessThan(0);
  });

  it('rund drei Viertel reagieren rechtzeitig', () => {
    let jump = 0, n = 0;
    for (let k = 0; k < 2000; k++) {
      const r = dodgeFor(Math.sin(k) * 0.9, 8 + (k % 13) * 0.37, 0, 0, 0, 20, 1.9, 4.6);
      if (!r) continue;
      n++; if (r.vx !== 0) jump++;
    }
    expect(n).toBeGreaterThan(1500);
    expect(jump / n).toBeGreaterThan(DODGE_CHANCE - 0.06);
    expect(jump / n).toBeLessThan(DODGE_CHANCE + 0.06);
  });

  describe('im Ablauf', () => {
    let restore = () => {};
    beforeEach(() => { restore = seedRandom(2); });
    afterEach(() => restore());

    it('Passant auf der Fahrbahn springt rechtzeitig weg und bleibt heil', () => {
      const peds = new PedestrianManager(new THREE.Scene(), 12);
      for (let t = 0; t < 2; t += 0.1) peds.update(0.1, 55, 55, []);
      for (const q of peds.peds) { q.pause = 30; q.activity = 'look'; q.bridge = undefined; }
      peds.update(0.05, 55, 55, []);
      // ein Passant, dessen Lage „rechtzeitig reagiert“ ergibt; der Wagen kommt 0,6 m neben ihm von Süden
      const p = peds.peds.find((q) => dodgeFor(q.x, q.z, q.x + 0.6, q.z - 8, 0, 18, 1.9, 4.6)?.vx)!;
      expect(p).toBeDefined();
      const x0 = p.x, z0 = p.z;
      const car = new Vehicle(VEHICLE_SPECS.sedan, x0 + 0.6, z0 - 16, 0);
      let dodged = false, passGap = Infinity;
      for (let t = 0; t < 1.6; t += 0.05) {
        car.z += 18 * 0.05; car.vx = 0; car.vz = 18; car.sync();
        peds.update(0.05, x0, z0, [car]);
        if (p.dodge) dodged = true;
        const g = p.human.group.position;
        if (Math.abs(car.z - g.z) < VEHICLE_SPECS.sedan.length / 2) passGap = Math.min(passGap, Math.abs(g.x - car.x)); // Wagen auf gleicher Höhe
      }
      expect(dodged).toBe(true);
      expect(p.state).not.toBe('down');
      expect(p.hp).toBeGreaterThan(0);
      expect(passGap).toBeGreaterThan(VEHICLE_SPECS.sedan.width / 2); // beim Vorbeifahren neben dem Wagen
    });
    it('nachgeführtes Auto: weitere Sprünge zur selben Seite, kein Erstarren, kein Umdrehen', () => {
      expect(dodgeFor(spot(false), 10, 0, 0, 0, 20, 1.9, 4.6, -1)?.vx).toBeGreaterThan(0); // gemerkte Seite statt Erstarren
      for (const [seed, sp0] of [[4, 14], [9, 14], [17, 18]]) {
        restore(); restore = seedRandom(seed);
        const peds = new PedestrianManager(new THREE.Scene(), 24);
        for (let t = 0; t < 5; t += 0.05) peds.update(0.05, 55, 55, []);
        const p = peds.peds.find((q) => q.state === 'walk' && !q.bridge)!, g = p.human.group;
        const car = { speed: sp0, heading: 0, x: g.position.x - 30, z: g.position.z - 10, vx: 0, vz: 0, spec: { width: 1.9, length: 4.4 }, group: { position: new THREE.Vector3() } };
        let rot = g.rotation.y, flips = 0, jumps = 0, was = false;
        const sides = new Set<number>();
        for (let t = 0; t < 4 && p.state === 'walk'; t += 0.05) {
          const dx = g.position.x - car.x, dz = g.position.z - car.z;
          car.heading = Math.atan2(dx, dz); // hält immer auf ihn zu
          if (Math.hypot(dx, dz) < 9) car.speed = Math.max(0, car.speed - 0.6);
          car.vx = Math.sin(car.heading) * car.speed; car.vz = Math.cos(car.heading) * car.speed;
          car.x += car.vx * 0.05; car.z += car.vz * 0.05; car.group.position.set(car.x, 0, car.z);
          peds.update(0.05, 55, 55, [car as unknown as Vehicle]);
          const d = Math.abs(Math.atan2(Math.sin(g.rotation.y - rot), Math.cos(g.rotation.y - rot)));
          if (d > 1.5) flips++;
          rot = g.rotation.y;
          if (p.dodge && !was) { jumps++; if (p.dodgeMem) sides.add(p.dodgeMem.side); }
          was = !!p.dodge;
        }
        expect(jumps).toBeGreaterThanOrEqual(2);
        expect(flips).toBe(0); // keine schlagartige Kehrtwende
        expect(sides.size).toBe(1); // immer zur selben Seite
      }
    });
  });
});
