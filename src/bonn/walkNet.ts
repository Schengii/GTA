/**
 * Fußwege in Bonn (rein, testbar): Jede Straße hat zwei Gehwege, dazu Fußwege, Fußgängerzonen und Treppen aus der Karte. Ein Passant geht auf einer
 * Seite eines Straßenstücks; an der Kreuzung liegt zwischen zwei benachbarten Straßen eine gemeinsame Ecke. Von dort biegt er ab, ohne die Fahrbahn
 * zu betreten, oder überquert eine der Straßen und wartet vorher (`cross`).
 */
import { tangent } from './crossings';
import { type MapWay, Way, WayFlag } from './mapFormat';
import type { P2, RoadGraph } from './roadGraph';

/** Gang entlang eines Straßenstücks: `dir` 1 von a nach b, `side` 1 rechts in Gehrichtung, `off` Abstand von der Mitte (m). */
export interface Stroll { edge: number; dir: 1 | -1; side: 1 | -1; off: number }
/** Wegpunkt; `cross`: Auf dem Stück bis hierher geht es über die Fahrbahn dieses Straßenstücks. */
export interface WalkPt extends P2 { cross?: number; /** zweite Fahrbahn im selben Zug (getrennte Fahrbahnen ohne Insel) */ also?: number }
/** Rückt eine Stelle aus Hauswänden und Masten; null = dort kommt niemand durch. */
export type Clear = (x: number, z: number) => P2 | null;

const isRoad = (w: MapWay) => w.cls < Way.zone;
/** Gehweg am Fahrbahnrand; in Spielstraßen, Zonen und auf Wegen läuft man auf der Fläche. `k` 0..1 verteilt die Leute quer. */
export function strollOffset(w: MapWay, k: number): number {
  const h = w.w / 20; if (w.cls === Way.spiel || w.cls === Way.zufahrt) return Math.max(0.3, h - 0.7); if (isRoad(w)) return h + 0.75 + k * 0.7;
  return w.cls === Way.zone ? 0.3 + k * Math.max(0.3, h - 1) : 0.15 + k * Math.max(0, Math.min(1, h - 0.6));
}
/** Wie gern hier jemand geht: Fußgängerzone am meisten, Schnellstraßen und lange Tunnel nie. */
export function strollWeight(w: MapWay): number {
  if (w.flags & WayFlag.privat || (isRoad(w) && (w.cls <= Way.schnell || w.flags & (WayFlag.bruecke | WayFlag.rampe) || (w.flags & WayFlag.tunnel && w.cls <= Way.sammel)))) return 0;
  return w.cls === Way.zone ? 5 : w.cls === Way.rad ? 0.25 : w.cls === Way.treppe ? 0.5 : w.cls === Way.zufahrt ? 0.15 : w.cls === Way.weg ? 0.7 : w.cls === Way.wohn || w.cls === Way.spiel ? 0.8 : 1.5;
}

