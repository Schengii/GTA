import { describe, expect, it } from 'vitest';
import { ORBIT_DIST, ORBIT_TIME, driveRoute, footprintFree, driveTo, gridRoute, type DriveState, type RouteState } from './autodrive';
import { VEHICLE_SPECS, Vehicle, collideVehicles } from '../vehicles/vehicle';
import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from './trafficAI';
import type { ChunkManager } from '../world/chunkManager';

const freeWorld = { pushOutCircle: () => null } as unknown as ChunkManager;

/** Fahrzeug-Attrappe, die sich nie bewegt: für Festfahren, Umsetzen und Wegpunkt-Logik ohne Physik. */
function stuckCar(x: number, z: number, heading: number) {
  const calls = { sync: 0 };
  const v = { x, z, speed: 0, heading, spec: { width: 2 }, group: { position: { y: 0 } }, sync: () => { calls.sync++; }, update: () => {} };
  return { v: v as unknown as Vehicle, raw: v, calls };
}

describe('gridRoute', () => {
  it('liegt auf Kreuzungen und endet an der Zielkreuzung', () => {
    const a = intersectionCenter(0, 0), b = intersectionCenter(3, 1);
    const r = gridRoute(a.x, a.z, b.x, b.z);
    expect(r[0]).toEqual(a);
    expect(r[r.length - 1]).toEqual(b);
    expect(r).toHaveLength(3 + 1 + 1); // 3 Schritte in x, 1 in z, plus Start
    for (const p of r) expect((p.x - ROAD_CENTER) % CELL).toBeCloseTo(0, 6);
  });

  it('läuft zuerst auf der längeren Achse', () => {
    const a = intersectionCenter(0, 0);
    const east = gridRoute(a.x, a.z, a.x + 4 * CELL, a.z + CELL);
    expect(east[1].x).toBeGreaterThan(east[0].x); // erst in x
    const north = gridRoute(a.x, a.z, a.x + CELL, a.z + 4 * CELL);
    expect(north[1].z).toBeGreaterThan(north[0].z); // erst in z
  });

  it('Start gleich Ziel ergibt genau eine Kreuzung', () => {
    const a = intersectionCenter(2, -1);
    expect(gridRoute(a.x, a.z, a.x, a.z)).toEqual([a]);
  });
});

describe('driveTo: Anhalten vor dem Ziel', () => {
  /** Fährt einen Sportwagen 150 m geradeaus auf das Ziel zu; liefert Tempo je Abstand und die Ankunftszeit. */
  function approach(stop: number) {
    const v = new Vehicle(VEHICLE_SPECS.sport, 0, 0, 0); // heading 0 = Richtung +z
    const st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    const target = 150, dt = 0.05;
    let t = 0, arrived = -1, closest = Infinity;
    const samples: { d: number; speed: number }[] = [];
    for (; t < 90; t += dt) {
      const d = driveTo(v, st, 0, target, stop, dt, null);
      samples.push({ d, speed: v.speed });
      closest = Math.min(closest, d);
      if (arrived < 0 && d <= stop + 1.5 && v.speed < 1) arrived = t;
    }
    return { v, samples, arrived, closest, dFinal: Math.hypot(0 - v.x, target - v.z) };
  }

  it('bremst rechtzeitig und schießt nicht weit übers Ziel hinaus', () => {
    const r = approach(6);
    expect(r.closest).toBeGreaterThan(6 - 4);   // höchstens 4 m zu weit
    expect(r.dFinal).toBeLessThan(6 + 3);        // steht nah am Haltepunkt
    expect(r.v.speed).toBeLessThan(0.5);
  });

  it('ist auf den letzten 26 m nicht schneller als 19,5 m/s (bremst früh genug)', () => {
    // Messwerte bei APPROACH_DECEL = 7: 16,7 m/s; bei doppelter Verzögerung 22,8 m/s
    const stop = 6, r = approach(stop);
    const fast = Math.max(...r.samples.filter((s) => s.d < stop + 20).map((s) => s.speed));
    expect(fast).toBeLessThan(19.5);
  });

  it('kommt zügig an (die Bremskurve ist nicht zu vorsichtig)', () => {
    // Messwerte: 7,8 s bei APPROACH_DECEL = 7; mit halber Verzögerung 9,2 s
    const r = approach(6);
    expect(r.arrived).toBeGreaterThan(0);
    expect(r.arrived).toBeLessThan(8.6);
  });
});

