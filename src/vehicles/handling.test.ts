import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SkidMarks, MARK_SEGMENTS } from '../render/skidMarks';
import { gravel, screech } from '../audio/tireSound';
import { setBonnGround } from '../bonn/region';
import { CHUNK_SIZE } from '../world/dims';
import { groundKindAt, newSlide, offroad, rollLift, stepReal, tipSpeed, tripRoll, type GroundKind, type HandlingInput, type Motion } from './handling';
import { bodyHeight, createRealDrive } from './realDrive';
import { classicSlip, markStrength } from './roadFeel';
import { VEHICLE_SPECS, Vehicle, roadConditions, type VehicleSpec } from './vehicle';

const spec = (k: keyof typeof VEHICLE_SPECS) => VEHICLE_SPECS[k] as VehicleSpec;
type In = Partial<HandlingInput>;
/** Rechnet `sec` Sekunden und liefert Endzustand, größten Schlupf und den zurückgelegten Weg. */
function sim(s: VehicleSpec, v0: number, input: In | ((t: number, m: Motion) => In), sec: number, ground: GroundKind = 'asphalt', wet = 1, dt = 1 / 60) {
  const m: Motion = { fs: v0, ls: 0, heading: 0 }, slide = newSlide();
  let slip = 0, side = 0, way = 0;
  for (let t = 0; t < sec; t += dt) {
    const i = typeof input === 'function' ? input(t, m) : input;
    stepReal(m, slide, s, { throttle: 0, steer: 0, handbrake: false, pull: Math.max(0, 1 - Math.max(0, m.fs) / s.maxSpeed), wet, ground, ...i }, dt);
    slip = Math.max(slip, slide.slip); side = Math.max(side, Math.abs(m.ls)); way += Math.hypot(m.fs, m.ls) * dt;
  }
  return { ...m, slip, side, way };
}
const ALL = Object.entries(VEHICLE_SPECS).filter(([, s]) => (s as VehicleSpec).kind !== 'boat' && (s as VehicleSpec).kind !== 'tank').map(([k]) => k as keyof typeof VEHICLE_SPECS);

