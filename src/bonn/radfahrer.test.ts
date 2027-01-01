import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BODY } from '../npc/humanBody';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { makeRng } from '../world/rng';
import { Way } from './mapFormat';
import { PHASEN, RAD, baueRad, haltung, zweigelenk } from './radModell';
import { RAEDER, RadFahrer, radStrasse, radWahl, radZahl } from './radfahrer';
import { bonnTown, setBonnBase } from './region';
import { bonnDatei } from './testdaten';
import { BonnTown, bonnDrive } from './town';
import { BonnDriver } from './traffic';
import { TrafficNet } from './trafficNet';

let net: TrafficNet;
beforeAll(() => { setBonnBase(bonnDatei('basis')); const town = new BonnTown(bonnDatei('karte')); Object.assign(bonnTown, { map: town, drive: bonnDrive }); net = new TrafficNet(town.drive, town.crossings); return () => { Object.assign(bonnTown, { map: null, drive: null }); }; });
/** Ende zweier Glieder: vor, unter dem Drehpunkt. */
const ende = (a: number, b: number, o: number, u: number) => [-a * Math.sin(o) - b * Math.sin(o + u), a * Math.cos(o) + b * Math.cos(o + u)];

describe('Fahrrad', () => {
  it('Beine und Arme treffen ihr Ziel, das Knie zeigt nach vorn, der Ellbogen nach hinten', () => {
    for (const s of [-1, 1] as const) for (const [v, t] of [[0.2, 0.6], [-0.1, 0.5], [0.35, 0.3]]) { const [o, u] = zweigelenk(0.4, 0.36, v, t, s), [x, y] = ende(0.4, 0.36, o, u); expect(x).toBeCloseTo(v); expect(y).toBeCloseTo(t); expect(Math.sign(u)).toBe(-s); }
  });
  it('die Füße folgen den Pedalen in jeder Kurbelstellung', () => {
    for (let k = 0; k < PHASEN; k++) { const w = (k / PHASEN) * Math.PI * 2, { pose, y, z } = haltung(w); for (const [s, v] of [['R', 0], ['L', Math.PI]] as const) { const [vor, tief] = ende(BODY.thigh, 0.36, pose[`leg${s}`], pose[`knee${s}`]), pz = RAD.lager.z + Math.sin(w + v) * RAD.kurbel, py = RAD.lager.y + Math.cos(w + v) * RAD.kurbel; expect(Math.abs(z + vor - pz)).toBeLessThan(0.08); expect(y - tief - py).toBeGreaterThan(0.05); expect(y - tief - py).toBeLessThan(0.14); } }
  });
  it('Räder rollen mit, beim Halt steht der Fahrer, fern zeigt es eine einfache Fassung', () => {
    const lean = new THREE.Group(), r = baueRad({ art: 'stadt', farbe: 0x123456, helm: 0xffffff, look: { shirt: 1, pants: 2, skin: 3 } }, 90, lean, new THREE.MeshPhongMaterial()); expect(r.rider.length).toBe(2); const a = r.rider[0].geometry; for (let i = 0; i < 20; i++) r.tritt(0.05, 4, 0, false); expect(r.rider[0].geometry).not.toBe(a); for (let i = 0; i < 20; i++) r.tritt(0.05, 0, 0, false); const s = r.rider[0].geometry; r.tritt(0.05, 0, 0, false); expect(r.rider[0].geometry).toBe(s); r.tritt(0.05, 0, 0, true); expect(lean.children.filter((c) => c.visible).length).toBe(3);
  });
  it('nichts macht es kaputt, umwerfen lässt es sich, und danach sitzt niemand mehr drauf', () => { const v = new Vehicle(RAEDER[0], 0, 0, 0); expect(v.hasRider).toBe(true); expect(v.damage(500)).toBe(false); expect(v.wrecked).toBe(false); v.knockDown(6, 0); expect(v.knocked).toBe(true); v.dropRider(); expect(v.hasRider).toBe(false); });
});

describe('Radverkehr in Bonn', () => {
  it('tagsüber mehr als nachts, im Berufsverkehr am meisten, bei Nässe und im Winter wenige', () => { expect(radZahl(12, 1, false, 2)).toBeGreaterThan(radZahl(3, 1, false, 2)); expect(radZahl(8, 1, false, 2)).toBeGreaterThan(radZahl(8, 1, false, 6)); expect(radZahl(12, 0.7, false, 2)).toBeLessThan(radZahl(12, 1, false, 2)); expect(radZahl(12, 1, true, 2)).toBeLessThan(radZahl(12, 1, false, 2)); });
  it('bleibt auf Hauptstraßen und kleineren, solange es dort weitergeht', () => { const rnd = makeRng(5); let n = 0; for (let l = 0; l < net.good.length; l += 401) { if (!net.good[l] || !radStrasse(net, l)) continue; let q = l; for (let k = 0; k < 25; k++) { const m = radWahl(net, q, rnd); if (m === undefined) { expect(net.next(q).some((z) => radStrasse(net, z))).toBe(false); break; } expect(net.way(m).cls).toBeGreaterThanOrEqual(Way.haupt); q = m; n++; } } expect(n).toBeGreaterThan(200); });
  it('fährt rechts am Rand und wird vom Auto dahinter überholt', () => {
    const l = net.good.findIndex((g, i) => { const w = net.way(i); return !!g && w.cls === Way.haupt && w.w >= 90 && w.lanes <= 2 && !w.pl && !w.pr && !(w.flags & ~0) && net.graph.edges[i >> 1].len > 230; }); expect(l).toBeGreaterThanOrEqual(0);
    const setz = (spec: Vehicle['spec'], s: number) => { const at = net.at(l, s); const v = new Vehicle(spec, at.x, at.z, Math.atan2(at.tx, at.tz)); v.vx = at.tx * 4; v.vz = at.tz * 4; return v; }; const rad = setz(RAEDER[1], 60), auto = setz(VEHICLE_SPECS.sedan, 30), alle = [rad, auto], R = new RadFahrer(rad, net, l, 60, () => 0.5), A = new BonnDriver(auto, net, l, 30, () => 0.5); let rechts = 0, n = 0, vorbei = -1, eng = 9;
    for (let i = 0; i < 500 && R.s < 150 && vorbei < 0; i++) { R.step(0.05, null, alle, []); A.step(0.05, null, alle, []); rad.speed > 7.5 && expect.fail('zu schnell'); if (i > 60) { rechts += (R as unknown as { shift: number }).shift; n++; } const d = net.at(l, 60), q = (v: Vehicle) => (v.x - d.x) * d.tx + (v.z - d.z) * d.tz; if (Math.abs(q(auto) - q(rad)) < 2) eng = Math.min(eng, Math.abs((auto.x - rad.x) * d.tz - (auto.z - rad.z) * d.tx)); if (q(auto) > q(rad) + 8) vorbei = i; }
    expect(vorbei).toBeGreaterThan(0); expect(rechts / n).toBeGreaterThan(0.5); expect(eng).toBeGreaterThan(1.7); expect(rad.downed).toBeFalsy();
  });
});