describe('driveTo: Festfahren', () => {
  it('rangiert nicht endlos vor einer zugestellten Straße, auch mit einem Wrack am Haken', () => {
    const v = new Vehicle(VEHICLE_SPECS.flatbed, 0, 0, 0), st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    const wall = [-9, -6, -3, 0, 3, 6, 9].map((x) => new Vehicle(VEHICLE_SPECS.sedan, x, 14, 0)), w = new Vehicle(VEHICLE_SPECS.sedan, 0, -7.2, 0);
    w.towedBy = v;
    let t = 0;
    for (; t < 90 && v.z < 24; t += 0.05) { driveTo(v, st, 0, 100, 4, 0.05, freeWorld, undefined, [v, w, ...wall]); w.x = v.x - Math.sin(v.heading) * 7.2; w.z = v.z - Math.cos(v.heading) * 7.2; }
    expect(v.z).toBeGreaterThanOrEqual(24);
    expect(t).toBeGreaterThan(8); // erst nach mehreren ehrlichen Versuchen
  });

  it.each([[0, 0], [0, Math.PI / 2], [0, 2.66]])('steht ein Wagen auf der eigenen Fahrlinie (x %f, Richtung %f), setzt er einmal zurück und fährt dann um ihn herum', (cx, heading) => {
    const v = new Vehicle(VEHICLE_SPECS.flatbed, 0, 0, 0), st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    const cop = new Vehicle(VEHICLE_SPECS.sedan, cx, 16, heading), w = new Vehicle(VEHICLE_SPECS.sedan, 0, -7.2, 0), px = cop.x, pz = cop.z;
    w.towedBy = v;
    let t = 0, jams = 0, jump = 0;
    for (; t < 60 && v.z < 40; t += 0.05) {
      const x = v.x, z = v.z;
      driveTo(v, st, 0, 120, 0.5, 0.05, freeWorld, 40, undefined, [v, w, cop], { x: 0, z: v.z + 8, max: Infinity }); // Spurpunkt immer geradeaus
      jump = Math.max(jump, Math.hypot(v.x - x, v.z - z)); jams = Math.max(jams, st.jams ?? 0);
      collideVehicles(v, cop); cop.x = px; cop.z = pz; cop.vx = cop.vz = 0; // der Streifenwagen gibt nicht nach
      w.x = v.x - Math.sin(v.heading) * 7.2; w.z = v.z - Math.cos(v.heading) * 7.2;
    }
    expect(v.z).toBeGreaterThanOrEqual(40);
    expect(jams).toBe(1);
    expect(jump).toBeLessThan(1); // früher nach mehreren Versuchen um 8 bis 17 m versetzt
  });

  it('erst rückwärts, beim zweiten Versuch ein Stück zum Ziel versetzt', () => {
    const { v, raw, calls } = stuckCar(0, 0, Math.PI); // schaut vom Ziel weg
    const st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    let relocated = -1;
    for (let i = 0; i < 200; i++) {
      driveTo(v, st, 0, 100, 4, 0.1, freeWorld);
      if (relocated < 0 && raw.z > 1) relocated = i * 0.1;
    }
    expect(st.jams ?? 0).toBeGreaterThanOrEqual(0);
    expect(relocated).toBeGreaterThan(0);         // wurde versetzt
    expect(relocated).toBeLessThan(8);            // nach zwei Fehlversuchen, nicht erst nach Ewigkeit
    expect(raw.z).toBeGreaterThanOrEqual(2.4);    // etwa 2,5 m in Zielrichtung (+z)
    expect(calls.sync).toBeGreaterThan(0);
    expect(raw.heading).toBeCloseTo(0, 5);        // und zum Ziel gedreht
  });

  it('versetzt nicht in ein Hindernis, sondern fährt weiter rückwärts', () => {
    const blocked = { pushOutCircle: () => ({ x: 0, z: 0 }) } as unknown as ChunkManager;
    const { v, raw } = stuckCar(0, 0, Math.PI);
    const st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    for (let i = 0; i < 120; i++) driveTo(v, st, 0, 100, 4, 0.1, blocked);
    expect(raw.z).toBe(0); // blieb stehen
  });

  it('am Ziel (innerhalb des Haltemaßes) zählt Stillstand nicht als festgefahren', () => {
    const { v } = stuckCar(0, 0, 0);
    const st: DriveState = { side: 0, stuckT: 0, reverseT: 0 };
    for (let i = 0; i < 100; i++) driveTo(v, st, 0, 3, 6, 0.1, freeWorld);
    expect(st.stuckT).toBe(0);
    expect(st.reverseT).toBe(0);
  });
});

