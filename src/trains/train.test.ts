import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SAFE_GAP, TrainSystem, safeSpeed } from './train';
import { CELL, BLOCK } from '../world/dims';
import { RAIL_I0, RAIL_I1, RAIL_J, RAIL_Z, RAIL2_DZ, STATIONS, crossingAt, gapX, railState, railStopDistance, stationX } from '../world/rail';
import { generateChunk } from '../world/city';

describe('Bahnstrecke', () => {
  it('Gleisblöcke sind frei von Gebäuden, außer dem Bahnhofsgebäude, und tragen Schienen', () => {
    for (const cx of [-1, 0, 1]) {
      const d = generateChunk(cx, Math.floor(RAIL_Z / (CELL * 4)));
      for (let a = 0; a < 4; a++) {
        const i = cx * 4 + a, bx = i * CELL, bz = RAIL_J * CELL;
        const st = STATIONS.find((s) => s.i === i);
        const inRow = d.buildings.filter((b) => b.x > bx && b.x < bx + BLOCK && b.z > bz && b.z < bz + BLOCK);
        expect(inRow.length).toBe(st ? (st.name === 'Hauptbahnhof' ? 3 : 1) : 0);
        expect(d.props.some((p) => Math.abs(p.z - (RAIL_Z - 0.72)) < 0.01 && p.x > bx && p.x < bx + BLOCK)).toBe(true);
      }
    }
  });
  it('Bahnübergang: Haltelinie nur bei geschlossener Schranke, nur für Nord-Süd-Verkehr', () => {
    const k = 0, x = gapX(k);
    expect(railStopDistance(x, RAIL_Z - 40, 0, 1)).toBeNull();
    railState.closed.add(k);
    const d = railStopDistance(x, RAIL_Z - 40, 0, 1)!;
    expect(d).toBeGreaterThan(20);
    expect(railStopDistance(x, RAIL_Z + 50, 0, -1)).toBeGreaterThan(20);
    expect(railStopDistance(x, RAIL_Z - 3, 0, 1)).toBeNull(); // schon hinter der Haltelinie
    expect(railStopDistance(x, RAIL_Z - 40, 1, 0)).toBeNull();
    railState.closed.clear();
    expect(crossingAt(x, RAIL_Z)).toBe(0);
    expect(crossingAt(x + 40, RAIL_Z)).toBeNull();
  });
});

describe('Zug', () => {
  it('hält am Bahnhof, fährt zum nächsten, wendet am Ende und schließt davor den Bahnübergang', () => {
    const t = new TrainSystem(new THREE.Scene());
    expect(t.x).toBe(stationX(STATIONS[1]));
    const visited = new Set<number>();
    let closedSeen = false, maxX = -Infinity, minX = Infinity;
    for (let i = 0; i < 20000; i++) {
      t.update(0.1, 0, 0, 0);
      if (t.atStation) visited.add(t.target);
      if (railState.closed.size > 0) closedSeen = true;
      maxX = Math.max(maxX, t.x); minX = Math.min(minX, t.x);
    }
    expect([...visited].sort()).toEqual([0, 1, 2]);
    expect(closedSeen).toBe(true);
    expect(maxX).toBeLessThanOrEqual(stationX(STATIONS[2]) + 1);
    expect(minX).toBeGreaterThanOrEqual(stationX(STATIONS[0]) - 1);
    expect(RAIL_I0).toBeLessThan(STATIONS[0].i);
    expect(RAIL_I1).toBeGreaterThanOrEqual(STATIONS[2].i);
  });
  it('schiebt Fahrzeuge aus dem Zug heraus und meldet einen Aufprall', () => {
    const t = new TrainSystem(new THREE.Scene(), 1) // Gleis 2: bleibt auf seinem Gleis (die S1 steht am Marktplatz auf Gleis 2, am Hbf auf Gleis 1);
    const v = { x: t.x, z: RAIL_Z + RAIL2_DZ + 0.3, vx: 0, vz: 0, lastImpact: 0, spec: { width: 2, length: 4.4 } } as never as import('../vehicles/vehicle').Vehicle;
    t.collide([v], null, () => {});
    expect(Math.abs(v.z - RAIL_Z - RAIL2_DZ)).toBeGreaterThan(2);
    const foot = { x: t.x, z: RAIL_Z + RAIL2_DZ };
    let hit = false;
    t.collide([], foot, () => { hit = true; });
    expect(hit).toBe(true);
    expect(Math.abs(foot.z - RAIL_Z - RAIL2_DZ)).toBeGreaterThan(1.5);
  });
});

