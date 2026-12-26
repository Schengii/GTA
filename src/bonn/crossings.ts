/**
 * Regeln an den Kreuzungen von Bonn (rein, testbar): Haltelinien aus `karte.bin` werden den Straßenstücken des Netzes zugeordnet, Ampeln einer
 * Kreuzung in zwei Gruppen geteilt (die eine hat Grün, wenn die andere Rot hat) und jede Zufahrt bekommt ihren Rang für die Vorfahrt.
 */
import type { Axis } from '../traffic/signals';
import { HaltKind, type MapHalt, Way, WayFlag } from './mapFormat';
import type { RoadGraph } from './roadGraph';

/** Ein Straßenstück in Fahrtrichtung: Stück · 2, + 1 = von b nach a. */
export type Lane = number;
export interface Stop { /** Meter ab Beginn des Stücks in Fahrtrichtung */ s: number; kind: number; /** Ampelgruppe */ axis: Axis; /** Kreuzung, zu der die Ampel gehört (Ampeln derselben Kreuzung haben dieselbe Nummer) */ hub: number }

/** Haltelinie vor einem Bahnübergang: Lage auf dem Stück, Länge bis hinter die Gleise, gerade gesperrt? */
export interface BahnHalt { s: number; weit: number; readonly zu: boolean }

/** So weit (m) sucht eine Ampel ihre Kreuzung, und so nah liegen die Knoten einer großen Kreuzung beieinander. */
const REACH = 60, SAME = 30;

export class Crossings {
  private stops = new Map<Lane, Stop[]>();
  /** Stücke, auf denen etwas im Weg steht: kein Verkehr. */
  readonly shut = new Set<Lane>();
  /** Masten für die Farbe der Signalköpfe. */
  private heads: { x: number; z: number; dx: number; dz: number; axis: Axis }[] = [];
  private cells = new Map<number, number[]>();
  /** Haltelinien mit Ampel, nach Feldern zu 40 m. */
  private lights = new Map<number, { x: number; z: number; dx: number; dz: number; stop: Stop }[]>();