describe('driveRoute', () => {
  const a = intersectionCenter(0, 0);

  it('nahe am Ziel (unter 30 m) wird die Route verworfen und direkt gefahren', () => {
    const { v } = stuckCar(a.x, a.z, 0);
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0, route: [{ x: 1, z: 1 }] };
    driveRoute(v, st, a.x, a.z + 20, 4, 0.05, null);
    expect(st.route).toBeUndefined();
  });

  it('berechnet die Route über Kreuzungen und dreht beim Start einmal in Fahrtrichtung', () => {
    const { v, raw } = stuckCar(a.x, a.z, Math.PI); // Heck zum Ziel (Ziel liegt in +z)
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0 };
    driveRoute(v, st, a.x, a.z + 4 * CELL, 4, 0.05, null);
    expect(st.route).toBeDefined();
    expect(st.aligned).toBe(true);
    expect(Math.abs(raw.heading)).toBeLessThan(1.9); // nicht mehr verkehrt herum
  });

  it('überspringt einen Wegpunkt, den der Wagen länger als ORBIT_TIME umkreist', () => {
    // Abstand zum ersten Wegpunkt: größer als der Weitergabe-Radius (12 m), kleiner als ORBIT_DIST
    const d = 20;
    expect(d).toBeLessThan(ORBIT_DIST);
    const { v } = stuckCar(a.x + CELL - d, a.z, Math.PI / 2); // Kreuzung a.x + CELL liegt d Meter voraus
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0 };
    driveRoute(v, st, a.x + 6 * CELL, a.z, 4, 0.1, null);
    const first = st.route![0];
    expect(Math.hypot(first.x - v.x, first.z - v.z)).toBeGreaterThan(12);
    const len0 = st.route!.length;
    for (let t = 0; t < ORBIT_TIME - 1; t += 0.1) driveRoute(v, st, a.x + 6 * CELL, a.z, 4, 0.1, null);
    expect(st.route![0]).toBe(first);              // noch nicht übersprungen
    for (let t = 0; t < 3; t += 0.1) driveRoute(v, st, a.x + 6 * CELL, a.z, 4, 0.1, null);
    expect(st.route!.length).toBeLessThan(len0);   // übersprungen
    expect(st.route![0]).not.toBe(first);
  });

  it('berechnet die Route neu, wenn sich das Ziel um mehr als 25 m verschiebt', () => {
    const { v } = stuckCar(a.x, a.z, 0);
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0 };
    driveRoute(v, st, a.x + 4 * CELL, a.z, 4, 0.05, null);
    const before = st.route;
    driveRoute(v, st, a.x + 4 * CELL + 10, a.z, 4, 0.05, null); // 10 m: bleibt
    expect(st.route).toBe(before);
    driveRoute(v, st, a.x, a.z + 4 * CELL, 4, 0.05, null);       // weit weg: neu
    expect(st.route).not.toBe(before);
  });
});