describe('Blocksicherung', () => {
  it('ein Zug bleibt mit Sicherheitsabstand hinter einem stehenden Zug auf demselben Gleis', () => {
    const a = new TrainSystem(new THREE.Scene()), b = new TrainSystem(new THREE.Scene());
    const x0 = a.x;
    b.x = a.x + 300; b.dwell = 1e9; b.update(0.1, 0, 0, 0);
    a.peers = [b, a];
    let minRoom = Infinity;
    for (let i = 0; i < 4000; i++) { a.update(0.1, 0, 0, 0); minRoom = Math.min(minRoom, a.roomAhead()); }
    expect(minRoom).toBeGreaterThan(SAFE_GAP - 2);
    expect(a.speed).toBeLessThan(0.1);
    expect(a.x).toBeGreaterThan(x0 + 100); // er ist wirklich vorgefahren
  });
  it('ohne Zug im Weg gilt kein Tempolimit, und der Bremsweg reicht bis zum Abstand', () => {
    expect(safeSpeed(Infinity)).toBe(Infinity);
    const v = safeSpeed(SAFE_GAP + 100);
    expect(v * v / (2 * 0.95)).toBeCloseTo(100, 0);
    expect(safeSpeed(SAFE_GAP - 5)).toBe(0);
  });
});

describe('Zugführer-Modus', () => {
  it('Gas beschleunigt, Bremse hält an, Prellbock begrenzt, Abgeben setzt den Fahrplan fort', () => {
    const t = new TrainSystem(new THREE.Scene(), 1, 2); // S2: Hauptbahnhof bis Ostbahnhof (Prellbock im Osten)
    t.dwell = 0; t.manual = true;
    t.input = 1;
    for (let i = 0; i < 100; i++) t.update(0.1, 0, 0, 0);
    expect(t.speed).toBeGreaterThan(8);
    t.input = -1;
    for (let i = 0; i < 400; i++) t.update(0.1, 0, 0, 0);
    expect(t.speed).toBe(0);
    t.input = 1; t.dir = 1;
    for (let i = 0; i < 6000; i++) t.update(0.1, 0, 0, 0);
    expect(t.x).toBeLessThanOrEqual(stationX(STATIONS[STATIONS.length - 1]) + 0.6);
    t.input = -1;
    for (let i = 0; i < 300; i++) t.update(0.1, 0, 0, 0);
    t.releaseManual();
    expect(t.manual).toBe(false);
    expect(t.atStation?.name).toBe('Ostbahnhof');
    expect(t.dwell).toBeGreaterThan(0);
  });
});

import { pedMustWaitForTrain, RAIL_Z as RZ } from '../world/rail';
describe('Fußgänger und Zug', () => {
  const car = [{ x: 100, z: RZ, hl: 10 }];
  it('wartet vor einem stehenden Wagen, geht aber nicht davon weg', () => {
    expect(pedMustWaitForTrain(100, RZ - 4, 1, car, 0)).toBe(true); // zum Gleis hin
    expect(pedMustWaitForTrain(100, RZ - 4, -1, car, 0)).toBe(false); // vom Gleis weg
    expect(pedMustWaitForTrain(100, RZ - 1.5, 1, car, 0)).toBe(false); // schon auf dem Band
    expect(pedMustWaitForTrain(100, RZ - 20, 1, car, 0)).toBe(false); // noch weit weg
  });
  it('neben dem Zug darf man queren, vor einem nahenden Zug nicht', () => {
    expect(pedMustWaitForTrain(140, RZ + 3, -1, car, 0)).toBe(false); // 30 m neben dem Wagen, Zug steht
    expect(pedMustWaitForTrain(130, RZ + 3, -1, car, 12)).toBe(true); // fährt: in drei Sekunden da
    expect(pedMustWaitForTrain(230, RZ + 3, -1, car, 12)).toBe(false); // weit genug weg
  });
  it('ohne Zug nie warten', () => {
    expect(pedMustWaitForTrain(100, RZ - 5, 1, [], 0)).toBe(false);
  });
});

import { TRACK_ZS, platformZ } from '../world/rail';
describe('Drittes Gleis', () => {
  it('Schienen aller drei Gleise liegen in der Bahnreihe, die Haltelinie von Süden dahinter', () => {
    const d = generateChunk(-1, Math.floor(RAIL_Z / (CELL * 4)));
    expect(TRACK_ZS).toHaveLength(3);
    for (const z of TRACK_ZS) expect(d.props.some((p) => Math.abs(p.z - (z - 0.72)) < 0.01)).toBe(true);
    const x = gapX(0);
    railState.closed.add(0);
    expect(railStopDistance(x, TRACK_ZS[2] + 4, 0, -1)).toBeNull();
    expect(railStopDistance(x, TRACK_ZS[2] + 20, 0, -1)).toBeGreaterThan(5);
    railState.closed.clear();
    expect(crossingAt(x, TRACK_ZS[2])).toBe(0);
  });
  it('Zug 3 fährt auf dem dritten Gleis und hat seinen eigenen Bahnsteig', () => {
    const t = new TrainSystem(new THREE.Scene(), 2, 0);
    expect(t.cars.every((c) => c.z === TRACK_ZS[2] && c.track === 2)).toBe(true);
    expect(platformZ(2)).toBeGreaterThan(TRACK_ZS[1] + 2);
    expect(platformZ(2)).toBeLessThan(TRACK_ZS[2] - 2);
    expect(platformZ(0)).toBeLessThan(TRACK_ZS[1] - 2);
  });
});

