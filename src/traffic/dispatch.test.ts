import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { DispatchService, DISPATCH_INFO, type DispatchKind } from './dispatch';
import type { Vehicle } from '../vehicles/vehicle';
import { seedRandom } from '../testUtil';

let restore = () => {};
afterEach(() => restore());

const PX = 55, PZ = 55;

let playerNear = true;
function setup() {
  playerNear = true;
  restore = seedRandom(5);
  const vehicles: Vehicle[] = [];
  const log: string[] = [];
  const svc = new DispatchService(new THREE.Scene(), vehicles, {
    arrived: (k) => log.push('arrived:' + k),
    near: () => playerNear,
    notice: (k, t) => log.push('notice:' + k + ':' + t),
    serve: (k, _dt, done) => { if (done) log.push('done:' + k); },
  });
  return { svc, vehicles, log };
}

describe('Notruf-Dienst', () => {
  it.each(['police', 'ambulance', 'fire'] as DispatchKind[])('%s kommt, bedient und fährt wieder weg', (kind) => {
    const { svc, vehicles, log } = setup();
    expect(svc.call(kind, PX, PZ)).toBe(true);
    expect(svc.busy(kind)).toBe(true);
    expect(svc.call(kind, PX, PZ)).toBe(false); // nur ein Einsatz je Art
    expect(vehicles.length).toBe(1);
    for (let t = 0; t < 200 && svc.calls.length; t += 0.05) svc.update(0.05, PX, PZ, null);
    expect(log[0]).toBe('arrived:' + kind);
    expect(log).toContain('done:' + kind);
    expect(svc.calls.length).toBe(0);
    expect(vehicles.length).toBe(0); // Wagen ist wieder entfernt
  });
  it('Spieler übernimmt den Wagen: Einsatz endet, Wagen bleibt', () => {
    const { svc, vehicles } = setup();
    svc.call('police', PX, PZ);
    const v = vehicles[0];
    expect(svc.active).toEqual([v]);
    expect(svc.release(v)).toBe(true);
    expect(svc.busy('police')).toBe(false);
    expect(v.aiControlled).toBe(false);
    expect(vehicles.length).toBe(1);
  });
  it('Gebühren: Rettungswagen kostet, Polizei und Feuerwehr nicht', () => {
    expect(DISPATCH_INFO.ambulance.fee).toBeGreaterThan(0);
    expect(DISPATCH_INFO.police.fee).toBe(0);
    expect(DISPATCH_INFO.fire.fee).toBe(0);
  });
});

import { dispatchableAt, SERVE_WAIT, MIN_HP } from './dispatch';
describe('Notruf: Sonderfälle', () => {
  it('Spieler weit weg: Wagen wartet, fährt nach SERVE_WAIT ab, ohne Wirkung', () => {
    const { svc, log } = setup();
    svc.call('ambulance', PX, PZ);
    playerNear = false;
    let t = 0;
    for (; t < 400 && svc.calls.length; t += 0.05) svc.update(0.05, PX, PZ, null);
    expect(log.some((l) => l.startsWith('notice:ambulance:Komm zum'))).toBe(true);
    expect(log.some((l) => l.includes('fährt ab'))).toBe(true);
    expect(log).not.toContain('done:ambulance');
    expect(SERVE_WAIT).toBeGreaterThan(20);
  });
  it('Spieler kommt später dazu: Behandlung zählt erst ab dann', () => {
    const { svc, log } = setup();
    svc.call('ambulance', PX, PZ);
    playerNear = false;
    for (let t = 0; t < 400 && svc.calls[0]?.phase !== 'serve'; t += 0.05) svc.update(0.05, PX, PZ, null);
    for (let t = 0; t < 10; t += 0.05) svc.update(0.05, PX, PZ, null); // 10 s ohne Spieler
    expect(log).not.toContain('done:ambulance');
    playerNear = true;
    for (let t = 0; t < 120 && svc.calls.length; t += 0.05) svc.update(0.05, PX, PZ, null);
    expect(log).toContain('done:ambulance');
  });
  it('Wagen zerstört: Einsatz endet mit Hinweis', () => {
    const { svc, vehicles, log } = setup();
    svc.call('fire', PX, PZ);
    vehicles[0].wrecked = true;
    svc.update(0.05, PX, PZ, null);
    expect(svc.calls.length).toBe(0);
    expect(log.some((l) => l.includes('ausgefallen'))).toBe(true);
  });
  it('Einsatzwagen im Dienst bleibt trotz Schaden fahrbereit', () => {
    const { svc, vehicles } = setup();
    svc.call('police', PX, PZ);
    vehicles[0].hp = 3;
    svc.update(0.05, PX, PZ, null);
    expect(vehicles[0].hp).toBeGreaterThanOrEqual(MIN_HP);
    expect(svc.calls.length).toBe(1);
  });
  it('außerhalb der Stadt kein Einsatzwagen', () => {
    const { svc } = setup();
    expect(dispatchableAt(PX, PZ)).toBe(true);
    expect(dispatchableAt(-1200, 100)).toBe(false);
    expect(svc.call('police', -1200, 100)).toBe(false);
    expect(svc.calls.length).toBe(0);
  });
});