describe('driveRoute: Startkreuzung liegt vor dem Wagen', () => {
  it('ein Wagen kurz hinter einer Kreuzung fährt nicht erst dorthin zurück', () => {
    const a = intersectionCenter(0, 0);
    // 22 m hinter der Kreuzung bei a, Blick nach +x, Ziel weit in +x: erste Wegmarke ist die nächste Kreuzung voraus
    const { v, raw } = stuckCar(a.x + 22, a.z, Math.PI / 2);
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0 };
    driveRoute(v, st, a.x + 6 * CELL, a.z, 4, 0.05, null);
    expect(st.route![0].x).toBeGreaterThan(raw.x);
    expect(st.route![0].x).toBeCloseTo(a.x + CELL, 3);
  });

  it('ein Wagen kurz vor einer Kreuzung nimmt genau diese als Start', () => {
    const a = intersectionCenter(0, 0);
    const { v } = stuckCar(a.x - 40, a.z, Math.PI / 2); // 40 m vor der Kreuzung, wie spawnOnRoad
    const st: RouteState = { side: 0, stuckT: 0, reverseT: 0 };
    driveRoute(v, st, a.x + 6 * CELL, a.z, 4, 0.05, null);
    expect(st.route![0]).toEqual(a);
  });
});

import { joinRoute, planRoute } from './autodrive';
describe('planRoute', () => {
  const a = intersectionCenter(0, 0);
  it('steht der Wagen mit dem Heck zum Ziel (frei), gewinnt der kürzere Start: der hinter ihm', () => {
    // 22 m hinter der Kreuzung bei a mit Blick nach -x, Ziel weit in +x: zurück über a ist kürzer als voraus und wenden
    const r = planRoute({ x: a.x + 22, z: a.z, heading: -Math.PI / 2 }, a.x + 5 * CELL, a.z, true);
    expect(r.length).toBeGreaterThan(0);
    expect(r[r.length - 1]).toEqual(intersectionCenter(5, 0));
    expect(r[0].x).toBeGreaterThan(a.x); // beginnt bei der Kreuzung hinter dem Wagen (22 m in +x ... a.x + CELL), nicht bei a
  });
  it('fährt der Wagen (nicht frei), startet die Route an der Kreuzung voraus und wendet nie sofort', () => {
    const r = planRoute({ x: a.x + 22, z: a.z, heading: -Math.PI / 2 }, a.x + 5 * CELL, a.z, false);
    expect(r[0].x).toBeLessThanOrEqual(a.x + 1); // Kreuzung voraus (in -x)
    expect(r[r.length - 1]).toEqual(intersectionCenter(5, 0));
  });
  it('vom Grundstück quer auf die Straße: gleich in Richtung Ziel einfädeln, nicht erst zur nächsten Kreuzung und dort wenden', () => {
    // Näher an der Kreuzung (1, 0), das Ziel liegt aber in -x
    const lot = { x: a.x + CELL * 0.6, z: a.z - 12, heading: 0.26 };
    const west = planRoute(lot, a.x - 4 * CELL, a.z, false);
    expect(west[0]).toEqual({ x: lot.x - 11, z: a.z });
    expect(west[1]).toEqual(a);
    const xs = west.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((p, q) => q - p)); // nie zurück
    const east = planRoute(lot, a.x + 5 * CELL, a.z, false);
    expect(east[0].x).toBeGreaterThan(lot.x);
    expect(east[east.length - 1]).toEqual(intersectionCenter(5, 0));
  });
  it('dasselbe zu einer Straße in z-Richtung und mit Blick rückwärts; auf der Straße gilt es nicht', () => {
    const r = joinRoute({ x: a.x + 14, z: a.z + CELL * 0.4, heading: -Math.PI / 2 }, a.x, a.z + 4 * CELL);
    expect(r[0]).toEqual({ x: a.x, z: a.z + CELL * 0.4 + 11 });
    expect(r[1]).toEqual(intersectionCenter(0, 1));
    expect(joinRoute({ x: a.x + 2.7, z: a.z + 30, heading: Math.PI }, a.x, a.z - 4 * CELL)).toEqual([]);
  });
});

