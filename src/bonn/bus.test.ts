import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { setCarData } from '../vehicles/carData';
import { busSeats } from '../vehicles/serviceBody';
import { busShape } from '../vehicles/heavyBody';
import { Vehicle } from '../vehicles/vehicle';
import { type BusLinie, HALT, TAKT, abfahrt, readBus, stand, streifen, unterwegs } from './busNetz';
import { BusFahrer, Nachlaeufer, STADTBUS, wagenDer } from './busse';
import { bonnTown, setBonnBase } from './region';
import { BonnTown } from './town';
import type { BonnTraffic } from './traffic';
import { TrafficNet } from './trafficNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let net: TrafficNet, linien: BusLinie[];
beforeAll(() => { setCarData(Uint8Array.from(fs.readFileSync('src/bonn/stadtbus.bin')).buffer as ArrayBuffer); setBonnBase(load('basis')); const town = new BonnTown(load('karte')); bonnTown.map = town; net = new TrafficNet(town.drive, town.crossings); linien = readBus(load('bus'), net); });

describe('Buslinien in Bonn', () => {
  it('die Verläufe passen zur Karte: Streifen hängen zusammen, Halte liegen der Reihe nach und nahe am Mast', () => {
    const da = new Set(linien.map((l) => l.linie)); for (const l of ['600', '601', '602', '604', '606', '608', '610', '800', 'N1']) expect(da.has(l), l).toBe(true);
    let fern = 0, alle = 0;
    for (const l of linien) {
      const wer = `${l.linie} nach ${l.nach}`; expect(l.halte.length, wer).toBeGreaterThan(2); expect(l.lang, wer).toBeGreaterThan(500);
      for (let i = 1; i < l.lanes.length; i++) expect(net.end(l.lanes[i - 1]), `${wer}, Streifen ${i}`).toBe(net.start(l.lanes[i]));
      l.halte.forEach((h, k) => { if (k) { expect(h.at, `${wer}: ${h.name}`).toBeGreaterThan(l.halte[k - 1].at); expect(h.ab).toBeGreaterThan(l.halte[k - 1].ab); } expect(h.name).not.toBe(''); const p = net.at(l.lanes[h.i], h.s); alle++; if (Math.hypot(p.x - h.x, p.z - h.z) > 16) fern++; });
    }
    expect(fern / alle).toBeLessThan(0.03);
  });
  it('Fahrplan: Der Bus steht zur Abfahrtszeit am Halt, kommt im Takt und nachts seltener', () => {
    const l = linien.find((q) => q.linie === '604')!, h = l.halte[3]; expect(stand(l, h.ab - 0.01)).toBeCloseTo(h.at, 1); expect(stand(l, h.ab - HALT + 0.5)).toBeCloseTo(h.at, 1); expect(stand(l, 0)).toBeLessThan(1); expect(stand(l, 1e6)).toBeCloseTo(l.lang, 3);
    const q = streifen(l, h.at); expect(q.i).toBe(h.i); expect(q.s).toBeCloseTo(h.s, 3);
    const t = abfahrt(l, 3, 5000, 0); expect(t).toBeLessThan(TAKT); expect(unterwegs(l, 5000 + t, 0).some((f) => Math.abs(f.at - h.at) < 0.5)).toBe(true); expect(unterwegs(l, 5000, 0).length).toBeGreaterThan(unterwegs(l, 5000, 1).length);
    const n = linien.find((o) => o.linie === 'N1')!; expect(unterwegs(n, 5000, 0)).toHaveLength(0); expect(abfahrt(n, 1, 5000, 0)).toBe(Infinity); expect(unterwegs(n, 5000, 1).length).toBeGreaterThan(0); expect(abfahrt(l, l.halte.length - 1, 5000, 0)).toBe(Infinity);
  });
  it('der Bus hält an seinen Haltestellen, öffnet die Türen und fährt weiter', () => {
    const l = linien.find((q) => q.linie === '604')!, h0 = l.halte.findIndex((h, k) => k > 0 && k < l.halte.length - 3 && h.i < l.lanes.length - 90), h = l.halte[h0], i = Math.max(0, h.i - 2), a = net.at(l.lanes[i], 1), v = new Vehicle(STADTBUS, a.x, a.z, Math.atan2(a.tx, a.tz));
    const d = new BusFahrer(v, { roads: net, mitte: () => 0 } as unknown as BonnTraffic, l, 'x', i, 1); expect(d.h).toBe(h0); const orte: number[] = []; let auf = 0, t = 0;
    for (; t < 240 && orte.length < 3; t += 0.05) { const vorher = d.dwell; d.step(0.05, null, [v], [], t); if (d.dwell > 0 && vorher <= 0) { const p = net.at(l.lanes[d.halt.i], d.halt.s); orte.push(Math.hypot(v.x - p.x, v.z - p.z)); } if (d.dwell > 2 && (v as unknown as { busDoorK: number }).busDoorK >= 1) auf++; }
    expect(orte).toHaveLength(3); for (const o of orte) expect(o).toBeLessThan(6); expect(auf).toBeGreaterThan(20); expect(d.stuck).toBe(false);
  });
  it('Gelenkbus: Der Nachläufer hängt am Gelenk, läuft in der Kurve innen und der Balg schließt die Lücke', () => {
    const { vorn, hinten } = wagenDer('604'); expect(wagenDer('606').hinten).toBeNull(); expect(wagenDer('540').vorn.name).toBe('Regionalbus'); const v = new Vehicle(vorn, 0, 0, 0), n = new Nachlaeufer(v, hinten!), w = n.wagen, sh = busShape(hinten!); expect(w.z).toBeCloseTo(-8.6, 3); expect(w.towedBy).toBe(v);
    for (const t of sh.doors) for (const r of sh.axles) expect(Math.abs(t.z - r)).toBeGreaterThan(t.w / 2 + sh.archR);
    const R = 12, am = () => Math.hypot(v.x + Math.sin(v.heading) * -4.65 - w.x - Math.sin(w.heading) * 3.95, v.z + Math.cos(v.heading) * -4.65 - w.z - Math.cos(w.heading) * 3.95); let knick = 0;
    for (let t = 0; t < 400; t++) { v.heading += 0.1 / R; v.x += Math.sin(v.heading) * 0.1; v.z += Math.cos(v.heading) * 0.1; v.sync(); n.folge(0.02); expect(am()).toBeLessThan(1e-6); knick = v.heading - w.heading; }
    expect(knick).toBeGreaterThan(0.25); expect(knick).toBeLessThan(0.75); const p = (v.group.children.at(-1) as THREE.Mesh).geometry.getAttribute('position'), e = new THREE.Vector3(), L = 8 * 26; w.group.updateMatrixWorld(); v.group.updateMatrixWorld();
    for (let i = 0; i < 8; i++) { e.fromBufferAttribute(p, L + i).applyMatrix4(v.group.matrixWorld); w.group.worldToLocal(e); expect(e.z).toBeCloseTo(3.43, 1); expect(Math.abs(e.x)).toBeLessThan(1.22); }
  });
  it('Stadtbus: zwölf Meter lang, Türen und Räder überschneiden sich nicht, Anzeigen sitzen am Wagen', () => {
    const v = new Vehicle(STADTBUS, 0, 0, 0), sh = busShape(STADTBUS), box = new THREE.Box3().setFromObject(v.group), g = box.getSize(new THREE.Vector3()); expect(g.z).toBeGreaterThan(11.9); expect(g.z).toBeLessThan(12.6); expect(g.y).toBeLessThan(3.4); expect(g.y).toBeGreaterThan(2.9);
    for (const t of sh.doors) { expect(Math.abs(t.z) + t.w / 2).toBeLessThan(STADTBUS.length / 2); for (const r of sh.axles) expect(Math.abs(t.z - r)).toBeGreaterThan(t.w / 2 + sh.archR); } expect(busSeats(STADTBUS).length).toBeGreaterThan(10);
  });
});
