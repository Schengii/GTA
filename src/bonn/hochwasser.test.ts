import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FLUT_Y, flutFlaeche, flutHoehe, flutNetz, flutRaster } from './hochwasser';
import { bonnFlut, bonnFlutAt, bonnWasser, setBonnBase } from './region';
import { BonnTown } from './town';
import { TrafficNet } from './trafficNet';
import { WalkNet } from './walkNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let t: BonnTown; beforeAll(() => { setBonnBase(load('basis')); t = new BonnTown(load('karte')); flutRaster(); bonnFlut.hoehe = flutHoehe; }, 60000);
afterAll(() => { bonnFlut.hoehe = null; });

describe('Hochwasser am Rhein', () => {
  it('überschwemmt Fluss, Beueler Ufer und Siegaue, nicht die Altstadt', () => {
    expect(bonnFlutAt(-9032, 352)).toBe(FLUT_Y); expect(bonnWasser(-9032, 352)).toBe(FLUT_Y);
    for (const [x, z] of [[-9956, -437], [-10137, -305], [-10800, -740], [-8858, 1618], [-7265, 2352]]) expect(bonnFlutAt(x, z), `${x},${z}`).toBeNull();
    const n = flutRaster(); let ha = 0; for (const v of n) ha += v * 0.0961; expect(ha).toBeGreaterThan(900); expect(ha).toBeLessThan(4500);
    const f = flutFlaeche(new THREE.MeshBasicMaterial()); expect(f.geometry.index!.count / 3).toBeLessThan(110000); f.geometry.dispose();
  });
  it('sperrt überflutete Straßen, ohne dass Autos in Sackgassen stranden, und gibt sie wieder frei', () => {
    const g = t.drive, net = new TrafficNet(g, t.crossings), vorher = net.good.slice(), go = g.edges.map((e) => e.go); flutNetz(g, true); net.sperre(g.zu);
    const zu = g.zu!.reduce((a, b) => a + b, 0); expect(zu).toBeGreaterThan(20); expect(zu / g.edges.length).toBeLessThan(0.08);
    let weg = 0; for (let l = 0; l < net.good.length; l++) { if (vorher[l] && !net.good[l]) weg++; if (!net.good[l]) continue; expect(g.zu![l >> 1]).toBe(0); expect(net.open(net.end(l)) || net.next(l).length > 0).toBe(true); } expect(weg / vorher.reduce((a, b) => a + b, 0)).toBeLessThan(0.08);
    net.sperre(null); flutNetz(g, false); expect(net.good).toEqual(vorher); expect(g.edges.every((e, k) => e.go === go[k])).toBe(true); expect(g.zu).toBeNull();
  });
  it('Fußgänger starten nicht auf überfluteten Wegen', () => {
    flutNetz(t.foot, true); const w = new WalkNet(t.foot), k = t.foot.zu!.findIndex((v) => v === 1), p = t.foot.edges[k].pts; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) { const s = w.spot(p[0], p[1], 0, 300, rnd, 0.5); if (s) expect(t.foot.zu![s.stroll.edge]).toBe(0); } flutNetz(t.foot, false);
  });
});