export class WalkNet {
  constructor(readonly graph: RoadGraph) {}
  way(e: number) { return this.graph.ways[this.graph.edges[e].way]; }
  /** Straßenstück, auf dessen Fahrbahn die Stelle liegt (gleiche Ebene: Brücke, Tunnel oder Boden wie `flags`), sonst -1. */
  private drives(x: number, z: number, flags: number, own = -1): number {
    for (const e of this.graph.near(x, z, 9)) { if (e === own) continue; const w = this.way(e); if (isRoad(w) && w.cls <= Way.wohn && !((w.flags ^ flags) & (WayFlag.bruecke | WayFlag.tunnel)) && this.graph.project(e, x, z).d < w.w / 20 - 0.3) return e; }
    return -1;
  }
  private taken = new Map<number, boolean>();
  /** Liegt der Gehweg (`right`: rechts von a nach b, sonst links) auf einer anderen Fahrbahn? So die Innenseiten getrennter Fahrbahnen und Radspuren, die als eigener Weg eingetragen sind. */
  private shut(e: number, right: number): boolean {
    const k = e * 2 + +(right > 0), old = this.taken.get(k); if (old !== undefined) return old; const w = this.way(e), L = this.graph.edges[e].len, road = isRoad(w), rand = Math.min(L * 0.3, 7), s: Stroll = { edge: e, dir: 1, side: right > 0 ? 1 : -1, off: strollOffset(w, 0.5) }; let n = 0, on = 0;
    for (let m = rand; m <= L - rand; m += 5) { const p = this.at(s, m), o = this.drives(p.x, p.z, w.flags, e); n++; if (o < 0) continue; const q = this.graph.edges[o].pts, t = tangent(q, this.graph.project(o, p.x, p.z).s); if (Math.abs(t.x * p.tx + t.z * p.tz) > 0.7) on++; /* nur nebenher, nicht quer darüber */ } const v = road ? on > n * 0.3 : L > 10 && on > n * 0.6; this.taken.set(k, v); return v;
  }
  /** Straßen an einem Knoten, im Uhrzeigersinn (von oben, Norden oben) sortiert; `u` zeigt vom Knoten weg. */
  private star(n: number): { edge: number; dir: 1 | -1; u: P2 }[] {
    const g = this.graph, out: { edge: number; dir: 1 | -1; u: P2 }[] = [];
    for (const e of g.nodes[n].e) { const q = g.edges[e]; if (!strollWeight(this.way(e)) || q.len < 0.3) continue; if (q.a === n) out.push({ edge: e, dir: 1, u: tangent(q.pts, Math.min(3, q.len)) }); if (q.b === n) { const t = tangent(q.pts, Math.max(0, q.len - 3)); out.push({ edge: e, dir: -1, u: { x: -t.x, z: -t.z } }); } }
    return out.sort((a, b) => Math.atan2(a.u.x, -a.u.z) - Math.atan2(b.u.x, -b.u.z));
  }
  end(s: Stroll) { const e = this.graph.edges[s.edge]; return s.dir > 0 ? e.b : e.a; }
  /** Punkt `m` Meter nach Beginn des Gangs. */
  at(s: Stroll, m: number): P2 & { tx: number; tz: number } {
    const e = this.graph.edges[s.edge], p = e.pts; let q = Math.max(0, Math.min(e.len, s.dir > 0 ? m : e.len - m));
    for (let k = 2; ; k += 2) {
      const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = Math.hypot(dx, dz) || 1e-6; if (q > l && k + 2 < p.length) { q -= l; continue; }
      const t = Math.min(1, q / l), tx = (dx / l) * s.dir, tz = (dz / l) * s.dir, o = s.off * s.side; return { x: p[k - 2] + dx * t - tz * o, z: p[k - 1] + dz * t + tx * o, tx, tz };
    }
  }
  /** Ecke am Knoten zwischen zwei benachbarten Straßen: Schnitt der beiden Gehweglinien, bei fast gerader Straße der Punkt neben dem Knoten. */
  private corner(n: number, a: P2, oa: number, b: P2, ob: number): P2 {
    const N = this.graph.nodes[n], pa = { x: N.x - a.z * oa, z: N.z + a.x * oa }, pb = { x: N.x + b.z * ob, z: N.z - b.x * ob }, det = a.x * b.z - a.z * b.x; // rechts von a, links von b (beide vom Knoten weg)
    if (Math.abs(det) > 0.25) { const t = ((pb.x - pa.x) * b.z - (pb.z - pa.z) * b.x) / det, x = pa.x + a.x * t, z = pa.z + a.z * t; if (Math.hypot(x - N.x, z - N.z) < 16) return { x, z }; }
    return { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2 };
  }

