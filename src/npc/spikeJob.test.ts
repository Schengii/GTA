import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PoliceManager } from './police';
import type { Vehicle } from '../vehicles/vehicle';

/** Spieler fährt auf der Straße x = 0 nach +z; ein Streifenwagen steht 100 m voraus. */
function setup() {
  const vehicles: Vehicle[] = [];
  const scene = new THREE.Scene();
  const police = new PoliceManager(scene, vehicles);
  const car = police.makeCopCar(2, 100, Math.PI); // Wagen kommt dem Spieler entgegen
  car.vehicle.vz = -8; car.vehicle.vx = 0;
  police.cops.push(car);
  let pz = 0;
  const log: string[] = [];
  const step = (sec: number, speed = 22) => {
    for (let t = 0; t < sec; t += 0.05) {
      pz += speed * 0.05;
      police.update(0.05, 4, 0, pz, speed, null, { x: 0, z: 1 });
      const ph = car.spike?.phase ?? 'none';
      if (log[log.length - 1] !== ph) log.push(ph);
    }
  };
  return { police, car, step, log, scene, pz: () => pz };
}

describe('Nagelband: Wagen hält an, Beamter holt es aus dem Kofferraum', () => {
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.99); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('durchläuft bremsen, gehen, öffnen, nehmen, warten, werfen und zurück; geworfen wird erst danach', () => {
    const { police, car, step, log } = setup();
    (police.spikes as unknown as { cooldown: number }).cooldown = 0; // keine Pause
    const thrown: number[] = [];
    police.spikes.onThrow.push(() => thrown.push(car.vehicle.speed));
    step(0.3);
    expect(car.spike?.phase).toBe('brake');
    expect(police.spikes.strips.length).toBe(0); // nichts fliegt aus dem fahrenden Wagen
    step(40, 9); // der Spieler kommt langsam heran, damit der Ablauf Zeit hat
    expect(log).toContain('walk'); expect(log).toContain('open'); expect(log).toContain('take'); expect(log).toContain('wait');
    expect(log.indexOf('open')).toBeGreaterThan(log.indexOf('walk'));
    expect(log.indexOf('take')).toBeGreaterThan(log.indexOf('open'));
    expect(log.indexOf('wait')).toBeGreaterThan(log.indexOf('take'));
    expect(log).toContain('throw'); expect(log).toContain('back');
    expect(thrown.length).toBe(1);
    expect(thrown[0]).toBeLessThan(0.7); // der Wagen stand beim Wurf
    expect(car.spike).toBeUndefined(); // Beamter ist wieder eingestiegen
    expect(car.spikeOfficer).toBeUndefined(); // (ein später nachgeschickter zweiter Wagen darf seinen eigenen Beamten haben)
  });

  it('fällt die Fahndung unter vier Sterne, geht der Beamte aus jeder Lage zum Wagen zurück', () => {
    for (const phase of ['walk', 'open', 'take', 'wait'] as const) {
      const { police, car, step } = setup();
      (police.spikes as unknown as { cooldown: number }).cooldown = 0;
      for (let i = 0; i < 900 && car.spike?.phase !== phase; i++) step(0.05, 9);
      expect(car.spike?.phase).toBe(phase);
      for (let t = 0; t < 14 && car.spike; t += 0.05) police.update(0.05, 3, 0, 40, 6, null, { x: 0, z: 1 });
      expect(car.spike, phase).toBeUndefined(); expect(police.spikes.strips.length).toBe(0);
    }
  });

  it('der Wagen steht, solange der Beamte draußen ist, und die Klappe wird wieder entfernt', () => {
    const { police, car, step } = setup();
    (police.spikes as unknown as { cooldown: number }).cooldown = 0;
    step(12, 9);
    const o = police.officers.find((q) => q.spiker);
    if (car.spike && car.spike.phase !== 'brake') {
      expect(o).toBeTruthy();
      expect(car.vehicle.speed).toBeLessThan(0.7);
    }
    police.clear();
    expect(car.spike?.lid ?? null).toBeNull();
  });
});

describe('Nagelband: Auslöser, wenn kein Streifenwagen voraus ist', () => {
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.99); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('schickt nach der Wartezeit einen Streifenwagen etwa 110 m voraus, der danach den Einsatz übernimmt', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    (police.spikes as unknown as { cooldown: number }).cooldown = 0;
    police.cops.push(police.makeCopCar(0, -30, 0)); // Verfolger hinter dem Spieler
    let pz = 0, spiker: (typeof police.cops)[number] | undefined;
    for (let t = 0; t < 14; t += 0.05) {
      pz += 22 * 0.05;
      police.update(0.05, 4, 0, pz, 22, null, { x: 0, z: 1 });
      spiker = police.cops.find((c) => c.spike);
      if (spiker) break;
    }
    expect(spiker).toBeTruthy();
    expect(t_ahead(spiker!.vehicle.z - pz)).toBe(true);
    expect(Math.abs(spiker!.vehicle.x)).toBeLessThan(9);
  });

  it('ohne Verfolger oder unter 4 Sternen kommt keiner', () => {
    const police = new PoliceManager(new THREE.Scene(), []);
    police.cops.push(police.makeCopCar(0, -30, 0));
    const n = police.cops.length;
    let pz = 0;
    for (let t = 0; t < 14; t += 0.05) { pz += 22 * 0.05; police.update(0.05, 3, 0, pz, 22, null, { x: 0, z: 1 }); }
    expect(police.cops.some((c) => c.spike)).toBe(false);
    expect(police.cops.length).toBeLessThanOrEqual(n + 8); // nur gewöhnliche Verstärkung
  });
});

const t_ahead = (d: number) => d > 55 && d < 190;
