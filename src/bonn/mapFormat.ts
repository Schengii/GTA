/**
 * Übersichtskarte von Bonn (`public/bonn/karte.bin`, geschrieben von `scripts/bonn/karte.mjs`): Straßennetz mit Namen, Wege, Wasser, Grün,
 * Bahnen und Ortsteile der ganzen Gegend. Grundlage für Minikarte, große Karte, Navi und Ortsanzeige. Lagen in Dezimetern ab der Ecke
 * des Gebiets; Straßen, die sich an einer Kreuzung treffen, teilen dort denselben Punkt.
 */
import { Reader, Writer } from './format.ts';

export const MAP_VERSION = 2;
/** Klassen: 0 Autobahn … 7 Zufahrt wie `RANK` in `scripts/bonn/strassen.mjs`, dazu Fußgängerzone, Fußweg, Radweg, Treppe. */
export const Way = { autobahn: 0, schnell: 1, bundes: 2, haupt: 3, sammel: 4, wohn: 5, spiel: 6, zufahrt: 7, zone: 8, weg: 9, rad: 10, treppe: 11 } as const;
export const WayFlag = { einbahn: 1, bruecke: 2, tunnel: 4, privat: 8, kreisel: 16, /** Auf- und Abfahrt */ rampe: 32, /** Nur für Busse */ bus: 64, /** Einbahnstraße, die Busse auch in Gegenrichtung befahren */ busgegen: 128 } as const;
/** Ampel mit und ohne Mast (dort stünde er auf der Fahrbahn), Vorfahrt achten, Halt. */
export const HaltKind = { ampel: 0, ohneMast: 1, vorfahrt: 2, halt: 3, /** keine Haltelinie: Der Verkehr meidet das Straßenstück in dieser Richtung (`gesperrt.json`). */ zu: 4 } as const;
/** Haltelinie: Punkt auf der Straßenmitte und Fahrtrichtung (256stel, `atan2(dx, dz)`), für die sie gilt. */
export interface MapHalt { kind: number; x: number; z: number; ry: number }
export interface MapWay { cls: number; flags: number; /** Fahrstreifen (0 = unbekannt) */ lanes: number; /** Tempo (km/h) */ speed: number; /** Breite (dm) */ w: number; /** Parkstreifen auf der Fahrbahn links und rechts (dm) */ pl: number; pr: number; name: string; /** x, z, x, z … (dm) */ pts: number[] }
/** 0 Wasser, 1 Park und Wiese, 2 Wald, 3 Bahngelände, 4 Friedhof, 5 Acker. */
export interface MapArea { kind: number; rings: number[][] }
export interface MapQuarter { name: string; /** Mitte für den Namen */ x: number; z: number; rings: number[][] }
export interface MapData { ways: MapWay[]; areas: MapArea[]; rails: { kind: number; pts: number[] }[]; quarters: MapQuarter[]; /** Plätze (kind 0) und Parks (1) mit Namen */ spots: (MapQuarter & { kind: number })[]; halts: MapHalt[] }

export function writeMap(m: MapData): Uint8Array {
  const w = new Writer(), names = [...new Set(m.ways.map((q) => q.name))].sort(), at = new Map(names.map((n, i) => [n, i]));
  w.u8(MAP_VERSION); w.u(names.length); for (const n of names) w.text(n);
  w.u(m.ways.length); let lx = 0, lz = 0;
  for (const q of m.ways) { // erster Punkt als Unterschied zum Weg davor
    w.u8(q.cls); w.u8(q.flags); w.u8(q.lanes); w.u8(q.speed); w.u(q.w); w.u8(q.pl); w.u8(q.pr); w.u(at.get(q.name)!); w.u(q.pts.length / 2);
    for (let i = 0; i < q.pts.length; i += 2) { w.i(q.pts[i] - lx); w.i(q.pts[i + 1] - lz); lx = q.pts[i]; lz = q.pts[i + 1]; }
  }
  w.u(m.areas.length); for (const a of m.areas) { w.u8(a.kind); w.u(a.rings.length); for (const r of a.rings) w.ring(r); }
  w.u(m.rails.length); for (const r of m.rails) { w.u8(r.kind); w.ring(r.pts); }
  w.u(m.quarters.length); for (const q of m.quarters) { w.text(q.name); w.i(q.x); w.i(q.z); w.u(q.rings.length); for (const r of q.rings) w.ring(r); }
  w.u(m.spots.length); for (const q of m.spots) { w.u8(q.kind); w.text(q.name); w.i(q.x); w.i(q.z); w.u(q.rings.length); for (const r of q.rings) w.ring(r); }
  w.u(m.halts.length); let hx = 0, hz = 0; for (const h of m.halts) { w.u8(h.kind); w.u8(h.ry); w.i(h.x - hx); w.i(h.z - hz); hx = h.x; hz = h.z; }
  return w.done();
}

export function readMap(b: Uint8Array): MapData {
  const r = new Reader(b), v = r.u8(); if (v !== MAP_VERSION) throw new Error(`Bonn-Karte: Fassung ${v}, erwartet ${MAP_VERSION}`);
  const names = r.list(() => r.text()); let lx = 0, lz = 0;
  const ways = r.list((): MapWay => {
    const cls = r.u8(), flags = r.u8(), lanes = r.u8(), speed = r.u8(), w = r.u(), pl = r.u8(), pr = r.u8(), name = names[r.u()], n = r.u(), pts = new Array<number>(n * 2);
    for (let i = 0; i < n; i++) { lx += r.i(); lz += r.i(); pts[i * 2] = lx; pts[i * 2 + 1] = lz; }
    return { cls, flags, lanes, speed, w, pl, pr, name, pts };
  });
  const areas = r.list(() => ({ kind: r.u8(), rings: r.list(() => r.ring()) }));
  const rails = r.list(() => ({ kind: r.u8(), pts: r.ring() }));
  const quarters = r.list(() => ({ name: r.text(), x: r.i(), z: r.i(), rings: r.list(() => r.ring()) }));
  const spots = r.list(() => ({ kind: r.u8(), name: r.text(), x: r.i(), z: r.i(), rings: r.list(() => r.ring()) }));
  let hx = 0, hz = 0; const halts = r.list((): MapHalt => { const kind = r.u8(), ry = r.u8(); hx += r.i(); hz += r.i(); return { kind, x: hx, z: hz, ry }; });
  return { ways, areas, rails, quarters, spots, halts };
}
