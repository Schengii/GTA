import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { setCarData } from '../vehicles/carData';
import { Gleis, type Zug, readBahn, stelle } from './bahnNetz';
import { BonnBahn } from './bahnen';
import { bonnSurface, bonnTown, setBonnBase } from './region';
import { Roehre, station } from './roehre';
import { Stationen, baueStation } from './station';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`))), szene = new THREE.Group(); let S: Stationen, B: BonnBahn;
beforeAll(() => { for (const f of ['bahn', 'zuege']) setCarData(Uint8Array.from(fs.readFileSync(`src/bonn/${f}.bin`)).buffer as ArrayBuffer); setBonnBase(load('basis')); const d = readBahn(load('bahn')); S = bonnTown.unten = new Stationen(szene, d.kurse); B = new BonnBahn(szene, d, () => 0.5, S); return () => { bonnTown.unten = null; }; });

describe('Bonn: Stationen im Spiel', () => {
  it('jede Station bekommt endliche Netze unter 60 000 Dreiecken', () => {
    for (const st of S.liste) { const { gruppe } = baueStation(st); let n = 0; gruppe.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const g = o.geometry as THREE.BufferGeometry; n += g.index!.count / 3; expect(Number.isFinite(g.boundingSphere!.radius), st.name).toBe(true); expect(g.boundingSphere!.radius).toBeLessThan(200); }); expect(n, st.name).toBeGreaterThan(3000); expect(n, st.name).toBeLessThan(60000); }
  });
  it('unter der Straße steht man auf dem Bahnsteig, oben auf der Straße', () => {
    const st = S.zu('Juridicum')!, g = st.steige[0], q = (g.a[8] + g.b[8]) / 2, x = st.o[0] + st.r[0] * q, z = st.o[1] + st.r[1] * q;
    expect(bonnSurface(x, z, st.steig + 0.3)).toBeCloseTo(st.steig, 2); expect(bonnSurface(x, z)).toBeGreaterThan(12); expect(bonnSurface(x, z, 14)).toBeGreaterThan(12); expect(S.stoss(x, z, 0.35, 14)).toBeUndefined(); expect(S.stoss(x, z, 0.35, st.steig)).toBeNull();
  });
  it('auf dem Bahnsteig sieht man die Bahn einfahren und steigt ein, oben an der Treppe nicht mehr', () => {
    const k = B.betrieb.daten.kurse.find((q) => q.linie === '66' && q.nach === 'Siegburg')!, h = k.halte.findIndex((q) => q.name === 'Juridicum'), st = S.zu('Juridicum')!, i = st.gleise.findIndex((g) => g.kurse.some((c) => c.k === k)), gl = st.gleise[i], q = gl.q[8] + gl.seite * 3, x = st.o[0] + st.r[0] * q, z = st.o[1] + st.r[1] * q, zug = B.betrieb.zuege.find((t) => t.kurs === k)!;
    for (const t of B.betrieb.zuege) if (t !== zug) t.pause = 1e6; (B.betrieb as unknown as { stelleAuf(z: Zug, s: number): boolean }).stelleAuf(zug, B.betrieb.ziel(zug, h) - 40); const u = { vehicles: [], peds: [], foot: { x, y: st.steig, z }, px: x, py: st.steig, pz: z, cx: x, cz: z, night: 0, mit: null };
    let car = null; for (let t = 0; t < 40 && !car; t += 0.05) { B.update(0.05, u); car = B.boardable(x, z); } expect(B.imBahnhof).toBe(true); expect(car).toBeTruthy(); expect(car!.group.visible).toBe(true); expect(Math.abs(car!.group.position.y - st.y0)).toBeLessThan(0.1); expect(stelle(k, zug.s).i && k.art[stelle(k, zug.s).i] & Gleis.tunnel).toBeTruthy();
    const aus = B.stopSpot(car!.tram, car!); expect(aus.y).toBeCloseTo(st.steig, 1); const oben = { x: -9465.4, z: 232.1 }; B.update(0.05, { ...u, foot: { ...oben, y: 13.8 }, px: oben.x, py: 13.8, pz: oben.z }); expect(B.boardable(oben.x, oben.z)).toBeNull(); expect(B.prompt(oben.x, oben.z)!.hint).toContain('unten am Bahnsteig');
  });
  it('beim Mitfahren endet die Röhre genau an der Halle', () => {
    const k = B.betrieb.daten.kurse.find((q) => q.linie === '66' && q.nach === 'Siegburg')!, r = new Roehre(new THREE.Group(), S), [a, b] = S.hallen(k)[2]; for (let i = 0; i < 12; i++) expect(r.update(k, (a + b) / 2)).toBe(true); expect(r.anzahl).toBeGreaterThan(2); expect(station(k, (a + b) / 2, S).art).toBe(0); expect(station(k, (a + b) / 2).art).not.toBe(0);
    const raum = new THREE.Group(), eng = new Roehre(raum, S); for (let i = 0; i < 12; i++) eng.update(k, (a + b) / 2); const p = new THREE.Vector3(), m = stelle(k, (a + b) / 2); let nah = Infinity; raum.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const at = o.geometry.attributes.position; for (let i = 0; i < at.count; i++) nah = Math.min(nah, p.fromBufferAttribute(at, i).setY(0).distanceTo(new THREE.Vector3(m.x, 0, m.z))); }); expect(nah).toBeGreaterThan(30);
  });
});
