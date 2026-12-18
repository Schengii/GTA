import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BANKVAN_SPEC, JEWELVAN_SPEC, TrafficManager, isCashVan, patrolPlan } from './trafficManager';
import { DIRS, TrafficAI, intersectionCenter } from './trafficAI';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';

/** Fester Zufallsstrom (Linearer Kongruenzgenerator), damit Spawns reproduzierbar sind. */
function seedRandom(seed: number) {
  let s = seed >>> 0;
  return vi.spyOn(Math, 'random').mockImplementation(() => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; });
}

beforeEach(() => { seedRandom(12345); });
afterEach(() => { vi.restoreAllMocks(); });

/** Lässt den Verkehr um den Ursprung laufen, bis er das Ziel an Autos erreicht hat. */
function fill(tm: TrafficManager, seconds = 60) {
  for (let t = 0; t < seconds; t += 0.5) tm.update(0.5, 0, 0, null, []);
}

describe('isCashVan', () => {
  it('erkennt Geld- und Schmucktransporter, keinen normalen Lieferwagen', () => {
    expect(isCashVan(BANKVAN_SPEC)).toBe(true);
    expect(isCashVan(JEWELVAN_SPEC)).toBe(true);
    expect(isCashVan(VEHICLE_SPECS.van)).toBe(false);
  });
});

describe('TrafficManager: Spawn und Aufräumen', () => {
  it('erzeugt Autos bis zum Ziel, aber nicht darüber, und führt sie in der gemeinsamen Liste', () => {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
    const tm = new TrafficManager(scene, vehicles, 6);
    fill(tm);
    expect(tm.count).toBeGreaterThan(0);
    expect(tm.count - tm.lineBuses).toBeLessThanOrEqual(6);
    expect(vehicles.length).toBe(tm.count);
    for (const v of vehicles) { expect(v.aiControlled).toBe(true); expect(scene.children).toContain(v.group); }
  });

  it('spawnt nie näher als 80 m am Spieler', () => {
    const tm = new TrafficManager(new THREE.Scene(), [], 8);
    const vehicles = (tm as unknown as { vehicles: Vehicle[] }).vehicles;
    tm.update(0.5, 0, 0, null, []);
    for (let i = 0; i < 40; i++) tm.update(0.1, 0, 0, null, []);
    for (const v of vehicles) expect(Math.hypot(v.x, v.z)).toBeGreaterThan(70); // 80 m beim Spawn, danach fährt es höchstens weiter
  });

  it('entfernt Autos, die über 270 m vom Spieler entfernt sind, samt Szene und Liste', () => {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
    const tm = new TrafficManager(scene, vehicles, 4);
    fill(tm, 30);
    expect(tm.count).toBeGreaterThan(0);
    tm.update(0.1, 5000, 5000, null, []); // Spieler weit weg: alles ist über 270 m entfernt
    expect(tm.count).toBeLessThanOrEqual(1); // höchstens ein frisch gespawntes Auto
    expect(vehicles.length).toBe(tm.count);
  });
});

describe('TrafficManager.release', () => {
  function setup() {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [];
    const tm = new TrafficManager(scene, vehicles, 4);
    fill(tm, 30);
    return { tm, vehicles, scene };
  }

  it('beendet die KI, lässt das Auto aber in der Liste und in der Szene', () => {
    const { tm, vehicles, scene } = setup();
    const v = vehicles[0], n = tm.count;
    tm.release(v);
    expect(tm.count).toBe(n - 1);
    expect(v.aiControlled).toBe(false);
    expect(vehicles).toContain(v);
    expect(scene.children).toContain(v.group);
  });

  it('markiert jedes freigegebene Auto als wegräumbar; eigene Wagen müssen das danach zurücksetzen (main.ts boardVehicle)', () => {
    const { tm, vehicles } = setup();
    const v = vehicles[0];
    expect(v.disposable).toBeFalsy();
    tm.release(v);
    expect(v.disposable).toBe(true);
  });

  it('ist für ein unbekanntes Auto harmlos', () => {
    const { tm } = setup();
    const n = tm.count;
    const stranger = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    tm.release(stranger);
    expect(tm.count).toBe(n);
    expect(stranger.aiControlled).toBe(false);
  });

  it('Wracks werden im nächsten Update freigegeben und bleiben als rollendes Wrack bestehen', () => {
    const { tm, vehicles } = setup();
    const v = vehicles[0];
    v.wrecked = true;
    tm.update(0.1, 0, 0, null, []);
    expect(tm.count).toBeLessThan(vehicles.length + 1);
    expect(v.aiControlled).toBe(false);
    expect(v.disposable).toBe(true);
  });
});

