/**
 * Passanten in Bonn (nachgeladen mit dem Verkehr): verbindet die Fußgänger des Spiels (`npc/pedestrians.ts`) mit den Gehwegen (`walkNet.ts`).
 * Jeder trägt eine Linie (`Track`) aus wenigen Punkten vor sich her, die nach Bedarf weiterwächst.
 */
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { pedMayCross } from '../traffic/signals';
import type { Vehicle } from '../vehicles/vehicle';
import { type Crossings, tangent } from './crossings';
import { WayFlag } from './mapFormat';
import { inBonn } from './region';
import type { P2 } from './roadGraph';
import { type Stroll, WalkNet, type WalkPt } from './walkNet';

/** Linie vor einem Passanten: Er geht von `pts[0]` nach `pts[1]`. `k` 0..1: seine Lieblingsseite des Gehwegs. */
export interface Track { pts: WalkPt[]; stroll: Stroll; k: number }
const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

export class BonnWalk {
  constructor(readonly net: WalkNet, private rules: Crossings, private city: ChunkManager) {}
  /** Aus Hauswänden, Masten und Bäumen herausgerückt; null = dort ist kein Durchkommen. */
  private clear = (x: number, z: number): P2 | null => { const h = this.city.pushOutCircle(x, z, 0.32, groundHeight(x, z, this.level + 1)); if (!h) return { x, z }; const p = { x: x + h.x, z: z + h.z }; return this.city.pushOutCircle(p.x, p.z, 0.25, groundHeight(p.x, p.z, this.level + 1)) ? null : p; };
  /** Höhe, auf der die gerade gebaute Linie beginnt (Brücke oder Straße darunter). */
  private level = Infinity;

  /** Verlängert die Linie auf mindestens `n` Punkte. */
  private fill(t: Track, n: number, rnd: () => number, flee?: P2) {
    for (let i = 0; i < 6 && t.pts.length < n; i++) { const q = this.net.next(t.stroll, rnd, t.k, flee), ecken = q.pts.map((p) => ({ ...(this.clear(p.x, p.z) ?? p), ...(p.cross !== undefined && { cross: p.cross, also: p.also }) })); t.stroll = q.stroll; t.pts.push(...this.net.glatt(t.pts[t.pts.length - 1], [...ecken, ...this.net.along(q.stroll, 0, this.clear)])); }
  }
  /** Neuer Passant `r0` bis `r1` Meter vom Spieler. */
  start(x: number, z: number, r0: number, r1: number, rnd: () => number): Track | null {
    const k = rnd(), o = this.net.spot(x, z, r0, r1, rnd, k); if (!o) return null; const p = this.net.platz(o.stroll, o.m); if (!inBonn(p.x, p.z) || !this.city.has(`${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.z / CHUNK_SIZE)}`)) return null;
    const w = this.net.way(o.stroll.edge); this.level = w.flags & WayFlag.tunnel ? -60 : w.flags & WayFlag.bruecke ? 900 : groundHeight(p.x, p.z, -50); if (!(w.flags & WayFlag.tunnel) && !(w.flags & WayFlag.bruecke) && groundHeight(p.x, p.z) - this.level > 0.6) return null; // unter oder auf einer Brücke: Höhe unklar
    const a = this.clear(p.x, p.z); if (!a) return null; const t: Track = { pts: [a, ...this.net.glatt(a, this.net.along(o.stroll, o.m + 2, this.clear))], stroll: o.stroll, k }; this.fill(t, 3, rnd); return t.pts.length > 1 ? t : null;
  }
  /** Höhe des Startpunkts (nach `start`). */
  height(t: Track) { return groundHeight(t.pts[0].x, t.pts[0].z, this.level + 1); }
  /** Der erste Punkt ist erreicht: weiter zum nächsten. */
  advance(t: Track, y: number, rnd: () => number, flee?: P2) { this.level = y; if (t.pts.length > 1) t.pts.shift(); this.fill(t, 3, rnd, flee); if (t.pts.length < 2) t.pts.push({ ...t.pts[0], x: t.pts[0].x + 0.5 }); }
  /** Zurück auf den nächsten Gehweg, auf der Flucht vom Gefahrenort weg. */
  near(x: number, z: number, y: number, k: number, rnd: () => number, flee?: P2): Track | null {
    const q = this.net.snap(x, z); if (!q) return null; let { stroll, m } = q; const len = this.net.graph.edges[stroll.edge].len; this.level = y;
    if (flee ? dist(this.net.at(stroll, Math.min(len, m + 6)), flee) < dist(this.net.at(stroll, Math.max(0, m - 6)), flee) : rnd() < 0.5) { stroll = { ...stroll, dir: -stroll.dir as 1 | -1, side: -stroll.side as 1 | -1 }; m = len - m; }
    const t: Track = { pts: [{ x: q.x, z: q.z }, ...this.net.glatt(q, this.net.along(stroll, m + 1.5, this.clear))], stroll, k }; this.fill(t, 3, rnd, flee); return t.pts.length > 1 ? t : null;
  }
  /** Kehrtmachen auf dem laufenden Stück. */
  turn(t: Track, y: number, rnd: () => number, flee?: P2) { const [a, b] = t.pts, n = this.near(a.x, a.z, y, t.k, rnd, flee); t.pts = [{ x: b.x, z: b.z }, { x: a.x, z: a.z, cross: b.cross }]; if (n) { t.stroll = n.stroll; t.pts.push(...n.pts.slice(1)); } }
  /** Nächste Stelle auf einem Gehweg (Standplatz für Zeugen und Schaulustige). */
  point(x: number, z: number): P2 | null { const q = this.net.snap(x, z); return q && { x: q.x, z: q.z }; }

  /** Darf er jetzt von (x, z) über die Fahrbahn nach `to`? Mit Ampel nach deren Phase, sonst nur, wenn in `secs` Sekunden kein Auto kommt. */
  mayCross(to: WalkPt, x: number, z: number, secs: number, time: number, vehicles: readonly Vehicle[]): boolean { return this.free(to.cross!, x, z, secs, time, vehicles) && (to.also === undefined || this.free(to.also, x, z, secs, time, vehicles)); }
  private free(edge: number, x: number, z: number, secs: number, time: number, vehicles: readonly Vehicle[]): boolean {
    const g = this.net.graph, q = g.project(edge, x, z), t = tangent(g.edges[edge].pts, q.s), axis = this.rules.lightAt(q.x, q.z, t.x, t.z); if (axis) return pedMayCross(time, axis, secs);
    for (const v of vehicles) {
      const sp = v.speed; if (sp < 1.5) continue; const dx = q.x - v.x, dz = q.z - v.z, d = Math.hypot(dx, dz); if (d > 60 || d / sp > secs + 0.8 || Math.abs(dx * t.z - dz * t.x) > g.ways[g.edges[edge].way].w / 20 + 1.5) continue; if (dx * v.vx + dz * v.vz > 0 && Math.abs(v.group.position.y - groundHeight(x, z, v.group.position.y + 1)) < 2) return false;
    }
    return true;
  }
}
