import { beforeAll, describe, expect, it } from 'vitest';
import { makeRng } from '../world/rng';
import { type MapWay, Way } from './mapFormat';
import { BONN_BOX } from './region';
import { RoadGraph } from './roadGraph';
import { BonnTown } from './town';
import { Gleisfeld, type Stroll, WalkNet, strollOffset } from './walkNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const way = (pts: number[], more: Partial<MapWay> = {}): MapWay => ({ cls: Way.wohn, flags: 0, lanes: 2, speed: 50, w: 60, pl: 0, pr: 0, name: '', pts, ...more });
/** Kreuzung bei (100, 100): vier Straßen zu 100 m, 6 m breit. */
const kreuz = () => new WalkNet(new RoadGraph([way([0, 1000, 1000, 1000, 2000, 1000]), way([1000, 0, 1000, 1000, 1000, 2000])], 0, 0, true));

describe('Gehwege an einer Kreuzung', () => {
  const net = kreuz(), g = net.graph, west = g.edges.findIndex((e) => e.pts[0] === 0 && e.pts[1] === 100), mitte = g.edges[west].b;
  it('rechts gehend biegt man rechts ab, ohne die Straße zu betreten', () => {
    const s: Stroll = { edge: west, dir: 1, side: 1, off: strollOffset(net.way(west), 0.5) }; let frei = 0, quer = 0; const rnd = makeRng(5); expect(net.end(s)).toBe(mitte); expect(net.at(s, 50).z).toBeCloseTo(100 + s.off, 3); // nach Osten: rechts ist Süden
    for (let i = 0; i < 300; i++) {
      const n = net.next(s, rnd, 0.5), ziel = net.at(n.stroll, 40), c = n.pts.filter((p) => p.cross !== undefined).length; if (!c) { frei++; expect(ziel.z).toBeGreaterThan(130); expect(ziel.x).toBeLessThan(100); } else quer++; // ohne Überweg nur nach Süden, auf der Westseite
      for (const p of n.pts) { expect(Math.abs(p.x - 100)).toBeGreaterThan(3); expect(Math.abs(p.z - 100)).toBeGreaterThan(3); } // Ecken liegen neben beiden Fahrbahnen
      for (let k = 1; k < n.pts.length; k++) expect(n.pts[k].cross).toBeDefined();
    }
    expect(frei).toBeGreaterThan(40); expect(quer).toBeGreaterThan(40);
  });
  it('auf der Flucht läuft man vom Gefahrenort weg', () => {
    const s: Stroll = { edge: west, dir: 1, side: 1, off: 4 }, rnd = makeRng(7); let weg = 0; for (let i = 0; i < 100; i++) { const n = net.next(s, rnd, 0.5, { x: 100, z: 40 }); if (net.at(n.stroll, 40).z > 95) weg++; } expect(weg).toBeGreaterThan(80);
  });
  it('am Ende der Straße kehrt man auf der anderen Seite um', () => { const s: Stroll = { edge: west, dir: -1, side: 1, off: 4 }, n = net.next(s, () => 0.5, 0.5); expect(n.stroll).toEqual({ edge: west, dir: 1, side: -1, off: 4 }); expect(net.at(n.stroll, 30).z).toBeCloseTo(net.at(s, 70).z, 3); });
});

