import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { PoliceManager } from './police';
import { QUESTION_GAP, QUESTION_TIME, type WitnessDesk } from './investigation';
import { PedestrianManager, WITNESS_STAND, WITNESS_WAIT, sidewalkPoint, type Ped } from './pedestrians';
import type { Vehicle } from '../vehicles/vehicle';

describe('Zeuge bleibt am Ort', () => {
  let restore = () => {};
  beforeEach(() => { restore = seedRandom(3); });
  afterEach(() => restore());

  /** Opfer am Boden bei (55, 55), ein Passant daneben findet es und ruft an. */
  function victimScene() {
    const peds = new PedestrianManager(new THREE.Scene(), 6);
    for (let t = 0; t < 2; t += 0.1) peds.update(0.1, 55, 55, []);
    const [victim, caller, ...rest] = peds.peds;
    for (const q of rest) { q.x = 900; q.z = 900; }
    victim.x = 55; victim.z = 55; victim.bridge = undefined;
    peds.damage(victim, 999, 1, 0);
    caller.x = 60; caller.z = 55; caller.bridge = undefined; caller.pause = undefined;
    caller.help = { x: victim.x, z: victim.z, mode: 'call', t: 4 }; victim.called = true;
    const calls: number[] = [];
    peds.onWitness.push(() => calls.push(1));
    const run = (secs: number) => { for (let t = 0; t < secs; t += 0.1) peds.update(0.1, 55, 55, []); };
    return { peds, victim, caller, calls, run };
  }

  it('nach dem Anruf stellt sich der Anrufer neben das Opfer und wartet auf die Polizei', () => {
    const { peds, victim, caller, calls, run } = victimScene();
    run(16);
    expect(calls).toHaveLength(1);
    expect(caller.help?.mode).toBe('witness');
    const h = caller.help!;
    expect(h.stand).toEqual(sidewalkPoint(h.stand!.x, h.stand!.z)); // Standplatz liegt auf dem Gehweg
    expect(Math.hypot(caller.human.group.position.x - h.stand!.x, caller.human.group.position.z - h.stand!.z)).toBeLessThan(0.5);
    expect(Math.hypot(h.stand!.x - h.x, h.stand!.z - h.z)).toBeLessThan(WITNESS_STAND + 9); // in der Nähe des Geschehens
    expect(Math.hypot(h.x - victim.x, h.z - victim.z)).toBeLessThan(3);
    expect(peds.witnessesAt(55, 55)).toEqual([caller]);
    run(60);
    expect(caller.help?.mode).toBe('witness'); // noch immer da
  });

  it('Befragung: schaut zum Beamten, wartet ohne Zeitlimit, geht danach weiter', () => {
    const { peds, caller, run } = victimScene();
    run(10);
    const officer = { x: caller.x + 1.3, z: caller.z };
    for (let t = 0; t < WITNESS_WAIT + 10; t += 0.5) { peds.question(caller, officer); peds.update(0.5, 55, 55, []); }
    expect(caller.help?.mode).toBe('witness'); // während der Befragung läuft die Wartezeit nicht ab
    const yaw = caller.human.group.rotation.y;
    expect(Math.abs(Math.atan2(Math.sin(yaw - Math.PI / 2), Math.cos(yaw - Math.PI / 2)))).toBeLessThan(0.2); // zum Beamten (+x) gedreht
    peds.question(caller, null);
    run(0.2);
    expect(caller.help).toBeUndefined();
    expect(peds.witnessesAt(55, 55)).toEqual([]);
  });

  it('ohne Polizei geht der Zeuge nach WITNESS_WAIT, bei Gefahr sofort', () => {
    const a = victimScene();
    a.run(10 + WITNESS_WAIT + 1);
    expect(a.caller.help).toBeUndefined();
    const b = victimScene();
    b.run(10);
    b.peds.alarm(55, 55, 30, 5);
    expect(b.caller.help).toBeUndefined();
  });
});

describe('Streife befragt Zeugen', () => {
  /** Zeugen-Attrappe: zwei Zeugen am Tatort, protokolliert Befragungen. */
  function desk() {
    const ws: (({ x: number; z: number; asked?: boolean }))[] = [{ x: 36, z: 40 }, { x: 30, z: 47 }];
    const talk = new Map<object, number>(), ended: object[] = [];
    const d: WitnessDesk<(typeof ws)[number]> = {
      witnessesAt: () => ws.filter((w) => !w.asked),
      question: (w, at) => { if (at) talk.set(w, (talk.get(w) ?? 0) + 1); else { w.asked = true; ended.push(w); } },
    };
    return { ws, talk, ended, d };
  }

  it('nach der Absperrung geht ein Beamter zu jedem Zeugen, befragt ihn und fährt erst danach weg', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    const { ws, talk, ended, d } = desk();
    police.investigations.witnesses = d;
    expect(police.report(30, 40, true)).toBe(true);
    let minGap = Infinity, leftEarly = false;
    for (let t = 0; t < 300; t += 0.1) {
      police.update(0.1, 0, 0, 0, 0, null);
      const n = police.investigations.list[0];
      if (!n) break;
      if (n.witness) { const o = n.cops[1]; if (o) minGap = Math.min(minGap, Math.hypot(o.x - n.witness.x, o.z - n.witness.z)); }
      if (n.phase === 'back' && ended.length < ws.length) leftEarly = true;
    }
    expect(ended).toEqual(expect.arrayContaining(ws));
    for (const w of ws) expect(talk.get(w)! * 0.1).toBeGreaterThanOrEqual(QUESTION_TIME - 0.15);
    expect(minGap).toBeLessThan(QUESTION_GAP + 0.5);
    expect(leftEarly).toBe(false);
    expect(police.investigations.active).toBe(0);
  });

  it('ohne Zeugen läuft der Einsatz wie bisher', () => {
    const vehicles: Vehicle[] = [];
    const police = new PoliceManager(new THREE.Scene(), vehicles);
    police.investigations.witnesses = { witnessesAt: () => [], question: () => {} };
    police.report(30, 40);
    let t = 0;
    for (; t < 300 && police.investigations.active; t += 0.1) police.update(0.1, 0, 0, 0, 0, null);
    expect(police.investigations.active).toBe(0);
    expect(t).toBeLessThan(200);
  });
});

void (null as unknown as Ped);
