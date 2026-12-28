/** Findet Stellplätze (`stellfrei.mjs`) und Standplätze (`dienst.mjs`), die in einen Fahrstreifen ragen; benutzt dieselben Streifen wie der Verkehr im Spiel. */
import { ThingKind, type Thing } from '../../src/bonn/format';
import { WayFlag } from '../../src/bonn/mapFormat';
import { readBus } from '../../src/bonn/busNetz';
import { setBonnBase } from '../../src/bonn/region';
import { BonnTown } from '../../src/bonn/town';
import { TrafficNet, laneOffsets } from '../../src/bonn/trafficNet';

/** Halbe Breite (m) samt Abstand, Länge und Breite eines geparkten Wagens; so weit (m) darf er in den Streifen ragen: Pkw weichen aus, Busse kaum. */
const BUS = 1.4, PKW = 1.07, LANG = 2.2, HALB = 0.9, DARF_BUS = 0.1, DARF_PKW = 0.3, FELD = 10, SIZE = 248;
/** Punkt auf der Mitte eines Fahrstreifens: so weit (m) muss ein geparkter Wagen davon wegbleiben. */
interface Spurpunkt { x: number; z: number; frei: number; bus: boolean }
interface Platz { ding: Thing; x: number; z: number; s: number; c: number }

/** Alle Fahrstreifen Meter für Meter, ohne Brücken und Tunnel. Busse fahren immer auf dem rechten. */
function* spurpunkte(karte: Uint8Array, basis: Uint8Array, busDatei: Uint8Array): Generator<Spurpunkt> {
  setBonnBase(basis); const town = new BonnTown(karte), net = new TrafficNet(town.drive, town.crossings), linie = new Set(readBus(busDatei, net).flatMap((l) => l.lanes));
  for (const [i, e] of net.graph.edges.entries()) for (const l of [i * 2, i * 2 + 1]) {
    const w = net.way(l), bus = linie.has(l); if ((!bus && !net.good[l]) || w.flags & (WayFlag.tunnel | WayFlag.bruecke)) continue; const alle = laneOffsets(w, (l & 1) === 1);
    for (let s = 0; s <= e.len; s++) { const u = net.at(l, s); for (const [k, o] of alle.entries()) { const b = bus && k === alle.length - 1; if (b || net.good[l]) yield { x: u.x - u.tz * o, z: u.z + u.tx * o, frei: b ? BUS - DARF_BUS : PKW - DARF_PKW, bus: b }; } }
  }
}
/** Ragt ein Wagen (Mitte, Drehung als Sinus und Kosinus, halbe Länge und Breite) in den Streifen? */
const ragt = (p: Spurpunkt, x: number, z: number, s: number, c: number, lang: number, halb: number) => { const dx = p.x - x, dz = p.z - z; return Math.hypot(Math.max(0, Math.abs(dx * s + dz * c) - lang), Math.max(0, Math.abs(dx * c - dz * s) - halb)) < p.frei; };
const feldVon = (x: number, z: number) => `${Math.floor(x / FELD)},${Math.floor(z / FELD)}`;
function* umher<P>(feld: Map<string, P[]>, x: number, z: number): Generator<P> { for (let n = 0; n < 9; n++) yield* feld.get(feldVon(x + ((n % 3) - 1) * FELD, z + (Math.floor(n / 3) - 1) * FELD)) ?? []; }

/** Prüft Standplätze der Dienstwagen: `true`, wenn der Wagen in keinen Fahrstreifen ragt. */
export function spurFrei(karte: Uint8Array, basis: Uint8Array, bus: Uint8Array): (x: number, z: number, ry: number, lang: number, breit: number) => boolean {
  const feld = new Map<string, Spurpunkt[]>(); for (const p of spurpunkte(karte, basis, bus)) { const f = feldVon(p.x, p.z); if (!feld.has(f)) feld.set(f, []); feld.get(f)!.push(p); }
  return (x, z, ry, lang, breit) => { for (const p of umher(feld, x, z)) if (ragt(p, x, z, Math.sin(ry), Math.cos(ry), lang / 2, breit / 2)) return false; return true; };
}

export function stoerende(karte: Uint8Array, basis: Uint8Array, bus: Uint8Array, kacheln: { cx: number; cz: number; things: Thing[] }[]): { weg: Set<Thing>; bus: number } {
  const feld = new Map<string, Platz[]>(), weg = new Set<Thing>(); let zahl = 0;
  for (const k of kacheln) for (const o of k.things) if (o.kind === ThingKind.stellplatz) { const a = (o.ry / 128) * Math.PI, q = { ding: o, x: k.cx * SIZE + o.x / 100, z: k.cz * SIZE + o.z / 100, s: Math.sin(a), c: Math.cos(a) }, f = feldVon(q.x, q.z); if (!feld.has(f)) feld.set(f, []); feld.get(f)!.push(q); }
  for (const p of spurpunkte(karte, basis, bus)) for (const q of umher(feld, p.x, p.z)) if (!weg.has(q.ding) && ragt(p, q.x, q.z, q.s, q.c, LANG, HALB)) { weg.add(q.ding); if (p.bus) zahl++; }
  return { weg, bus: zahl };
}
