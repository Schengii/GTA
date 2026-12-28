/** Findet Stellplätze, die in einen Fahrstreifen ragen (`stellfrei.mjs`); benutzt dieselben Streifen wie der Verkehr im Spiel. */
import { ThingKind, type Thing } from '../../src/bonn/format';
import { WayFlag } from '../../src/bonn/mapFormat';
import { readBus } from '../../src/bonn/busNetz';
import { setBonnBase } from '../../src/bonn/region';
import { BonnTown } from '../../src/bonn/town';
import { TrafficNet, laneOffsets } from '../../src/bonn/trafficNet';

/** Halbe Breite (m) samt Abstand, Länge und Breite eines geparkten Wagens; so weit (m) darf er in den Streifen ragen: Pkw weichen aus, Busse kaum. */
const BUS = 1.4, PKW = 1.07, LANG = 2.2, HALB = 0.9, DARF_BUS = 0.1, DARF_PKW = 0.3, FELD = 10, SIZE = 248;
interface Platz { ding: Thing; x: number; z: number; s: number; c: number }

export function stoerende(karte: Uint8Array, basis: Uint8Array, bus: Uint8Array, kacheln: { cx: number; cz: number; things: Thing[] }[]): { weg: Set<Thing>; bus: number } {
  setBonnBase(basis); const town = new BonnTown(karte), net = new TrafficNet(town.drive, town.crossings), linie = new Set(readBus(bus, net).flatMap((l) => l.lanes)), feld = new Map<string, Platz[]>(), weg = new Set<Thing>(); let zahl = 0;
  for (const k of kacheln) for (const o of k.things) if (o.kind === ThingKind.stellplatz) { const a = (o.ry / 128) * Math.PI, q = { ding: o, x: k.cx * SIZE + o.x / 100, z: k.cz * SIZE + o.z / 100, s: Math.sin(a), c: Math.cos(a) }, f = `${Math.floor(q.x / FELD)},${Math.floor(q.z / FELD)}`; if (!feld.has(f)) feld.set(f, []); feld.get(f)!.push(q); }
  net.graph.edges.forEach((e, i) => {
    for (const l of [i * 2, i * 2 + 1]) {
      const w = net.way(l), b = linie.has(l); if ((!b && !net.good[l]) || w.flags & (WayFlag.tunnel | WayFlag.bruecke)) continue; const o = laneOffsets(w, (l & 1) === 1).at(-1)!, frei = (b ? BUS - DARF_BUS : PKW - DARF_PKW);
      for (let s = 0; s <= e.len; s++) {
        const u = net.at(l, s), x = u.x - u.tz * o, z = u.z + u.tx * o, fx = Math.floor(x / FELD), fz = Math.floor(z / FELD);
        for (let n = 0; n < 9; n++) for (const q of feld.get(`${fx + (n % 3) - 1},${fz + Math.floor(n / 3) - 1}`) ?? []) { const dx = x - q.x, dz = z - q.z; if (weg.has(q.ding) || Math.hypot(Math.max(0, Math.abs(dx * q.s + dz * q.c) - LANG), Math.max(0, Math.abs(dx * q.c - dz * q.s) - HALB)) >= frei) continue; weg.add(q.ding); if (b) zahl++; }
      }
    }
  });
  return { weg, bus: zahl };
}