describe('footprintFree (Drehen beim Losfahren)', () => {
  const truck = { x: 0, z: 0, spec: { width: 2.5, length: 9 } };
  const parked = (x: number, z: number) => ({ x, z, heading: 0, speed: 0, spec: { width: 2.2, length: 5.5 } });
  it('frei ohne Nachbarn und mit Wagen weit daneben', () => {
    expect(footprintFree(truck, Math.PI, [])).toBe(true);
    expect(footprintFree(truck, 0, [parked(8, 0)])).toBe(true);
  });
  it('belegt, wenn das gedrehte Heck in einem stehenden Wagen läge', () => {
    // Wagen steht 6 m quer neben der Mitte: längs (heading 0) frei, quer gedreht (π/2) läge das Ende darin
    expect(footprintFree(truck, 0, [parked(6, 0)])).toBe(true);
    expect(footprintFree(truck, Math.PI / 2, [parked(6, 0)])).toBe(false);
  });
});

describe('footprintFree an anderer Stelle (Versetzen)', () => {
  it('prüft den Umriss an der neuen Position', () => {
    const truck = { x: 0, z: 0, spec: { width: 2.5, length: 9 } };
    const wreck = { x: 6, z: 0, heading: 0, speed: 0, spec: { width: 2, length: 4.6 } };
    // 2,5 m nach -x versetzt und quer gedreht: das Ende reicht bis x = 2, das Wrack samt Rand beginnt bei x = 3,75 -> frei
    expect(footprintFree(truck, Math.PI / 2, [wreck], -2.5, 0)).toBe(true);
    // nach +x versetzt: das Ende läge im Wrack
    expect(footprintFree(truck, Math.PI / 2, [wreck], 2.5, 0)).toBe(false);
  });
});

import { noseBlocked } from './autodrive';
describe('noseBlocked (Einsatzwagen schiebt keine stehenden Wagen)', () => {
  const car = (x: number, z: number, speed = 0, wrecked = false) => ({ x, z, heading: 0, speed, wrecked, spec: { length: 4.5, width: 1.9 } });
  const tow = { x: 0, z: 0, heading: 0, speed: 3, spec: { length: 7, width: 2.4 } };
  it('erkennt einen stehenden Wagen direkt vor der Front, auch seitlich versetzt', () => {
    expect(noseBlocked(tow, [tow, car(0, 6)])).toBe(true);
    expect(noseBlocked(tow, [tow, car(1.6, 6)])).toBe(true);
  });
  it('ignoriert fahrende Wagen, Wracks und Wagen weiter vorn oder daneben', () => {
    expect(noseBlocked(tow, [tow, car(0, 6, 5)])).toBe(false);
    expect(noseBlocked(tow, [tow, car(0, 6, 0, true)])).toBe(false);
    expect(noseBlocked(tow, [tow, car(0, 12)])).toBe(false);
    expect(noseBlocked(tow, [tow, car(4, 0)])).toBe(false);
  });
});

import { LEAD_CREEP, leadCap } from './autodrive';
describe('leadCap (Einsatzwagen fährt nicht auf)', () => {
  const car = (x: number, z: number, speed = 0, heading = 0) => ({ x, z, heading, speed, spec: { length: 4.5, width: 1.9 } });
  const truck = { x: 0, z: 0, heading: 0, speed: 20, spec: { length: 7, width: 2.4 } };
  it('bremst hinter einem langsameren Wagen, je näher desto stärker', () => {
    const near = leadCap(truck, [truck, car(0, 12, 5)]), far = leadCap(truck, [truck, car(0, 40, 5)]);
    expect(near).toBeLessThan(far);
    expect(near).toBeGreaterThanOrEqual(5);
    expect(leadCap(truck, [truck, car(0, 7.5)])).toBe(LEAD_CREEP); // dicht dahinter: kriechen, nie ganz stehen
  });
  it('lässt freie Fahrt neben herangefahrenen Wagen, hinter sich und weit voraus', () => {
    for (const o of [car(3.2, 12), car(0, -10), car(0, 70)]) expect(leadCap(truck, [truck, o])).toBe(Infinity);
    expect(leadCap(truck, [truck, { ...car(0, 10), towedBy: truck } as never])).toBe(Infinity);
  });
});