  constructor(readonly graph: RoadGraph, halts: readonly MapHalt[], ox: number, oz: number) {
    const sig: { x: number; z: number; dx: number; dz: number; stop: Stop; node: number; mast: boolean; w: number }[] = [];
    for (const h of halts) {
      const x = ox + h.x / 10, z = oz + h.z / 10, a = (h.ry / 256) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), at = this.laneAt(x, z, dx, dz); if (!at) continue; if (h.kind === HaltKind.zu) { this.shut.add(at.lane); continue; }
      const stop: Stop = { s: at.s, kind: h.kind, axis: Math.abs(dz) > Math.abs(dx) ? 'z' : 'x', hub: -1 }, l = this.stops.get(at.lane); if (l) l.push(stop); else this.stops.set(at.lane, [stop]);
      if (h.kind <= HaltKind.ohneMast) sig.push({ x, z, dx, dz, stop, node: this.ahead(at.lane, at.s), mast: h.kind === HaltKind.ampel, w: graph.ways[graph.edges[at.lane >> 1].way].w / 10 });
    }
    for (const l of this.stops.values()) l.sort((p, q) => p.s - q.s);
    // Ampeln derselben Kreuzung sammeln: ihre nächsten Knoten liegen beieinander; Fußgängerampeln ohne Kreuzung gehören paarweise zusammen
    const N = graph.nodes, up = sig.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]))), cell = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / 40) * 100003 + Math.floor(z / 40);
    const place = sig.map((q) => (q.node >= 0 ? N[q.node] : q)); place.forEach((p, i) => { const k = key(p.x, p.z), l = cell.get(k); if (l) l.push(i); else cell.set(k, [i]); });
    place.forEach((p, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cell.get(key(p.x + a * 40, p.z + b * 40)) ?? []) if (j < i && (sig[i].node >= 0) === (sig[j].node >= 0) && Math.hypot(place[j].x - p.x, place[j].z - p.z) < (sig[i].node >= 0 ? SAME : 14)) up[root(i)] = root(j); });
    const hubs = new Map<number, typeof sig>(); sig.forEach((q, i) => { const r = root(i), l = hubs.get(r); q.stop.hub = r; if (l) l.push(q); else hubs.set(r, [q]); });
    for (const l of hubs.values()) this.group(l); for (const q of sig) { const k = key(q.x, q.z), l = this.lights.get(k); if (l) l.push(q); else this.lights.set(k, [q]); }
    for (const q of sig) if (q.mast) { const k = key(q.x, q.z), l = this.cells.get(k); if (l) l.push(this.heads.length); else this.cells.set(k, [this.heads.length]); this.heads.push({ x: q.x - q.dz * (q.w / 2 + 0.5), z: q.z + q.dx * (q.w / 2 + 0.5), dx: q.dx, dz: q.dz, axis: q.stop.axis }); }
  }

  /** Ampeln einer Kreuzung in zwei Gruppen: Zufahrten, die sich gegenüberliegen, haben gleichzeitig Grün. */
  private group(l: { dx: number; dz: number; stop: Stop }[]) {
    const u = l.map((q) => { const a = 2 * Math.atan2(q.dx, q.dz); return [Math.cos(a), Math.sin(a)]; }), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1]; let p = 0, q = 0, best = 0.35; // unter 35° Unterschied ist es dieselbe Straße
    for (let i = 0; i < u.length; i++) for (let j = 0; j < i; j++) { const d = dot(u[i], u[j]); if (d < best) { best = d; p = i; q = j; } }
    if (p === q) { const a = l.reduce((s, _, i) => [s[0] + u[i][0], s[1] + u[i][1]], [0, 0]); for (const o of l) o.stop.axis = a[0] >= 0 ? 'z' : 'x'; return; } // alle in einer Richtung (cos 2a > 0: eher Nord-Süd)
    const z = u[p][0] >= u[q][0] ? p : q, x = z === p ? q : p; l.forEach((o, i) => { o.stop.axis = dot(u[i], u[z]) >= dot(u[i], u[x]) ? 'z' : 'x'; });
  }

  /** Bahnübergänge in der Nähe des Spielers, je Fahrstreifen (`uebergang.ts`). */
  private gleise = new Map<Lane, BahnHalt[]>();
  sperre(lane: Lane, h: BahnHalt) { const l = this.gleise.get(lane); if (l) { l.push(h); l.sort((p, q) => p.s - q.s); } else this.gleise.set(lane, [h]); }
  frei(lane: Lane, h: BahnHalt) { const l = this.gleise.get(lane)?.filter((q) => q !== h); if (l?.length) this.gleise.set(lane, l); else this.gleise.delete(lane); }
  bahn(lane: Lane): readonly BahnHalt[] { return this.gleise.get(lane) ?? KEINE; }

  /** Straßenstück unter einem Punkt der Mitte, das in Richtung (dx, dz) befahren werden darf. */
  laneAt(x: number, z: number, dx: number, dz: number): { lane: Lane; s: number } | null {
    const g = this.graph; let best: { lane: Lane; s: number } | null = null, d0 = 3;
    for (const e of g.near(x, z, 4)) {
      const p = g.project(e, x, z), q = g.edges[e]; if (p.d >= d0) continue; const t = tangent(q.pts, p.s), c = t.x * dx + t.z * dz; if (Math.abs(c) < 0.7 || (c > 0 ? q.go : q.back) === Infinity) continue;
      d0 = p.d; best = { lane: e * 2 + (c > 0 ? 0 : 1), s: c > 0 ? p.s : q.len - p.s };
    }
    return best;
  }
  /** Nächster Knoten mit mindestens drei Straßen voraus, -1 = keiner in `REACH` m. */
  private ahead(lane: Lane, s: number): number {
    const g = this.graph; let d = g.edges[lane >> 1].len - s;
    for (let k = 0; k < 12 && d < REACH; k++) {
      const q = g.edges[lane >> 1], n = lane & 1 ? q.a : q.b, l = g.nodes[n].e; if (l.length > 2) return n; const e = l.find((m) => m !== lane >> 1); if (e === undefined) return -1;
      const o = g.edges[e]; lane = e * 2 + (o.a === n ? 0 : 1); if ((lane & 1 ? o.back : o.go) === Infinity) return -1; d += o.len;
    }
    return -1;
  }

  /** Alle Haltelinien mit Ampel: Lage auf der Straßenmitte, Fahrtrichtung, Gruppe. */
  *linien(): Iterable<{ x: number; z: number; dx: number; dz: number; axis: Axis }> { for (const l of this.lights.values()) for (const q of l) yield { x: q.x, z: q.z, dx: q.dx, dz: q.dz, axis: q.stop.axis }; }
  /** Haltelinien eines Stücks in Fahrtrichtung, die nächste zuerst. */
  on(lane: Lane): readonly Stop[] { return this.stops.get(lane) ?? NONE; }
  /** Gruppe des Signalkopfs an dieser Stelle; null = unbekannt. */
  axisAt(x: number, z: number, dx: number, dz: number): Axis | null {
    let best: Axis | null = null, d0 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.cells.get(Math.floor(x / 40 + a) * 100003 + Math.floor(z / 40 + b)) ?? []) { const h = this.heads[i], d = Math.hypot(h.x - x, h.z - z) + (h.dx * dx + h.dz * dz < 0.7 ? 6 : 0); if (d < d0) { d0 = d; best = h.axis; } }
    return best;
  }
  /** Ampelgruppe der Straße mit Richtung (dx, dz) an einem Überweg bei (x, z); null = dort steht keine Ampel. */
  lightAt(x: number, z: number, dx: number, dz: number): Axis | null {
    let best: Axis | null = null, d0 = 28;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of this.lights.get(Math.floor(x / 40 + a) * 100003 + Math.floor(z / 40 + b)) ?? []) { const d = Math.hypot(h.x - x, h.z - z); if (d < d0 && Math.abs(h.dx * dx + h.dz * dz) > 0.85 && Math.abs((h.x - x) * dz - (h.z - z) * dx) < 9) { d0 = d; best = h.stop.axis; } }
    return best;
  }
  /** Rang einer Zufahrt an ihrem Ende: kleiner = wichtiger. Gleicher Rang heißt rechts vor links. */
  rank(lane: Lane): number {
    const w = this.graph.ways[this.graph.edges[lane >> 1].way]; if (w.flags & WayFlag.kreisel) return -1; const len = this.graph.edges[lane >> 1].len, sign = this.on(lane).find((h) => h.kind >= HaltKind.vorfahrt && len - h.s < 40);
    return (w.cls <= Way.sammel ? w.cls : w.cls === Way.wohn ? 6 : 8) + (w.flags & WayFlag.rampe ? 0.5 : 0) + (sign ? 10 : 0);
  }
}
const NONE: readonly Stop[] = [], KEINE: readonly BahnHalt[] = [];
/** Richtung einer Linie [x, z, …] bei `s` Metern. */
export function tangent(p: ArrayLike<number>, s: number): { x: number; z: number } {
  let x = 0, z = 1; for (let k = 2; k < p.length; k += 2) { const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; x = dx / l; z = dz / l; if (s <= l) break; s -= l; }
  return { x, z };
}
