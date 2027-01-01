import { beforeAll, describe, expect, it } from 'vitest';
import { laermSchleife } from '../audio/baulaerm';
import { Way, WayFlag } from './mapFormat';
import { setBonnBase } from './region';
import { tonnenPlaetze } from './stadtreinigung';
import { bonnDatei } from './testdaten';
import { BonnTown } from './town';
import { TrafficNet } from './trafficNet';
import { type Baustelle, FELD, FREI, absperrung, arbeitet, feldPlan, punkt } from './werktagplan';

let net: TrafficNet; const alle: Baustelle[] = [];
beforeAll(() => {
  setBonnBase(bonnDatei('basis')); const town = new BonnTown(bonnDatei('karte')); net = new TrafficNet(town.drive, town.crossings); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const e of net.graph.nodes) { x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); z0 = Math.min(z0, e.z); z1 = Math.max(z1, e.z); }
  for (let a = Math.floor(x0 / FELD); a <= x1 / FELD; a++) for (let c = Math.floor(z0 / FELD); c <= z1 / FELD; c++) alle.push(...feldPlan(net, a, c));
});

describe('Bonner Baustellen', () => {
  it('jede Art kommt in der Stadt vor, und derselbe Plan kommt bei jeder Anfrage heraus', () => {
    const zahl = new Map<string, number>(); for (const b of alle) zahl.set(b.art, (zahl.get(b.art) ?? 0) + 1); for (const art of ['graben', 'decke', 'leitung', 'spur', 'kehren']) expect(zahl.get(art) ?? 0, art).toBeGreaterThan(0);
    expect(alle.length).toBeGreaterThan(200); const b = alle[40], nochmal = feldPlan(net, Math.floor(b.x / FELD), Math.floor(b.z / FELD)); expect(nochmal.some((q) => q.art === b.art && q.x === b.x && q.z === b.z)).toBe(true);
  });
  it('neben jeder Baustelle bleibt die Fahrbahn breit genug, und keine liegt auf Brücke, Rampe, im Tunnel oder Kreisel', () => {
    for (const b of alle) {
      const w = net.way(b.lane), back = (b.lane & 1) === 1; expect(w.flags & (WayFlag.bruecke | WayFlag.tunnel | WayFlag.kreisel | WayFlag.rampe), b.name).toBe(0); if (b.art === 'kehren') continue;
      const links = -(w.w / 20) + (back ? w.pr : w.pl) / 10; expect(b.r0 - links, `${b.name} ${b.art}`).toBeGreaterThan(FREI - 0.01); expect(b.r1, b.name).toBeLessThanOrEqual(b.rand); if (b.art === 'spur') expect(w.cls).toBeLessThanOrEqual(Way.schnell);
    }
  });
  it('Baken und Schranken stehen im gesperrten Streifen, der Trichter wird zur Fahrbahn hin breiter', () => {
    for (const b of alle) { if (b.art === 'kehren') continue; const { baken, schranken } = absperrung(b); expect(schranken.length).toBe(2); for (const q of baken) { expect(q.r, b.art).toBeGreaterThan(b.r0 - 0.01); expect(q.r, b.art).toBeLessThan(b.r1); expect(q.v).toBeGreaterThanOrEqual(-b.vor); expect(q.v).toBeLessThanOrEqual(b.nach); } expect(baken[1].r).toBeLessThan(baken[0].r); }
  });
  it('rechts und voraus liegen richtig herum', () => { const b = { x: 10, z: 20, tx: 0, tz: 1 }; expect(punkt(b, 0, 5)).toEqual({ x: 10, z: 25 }); expect(punkt(b, 3, 0)).toEqual({ x: 7, z: 20 }); }); // Fahrt nach +z, rechts ist −x
  it('gearbeitet wird tagsüber', () => { expect(arbeitet(10, 'graben', 0)).toBe(true); expect(arbeitet(10, 'graben', 5)).toBe(false); expect(arbeitet(10, 'kehren', 6)).toBe(false); expect(arbeitet(22, 'graben')).toBe(false); expect(arbeitet(6.5, 'kehren')).toBe(true); expect(arbeitet(6.5, 'decke')).toBe(false); });
});

describe('Bonner Müllabfuhr und Lärm', () => {
  it('Tonnen stehen rechts neben der Fahrbahn, die Vorderseite zeigt zur Straße', () => {
    let n = 0; for (let lane = 0; lane < net.graph.edges.length * 2 && n < 300; lane += 7) for (const p of tonnenPlaetze(net, lane)) {
      n++; const m = net.at(lane, p.s), r = -(p.x - m.x) * m.tz + (p.z - m.z) * m.tx; expect(r).toBeCloseTo(net.way(lane).w / 20 + 0.6, 3); expect(Math.sin(p.ry) * (m.x - p.x) + Math.cos(p.ry) * (m.z - p.z), 'Vorderseite').toBeGreaterThan(0);
    } expect(n).toBeGreaterThanOrEqual(300);
  });
  it.each(['hammer', 'platte', 'bagger', 'walze', 'blaeser'] as const)('Klang %s: hörbar, nicht übersteuert, ohne Knacken an der Naht', (art) => {
    const s = laermSchleife(art, 22050); let q = 0, sprung = 0; for (let i = 0; i < s.length; i++) { q += s[i] * s[i]; if (i) sprung = Math.max(sprung, Math.abs(s[i] - s[i - 1])); } expect(Math.sqrt(q / s.length)).toBeGreaterThan(0.03); expect(Math.max(...s)).toBeLessThanOrEqual(1); expect(Math.abs(s[0] - s[s.length - 1])).toBeLessThanOrEqual(sprung + 0.001);
  });
});