import { boardableCar } from './train';
describe('Gleisfeld mit drei Gleisen', () => {
  const fast = [{ x: 100, z: TRACK_ZS[2], hl: 7, speed: 28, dir: 1 }];
  it('wartet zwischen den Gleisen vor dem dritten, auch wenn er das Feld schon betreten hat', () => {
    expect(pedMustWaitForTrain(250, TRACK_ZS[2] - 3, 1, fast, 28)).toBe(true); // Zug kommt in 5 s
    expect(pedMustWaitForTrain(250, TRACK_ZS[1] - 3, 1, fast, 28)).toBe(false); // vor Gleis 2 fährt nichts
    expect(pedMustWaitForTrain(40, TRACK_ZS[2] - 3, 1, fast, 28)).toBe(false); // Zug ist schon vorbei
    const halt = [{ ...fast[0], speed: 0 }];
    expect(pedMustWaitForTrain(125, TRACK_ZS[2] - 3, 1, halt, 0)).toBe(true); // 18 m vor dem haltenden Zug: er kann anfahren
    expect(pedMustWaitForTrain(250, TRACK_ZS[2] - 1, 1, fast, 28)).toBe(false); // schon auf dem Gleis: weitergehen
  });
  it('am Mittelbahnsteig steigt man in den näheren Zug ein', () => {
    const a = new TrainSystem(new THREE.Scene(), 1, 2), b = new TrainSystem(new THREE.Scene(), 2, 2);
    const x = a.cars[1].x;
    expect(boardableCar([a, b], x, platformZ(2) + 1)!.track).toBe(2);
    expect(boardableCar([a, b], x, platformZ(2) - 1)!.track).toBe(1);
  });
  it('keine Bushaltestelle liegt auf einem Bahnübergang', () => {
    for (let cx = -4; cx <= 3; cx++) for (const s of generateChunk(cx, Math.floor(RAIL_Z / (CELL * 4))).busStops) {
      if (s.dz !== 0) expect(s.z < RAIL_Z - 12 || s.z > TRACK_ZS[2] + 12, `Halt ${s.x},${s.z}`).toBe(true);
    }
  });
});

describe('Fahrkurve', () => {
  it('Zug fährt ruckfrei an, hält genau am Bahnsteigpunkt und gibt Türsignale', () => {
    const t = new TrainSystem(new THREE.Scene());
    const doors: boolean[] = [];
    t.onDoors = (open) => doors.push(open);
    let prev = 0, maxJump = 0, arrived = false, stopDelta = 99;
    for (let i = 0; i < 20000 && !(arrived && doors.length >= 2); i++) {
      t.update(0.05, 0, 0, 0);
      maxJump = Math.max(maxJump, Math.abs(t.speed - prev) / 0.05 - 0); // Beschleunigung m/s²
      prev = t.speed;
      if (!arrived && t.atStation) { arrived = true; stopDelta = Math.abs(t.x - stationX(STATIONS[t.target])); }
    }
    expect(arrived).toBe(true);
    expect(stopDelta).toBeLessThan(0.2);
    expect(maxJump).toBeLessThan(1.45); // nie über der Höchstverzögerung (1,3) plus Abtastfehler
    expect(doors.slice(0, 2)).toEqual([true, false]);
  });
  it('Beschleunigung ändert sich nur stetig (kein Stoß beim Anfahren und Bremsen)', () => {
    const t = new TrainSystem(new THREE.Scene());
    let prevV = 0, prevA = 0, maxStep = 0, n = 0;
    for (let i = 0; i < 6000; i++) {
      t.update(0.05, 0, 0, 0);
      const a = (t.speed - prevV) / 0.05;
      if (i > 2) maxStep = Math.max(maxStep, Math.abs(a - prevA));
      prevV = t.speed; prevA = a; n++;
    }
    expect(n).toBeGreaterThan(0);
    expect(maxStep).toBeLessThan(0.3); // Ruck 0,9 m/s³ = 0,045 m/s² je Bild; Rest ist das Auslaufen am Halt
  });
});
