import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { signalState } from '../traffic/signals';
import { groundHeight } from '../world/city';
import { setBonnBase } from './region';
import { bonnDatei } from './testdaten';
import { BonnTown } from './town';
import { TrafficNet } from './trafficNet';
import { HOF, Haltelinien, type RechtEnv, type RechtLage, Verkehrsrecht, imDienst, parkverstoss, parseVerwahrt, verwahrkosten } from './verkehrsrecht';

let net: TrafficNet;
beforeAll(() => { setBonnBase(bonnDatei('basis')); const town = new BonnTown(bonnDatei('karte')); net = new TrafficNet(town.drive, town.crossings); });
const lage = (o: Partial<RechtLage> = {}): RechtLage => ({ px: 0, pz: 0, stunde: 12, tag: 1, ampel: 0, dunkel: false, jetzt: 1000, eigener: null, letzter: null, gesucht: false, ...o });
function spiel(o: Partial<RechtEnv> = {}) {
  const log: string[] = [], akte: [string, number, number][] = [], env = { scene: new THREE.Scene(), vehicles: [] as Vehicle[], owned: [] as RechtEnv['owned'], drivers: () => [], banner: (t: string) => void log.push(t), ahnde: (w: string, f: { betrag: number; punkte: number }) => void akte.push([w, f.betrag, f.punkte]), zahle: (n: number) => n, geld: () => 5000, gesehen: () => true, erlaubt: () => true, eigener: () => true, notiert: () => void log.push('NOTIERT'), unfallflucht: () => void log.push('FLUCHT'), parkt: () => false, stellplatz: () => false, frei: () => true, ...o } as RechtEnv;
  return { env, log, akte, recht: new Verkehrsrecht(net, env) };
}
/** Über eine Haltelinie fahren, `rot` seit so vielen Sekunden. */
function ueber(s: ReturnType<typeof spiel>, farbe: 'red' | 'green') {
  const l = [...net.rules.linien()][40], v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, Math.atan2(l.dx, l.dz)); let t = 0; while (signalState(t, l.axis) !== farbe || signalState(t - 1.5, l.axis) !== farbe) t += 0.1;
  v.group.position.y = groundHeight(l.x, l.z); v.vx = l.dx * 10; v.vz = l.dz * 10; for (let k = -12; k < 8; k++) { v.x = l.x + l.dx * k * 0.5 - l.dz * 2; v.z = l.z + l.dz * k * 0.5 + l.dx * 2; s.recht.update(0.05, lage({ ampel: t, eigener: v, px: v.x, pz: v.z })); }
}

