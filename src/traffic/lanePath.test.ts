import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { segmentFrom } from '../world/network';
import { hasRoundabout } from '../world/city';
import { overpassAxis, overpassHeight } from '../world/overpass';
import { junctionPath, rightRadius } from './lanePath';
import { pathsCross, yieldTo } from './rightOfWay';
import { TRAM_SEGS, tramArc, tramPoint, tramState } from '../world/tramRoute';
import { roadHazards } from './obstacleAvoid';
import { DIRS, TrafficAI, cellIndex, exitsAt, intersectionCenter, laneTo, left, right } from './trafficAI';
import { driveRoute, type RouteState } from './autodrive';
import { TrafficManager, mustClear } from './trafficManager';

beforeEach(() => { let s = 7; vi.spyOn(Math, 'random').mockImplementation(() => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }); });
afterEach(() => { vi.restoreAllMocks(); roadHazards.clear(); tramState.list = []; });

/** Überstand (m) der weitesten Wagenecke über den Fahrbahnrand: `kerb` Gehweg (7 m), `edge` Rand der jeweiligen Straße. */
function overhang(v: Vehicle) {
  let kerb = -9, edge = -9;
  const s = Math.sin(v.heading), c = Math.cos(v.heading), L = v.spec.length / 2, W = v.spec.width / 2;
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    const x = v.x + s * L * e + c * W * f, z = v.z + c * L * e - s * W * f, [i, j] = cellIndex({ x, z }), m = intersectionCenter(i, j), ox = x - m.x, oz = z - m.z;
    const ax = Math.abs(ox), az = Math.abs(oz);
    if (ax <= 7 && az <= 7) continue;
    kerb = Math.max(kerb, Math.min(ax, az) - 7);
    const half = segmentFrom(i, j, ax > az ? Math.sign(ox) : 0, ax > az ? 0 : Math.sign(oz)).type === 'main' ? 7 : 4.5;
    edge = Math.max(edge, Math.min(ax, az) - half);
  }
  return { kerb, edge };
}

