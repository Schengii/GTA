import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { TramCar } from '../trains/tram';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { setCarData } from '../vehicles/carData';
import type { Collider } from '../world/city';
import { BahnBetrieb, type BahnDaten, Gleis, type Hindernis, type Zug, freieStrecke, readBahn, stelle } from './bahnNetz';
import { BonnBahn, type BahnUmfeld } from './bahnen';
import { bonnTown, setBonnBase } from './region';
import { BonnTown } from './town';
import { BonnDriver } from './traffic';
import { TrafficNet } from './trafficNet';
import { EINSTIEGE } from './ubahn';
import { BAUM, Schranke, Uebergaenge, baumlaenge, masse } from './uebergang';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
const zufall = (n: number) => () => ((n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
let daten: BahnDaten, town: BonnTown, net: TrafficNet;
beforeAll(() => {
  for (const f of ['bahn', 'zuege', 'schranken']) setCarData(Uint8Array.from(fs.readFileSync(`src/bonn/${f}.bin`)).buffer as ArrayBuffer);
  setBonnBase(load('basis')); town = new BonnTown(load('karte')); bonnTown.map = town; net = new TrafficNet(town.drive, town.crossings); daten = readBahn(load('bahn'));
});
const stadt = () => ({ has: () => true, extraColliders: [] as Collider[], pushOutCircle: () => null });

describe('Schranke', () => {
  it('erst Gelb, dann Rot, dann senken sich die Bäume; nach dem Zug wieder auf', () => {
    const s = new Schranke(26, true), folge: string[] = []; let t = 0; const lauf = (sek: number, an: (t: number) => number) => { for (let i = 0; i < sek * 20; i++, t += 0.05) { s.step(0.05, an(t)); if (folge.at(-1) !== s.licht) folge.push(s.licht); } };
    lauf(5, () => 60); expect(s.zu).toBe(false); lauf(2, () => 24); expect([s.licht, s.ein]).toEqual(['gelb', 0]); lauf(4, () => 20); expect([s.licht, s.ein]).toEqual(['rot', 0]); expect(s.laeutet).toBe(true);
    lauf(9.5, () => 12); expect(s.ein).toBe(1); expect(s.aus).toBeLessThan(1); lauf(5, () => 0); expect(s.aus).toBe(1); expect(s.laeutet).toBe(false); lauf(3, () => Infinity); expect(s.licht).toBe('rot'); lauf(4, () => Infinity); expect(s.zu).toBe(false); expect(s.ein).toBe(0); expect(folge).toEqual(['aus', 'gelb', 'rot', 'aus']);
  });
  it('kommt gleich der nächste Zug, bleiben die Schranken unten', () => { const s = new Schranke(26, true); s.step(0, 0, true); expect(s.ein).toBe(1); for (let i = 0; i < 200; i++) s.step(0.05, 33); expect(s.ein).toBe(1); for (let i = 0; i < 40; i++) s.step(0.05, 50); expect(s.ein).toBeLessThan(1); });
});

describe('Bahnübergänge in Bonn', () => {
  it('Schranken stehen außerhalb des Gleises und reichen über ihre Fahrbahn', () => {
    for (const u of daten.uebergaenge) { const { a, quer } = masse(u), schraeg = Math.sqrt(Math.max(0, 1 - quer * quer)); expect(a * quer - (u.w / 2) * schraeg - u.halb * quer, u.name).toBeGreaterThan(2.5); if (u.art < 1 || u.art > 3) continue; const l = baumlaenge(u); expect(BAUM).toContain(l); expect(Math.abs(l - (u.art === 3 ? u.w + 0.9 : u.w / 2 + 0.6)), u.name).toBeLessThan(2.1); }
  });
  it('jede Straße mit Schranken hat Haltelinien für ihre Fahrstreifen, abgebaut bleibt nichts zurück', () => {
    const scene = new THREE.Group(), c = stadt(), b = new BahnBetrieb(daten, zufall(5)); let ohne = 0, n = 0;
    for (const u of daten.uebergaenge) {
      const l = new Uebergaenge(scene, c, [u], b, town.crossings); l.update(1, u.x, u.z); expect(scene.children.length).toBe(1); if (u.art) expect(c.extraColliders.length).toBeGreaterThan(1);
      if (!u.weg && u.art) { n++; const h = (l as unknown as { da: Map<number, { halte: unknown[] }> }).da.get(u.nr)!.halte.length; if (!h) ohne++; } l.update(1, u.x + 5000, u.z); expect(scene.children.length).toBe(0); expect(c.extraColliders.length).toBe(0);
    }
    expect(n).toBeGreaterThan(20); expect(ohne).toBeLessThan(3);
  });
  it('Autos halten vor geschlossenen Schranken und fahren danach weiter', () => {
    const u = daten.uebergaenge.find((q) => q.name === 'Rheinweg' && !q.weg)!, regeln = town.crossings, { halt } = masse(u); let zu = true, n = 0;
    for (const e of [1, -1]) {
      const at = regeln.laneAt(u.x - u.dx * e * halt, u.z - u.dz * e * halt, u.dx * e, u.dz * e); if (!at || !net.good[at.lane] || at.s < 12) continue; n++; const h = { s: at.s, weit: 2 * halt, get zu() { return zu; } }; zu = true; regeln.sperre(at.lane, h);
      const from = Math.max(3, at.s - 45), a = net.at(at.lane, from), v = new Vehicle(VEHICLE_SPECS.sedan, a.x, a.z, Math.atan2(a.tx, a.tz)), d = new BonnDriver(v, net, at.lane, from, zufall(2)); const q = () => ((u.x - v.x) * u.dx + (u.z - v.z) * u.dz) * e;
      for (let t = 0; t < 20; t += 0.05) d.step(0.05, null, [v], [], undefined); expect(q()).toBeGreaterThan(halt + v.spec.length / 2 - 0.8); expect(v.speed).toBeLessThan(0.2); expect(d.why).toBe('rail');
      zu = false; for (let t = 0; t < 15; t += 0.05) d.step(0.05, null, [v], [], undefined); expect(q()).toBeLessThan(0); regeln.frei(at.lane, h); expect(regeln.bahn(at.lane).length).toBe(0);
    }
    expect(n).toBeGreaterThan(0);
  });
  it('Fußgänger warten vor der Schranke, wer dazwischen ist, geht weiter', () => {
    const u = daten.uebergaenge.find((q) => q.name === 'Lessingstraße')!, b = new BahnBetrieb(daten, zufall(5)), l = new Uebergaenge(new THREE.Group(), stadt(), [u], b, town.crossings); l.update(1, u.x, u.z); const s = l.stand(u.nr)!, { a } = masse(u), p = (m: number) => [u.x + u.dx * m, u.z + u.dz * m] as const;
    s.step(0, 0, true); const [x, z] = p(a + 0.8); expect(l.wartet(x, z, ...p(0))).toBe(true); expect(l.wartet(x, z, ...p(a + 20))).toBe(false); expect(l.wartet(...p(a - 2), ...p(-a - 5))).toBe(false); s.step(0, Infinity, true); expect(l.wartet(x, z, ...p(0))).toBe(false);
  });
});

describe('Bahnen im Spiel', () => {
  const umfeld = (o: Partial<BahnUmfeld>): BahnUmfeld => ({ vehicles: [], peds: [], foot: null, px: 0, py: 0, pz: 0, cx: 0, cz: 0, night: 0, mit: null, ...o });
  it('sehen Autos und Menschen im Gleis, nicht daneben und nicht auf der Brücke darüber', () => {
    const k = daten.kurse.find((q) => q.linie === '61')!, i = [...k.art].findIndex((a, j) => j > 20 && a === Gleis.eben), s = k.s[i], p = stelle(k, s + 20), a = stelle(k, s + 19), h = Math.atan2(p.x - a.x, p.z - a.z), auto = (quer: number, y = p.y, o: Partial<Hindernis> = {}): Hindernis => ({ x: p.x + Math.cos(h) * quer, z: p.z - Math.sin(h) * quer, y, heading: h, l: 2.2, b: 0.9, v: 0, wer: 'auto', ...o });
    expect(freieStrecke(k, s, 60, 1.2, [auto(0)]).d).toBeCloseTo(17.8, 0); expect(freieStrecke(k, s, 60, 1.2, [auto(3)]).d).toBe(Infinity); expect(freieStrecke(k, s, 60, 1.2, [auto(3, p.y, { heading: h + Math.PI / 2 })]).d).toBeLessThan(25); expect(freieStrecke(k, s, 60, 1.2, [auto(0, p.y + 6)]).d).toBe(Infinity); expect(freieStrecke(k, s, 10, 1.2, [auto(0)]).d).toBe(Infinity);
  });
  it('erscheinen in der Nähe, halten vor einem Auto im Gleis, nehmen den Fahrgast mit und setzen ihn am nächsten Halt ab', () => {
    const scene = new THREE.Group(), bahn = new BonnBahn(scene, daten, zufall(9)), k = daten.kurse.find((q) => q.linie === '61' && q.nach === 'Dottendorf')!, b = bahn.betrieb as unknown as { zuege: Zug[]; raus(z: Zug): void; stelleAuf(z: Zug, s: number): boolean }, z = b.zuege.find((q) => q.kurs === k)!;
    for (const q of b.zuege) if (q.pause <= 0) b.raus(q); for (const q of b.zuege) q.pause = 1e6; const h = 3, ziel = bahn.betrieb.ziel(z, h); expect(b.stelleAuf(z, ziel - 60)).toBe(true); const q = stelle(k, k.halte[h].s), vor = stelle(k, ziel - 20), n = stelle(k, ziel - 19); const v = new Vehicle(VEHICLE_SPECS.sedan, vor.x, vor.z, Math.atan2(n.x - vor.x, n.z - vor.z)); v.group.position.y = vor.y;
    const u = umfeld({ vehicles: [v], px: q.x, pz: q.z, cx: q.x, cz: q.z }); let laeutet = 0; bahn.onHorn = () => { laeutet++; };
    for (let t = 0; t < 15; t += 0.05) bahn.update(0.05, u); expect(scene.children.length).toBe(1); expect(z.v).toBeLessThan(0.1); expect(ziel - z.s).toBeGreaterThan(20); expect(laeutet).toBeGreaterThan(0); expect(bahn.sichtbar(false).length).toBe(1);
    u.vehicles = []; let car: TramCar | null = null, steig = { x: q.x, z: q.z }; const p = bahn.plaetze.find((o) => o.kurs === k && o.h === h)!, seite = k.halte[h].rechts ? 1 : -1; steig = { x: p.x - p.dz * seite * 2.5, z: p.z + p.dx * seite * 2.5 }; expect(bahn.prompt(steig.x, steig.z)?.hint).toContain('61 nach Dottendorf');
    for (let t = 0; t < 40 && !car; t += 0.05) { bahn.update(0.05, u); car = bahn.boardable(steig.x, steig.z); } expect(car).toBeTruthy(); expect(bahn.atStop(car!)).toBe(true); expect(bahn.nextStop(car!).name).toBe(k.halte[h].name);
    for (let t = 0; t < 200; t += 0.05) { bahn.update(0.05, { ...u, mit: car, px: car!.x, pz: car!.z }); if (z.halt === h + 1 && bahn.atStop(car!)) break; } expect(bahn.nextStop(car!).name).toBe(k.halte[h + 1].name); const aus = bahn.stopSpot(car!.tram, car!), e = stelle(k, k.halte[h + 1].s); expect(Math.hypot(aus.x - e.x, aus.z - e.z)).toBeLessThan(25);
  });
  it('an jedem Zugang der U-Bahn fährt eine Linie', () => { const bahn = new BonnBahn(new THREE.Group(), daten, zufall(9)); for (const a of EINSTIEGE) { const r = bahn.prompt(a.o[0] - a.u[0] * 1.5, a.o[1] - a.u[1] * 1.5); expect(r, a.model).toBeTruthy(); expect(r!.hint, a.model).toMatch(/ nach /); } });
});