describe('Gebauter Gehweg', () => {
  /** Fahrbahn 5 m breit je Seite (die Karte sagt 3 m), dann 2 m Gehweg, dann Gras; `kahl`: südlich nur Asphalt. */
  const belag = (kahl: boolean) => (x: number, z: number): 0 | 1 | 2 => { const a = Math.min(Math.abs(x - 100), Math.abs(z - 100)); return kahl && z > 100 && Math.abs(x - 100) > 5 ? 0 : a < 5 ? 0 : a < 7 ? 1 : 2; };
  const netz = (kahl = false) => new WalkNet(new RoadGraph([way([0, 1000, 1000, 1000, 2000, 1000]), way([1000, 0, 1000, 1000, 1000, 2000])], 0, 0, true), belag(kahl));
  const west = (n: WalkNet) => n.graph.edges.findIndex((e) => e.pts[0] === 0 && e.pts[1] === 100);
  it('rückt von der Fahrbahn auf das Pflaster, auch wenn die Karte die Straße zu schmal angibt', () => {
    const n = netz(), b = belag(false), rnd = makeRng(3); for (const k of [0, 0.5, 1]) for (const side of [1, -1] as const) { const s: Stroll = { edge: west(n), dir: 1, side, off: strollOffset(n.way(west(n)), k) }; expect(b(n.at(s, 40).x, n.at(s, 40).z)).toBe(0); const p = n.platz(s, 40); expect(b(p.x, p.z), `${k} ${side}`).toBe(1); }
    const s: Stroll = { edge: west(n), dir: 1, side: 1, off: 4 }; for (let i = 0; i < 60; i++) for (const p of n.next(s, rnd, 0.5).pts) expect(b(p.x, p.z)).toBe(1); // auch die Ecken
  });
  it('Punkte auf der Fahrbahn zwischen zwei Gehwegen werden zu einer Überquerung', () => {
    const n = netz(), g = n.glatt({ x: 40, z: 94 }, [{ x: 42, z: 98 }, { x: 43, z: 102 }, { x: 44, z: 106 }]); expect(g).toHaveLength(1); expect(g[0]).toMatchObject({ x: 44, z: 106 }); expect(g[0].cross).toBeDefined();
    const weit = [{ x: 60, z: 100 }, { x: 90, z: 100 }, { x: 94, z: 106 }]; expect(n.glatt({ x: 40, z: 106 }, weit)).toHaveLength(3); // zu weit für einen Zug: Punkte bleiben
  });
  it('niemand geht längs auf dem Bahnkörper, quer darüber schon', () => {
    const g = new Gleisfeld([{ pts: [0, 1070, 2000, 1070] }], 0, 0); expect(g.da(50, 106, 1, 0)).toBe(true); expect(g.da(50, 106, 0, 1)).toBe(false); expect(g.da(50, 111, 1, 0)).toBe(false);
    const n = new WalkNet(new RoadGraph([way([0, 1000, 1000, 1000, 2000, 1000])], 0, 0, true), belag(false), g), rnd = makeRng(5); let da = 0; for (let i = 0; i < 200; i++) { const s = n.spot(60, 100, 0, 60, rnd, 0.5); if (s) { da++; expect(n.at(s.stroll, s.m).z).toBeLessThan(100); } } expect(da).toBeGreaterThan(100); // südlich der Straße liegen die Schienen
    expect(n.falsch(50, 106, 1, 0)).toBe(true); expect(n.falsch(50, 102, 1, 0)).toBe(true); expect(n.falsch(50, 94, 1, 0)).toBe(false);
  });
  it('in Zufahrten ohne gepflasterten Streifen geht niemand', () => {
    const n = new WalkNet(new RoadGraph([way([0, 1000, 2000, 1000], { cls: Way.zufahrt })], 0, 0, true), (_x, z) => (Math.abs(z - 100) < 3 ? 0 : 2)), rnd = makeRng(5); for (let i = 0; i < 100; i++) expect(n.spot(60, 100, 0, 60, rnd, 0.5)).toBeNull();
  });
  it('auf einer Seite ohne Gehweg geht niemand', () => {
    const n = netz(true), rnd = makeRng(9); for (let i = 0; i < 200; i++) { const s = n.spot(60, 100, 0, 60, rnd, 0.5); if (s?.stroll.edge === west(n)) expect(s.stroll.dir * s.stroll.side).toBe(-1); }
  });
});

describe('Gehwege in Bonn', () => {
  let net: WalkNet; beforeAll(() => { const t = new BonnTown(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/karte.bin')))); net = new WalkNet(t.foot); expect(BONN_BOX.x0).toBeLessThan(0); });
  it('Passanten entstehen im Umkreis, laufen lange Wege ohne Sprünge und bleiben neben der Fahrbahn', () => {
    const rnd = makeRng(11); let punkte = 0, drauf = 0, umkehr = 0, gaenge = 0, quer = 0, mitten = 0; const aufStrasse = (p: { x: number; z: number }) => net.graph.near(p.x, p.z, 9).some((e) => { const w = net.way(e); return w.cls <= Way.wohn && !(w.flags & 6) && net.graph.project(e, p.x, p.z).d < w.w / 20 - 0.3; });
    for (const [x, z] of [[-9900, -400], [-10150, 150], [-9400, 300], [-6500, 5000], [-8500, -900]]) for (let i = 0; i < 12; i++) {
      const o = net.spot(x, z, 25, 120, rnd, rnd())!; expect(o).not.toBeNull(); let s = o.stroll, l = net.at(s, o.m); expect(Math.hypot(l.x - x, l.z - z)).toBeLessThan(120);
      for (let j = 0; j < 40; j++) {
        const pts = net.along(s, j ? 0 : o.m), n = net.next(s, rnd, 0.5); gaenge++; if (n.stroll.edge === s.edge) umkehr++;
        for (const p of [...pts, ...n.pts]) { if (p.cross !== undefined) { quer++; if (aufStrasse(l)) mitten++; } expect(Math.hypot(p.x - l.x, p.z - l.z), `${l.x},${l.z}`).toBeLessThan(60); l = { ...p, tx: 0, tz: 0 }; }
        for (const p of pts) { punkte++; if (aufStrasse(p)) drauf++; }
        s = n.stroll;
      }
    }
    expect(punkte).toBeGreaterThan(2000); expect(drauf / punkte, 'auf der Fahrbahn').toBeLessThan(0.03); expect(quer).toBeGreaterThan(100); expect(mitten / quer, 'wartet auf der Fahrbahn').toBeLessThan(0.05); expect(umkehr / gaenge).toBeLessThan(0.12);
  });
});