describe('Fahrlinie des KI-Verkehrs', () => {
  for (const name of ['sedan', 'van', 'truck', 'bus', 'coach', 'bike'] as const) it(`${name}: bleibt in jeder Kurve und auf jeder Straße auf der Fahrbahn`, () => {
    let kerb = 0, edge = 0, n = 0, dist = 0;
    for (const [i, j] of [[1, 1], [0, 0], [-4, 2]] as const) for (const d of DIRS) {
      const c = intersectionCenter(i, j), o = laneTo(c, d);
      const v = new Vehicle(VEHICLE_SPECS[name], c.x - d.dx * 30 + o.x, c.z - d.dz * 30 + o.z, Math.atan2(d.dx, d.dz)), ai = new TrafficAI(v, c, d, 12);
      for (let k = 0; k < 60 * 20; k++) {
        const x = v.x, z = v.z;
        ai.step(1 / 20, null, [], []);
        dist += Math.hypot(v.x - x, v.z - z);
        const h = overhang(v); n++;
        if (h.kerb > 0.05) kerb++;
        if (h.edge > 0.35) edge++;
      }
    }
    expect(dist / (12 * 60)).toBeGreaterThan(4); // fährt dabei auch wirklich (m/s im Mittel)
    expect(kerb).toBe(0);
    expect(edge / n).toBeLessThan(0.035); // schmale Straßen: Randstreifen höchstens kurz in Kurven
  });

  it('auf gerader Strecke fährt der Wagen genau auf der Spurmitte, auch nach einem Versatz', () => {
    const c = intersectionCenter(2, 1), d = { dx: 0, dz: 1 }, o = laneTo(c, d), v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x + 1.5, c.z - 55, 0.15);
    const ai = new TrafficAI(v, c, d, 9);
    while (v.z < c.z - 14) ai.step(1 / 30, null, [], []);
    expect(Math.abs(v.x - c.x - o.x)).toBeLessThan(0.15);
  });

  it('Kreisverkehr: der Weg führt um die Mittelinsel herum, rechts an ihr vorbei', () => {
    const c = { x: 0, z: 0 };
    for (const d of DIRS) for (const e of [d, left(d)]) {
      for (const p of junctionPath(c, d, e, 2.25, 2.25, 1.9, 4.4, true)) expect(Math.hypot(p.x, p.z)).toBeGreaterThan(5);
    }
    let found = 0;
    for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) if (hasRoundabout(i, j)) found++;
    expect(found).toBeGreaterThan(0);
  });

  it('Rechtskurve: kein Fahrzeug schneidet die Gehwegecke', () => {
    for (const s of Object.values(VEHICLE_SPECS)) for (const a of [2.25, 3.5]) for (const b of [2.25, 3.5]) {
      const R = rightRadius(a, b, s.width, s.length);
      expect(R - Math.hypot(Math.max(0, a + R - 7), Math.max(0, b + R - 7)) - s.width / 2, `${s.name} ${a} ${b}`).toBeGreaterThan(0);
    }
  });

  it('auf Überführungen wird nicht abgebogen, und dort eingesetzte Wagen stehen oben', () => {
    let found = 0;
    for (let i = -14; i < 14; i++) for (let j = -14; j < 14; j++) {
      const axis = overpassAxis(i, j);
      if (!axis) continue;
      found++;
      for (const d of DIRS) expect(exitsAt(i, j, d)).toEqual([d]);
      const d = axis === 'x' ? DIRS[0] : DIRS[2], c = intersectionCenter(i, j), v = new Vehicle(VEHICLE_SPECS.sedan, c.x + d.dx * 8 - d.dz * 3.5, c.z + d.dz * 8 + d.dx * 3.5, Math.atan2(d.dx, d.dz));
      new TrafficAI(v, intersectionCenter(i + d.dx, j + d.dz), d);
      expect(v.group.position.y).toBeCloseTo(overpassHeight(v.x, v.z), 1);
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('Einsatzwagen auf der Route', () => {
  for (const name of ['sedan', 'van', 'firetruck'] as const) it(`${name}: kommt an, ohne über Gehwegecken zu fahren`, () => {
    let kerb = 0, n = 0, time = 0, runs = 0;
    for (const [a, b] of [[[-4, 1], [1, -3]], [[2, 2], [-3, -2]], [[0, -4], [4, 1]], [[-2, 3], [3, 0]], [[3, 3], [-1, -1]]] as const) for (const d of DIRS) {
      const c = intersectionCenter(a[0], a[1]), t = intersectionCenter(b[0], b[1]), o = laneTo(c, d);
      if (segmentFrom(a[0] - d.dx, a[1] - d.dz, d.dx, d.dz).type !== 'main') continue;
      const v = new Vehicle(VEHICLE_SPECS[name], c.x - d.dx * 30 + o.x, c.z - d.dz * 30 + o.z, Math.atan2(d.dx, d.dz)), st: RouteState = { reverseT: 0, stuckT: 0, side: 0 };
      let s = 0;
      for (; s < 120 && driveRoute(v, st, t.x, t.z, 8, 0.05, null) > 12; s += 0.05) { n++; if (Math.hypot(v.x - t.x, v.z - t.z) > 30 && overhang(v).kerb > 0.1) kerb++; }
      expect(s, `${a} nach ${b}`).toBeLessThan(90);
      time += s; runs++;
    }
    expect(runs).toBeGreaterThan(6);
    expect(kerb / n, `Schnitt ${(time / runs).toFixed(1)} s`).toBeLessThan(0.005);
  });
});

describe('Vorfahrt', () => {
  const N = { dx: 0, dz: 1 };
  it('rechts vor links, Hauptstraße vor Nebenstraße, Linksabbieger wartet auf Gegenverkehr', () => {
    const fromRight = left(N), fromLeft = right(N), opposite = { dx: 0, dz: -1 }; // wer von rechts kommt, fährt nach links
    expect(yieldTo(1, 1, N, N, fromRight, fromRight)).toBe('equal');
    expect(yieldTo(1, 1, N, N, fromLeft, fromLeft)).toBeNull();
    expect(yieldTo(1, 0, N, N, fromLeft, fromLeft)).toBe('road'); // Linie j = 0 ist Hauptstraße
    expect(yieldTo(0, 1, N, N, fromRight, fromRight)).toBeNull(); // ich bin auf der Hauptstraße
    expect(yieldTo(0, 0, N, left(N), opposite, opposite)).toBe('equal');
    expect(yieldTo(0, 0, N, N, opposite, opposite)).toBeNull();
    expect(pathsCross(N, right(N), opposite, opposite)).toBe(false);
  });

  it('ein Wagen von der Nebenstraße lässt den Verkehr auf der Hauptstraße durch', () => {
    const c = intersectionCenter(1, 0), o = laneTo(c, N), e = { dx: 1, dz: 0 }, oe = laneTo(c, e);
    const v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 30, 0), m = new Vehicle(VEHICLE_SPECS.sedan, c.x - 45 + oe.x, c.z + oe.z, Math.PI / 2);
    m.vx = 12;
    const a = new TrafficAI(v, c, N, 12), b = new TrafficAI(m, c, e, 13), all = [v, m];
    let first = '', near = Infinity;
    for (let k = 0; k < 20 * 14; k++) {
      a.step(0.05, null, all, []); b.step(0.05, null, all, []);
      near = Math.min(near, Math.hypot(v.x - m.x, v.z - m.z));
      if (!first && Math.hypot(m.x - c.x, m.z - c.z) < 8) first = 'main';
      if (!first && Math.abs(v.z - c.z) < 5) first = 'side';
    }
    expect(first).toBe('main');
    expect(near).toBeGreaterThan(3);
    expect(Math.hypot(v.x - c.x, v.z - c.z)).toBeGreaterThan(10); // und fährt danach selbst weiter
  });
});

describe('Verkehrslagen', () => {
  const c = intersectionCenter(3, 1), d = { dx: 0, dz: 1 }, o = laneTo(c, d); // Hauptstraße i = 3
  const run = (ai: TrafficAI, others: Vehicle[], seconds: number, each?: () => void) => { for (let k = 0; k < seconds * 20; k++) { ai.step(0.05, null, others, []); each?.(); } };

  it('fährt an einem Wrack vorbei, ohne es zu berühren, und kehrt in die Spur zurück', () => {
    const side = intersectionCenter(2, 1), s = laneTo(side, d);
    const v = new Vehicle(VEHICLE_SPECS.sedan, side.x + s.x, side.z - 55, 0), w = new Vehicle(VEHICLE_SPECS.sedan, side.x + s.x, side.z - 34, 0.2);
    w.wrecked = true;
    const ai = new TrafficAI(v, side, d, 11); let near = Infinity, back = Infinity;
    run(ai, [v, w], 14, () => { if (v.z < side.z - 13) { near = Math.min(near, Math.hypot(v.x - w.x, v.z - w.z)); back = Math.abs(v.x - side.x - s.x); } });
    expect(near).toBeGreaterThan(1.9);
    expect(back).toBeLessThan(0.8);
    expect(Math.hypot(v.x - side.x, v.z - side.z)).toBeLessThan(70);
    expect(v.z).toBeGreaterThan(w.z + 10);
  });

  it('wartet hinter dem Wrack, solange Gegenverkehr kommt', () => {
    const side = intersectionCenter(2, 1), s = laneTo(side, d);
    const v = new Vehicle(VEHICLE_SPECS.sedan, side.x + s.x, side.z - 55, 0), w = new Vehicle(VEHICLE_SPECS.sedan, side.x + s.x, side.z - 34, 0);
    w.wrecked = true;
    const g = new Vehicle(VEHICLE_SPECS.sedan, side.x - s.x, side.z + 8, Math.PI); g.vz = -8;
    const ai = new TrafficAI(v, side, d, 11); let crossed = false;
    run(ai, [v, w, g], 5, () => { g.z -= 0.4; if (g.z > v.z && v.x - side.x > -0.9 && v.z < side.z - 14) crossed = true; });
    expect(crossed).toBe(false);
  });

  it('wendet vor einer Absperrung über die ganze Straße und fährt zurück', () => {
    const side = intersectionCenter(2, 1), s = laneTo(side, d);
    roadHazards.set({}, Array.from({ length: 12 }, (_, k) => ({ x: side.x - 6.6 + k * 1.2, z: side.z - 22, r: 0.6 })));
    const v = new Vehicle(VEHICLE_SPECS.sedan, side.x + s.x, side.z - 52, 0), ai = new TrafficAI(v, side, d, 11);
    let passed = false, kerb = -9;
    run(ai, [v], 30, () => { if (v.z > side.z - 21 && Math.abs(v.x - side.x) < 7) passed = true; kerb = Math.max(kerb, overhang(v).kerb); });
    expect(passed).toBe(false);
    expect(kerb).toBeLessThan(0.6);
    expect(v.z).toBeLessThan(side.z - 55); // ist in die Gegenrichtung davongefahren
  });

  it('fährt für Blaulicht rechts ran, bleibt auf der Fahrbahn und fährt danach weiter', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, c.x + o.x, c.z - 58, 0), ai = new TrafficAI(v, c, d, 12);
    v.vz = 10;
    run(ai, [v], 4, () => { ai.yieldT = 1.4; });
    expect(v.speed).toBeLessThan(0.5);
    expect(v.x - c.x).toBeLessThan(o.x - 0.8); // nach rechts (Richtung -x) ausgewichen
    expect(overhang(v).kerb).toBeLessThan(0);
    ai.yieldT = 0;
    run(ai, [v], 4);
    expect(v.speed).toBeGreaterThan(3);
  });

  it('Blaulicht zählt nur auf derselben Straße oder kurz vor derselben Kreuzung und nur beim Herankommen', () => {
    const e = (x: number, z: number, vz: number, vx = 0) => ({ x, z, vx, vz, speed: Math.hypot(vx, vz) });
    expect(mustClear({ x: 0, z: 0 }, d, e(0, -30, 15))).toBe(true);
    expect(mustClear({ x: 0, z: 0 }, d, e(0, 30, 15))).toBe(false); // schon vorbei
    expect(mustClear({ x: 0, z: 0 }, d, e(-30, 35, 0, 15))).toBe(false); // Querstraße weit voraus
    expect(mustClear({ x: 0, z: 0 }, d, e(-25, 20, 0, 15))).toBe(true);
  });

  it('im laufenden Verkehr bleiben die Wagen in der Spur und rammen sich nicht', () => {
    const vehicles: Vehicle[] = [], tm = new TrafficManager(new THREE.Scene(), vehicles, 14);
    let n = 0, off = 0, overlap = 0;
    for (let k = 0; k < 20 * 90; k++) {
      tm.update(0.05, 0, 0, null, []);
      if (k % 10) continue;
      for (const a of vehicles) {
        if (a.staged) continue;
        n++;
        if (overhang(a).kerb > 0.1) off++;
        for (const b of vehicles) if (a !== b && !b.staged && Math.hypot(a.x - b.x, a.z - b.z) < 1.8) overlap++;
      }
    }
    expect(n).toBeGreaterThan(1000);
    expect(off).toBe(0);
    expect(overlap / n).toBeLessThan(0.002);
  }, 60_000);
});