  /**
   * Wie es am Ende eines Gangs weitergeht: Punkte ab der ersten Ecke bis zum Beginn des nächsten Gangs, dazu dieser Gang. `flee`: weg von dieser Stelle.
   * Umkehren nur am Ende einer Sackgasse.
   */
  next(s: Stroll, rnd: () => number, k: number, flee?: P2): { pts: WalkPt[]; stroll: Stroll } {
    const n = this.end(s), star = this.star(n), i0 = star.findIndex((q) => q.edge === s.edge && q.dir === -s.dir), back = (): { pts: WalkPt[]; stroll: Stroll } => ({ pts: [], stroll: { ...s, dir: -s.dir as 1 | -1, side: -s.side as 1 | -1 } });
    if (i0 < 0 || star.length < 2) return back(); const m = star.length, off = (i: number) => (i === i0 ? s.off : strollOffset(this.way(star[i].edge), k)), N = this.graph.nodes[n];
    // Ecke i liegt rechts von Straße i und links von Straße i + 1 (vom Knoten aus gesehen); er kommt links an, wenn er rechts ging
    const ecke = (i: number) => { const a = star[(i + m) % m], b = star[(i + 1 + m) % m]; return this.corner(n, a.u, off((i + m) % m), b.u, off((i + 1 + m) % m)); };
    const start = s.side > 0 ? i0 - 1 : i0, wahl: { i: number; schritte: number; seite: 1 | -1; w: number }[] = [];
    for (let i = 0; i < m; i++) if (i !== i0) for (const seite of [-1, 1] as const) { // Straße i, vom Knoten aus rechts (1) oder links (-1): Ecke i bzw. i - 1
      const c = seite > 0 ? i : i - 1; let d = (((c - start) % m) + m) % m; if (d > m / 2) d -= m; let w = strollWeight(this.way(star[i].edge)); if (!w || this.shut(star[i].edge, star[i].dir * seite)) continue;
      for (let j = 0, at = start; j < Math.abs(d); j++, at += Math.sign(d)) { const x = star[((d > 0 ? at + 1 : at) % m + m) % m]; if (isRoad(this.way(x.edge))) w *= this.way(x.edge).cls <= Way.haupt ? 0.35 : 0.6; } // Straßen überqueren sie seltener
      const u = star[i].u, v = star[i0].u, gerade = -(u.x * v.x + u.z * v.z); w *= gerade > 0.7 ? 2.2 : gerade < -0.8 ? 0.2 : 1; if (flee) { const a = (N.x - flee.x) * u.x + (N.z - flee.z) * u.z; w *= a > 0 ? 6 : 0.1; } wahl.push({ i, schritte: d, seite, w });
    }
    if (!wahl.length) return back(); let r = rnd() * wahl.reduce((a, q) => a + q.w, 0), z = wahl[wahl.length - 1]; for (const q of wahl) if ((r -= q.w) <= 0) { z = q; break; }
    const pts: WalkPt[] = [ecke(start)]; for (let j = 0, at = start; j < Math.abs(z.schritte); j++) { const x = star[(((z.schritte > 0 ? at + 1 : at) % m) + m) % m]; at += Math.sign(z.schritte); pts.push({ ...ecke(at), ...(isRoad(this.way(x.edge)) && { cross: x.edge }) }); }
    for (let i = 0; i < pts.length - 1; ) { const p = pts[i], q = pts[i + 1]; if (this.drives(p.x, p.z, this.way(s.edge).flags) < 0) { i++; continue; } if (p.cross !== undefined) { if (q.cross === undefined) q.cross = p.cross; else q.also = p.cross; } pts.splice(i, 1); } // keine Insel zwischen zwei Fahrbahnen: in einem Zug hinüber
    const q = star[z.i]; return { pts, stroll: { edge: q.edge, dir: q.dir, side: z.seite, off: off(z.i) } };
  }
  /** Punkte eines Gangs von `m0` bis kurz vor sein Ende (die Ecke kommt aus `next`). */
  along(s: Stroll, m0: number, clear?: Clear): WalkPt[] {
    const L = this.graph.edges[s.edge].len, cut = Math.min(L * 0.4, s.off + 1.5), out: WalkPt[] = [], step = 4, own = this.way(s.edge), quer = !isRoad(own); let gone = 0, over = -1, war = quer && this.drives(this.at(s, m0).x, this.at(s, m0).z, own.flags) < 0;
    for (let m = Math.max(m0, cut); m < L - cut + step; m += step) { const p = this.at(s, Math.min(m, L - cut)), q = clear ? clear(p.x, p.z) : p; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 2.2) { if (++gone > 2) break; continue; }
      if (quer) { const e = this.drives(q.x, q.z, own.flags); if (e >= 0) { over = e; continue; } } out.push({ x: q.x, z: q.z, ...(over >= 0 && war && { cross: over }) }); over = -1; war = true; } // Fußweg über eine Straße: Punkte auf der Fahrbahn entfallen, vorher wird gewartet
    if (over >= 0 && war) { const p = this.at(s, L); if (this.drives(p.x, p.z, own.flags) < 0) out.push({ x: p.x, z: p.z, cross: over }); }
    return out;
  }
  /** Zufällige Stelle in `r0` bis `r1` Metern, belebte Straßen häufiger. */
  spot(x: number, z: number, r0: number, r1: number, rnd: () => number, k: number): { stroll: Stroll; m: number } | null {
    const l: { e: number; w: number }[] = []; let sum = 0;
    for (const e of this.graph.near(x, z, r1)) { const q = this.graph.edges[e], w = strollWeight(this.way(e)) * Math.min(q.len, 80); if (w && this.graph.project(e, x, z).d < r1) l.push({ e, w: (sum += w) }); }
    for (let t = 0; t < 10 && sum; t++) {
      const r = rnd() * sum, e = l.find((q) => q.w >= r)!.e, s: Stroll = { edge: e, dir: rnd() < 0.5 ? 1 : -1, side: rnd() < 0.5 ? 1 : -1, off: strollOffset(this.way(e), k) }; if (this.shut(e, s.dir * s.side)) continue; const m = rnd() * this.graph.edges[e].len, p = this.at(s, m), d = Math.hypot(p.x - x, p.z - z); if (d > r0 && d < r1) return { stroll: s, m };
    }
    return null;
  }
  /** Nächste Stelle auf einem Gehweg (auf der Seite, auf der man steht). */
  snap(x: number, z: number, r = 40): { stroll: Stroll; m: number; x: number; z: number; d: number } | null {
    let best: { stroll: Stroll; m: number; x: number; z: number; d: number } | null = null;
    for (const e of this.graph.near(x, z, r)) {
      const w = this.way(e); if (!strollWeight(w)) continue; const p = this.graph.project(e, x, z); if (p.d > r) continue; const t = tangent(this.graph.edges[e].pts, p.s), hier = (x - p.x) * -t.z + (z - p.z) * t.x >= 0 ? 1 : -1, side: 1 | -1 = this.shut(e, hier) ? (-hier as 1 | -1) : hier; if (side !== hier && this.shut(e, side)) continue; const s: Stroll = { edge: e, dir: 1, side, off: strollOffset(w, 0.4) }, q = this.at(s, p.s), d = Math.hypot(q.x - x, q.z - z);
      if (!best || d < best.d) best = { stroll: s, m: p.s, x: q.x, z: q.z, d };
    }
    return best;
  }
}