describe('realistisches Fahrverhalten', () => {
  it('jedes Fahrzeug fährt an, bremst bis zum Stand und bleibt geradeaus ruhig', () => {
    for (const k of ALL) {
      const s = spec(k), go = sim(s, 0, { throttle: 1 }, 6), stop = sim(s, 20, (_, m) => ({ throttle: m.fs > 0.5 ? -1 : 0 }), 3);
      expect(go.fs, k).toBeGreaterThan(s.maxSpeed * 0.45);
      expect(Math.abs(go.heading), k).toBeLessThan(1e-6);
      expect(go.side, k).toBeLessThan(1e-6);
      expect(Math.abs(stop.fs), k).toBeLessThan(0.6);
    }
  });
  it('langsam lenkt der Wagen sauber ein, zu schnell schiebt er und rutscht', () => {
    const s = spec('sedan'), slow = sim(s, 9, (_, m) => ({ steer: 1, throttle: m.fs < 9 ? 0.4 : 0 }), 1.5), fast = sim(s, 30, { steer: 1 }, 1.5);
    expect(slow.side).toBeLessThan(1);
    expect(fast.slip).toBeGreaterThan(slow.slip);
    expect(Math.abs(fast.heading)).toBeLessThan(Math.abs(slow.heading)); // weiterer Bogen
  });
  it('auf Sand und Gras ist der Bremsweg länger und das Tempo niedriger, Geländewagen leiden weniger', () => {
    const s = spec('sedan'), way = (g: GroundKind, wet = 1) => sim(s, 20, (_, m) => ({ throttle: m.fs > 0.5 ? -1 : 0 }), 6, g, wet).way;
    expect(way('sand')).toBeGreaterThan(way('asphalt') * 1.12);
    expect(way('grass')).toBeGreaterThan(way('asphalt') * 1.08);
    expect(way('asphalt', 0.62)).toBeGreaterThan(way('asphalt') * 1.05);
    const loss = (k: keyof typeof VEHICLE_SPECS) => sim(spec(k), 0, { throttle: 1 }, 6, 'sand').fs / sim(spec(k), 0, { throttle: 1 }, 6).fs;
    expect(offroad(spec('suv'))).toBe(true);
    expect(loss('suv')).toBeGreaterThan(loss('sport') + 0.05);
  });
  it('die Handbremse lässt das Heck ausbrechen, danach fängt sich der Wagen wieder', () => {
    const s = spec('sport'), slide = sim(s, 20, (t) => ({ steer: t < 0.7 ? 1 : 0, handbrake: t < 0.7 }), 0.9), after = sim(s, 20, (t) => ({ steer: t < 0.7 ? 1 : 0, handbrake: t < 0.7 }), 4);
    expect(slide.side).toBeGreaterThan(4);
    expect(slide.slip).toBeGreaterThan(0.6);
    expect(Math.abs(after.ls)).toBeLessThan(0.5);
  });
  it('das Ergebnis hängt kaum von der Bildrate ab', () => {
    const run = (dt: number) => sim(spec('muscle'), 22, (t) => ({ steer: t < 1 ? 0.8 : 0, throttle: 0.6 }), 2, 'asphalt', 1, dt), a = run(1 / 144), b = run(1 / 30);
    expect(Math.abs(a.heading - b.heading)).toBeLessThan(0.25);
    expect(Math.abs(a.fs - b.fs)).toBeLessThan(2);
  });
  it('erkennt den Untergrund in der Stadt', () => {
    expect(groundKindAt(55, 20)).toBe('asphalt');
    expect(groundKindAt(55, 20, true)).toBe('grass');
  });
  it('in Bonn zählt der Belag der Kachel, auf Brücken und in Tunneln die Fahrbahn', () => {
    const cx = Math.floor(-8769 / CHUNK_SIZE), cz = Math.floor(1594 / CHUNK_SIZE), x = cx * CHUNK_SIZE + 10.2, z = cz * CHUNK_SIZE + 10.2, raise = new Uint8Array(496 * 496); raise[20 * 496 + 20] = 138; raise[20 * 496 + 24] = 12;
    expect(groundKindAt(x, z)).toBe('asphalt'); // Kachel noch nicht geladen
    setBonnGround(cx, cz, { h: new Float32Array(65 * 65), raise });
    expect(groundKindAt(x, z)).toBe('grass'); expect(groundKindAt(x, z, false, 0.1)).toBe('grass'); expect(groundKindAt(x + 2, z)).toBe('asphalt'); expect(groundKindAt(x + 6, z, true)).toBe('asphalt'); // Wiese, Gehweg, Fahrbahn
    expect(groundKindAt(x, z, false, 6)).toBe('asphalt'); expect(groundKindAt(x, z, false, -5)).toBe('asphalt'); setBonnGround(cx, cz, null);
  });
});

