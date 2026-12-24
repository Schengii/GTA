import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BLOCK_AFTER, SignalBox, signalSpeed, type TrackThing } from './signalBox';
import { TrainSystem } from './train';
import { HUB, RAIL_Z, STATIONS, boardSide, stationX } from '../world/rail';
import { PaxFlow } from './paxFlow';

const thing = (x: number, z = RAIL_Z, speed = 0): TrackThing => ({ x, z, hw: 1, speed, ref: {} });

describe('Stellwerk', () => {
  it('stehendes Fahrzeug sperrt nach kurzer Zeit, querende und entfernte nicht', () => {
    const box = new SignalBox(), s = box.signals.findIndex((q) => q.track === 0 && q.dir === 1 && q.kind === 'entry' && q.station === 2);
    const x = box.signals[s].x + 15, on = thing(x);
    const run = (t: TrackThing, sec: number) => { for (let k = 0; k < sec / 0.1; k++) box.update(0.1, [], [t]); return box.aspects[s]; };
    expect(run(thing(x, RAIL_Z, 6), 5)).toBe('fahrt');
    expect(run(thing(x, RAIL_Z - 8), 5)).toBe('fahrt');
    expect(run(on, BLOCK_AFTER - 0.5)).toBe('fahrt');
    expect(run(on, 1.5)).toBe('halt');
    const a = box.ahead(0, 1, box.signals[s].x - 80);
    expect(a.room).toBeCloseTo(80); expect(a.block?.ref).toBe(on.ref);
    box.update(0.1, [], []);
    expect(box.aspects[s]).toBe('fahrt');
  });
  it('Höchsttempo sinkt bis zum Signal auf null', () => {
    expect(signalSpeed(Infinity)).toBe(Infinity); expect(signalSpeed(4)).toBe(0); expect(signalSpeed(100)).toBeGreaterThan(signalSpeed(50));
  });
  it('Zug hält vor Rot, fährt bei Grün weiter und kommt am nächsten Bahnhof an', () => {
    const scene = new THREE.Scene(), t = new TrainSystem(scene, 0, HUB), box = new SignalBox(), said: string[] = [];
    t.onAnnounce = (s) => said.push(s);
    // Hindernis hinter dem Einfahrsignal des nächsten Halts
    t.dwell = 0.1; t.update(0.1, 0, 0, 0);
    const to = t.target, dir = t.dir, sig = box.signals.find((q) => q.track === 0 && q.dir === dir && q.kind === 'entry' && q.station === to)!, wreck = thing(sig.x + dir * 30);
    const step = (things: TrackThing[]) => { box.update(0.1, [t.signalTrain()], things); t.obey(box); t.update(0.1, t.x, RAIL_Z, 0); };
    for (let k = 0; k < 1500; k++) { step([wreck]); expect((sig.x - t.front()) * dir).toBeGreaterThan(0); }
    expect(t.speed).toBeLessThan(0.3); expect((sig.x - t.front()) * dir).toBeLessThan(14);
    expect(said.some((s) => s.includes('ROTEM SIGNAL'))).toBe(true);
    for (let k = 0; k < 900 && t.atStation !== STATIONS[to]; k++) step([]);
    expect(t.atStation).toBe(STATIONS[to]);
  });
  it('Ausfahrt gesperrt: der Zug wartet mit offenen Türen', () => {
    const t = new TrainSystem(new THREE.Scene(), 0, HUB), box = new SignalBox();
    const dir = t.departDir, wreck = thing(t.front(dir) + dir * 30);
    const step = (things: TrackThing[]) => { box.update(0.1, [t.signalTrain()], things); t.obey(box); t.update(0.1, t.x, RAIL_Z, 0); };
    for (let k = 0; k < 600; k++) step([wreck]);
    expect(t.atStation).toBe(STATIONS[HUB]); expect(t.doors).toBe(1);
    for (let k = 0; k < 150; k++) step([]);
    expect(t.speed).toBeGreaterThan(1); expect(t.doors).toBe(0);
  });
  it('Türen gehen nur auf der Bahnsteigseite auf', () => {
    for (const i of [HUB, 1]) {
      const t = new TrainSystem(new THREE.Scene(), 0, i);
      for (let k = 0; k < 40; k++) { t.dwell = 10; t.update(0.1, stationX(STATIONS[i]), RAIL_Z, 0); }
      const g = t.cars[1].group; g.updateMatrixWorld(true);
      const leaves = g.userData.leaves as { mesh: THREE.Mesh; s: number }[];
      for (const l of leaves) {
        const north = new THREE.Vector3(l.s, 0, 0).applyQuaternion(g.quaternion).z < 0, platformNorth = boardSide(i) < 0;
        expect(Math.abs(l.mesh.position.z) > 0.5, `Bahnhof ${i}`).toBe(north === platformNorth);
      }
    }
  });
});

describe('Ein- und Aussteigen', () => {
  it('erst nach dem Öffnen, erst aus, dann ein, immer durch die Tür', () => {
    const scene = new THREE.Scene(), flow = new PaxFlow(scene, (a, lat) => ({ x: a, y: 1.2, z: lat }), () => 1.55), doors = [-4, 4];
    for (const a of [-9, -2, 3, 8]) flow.waiting(a, 3);
    flow.arrive(doors, 4, (a) => [a < 0 ? -23 : 23, 3]);
    for (let k = 0; k < 30; k++) flow.step(0.1, 0);
    expect(flow.people.filter((p) => p.state === 'leave').every((p) => p.lat < 1.5)).toBe(true);
    expect(flow.people.filter((p) => p.state === 'board').every((p) => p.lat > 1.5)).toBe(true);
    let firstIn = Infinity, lastOut = 0;
    for (let k = 0; k < 170; k++) {
      flow.step(0.1, 1);
      for (const p of flow.people) {
        if (p.lat > 1.3 && p.lat < 1.7) expect(Math.min(...doors.map((d) => Math.abs(d - p.a)))).toBeLessThan(0.4); // keiner läuft durch die Wand
        if (p.state === 'board' && p.lat < 1.4 && p.door === 4) firstIn = Math.min(firstIn, k);
        if (p.state === 'leave' && p.lat < 1.6 && p.door === 4) lastOut = Math.max(lastOut, k);
      }
    }
    expect(firstIn).toBeGreaterThan(lastOut);
    expect(flow.people.some((p) => p.state === 'board')).toBe(false); // in 17 s sind alle drin
    flow.clear(); expect(scene.children.length).toBe(0);
  });
  it('wer es nicht schafft, wartet auf den nächsten Zug', () => {
    const flow = new PaxFlow(new THREE.Scene(), (a, lat) => ({ x: a, y: 1.2, z: lat }), () => 1.55);
    flow.waiting(18, 3);
    flow.arrive([0], 0, (a) => [a, 3]);
    for (let k = 0; k < 20; k++) flow.step(0.1, 1);
    flow.depart();
    for (let k = 0; k < 40; k++) flow.step(0.1, 0);
    expect(flow.people.map((p) => p.state)).toEqual(['wait']);
  });
});
