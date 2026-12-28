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
import { bonnHeight, inBonn } from './region';
import type { P2 } from './roadGraph';
import { type Stroll, WalkNet, type WalkPt } from './walkNet';

/** Linie vor einem Passanten: Er geht von `pts[0]` nach `pts[1]`. `k` 0..1: seine Lieblingsseite des Gehwegs. */
export interface Track { pts: WalkPt[]; stroll: Stroll; k: number; /** Höhe am Anfang und am Ende der Linie */ y0: number; y: number }
/** So viele Wege probiert ein Passant an einer Ecke, bis einer nicht über Fahrbahn oder Gleise führt; so viele Meter davon nimmt er hin. */
const VERSUCHE = 6, DULDEN = 3;
const dist = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

export class BonnWalk {
  constructor(readonly net: WalkNet, private rules: Crossings, private city: ChunkManager) {}
  /** Aus Hauswänden, Masten und Bäumen herausgerückt; null = dort ist kein Durchkommen. */
  private clear = (x: number, z: number): P2 | null => { const h = this.city.pushOutCircle(x, z, 0.32, (this.level = groundHeight(x, z, this.level + 1))); if (!h) return { x, z }; const p = { x: x + h.x, z: z + h.z }; return this.city.pushOutCircle(p.x, p.z, 0.25, groundHeight(p.x, p.z, this.level + 1)) ? null : p; };
  /** Höhe, die die gerade gebaute Linie erreicht hat: läuft mit, damit sie auf der Brücke bleibt oder darunter. */
  private level = Infinity;

  /** Verlängert die Linie auf mindestens `n` Punkte. */
  private fill(t: Track, n: number, rnd: () => number, flee?: P2) {
    for (let i = 0; i < 6 && t.pts.length < n; i++) {
      const vor = t.pts[t.pts.length - 1]; let best: { pts: WalkPt[]; stroll: Stroll; y: number; s: number } | null = null;
      for (let v = 0; v <= VERSUCHE && !(best && best.s <= DULDEN); v++) { // zuletzt: umkehren
        const q = v < VERSUCHE ? this.net.next(t.stroll, rnd, t.k, flee) : { pts: [], stroll: { ...t.stroll, dir: -t.stroll.dir as 1 | -1, side: -t.stroll.side as 1 | -1 } }; this.level = t.y;
        const ecken = q.pts.map((p) => ({ ...(this.clear(p.x, p.z) ?? p), ...(p.cross !== undefined && { cross: p.cross, also: p.also }) })), pts = this.net.glatt(vor, [...ecken, ...this.net.along(q.stroll, 0, this.clear)]), s = this.falsch(vor, pts, t.y);
        if (!best || s < best.s) best = { pts, stroll: q.stroll, y: this.level, s };
      }
      t.stroll = best!.stroll; t.y = best!.y; t.pts.push(...best!.pts);
    }
  }
  /** Meter einer Linie ab `a`, die auf einer Fahrbahn oder im Bahnkörper liegen (ohne Überquerungen). */
  private falsch(a: P2, pts: readonly WalkPt[], y: number): number {
    let s = 0; for (const p of pts) { const l = dist(a, p); if (l > 0.5) for (let m = 0.5; m < l; m++) { const x = a.x + ((p.x - a.x) * m) / l, z = a.z + ((p.z - a.z) * m) / l; y = groundHeight(x, z, y + 1); if (p.cross === undefined && y - bonnHeight(x, z) < 1 && this.net.falsch(x, z, (p.x - a.x) / l, (p.z - a.z) / l)) s++; } a = p; } return s;
  }
  /** Neuer Passant `r0` bis `r1` Meter vom Spieler. */
  start(x: number, z: number, r0: number, r1: number, rnd: () => number): Track | null {
    const k = rnd(), o = this.net.spot(x, z, r0, r1, rnd, k); if (!o) return null; const p = this.net.platz(o.stroll, o.m); if (!inBonn(p.x, p.z) || !this.city.has(`${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.z / CHUNK_SIZE)}`)) return null;
    const w = this.net.way(o.stroll.edge); this.level = w.flags & WayFlag.tunnel ? -60 : w.flags & WayFlag.bruecke ? 900 : groundHeight(p.x, p.z, -50); if (!(w.flags & WayFlag.tunnel) && !(w.flags & WayFlag.bruecke) && groundHeight(p.x, p.z) - this.level > 0.6) return null; // unter oder auf einer Brücke: Höhe unklar
    const a = this.clear(p.x, p.z), y0 = this.level; if (!a) return null; const pts = this.net.glatt(a, this.net.along(o.stroll, o.m + 2, this.clear)); if (this.falsch(a, pts, y0) > DULDEN || this.net.falsch(a.x, a.z, 0, 0)) return null; const t: Track = { pts: [a, ...pts], stroll: o.stroll, k, y0, y: this.level }; this.fill(t, 3, rnd); return t.pts.length > 1 ? t : null;
  }
  /** Höhe des Startpunkts (nach `start`). */
  height(t: Track) { return t.y0; }
  /** Der erste Punkt ist erreicht: weiter zum nächsten. */
  advance(t: Track, y: number, rnd: () => number, flee?: P2) { t.y0 = y; if (t.pts.length > 1) t.pts.shift(); if (t.pts.length < 2) t.y = y; this.fill(t, 3, rnd, flee); if (t.pts.length < 2) t.pts.push({ ...t.pts[0], x: t.pts[0].x + 0.5 }); }
  /** Zurück auf den nächsten Gehweg, auf der Flucht vom Gefahrenort weg. */
  near(x: number, z: number, y: number, k: number, rnd: () => number, flee?: P2): Track | null {
    const q = this.net.snap(x, z); if (!q) return null; let { stroll, m } = q; const len = this.net.graph.edges[stroll.edge].len; this.level = y;
    if (flee ? dist(this.net.at(stroll, Math.min(len, m + 6)), flee) < dist(this.net.at(stroll, Math.max(0, m - 6)), flee) : rnd() < 0.5) { stroll = { ...stroll, dir: -stroll.dir as 1 | -1, side: -stroll.side as 1 | -1 }; m = len - m; }
    const pts = this.net.glatt(q, this.net.along(stroll, m + 1.5, this.clear)), t: Track = { pts: [{ x: q.x, z: q.z }, ...pts], stroll, k, y0: y, y: this.level }; this.fill(t, 3, rnd, flee); return t.pts.length > 1 ? t : null;
  }
  /** Kehrtmachen auf dem laufenden Stück. */
  turn(t: Track, y: number, rnd: () => number, flee?: P2) { const [a, b] = t.pts, n = this.near(a.x, a.z, y, t.k, rnd, flee); t.pts = [{ x: b.x, z: b.z }, { x: a.x, z: a.z, cross: b.cross }]; if (n) { t.stroll = n.stroll; t.y = n.y; t.pts.push(...n.pts.slice(1)); } }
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