describe('Straßenbahn hat Vorfahrt', () => {
  it('Bogenlänge und Lage passen zusammen', () => {
    for (let q = 3; q < 1500; q += 37) { const p = tramPoint(q), a = tramArc(p.x, p.z); expect(a.d).toBeLessThan(0.01); expect(a.s).toBeCloseTo(q, 1); }
  });

  /** Kreuzung einer Nebenstraße mit dem Gleis; der Wagen kommt quer, `lead` = Abstand der Bahnspitze vor dem Übergang. */
  const cross = (lead: number, speed: number) => {
    const g = TRAM_SEGS.find((q) => q.kind === 'line' && q.len > 180)!;
    if (g.kind !== 'line') throw new Error('keine Gerade');
    const c = (() => { for (let t = 60; t < g.len - 40; t += 1) { const x = g.ax + g.dx * t, z = g.az + g.dz * t, [i, j] = cellIndex({ x, z }), m = intersectionCenter(i, j); if (Math.hypot(m.x - x, m.z - z) < 1 && segmentFrom(i - g.dz, j - g.dx, g.dz, g.dx).type !== 'closed' && segmentFrom(i, j, g.dz, g.dx).type !== 'closed' && !overpassAxis(i, j)) return m; } throw new Error('keine Kreuzung'); })();
    const d = { dx: Math.abs(g.dz), dz: Math.abs(g.dx) }, o = laneTo(c, d), v = new Vehicle(VEHICLE_SPECS.sedan, c.x - d.dx * 26 + o.x, c.z - d.dz * 26 + o.z, Math.atan2(d.dx, d.dz)), ai = new TrafficAI(v, c, d, 11);
    Object.assign(ai, { d2: d, queue: junctionPath(c, d, d, 2.25, 2.25, v.spec.width, v.spec.length) });
    let s = tramArc(c.x, c.z).s - lead, passed = -1, near = Infinity;
    for (let k = 0; k < 20 * 14; k++) {
      s += speed * 0.05; tramState.list = [{ s, speed }];
      ai.step(0.05, null, [v], []);
      for (let q = 0; q < 27; q += 1.5) { const p = tramPoint(s - q); near = Math.min(near, Math.hypot(p.x - v.x, p.z - v.z)); }
      if (passed < 0 && (v.x - c.x) * d.dx + (v.z - c.z) * d.dz > 5) passed = k * 0.05;
    }
    return { passed, near };
  };
  it('wartet, bis die Bahn durch ist, und fährt dann weiter', () => {
    for (const lead of [20, 30, 40, 50]) { const r = cross(lead, 9); expect(r.near, `${lead} m`).toBeGreaterThan(3); expect(r.passed).toBeGreaterThan(0); }
  });
  it('stehende Bahn an der Haltestelle hält niemanden auf', () => {
    expect(cross(40, 0).passed).toBeLessThan(cross(30, 9).passed);
  });
});