import { DRIVE_LIMIT, MAX_RELOCATIONS } from './dispatch';
describe('Notruf: Notbremse', () => {
  it('nach zu langer Anfahrt wird der Wagen einmal näher gesetzt', () => {
    const { svc, vehicles } = setup();
    svc.call('fire', PX, PZ);
    const first = vehicles[0];
    const c = svc.calls[0];
    // weit weg parken und Zeit verstreichen lassen
    first.x = PX + 400; first.z = PZ; c.r.origin.x = first.x; c.sinceMove = DRIVE_LIMIT + 1;
    svc.update(0.05, PX, PZ, null);
    expect(c.relocations).toBe(1);
    expect(vehicles.length).toBe(1);
    expect(vehicles[0]).not.toBe(first);
    expect(Math.hypot(vehicles[0].x - PX, vehicles[0].z - PZ)).toBeLessThan(100);
    svc.update(0.05, PX, PZ, null);
    expect(svc.calls.length).toBe(1); // Einsatz läuft weiter
  });
  it('Notbremse greift höchstens MAX_RELOCATIONS mal', () => {
    const { svc, vehicles } = setup();
    svc.call('police', PX, PZ);
    const c = svc.calls[0];
    c.relocations = MAX_RELOCATIONS; vehicles[0].x = PX + 500; c.sinceMove = DRIVE_LIMIT + 5;
    const v0 = vehicles[0];
    svc.update(0.05, PX, PZ, null);
    expect(vehicles[0]).toBe(v0);
  });

  it('Besatzung steigt aus, geht zum Spieler und verschwindet mit der Abfahrt', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    restore = seedRandom(5);
    const svc = new DispatchService(scene, vehicles, { arrived: () => {}, near: () => true, notice: () => {}, serve: () => {} });
    expect(svc.call('ambulance', PX, PZ)).toBe(true);
    let crew = 0, closest = Infinity;
    for (let t = 0; t < 200 && svc.calls.length; t += 0.05) {
      svc.update(0.05, PX, PZ, null);
      const c = svc.calls[0];
      if (c?.crew) { crew = Math.max(crew, c.crew.length); for (const m of c.crew) closest = Math.min(closest, Math.hypot(m.x - PX, m.z - PZ)); }
    }
    expect(crew).toBe(2);
    expect(closest).toBeLessThan(2.5); // bis zum Spieler gelaufen
    expect(scene.children.length).toBe(0); // Besatzung und Wagen weggeräumt
  });
  it('Rettungswagen kostet 150', () => { expect(DISPATCH_INFO.ambulance.fee).toBe(150); });
});

describe('Besatzung beim Wagenklau', () => {
  it('Klaut der Spieler den Einsatzwagen, verschwindet die Besatzung', () => {
    const scene = new THREE.Scene();
    const vehicles: Vehicle[] = [];
    restore = seedRandom(5);
    const svc = new DispatchService(scene, vehicles, { arrived: () => {}, near: () => false, notice: () => {}, serve: () => {} });
    expect(svc.call('ambulance', PX, PZ)).toBe(true);
    for (let t = 0; t < 200 && !svc.calls[0].crew; t += 0.05) svc.update(0.05, PX, PZ, null);
    expect(svc.calls[0].crew?.length).toBe(2);
    const before = scene.children.length;
    expect(svc.release(vehicles[0])).toBe(true);
    expect(scene.children.length).toBe(before - 2);
  });
});