describe('TrafficManager: Busse halten an Haltestellen', () => {
  const stop = (x: number, z: number, dx: number, dz: number) => ({ x, z, dx, dz });
  const worldWith = (stops: ReturnType<typeof stop>[]) => ({ busStopsNear: () => stops, pushOutCircle: () => null }) as unknown as ChunkManager;

  /** Setzt einen Bus mitten auf eine Spur Richtung +x und meldet ihn beim Verkehr an. */
  function busOnRoad() {
    const tm = new TrafficManager(new THREE.Scene(), [], 0); // Ziel 0: kein Zufallsverkehr
    const c = intersectionCenter(0, 0), d = DIRS[0]; // Richtung +x
    const bus = new Vehicle(VEHICLE_SPECS.bus, c.x - 40, c.z, Math.PI / 2);
    const ai = new TrafficAI(bus, c, d, 10);
    (tm as unknown as { ais: TrafficAI[] }).ais.push(ai);
    return { tm, ai, bus, c };
  }

  it('liefert Busse über `buses`, andere Wagen nicht', () => {
    const { tm, ai } = busOnRoad();
    expect(tm.buses).toEqual([ai]);
    expect(tm.vans).toEqual([]);
  });

  it('erkennt eine Haltestelle voraus auf der eigenen Spur und merkt sich den Abstand', () => {
    const { tm, ai, bus } = busOnRoad();
    const w = worldWith([stop(bus.x + 20, bus.z, 1, 0)]);
    tm.update(0.01, bus.x, bus.z, w, []);
    expect(ai.stopAhead).not.toBeNull();
    expect(ai.stopAhead!).toBeGreaterThan(15);
    expect(ai.stopAhead!).toBeLessThan(21);
  });

  it('ignoriert Haltestellen in Gegenrichtung, seitlich versetzt oder zu weit voraus', () => {
    const { tm, ai, bus } = busOnRoad();
    for (const s of [stop(bus.x + 20, bus.z, -1, 0), stop(bus.x + 20, bus.z + 6, 1, 0), stop(bus.x + 50, bus.z, 1, 0)]) {
      ai.stopAhead = null;
      tm.update(0.01, bus.x, bus.z, worldWith([s]), []);
      expect(ai.stopAhead).toBeNull();
    }
  });

  it('bedient eine Haltestelle nur einmal: nach dem Halten gibt es kein Ziel mehr, bis sie passiert ist', () => {
    const { tm, ai, bus } = busOnRoad();
    const s = stop(bus.x + 20, bus.z, 1, 0);
    ai.served = true;
    tm.update(0.01, bus.x, bus.z, worldWith([s]), []);
    expect(ai.stopAhead).toBeNull();          // schon bedient
    tm.update(0.01, bus.x, bus.z, worldWith([]), []);
    expect(ai.served).toBe(false);             // Haltestelle liegt hinter dem Bus: nächste darf bedient werden
    tm.update(0.01, bus.x, bus.z, worldWith([s]), []);
    expect(ai.stopAhead).not.toBeNull();
  });

  it('hält ein Bus mit Wartezeit (`dwell`) nicht an einer neuen Haltestelle an', () => {
    const { tm, ai, bus } = busOnRoad();
    ai.dwell = 5;
    tm.update(0.01, bus.x, bus.z, worldWith([stop(bus.x + 20, bus.z, 1, 0)]), []);
    expect(ai.stopAhead ?? null).toBeNull();
  });
});

describe('Streifen bei Nacht', () => {
  it('nachts mehr Streifenwagen, an Banken und Wachen mehr', () => {
    expect(patrolPlan(0, false)).toEqual({ chance: 0.12, max: 3 });
    expect(patrolPlan(1, false).max).toBe(5);
    expect(patrolPlan(1, false).chance).toBeGreaterThan(patrolPlan(0, false).chance * 1.5);
    expect(patrolPlan(0, true).max).toBe(5);
    expect(patrolPlan(1, true).max).toBe(7);
    expect(patrolPlan(5, false)).toEqual(patrolPlan(1, false));
  });
});
