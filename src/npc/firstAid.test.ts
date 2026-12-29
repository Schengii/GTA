import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHuman } from './human';
import { FirstAid, type Casualty } from './firstAid';
import { PoliceManager } from './police';
import { investigationReady } from './investigationDesk';
import type { Vehicle } from '../vehicles/vehicle';

await investigationReady;

const lying = (x: number, z: number, r = 0): Casualty & { taken: boolean; downT: number } => { const human = createHuman({ shirt: 1, pants: 2, skin: 3 }); human.fall(1); human.group.position.set(x, 0, z); human.group.rotation.y = r; return { x, z, human, taken: false, downT: 0 }; };
const officer = (x: number, z: number) => ({ human: createHuman({ shirt: 1, pants: 2, skin: 3 }), x, z });
const walk = (o: { x: number; z: number }, tx: number, tz: number, dt: number) => { const d = Math.hypot(tx - o.x, tz - o.z); if (d < 0.35) return true; const s = Math.min(d, 1.9 * dt); o.x += (tx - o.x) / d * s; o.z += (tz - o.z) / d * s; return false; };

describe('Erste Hilfe der Polizei', () => {
  it('geht zum Verletzten, kniet neben der Brust, hält ihn am Leben und steht auf, sobald die Sanitäter da sind', () => {
    const aid = new FirstAid(), o = officer(8, 0), c = lying(0, 0, 0.5);
    let t = 0;
    for (; t < 20 && !aid.active; t += 0.05) expect(aid.drive(o, 0.05, walk, [c])).toBe(true);
    for (let k = 0; k < 60; k++) aid.drive(o, 0.05, walk, [c]);
    const chest = { x: -Math.sin(0.5) * 1.28, z: -Math.cos(0.5) * 1.28 };
    expect(Math.hypot(o.x - chest.x, o.z - chest.z)).toBeCloseTo(0.46, 1);
    expect(o.human.group.children[0].position.y).toBeLessThan(-0.3); // auf den Knien
    c.downT = 140; aid.drive(o, 0.05, walk, [c]);
    expect(c.downT).toBeLessThan(120);
    c.taken = true; c.relieved = false; // Sanitäter holen noch die Trage: weitermachen
    for (let t = 0; t < 5; t += 0.05) expect(aid.drive(o, 0.05, walk, [c])).toBe(true);
    expect(aid.active).toBe(true);
    c.relieved = true;
    let up = 0; while (aid.drive(o, 0.05, walk, []) && up < 3) up += 0.05;
    expect(up).toBeLessThan(1);
    o.human.animate(0, 0.05); o.human.animate(0, 0.05);
    expect(o.human.group.children[0].position.y).toBeGreaterThan(-0.05);
  });
  it('kniet auch, wenn eine Wand kurz vor dem Platz steht, statt davor zu warten', () => {
    const aid = new FirstAid(), o = officer(8, 0), c = lying(0, 0), wall = (w: { x: number; z: number }, tx: number, tz: number, dt: number) => { const there = walk(w, tx, tz, dt); w.x = Math.max(w.x, 0.9); return there; };
    let t = 0;
    for (; t < 24 && !aid.active; t += 0.05) aid.drive(o, 0.05, wall, [c]);
    expect(t).toBeLessThan(8);
  });
  it('zwei Beamte helfen verschiedenen Verletzten; einem allein hilft nur einer', () => {
    const a = new FirstAid(), b = new FirstAid(), oa = officer(1, 0), ob = officer(2, 0), c = lying(0, 0), d = lying(6, 0);
    a.drive(oa, 0.05, walk, [c]);
    expect(b.drive(ob, 0.05, walk, [c])).toBe(false);
    b.drive(ob, 0.05, walk, [c, d]);
    expect(a.target).toBe(c); expect(b.target).toBe(d);
    a.stop(oa);
    expect(a.target).toBeNull();
  });
  it('sind die Sanitäter erst zugeteilt, hilft der Beamte trotzdem; wer noch niemanden hat, geht vor', () => {
    const a = new FirstAid(), b = new FirstAid(), o = officer(1, 0), c = lying(0, 0), d = lying(9, 0); c.taken = true; c.relieved = false;
    a.drive(o, 0.05, walk, [c, d]); expect(a.target).toBe(d); a.stop(o);
    b.drive(o, 0.05, walk, [c]); expect(b.target).toBe(c); b.stop(o);
    c.relieved = true; expect(b.drive(officer(1, 0), 0.05, walk, [c])).toBe(false);
  });
  it('am Tatort: einer hilft, der andere sperrt allein ab; der Einsatz wartet auf den Rettungsdienst', () => {
    const scene = new THREE.Scene(), vehicles: Vehicle[] = [], police = new PoliceManager(scene, vehicles), c = lying(34, 46, 1);
    police.investigations.casualties = () => (c.taken ? [] : [c]);
    expect(police.report(30, 40)).toBe(true);
    let helped = 0, whileOpen = false, full = false, end = 0;
    for (let t = 0; t < 240; t += 0.1) {
      police.update(0.1, 0, 0, 0, 0, null);
      const n = police.investigations.list[0];
      if (!n) { end = t; break; }
      if (n.aid?.[0].active) { helped += 0.1; if (n.cordon && !n.cordon.done) whileOpen = true; }
      if (n.cordon?.done && !c.taken) full = true;
      if (helped > 70) c.taken = true;
    }
    expect(whileOpen).toBe(true); // hilft schon, während noch abgesperrt wird
    expect(full).toBe(true); // der andere stellt beide Hälften auf
    expect(helped).toBeGreaterThan(69);
    expect(end).toBeGreaterThan(80);
    expect(police.officers.length).toBe(0);
  });
});