describe('Verkehrsrecht in Bonn', () => {
  it('jede Haltelinie zählt genau einmal und nur in Fahrtrichtung', () => {
    const alle = [...net.rules.linien()], h = new Haltelinien(alle); expect(alle.length).toBeGreaterThan(500);
    for (const l of alle.filter((_, i) => i % 50 === 0)) { const p = (k: number) => [l.x + l.dx * k, l.z + l.dz * k] as const; expect(h.ueberfahren(...p(-0.3), ...p(0.3))).not.toBeNull(); expect(h.ueberfahren(...p(0.3), ...p(0.9))).not.toBe(l); expect(h.ueberfahren(...p(0.3), ...p(-0.3))).not.toBe(l); }
  });
  it('Rot kostet nur, wenn eine Streife zusieht', () => {
    const a = spiel(); ueber(a, 'red'); expect(a.akte).toEqual([['ROTE AMPEL ÜBERFAHREN', 200, 2]]); const b = spiel(); ueber(b, 'green'); expect(b.akte).toEqual([]); const c = spiel({ gesehen: () => false }); ueber(c, 'red'); expect(c.akte).toEqual([]);
    const d = spiel({ eigener: () => false }); ueber(d, 'red'); expect(d.akte).toEqual([]); expect(d.log).toContain('NOTIERT');
  });
  describe('Unfall', () => {
    const crash = (tempo = 7) => {
      const o = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0), v = new Vehicle(VEHICLE_SPECS.sedan, 0, -4, 0); let lane = 0; while (!net.good[lane]) lane++; const f = { vehicle: o, s: 20, route: { legs: [{ lane, s0: 0 }] }, winkHalt: null as unknown }, s = spiel({ drivers: () => [f] as never });
      v.vz = tempo; s.recht.update(0.05, lage({ eigener: v, pz: -4 })); v.vz = 0; o.lastImpact = v.lastImpact = 5; s.recht.stoss(v); return { ...s, v, f, o };
    };
    it('wer wartet, tauscht Daten aus und bekommt keine Fahndung', () => {
      const s = crash(); expect(s.recht.unfall).toBe(s.o); for (let i = 0; i < 130; i++) s.recht.update(0.05, lage({ eigener: s.v, pz: -4 })); expect(s.log.join()).toContain('DATEN AUSGETAUSCHT'); expect(s.akte).toEqual([]); expect(s.recht.unfall).toBeNull(); expect(s.f.winkHalt).toBeNull();
    });
    it('wer wegfährt, begeht Unfallflucht', () => { const s = crash(); s.recht.update(0.05, lage({ eigener: s.v, pz: -4 })); expect(s.f.winkHalt).not.toBeNull(); s.recht.update(0.05, lage({ eigener: s.v, pz: -90 })); expect(s.akte).toEqual([['UNFALLFLUCHT', 0, 2]]); expect(s.log).toContain('FLUCHT'); expect(s.f.winkHalt).toBeNull(); });
    it('wem jemand auffährt, der zahlt nichts und darf weiter', () => { const s = crash(0); for (let i = 0; i < 130; i++) s.recht.update(0.05, lage({ eigener: s.v, pz: -4 })); expect(s.log.join()).toContain('ANDERE VERSICHERUNG'); const w = crash(0); w.recht.update(0.05, lage({ eigener: w.v, pz: -90 })); expect(w.akte).toEqual([]); expect(w.log).not.toContain('FLUCHT'); });
    it('leichte Berührung oder laufende Mission zählt nicht', () => { const s = spiel({ erlaubt: () => false }), v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0); v.lastImpact = 9; s.recht.stoss(v); expect(s.recht.unfall).toBeNull(); });
  });
  it('erkennt falsch abgestellte Wagen', () => {
    const e = net.graph.near(HOF.x, HOF.z, 20).find((i) => net.graph.ways[net.graph.edges[i].way].name === 'Maarstraße')!, p = net.at(e * 2, net.graph.edges[e].len / 2), halb = net.way(e * 2).w / 20, bei = (r: number) => ({ x: p.x - p.tz * r, z: p.z + p.tx * r, breite: 1.8 });
    expect(parkverstoss(net, bei(0), false, 0)).toBe('zweite'); expect(parkverstoss(net, bei(halb - 1), false, 0)).toBeNull(); expect(parkverstoss(net, bei(halb + 1.5), false, 1)).toBe('gehweg'); expect(parkverstoss(net, bei(halb + 1.5), true, 1)).toBeNull(); expect(parkverstoss(net, { x: -9562.36, z: -778.16, breite: 1.8 }, false, 0)).toBe('feuerwehr');
  });
  it('Dienstzeiten, Kosten, Spielstand', () => {
    expect([imDienst(3, 1), imDienst(8, 1), imDienst(8, 6), imDienst(0.5, 6), imDienst(12, 6)]).toEqual([false, true, false, true, true]); expect(verwahrkosten(0)).toBe(280); expect(verwahrkosten(1e9)).toBe(480);
    const q = { wagen: 'sedan', farbe: 255, hp: 80, seit: 5 }; expect(parseVerwahrt([q, { wagen: 'kein', farbe: 1 }, 3], 10)).toEqual([q]); expect(parseVerwahrt('x', 1)).toEqual([]);
  });
  it('gibt den Wagen gegen Geld wieder heraus', () => {
    const s = spiel(); s.recht.hof = [{ wagen: 'sedan', farbe: 255, hp: 60, seit: 1000 }]; s.recht.update(0.05, lage({ px: HOF.x + 60, pz: HOF.z })); s.recht.update(0.05, lage({ px: HOF.x, pz: HOF.z })); expect(s.recht.hof).toEqual([]); expect(s.env.owned.length).toBe(1); expect(s.env.owned[0].v.hp).toBe(60); expect(s.env.vehicles.length).toBe(1);
    const arm = spiel({ geld: () => 10 }); arm.recht.hof = [{ wagen: 'sedan', farbe: 255, hp: 60, seit: 1000 }]; arm.recht.update(0.05, lage({ px: HOF.x + 60, pz: HOF.z })); for (let i = 0; i < 5; i++) arm.recht.update(0.05, lage({ px: HOF.x, pz: HOF.z })); expect(arm.recht.hof.length).toBe(1); expect(arm.log.length).toBe(1);
  });
});
