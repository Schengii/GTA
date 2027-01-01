import { beforeAll, describe, expect, it } from 'vitest';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { einsatzfahrt } from './einsatzfahrt';
import { type MapWay, Way, WayFlag } from './mapFormat';
import { bonnTown, setBonnBase } from './region';
import { Staus, gasseImmer, gassenMitte, gassenSeite, wellenTempo } from './stau';
import { makeRng } from '../world/rng';
import { bonnDatei } from './testdaten';
import { BonnTown, bonnDrive } from './town';
import { BonnDriver, type BonnTraffic } from './traffic';
import { TrafficNet, laneOffsets } from './trafficNet';

const strasse = (lanes: number, w = lanes * 36 + 12): MapWay => ({ cls: Way.autobahn, flags: WayFlag.einbahn, lanes, speed: 100, w, pl: 0, pr: 0, name: 'A', pts: [] }) as unknown as MapWay;
let town: BonnTown, net: TrafficNet;
beforeAll(() => { setBonnBase(bonnDatei('basis')); town = new BonnTown(bonnDatei('karte')); Object.assign(bonnTown, { map: town, drive: bonnDrive }); net = new TrafficNet(town.drive, town.crossings); return () => { Object.assign(bonnTown, { map: null, drive: null, einsatz: null }); }; });

describe('Rettungsgasse', () => {
  it('nur der linke Streifen weicht nach links, alle anderen nach rechts', () => {
    for (const n of [2, 3, 4]) { const w = strasse(n), o = laneOffsets(w, false), s = o.map((off) => gassenSeite(w, false, off, 1.85, 1.5)); expect(s[0]).toBeLessThan(-0.5); for (const q of s.slice(1)) expect(q).toBeGreaterThan(0.5); }
  });
  it('die Gasse ist breit genug für ein Feuerwehrauto', () => {
    const w = strasse(2), o = laneOffsets(w, false), l = o[0] + gassenSeite(w, false, o[0], 1.85, 1.5) + 0.93, r = o[1] + gassenSeite(w, false, o[1], 1.85, 1.5) - 0.93, m = o[0] + gassenMitte(w, false);
    expect(r - l).toBeGreaterThan(VEHICLE_SPECS.firetruck.width + 0.6); expect(m).toBeGreaterThan(l + 1.2); expect(m).toBeLessThan(r - 1.2);
  });
  it('bei einem Streifen fährt man rechts ran, ohne Blaulicht bildet man sie nur auf Autobahn und Schnellstraße', () => {
    expect(gassenSeite(strasse(1, 50), false, 0, 1.85, 1.2)).toBeCloseTo(1.2); expect(gassenMitte(strasse(1, 50), false)).toBe(0);
    expect(gasseImmer(strasse(2), false)).toBe(true); expect(gasseImmer({ ...strasse(2), cls: Way.haupt }, false)).toBe(false);
  });
});