describe('Überschlag', () => {
  afterEach(() => { roadConditions.grip = 1; });
  it('hohe, schmale Wagen kippen eher; schnell genug landen sie wieder auf den Rädern', () => {
    const dims = (k: keyof typeof VEHICLE_SPECS) => ({ width: spec(k).width, height: bodyHeight(spec(k)) });
    expect(tipSpeed(dims('van'))).toBeLessThan(tipSpeed(dims('sport')));
    expect(tripRoll(3, dims('sedan'))).toBeNull();
    expect(tripRoll(-9.5, dims('sedan'))).toEqual({ turns: 0.5 });
    expect(tripRoll(18, dims('sedan'))).toEqual({ turns: 1 });
  });
  it('der Aufbau wird so angehoben, dass keine Ecke im Boden steckt', () => {
    expect(rollLift(0, 1.8, 1.4)).toBeCloseTo(0);
    expect(rollLift(Math.PI, 1.8, 1.4)).toBeCloseTo(1.4);
    expect(rollLift(Math.PI / 2, 1.8, 1.4)).toBeCloseTo(0.9);
  });
  function rolled(side: number) {
    const hits: number[] = [], real = createRealDrive({ lawn: () => false, crash: (_v, n) => hits.push(n) }), v = new Vehicle(spec('sedan'), 55, 20, 0);
    const drive = (sec: number, steer = 0, throttle = 0) => { for (let t = 0; t < sec; t += 1 / 60) v.update(1 / 60, { throttle, steer, handbrake: false, gears: true, real }, null); };
    v.vx = -side; v.vz = 6; // ls = -vx: rutscht quer
    drive(1 / 60);
    v.vx = 0; // Bordstein: die Quergeschwindigkeit bricht ein
    drive(1 / 60);
    return { v, hits, drive, unit: real };
  }
  it('seitlich angestoßen landet er auf dem Dach und lässt sich mit der Lenkung aufrichten', () => {
    const { v, hits, drive } = rolled(10);
    expect(Math.abs(v.tumble)).toBeGreaterThan(0);
    drive(3);
    expect(v.flipped).toBe(true);
    expect(Math.abs(v.group.rotation.z)).toBeGreaterThan(3);
    expect(v.group.position.y).toBeGreaterThan(1); // liegt auf dem Dach, Räder oben
    const hp = hits.length;
    expect(hp).toBeGreaterThan(1);
    drive(2, 0, 1); // Gas hilft nicht
    expect(v.speed).toBeLessThan(0.5);
    drive(2.5, 1);
    expect(v.flipped).toBe(false);
    expect(v.tumble).toBe(0);
    drive(2, 0, 1);
    expect(v.speed).toBeGreaterThan(5);
    expect(Math.abs(v.group.rotation.z)).toBeLessThan(0.1);
  });
  it('mit viel Schwung rollt er einmal ganz herum und steht wieder', () => {
    const { v, drive } = rolled(19);
    drive(2.5);
    expect(v.flipped).toBe(false);
    expect(v.tumble).toBe(0);
  });
  it('steigt der Fahrer mitten im Überschlag aus, bleibt der Wagen nicht hochkant stehen', () => {
    for (const t of [0.15, 0.4, 0.7, 1]) {
      const { v, drive, unit } = rolled(12);
      drive(t);
      expect(v.rolling).toBe(true);
      unit.settle(v);
      expect(v.rolling).toBe(false);
      expect([0, Math.PI]).toContain(Math.abs(v.tumble));
      expect(v.flipped).toBe(v.tumble !== 0);
      drive(0.1); // die Rolle läuft nicht weiter
      expect(v.rolling).toBe(false);
    }
  });
  it('leichtes Anstoßen kippt nicht', () => {
    const { v, drive } = rolled(4);
    drive(1);
    expect(v.tumble).toBe(0);
  });
});

describe('Spuren und Reifenton', () => {
  it('klassisch: Handbremse, Vollbremsung und seitliches Rutschen zeichnen, Geradeausfahrt nicht', () => {
    expect(classicSlip(15, 0, { throttle: 1, handbrake: false })).toBe(0);
    expect(classicSlip(15, 0, { throttle: 0, handbrake: true })).toBeGreaterThan(0.5);
    expect(classicSlip(15, 0, { throttle: -1, handbrake: false })).toBeGreaterThan(0.3);
    expect(classicSlip(15, 5, { throttle: 0, handbrake: false })).toBeGreaterThan(0.5);
    expect(markStrength(false, 0, 20, 1)).toBe(0);
    expect(markStrength(true, 0, 20, 1)).toBeGreaterThan(0.2); // weicher Boden: immer
    expect(markStrength(false, 0.8, 20, 0.62)).toBeLessThan(markStrength(false, 0.8, 20, 1));
  });
  it('der Ringpuffer überschreibt die ältesten Stücke und reißt bei Versatz ab', () => {
    const scene = new THREE.Scene(), m = new SkidMarks(scene);
    for (let i = 0; i < 20; i++) m.wheel(0, i * 0.5, 0, 0, 1, 0, 0.2, 0.6, 0x111111);
    expect(m.count).toBe(19);
    m.wheel(0, 100, 0, 0, 1, 0, 0.2, 0.6, 0x111111); // versetzt: kein Strich quer durch die Stadt
    expect(m.count).toBe(19);
    for (let i = 0; i < MARK_SEGMENTS + 50; i++) m.wheel(1, i * 0.5, 0, 5, 1, 0, 0.2, 0.6, 0x111111);
    expect(m.count).toBe(MARK_SEGMENTS);
    const c = m.mesh.geometry.attributes.color.array as Float32Array;
    expect([...c].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
  });
  it('Quietschen nur bei Schlupf, nass leiser; Knirschen wächst mit dem Tempo', () => {
    expect(screech(0.05, 1)).toBe(0);
    expect(screech(0.8, 0.62)).toBeLessThan(screech(0.8, 1));
    expect(gravel(20, 0)).toBeGreaterThan(gravel(5, 0));
  });
});