describe('Stau', () => {
  it('läuft in Wellen und löst sich am Ende auf', () => { const v = Array.from({ length: 400 }, (_, i) => wellenTempo(i / 4, 0, 200)); expect(Math.min(...v)).toBe(0); expect(Math.max(...v)).toBeLessThan(5); expect(wellenTempo(199.9, 0, 200)).toBeGreaterThan(12); });
  it('liegt auf einer großen Straße, verschwindet nach seiner Dauer und meldet sich', () => {
    const S = new Staus(net, () => 0.4), l = net.good.findIndex((g, i) => !!g && net.way(i).name === 'A 565' && !(net.way(i).flags & WayFlag.rampe) && net.graph.edges[i >> 1].len > 80), p = net.at(l, 5); let neu = ''; S.onNeu = (q) => { neu = q.name; };
    const s = S.bilde(l, 300, 60)!; expect(neu).toBe('A 565'); expect(s.laenge).toBeGreaterThan(120); expect(S.tempo(l, 5)).not.toBeNull(); for (let i = 0; i < 61; i++) S.update(1, p.x, p.z); expect(S.liste.length).toBe(0); expect(S.tempo(l, 5)).toBeNull();
  });
  it('im Berufsverkehr stockt es an mehreren Stellen zugleich, mit Abstand und ohne gemeinsame Straßenstücke', () => {
    const S = new Staus(net, makeRng(7)); let meist = 0, ruhig = 0; for (let i = 0; i < 2400; i++) { S.update(1, -9700, -700, 1); meist = Math.max(meist, S.liste.length); for (const a of S.liste) for (const b of S.liste) if (a !== b) { expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(200); for (const l of a.stuecke.keys()) expect(b.stuecke.has(l)).toBe(false); } }
    const R = new Staus(net, makeRng(7)); for (let i = 0; i < 2400; i++) { R.update(1, -9700, -700, 0); ruhig = Math.max(ruhig, R.liste.length); } expect(meist).toBe(3); expect(ruhig).toBeLessThanOrEqual(2);
  });
  it('auf der Autobahn halten die Wagen im Stau die Gasse frei, der Rettungswagen kommt durch', () => {
    const l = net.good.findIndex((g, i) => !!g && net.way(i).cls === Way.autobahn && !(net.way(i).flags & (WayFlag.rampe | WayFlag.bruecke | WayFlag.tunnel)) && laneOffsets(net.way(i), (i & 1) === 1).length === 2 && net.graph.edges[i >> 1].len > 260), S = net.staus = new Staus(net, () => 0.5); expect(l).toBeGreaterThanOrEqual(0);
    const len = net.graph.edges[l >> 1].len, wagen: Vehicle[] = [], fahrer: BonnDriver[] = []; S.bilde(l, len - 1, 1e5);
    for (let s = 50; s < Math.min(200, len - 60); s += 9) for (const streifen of [0, 1]) { const at = net.at(l, s); let n = 0; const v = new Vehicle(VEHICLE_SPECS.sedan, at.x, at.z, Math.atan2(at.tx, at.tz)), d = new BonnDriver(v, net, l, s, () => (++n === 2 ? streifen / 3 + 0.1 : 0.5)), off = d.route.legs[0].off; v.x -= at.tz * off; v.z += at.tx * off; v.sync(); wagen.push(v); fahrer.push(d); }
    const lauf = (n: number, mehr?: () => void) => { for (let i = 0; i < n; i++) { S.liste[0].t += 0.05; for (const d of fahrer) d.step(0.05, null, wagen, []); mehr?.(); } }; lauf(700);
    const shift = (r: number) => fahrer.filter((d) => d.route.legs[0].lane === l && d.route.legs[0].right === r).map((d) => (d as unknown as { shift: number }).shift); for (const q of shift(1)) expect(q).toBeLessThan(0.05); for (const q of shift(0)) expect(q).toBeGreaterThan(-0.05); expect(shift(1).filter((q) => q < -0.6).length).toBeGreaterThan(shift(1).length * 0.6);
    const a = net.at(l, 8), off = laneOffsets(net.way(l), (l & 1) === 1)[0], rtw = new Vehicle(VEHICLE_SPECS.ambulance, a.x - a.tz * off, a.z + a.tx * off, Math.atan2(a.tx, a.tz)), fahre = einsatzfahrt({ roads: net, vehicles: wagen, raeume: () => false } as unknown as BonnTraffic), z = net.at(l, len - 6), st = {}; rtw.careful = true; wagen.push(rtw); let t = 0, d = 1e3;
    lauf(1800, () => { if (d < 12) return; t += 0.05; d = fahre(rtw, st, z.x, z.z, 10, 0.05, null) ?? 1e3; for (const q of fahrer) if (Math.hypot(q.vehicle.x - rtw.x, q.vehicle.z - rtw.z) < 130) q.gasse(rtw); });
    expect(d).toBeLessThan(12); expect(t).toBeLessThan(75); net.staus = null;
  });
});
