/**
 * Straßennetz von Bonn als Graph (aus `karte.bin`): Kreuzungen als Knoten, dazwischen Straßenstücke mit Länge, Tempo und Einbahnrichtung.
 * Wegsuche für das Navi; der Verkehr nutzt dasselbe Netz. Rein und testbar, Lagen in Metern der Spielwelt.
 */
import { type MapWay, Way, WayFlag } from './mapFormat';

export interface RoadEdge { a: number; b: number; way: number; /** Punkte x, z … von a nach b */ pts: Float32Array; len: number; /** Kosten hin und zurück (s); Infinity = nicht erlaubt */ go: number; back: number }
export interface Snap { edge: number; /** Meter ab `a` */ s: number; x: number; z: number; d: number }
export interface P2 { x: number; z: number }
/** Weg als Folge von Stücken in Fahrtrichtung; `from` und `to`: Meter ab `a` auf dem ersten und letzten Stück. */
export interface Spur { lanes: number[]; from: number; to: number }
/** So weit (m) darf eine Straße höher oder tiefer liegen als das Ziel. */
const STUFE = 3;
const CELL = 100, key = (i: number, j: number) => (i + 4096) * 16384 + (j + 4096);

export class RoadGraph {
  readonly nodes: { x: number; z: number; e: number[] }[] = [];
  readonly edges: RoadEdge[] = [];
  private cells = new Map<number, number[]>();

  /** `foot`: auch Fußwege und Treppen, ohne Einbahnregeln. */
  constructor(readonly ways: readonly MapWay[], ox: number, oz: number, readonly foot = false) {
    const use = new Map<number, number>(), id = (x: number, z: number) => x * 1e6 + z, ok = (w: MapWay) => (foot ? w.cls > Way.schnell : w.flags & WayFlag.bus || (w.cls <= Way.zufahrt && !(w.flags & WayFlag.privat)));
    ways.forEach((w) => { if (ok(w)) for (let i = 0; i < w.pts.length; i += 2) { const k = id(w.pts[i], w.pts[i + 1]), end = i === 0 || i === w.pts.length - 2; use.set(k, (use.get(k) ?? 0) + (end ? 2 : 1)); } });
    const at = new Map<number, number>(), node = (x: number, z: number) => { const k = id(x, z); let n = at.get(k); if (n === undefined) { n = this.nodes.length; at.set(k, n); this.nodes.push({ x: ox + x / 10, z: oz + z / 10, e: [] }); } return n; };
    ways.forEach((w, wi) => {
      if (!ok(w)) return; let from = 0; const p = w.pts, v = foot ? 1.5 : Math.max(5, w.speed * (w.cls <= Way.schnell ? 0.9 : w.cls === Way.zufahrt ? 0.35 : 0.6)) / 3.6;
      for (let i = 2; i < p.length; i += 2) {
        if (use.get(id(p[i], p[i + 1]))! < 2) continue; // nur Zwischenpunkt
        const pts = new Float32Array(i - from + 2); let len = 0;
        for (let k = from; k <= i; k += 2) { pts[k - from] = ox + p[k] / 10; pts[k - from + 1] = oz + p[k + 1] / 10; if (k > from) len += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) / 10; }
        const a = node(p[from], p[from + 1]), b = node(p[i], p[i + 1]), n = this.edges.length, cost = !foot && w.flags & WayFlag.bus ? Infinity : len / v + (foot ? 0 : 1.2); // jede Kreuzung kostet etwas
        this.edges.push({ a, b, way: wi, pts, len, go: cost, back: !foot && w.flags & WayFlag.einbahn ? Infinity : cost }); this.nodes[a].e.push(n); if (b !== a) this.nodes[b].e.push(n);
        for (let k = 2; k < pts.length; k += 2) { // Felder, durch die das Stück läuft
          const x0 = Math.min(pts[k - 2], pts[k]), x1 = Math.max(pts[k - 2], pts[k]), z0 = Math.min(pts[k - 1], pts[k + 1]), z1 = Math.max(pts[k - 1], pts[k + 1]);
          for (let i2 = Math.floor(x0 / CELL); i2 <= Math.floor(x1 / CELL); i2++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const c = key(i2, j), l = this.cells.get(c); if (!l) this.cells.set(c, [n]); else if (l[l.length - 1] !== n) l.push(n); }
        }
        from = i;
      }
    });
  }

  /** Straßenstücke im Umkreis (Felder zu 100 m). */
  near(x: number, z: number, r: number): number[] {
    const out = new Set<number>();
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const e of this.cells.get(key(i, j)) ?? []) out.add(e);
    return [...out];
  }
  /** Fußpunkt auf einem Stück. */
  project(e: number, x: number, z: number): Snap {
    const p = this.edges[e].pts, best: Snap = { edge: e, s: 0, x: p[0], z: p[1], d: Infinity }; let s = 0;
    for (let k = 2; k < p.length; k += 2) {
      const ax = p[k - 2], az = p[k - 1], dx = p[k] - ax, dz = p[k + 1] - az, l = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < best.d) { best.d = d; best.x = px; best.z = pz; best.s = s + l * t; } s += l;
    }
    return best;
  }
  /** Nächste Stelle im Netz; `test` schränkt die Straßen ein. */
  snap(x: number, z: number, max = 400, test?: (w: MapWay, e: number) => boolean): Snap | null {
    let best: Snap | null = null;
    for (let r = 60; ; r = Math.min(max, r * 2)) { // erst nah suchen
      for (const e of this.near(x, z, r)) { const w = this.ways[this.edges[e].way]; if ((!this.foot && w.flags & WayFlag.bus) || (test && !test(w, e))) continue; const q = this.project(e, x, z); if (q.d <= max && (!best || q.d < best.d)) best = q; }
      if ((best && best.d <= r) || r >= max) return best;
    }
  }

  /** Bis zu `n` Straßen in der Nähe, die nächste zuerst (je Weg nur einmal). */
  private spots(p: P2, near: number, far: number, n: number, test: (w: MapWay) => boolean): Snap[] {
    const first = this.snap(p.x, p.z, near) ?? this.snap(p.x, p.z, far, test); if (!first) return [];
    const more = this.near(p.x, p.z, first.d + 60).filter((e) => e !== first.edge && test(this.ways[this.edges[e].way])).map((e) => this.project(e, p.x, p.z)).sort((a, b) => a.d - b.d).slice(0, n - 1);
    return [first, ...more];
  }
  /** Stücke, auf denen gerade niemand fährt oder geht (Hochwasser). */
  zu: Uint8Array | null = null;
  private parts: Int32Array | null = null;
  /** Nummer des zusammenhängenden Teils je Straßenstück (ohne Fahrtrichtungen); `parts[Länge]` ist die Nummer des größten. */
  private part(): Int32Array {
    if (this.parts) return this.parts; const up = Int32Array.from(this.nodes, (_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, E = this.edges, out = new Int32Array(E.length + 1), size = new Map<number, number>(); let best = 0;
    for (const e of E) { if (e.go === Infinity && e.back === Infinity) continue; const a = root(e.a), b = root(e.b); if (a !== b) up[a] = b; } E.forEach((e, i) => { const r = out[i] = root(e.a), n = (size.get(r) ?? 0) + 1; size.set(r, n); if (n > best) { best = n; out[E.length] = r; } }); return (this.parts = out);
  }
  /** Höhe der Fahrbahn an einer Stelle; damit unterscheidet die Zielsuche die Brücke von der Straße darunter. */
  hoehe: ((w: MapWay, x: number, z: number) => number) | null = null;
  /** Straßen am Ziel; kennt es seine Höhe, nur solche auf derselben Ebene. */
  ziele(to: P2 & { y?: number }): Snap[] {
    const main = (w: MapWay) => this.foot || w.cls < Way.zufahrt, { y } = to, H = this.hoehe; if (y !== undefined && H) for (const weit of [60, 160]) {
      const l = this.near(to.x, to.z, weit).filter((e) => this.ways[this.edges[e].way].cls <= Way.zufahrt && !(this.ways[this.edges[e].way].flags & WayFlag.bus)).map((e) => this.project(e, to.x, to.z)).filter((q) => q.d < weit && Math.abs(H(this.ways[this.edges[q.edge].way], q.x, q.z) - y) < STUFE).sort((a, b) => a.d - b.d); if (l.length) return l.slice(0, 5);
    }
    return this.spots(to, 0, 600, 3, main);
  }
  /** Stelle `weit` m vor dem Ziel auf dem Weg, auf dem man es erreicht (rückwärts durch das Netz, an Kreuzungen zufällig); null, wenn das Netz vorher endet. */
  davor(to: P2 & { y?: number }, weit: number, rnd: () => number): { edge: number; /** Meter ab `a` */ s: number; rueck: boolean; x: number; z: number } | null {
    const l = this.ziele(to).slice(0, 3); if (!l.length) return null; const B = l[0], E = this.edges, frei = (e: RoadEdge, rueck: boolean) => (rueck ? e.back : e.go) < Infinity; let rueck = !frei(E[B.edge], false) || (frei(E[B.edge], true) && rnd() < 0.5), edge = B.edge, bis = rueck ? E[edge].len - B.s : B.s;
    for (let i = 0; i < 40; i++) {
      const e = E[edge]; if (bis >= weit) { const s = rueck ? e.len - bis + weit : bis - weit, p = this.cut(e, s, s)[0]; return { edge, s, rueck, x: p.x, z: p.z }; }
      weit -= bis; const n = rueck ? e.b : e.a, w = this.nodes[n].e.flatMap((k) => (k === edge ? [] : [...(E[k].b === n && frei(E[k], false) ? [[k, 0]] : []), ...(E[k].a === n && frei(E[k], true) ? [[k, 1]] : [])])); if (!w.length) return null; const q = w[Math.floor(rnd() * w.length)]; edge = q[0]; rueck = q[1] === 1; bis = E[edge].len;
    }
    return null;
  }
  /** Schnellster Weg als Folge von Straßenstücken in Fahrtrichtung (`Kante * 2 + rückwärts`); null, wenn es keinen gibt. `extra`: Aufschlag (s) je Stück für Einsatzwagen, die dann auch gegen kleine Einbahnstraßen fahren. */
  spur(from: P2, to: P2 & { y?: number }, heading: number | null = null, extra: ((lane: number) => number) | null = null): Spur | null {
    const main = (w: MapWay) => this.foot || w.cls < Way.zufahrt, A = this.spots(from, 60, 600, 5, main), B = this.ziele(to), c = this.part();
    if (!A.some((a) => B.some((b) => c[a.edge] === c[b.edge]))) { const gross = (w: MapWay, e: number) => main(w) && c[e] === c[c.length - 1], a = this.snap(from.x, from.z, 600, gross), b = this.snap(to.x, to.z, 600, gross); if (a) A.push(a); if (b) B.push(b); } // abgeschnittener Weg (Hof, Bahnsteig): vom nächsten Weg des großen Netzes aus
    for (const a of A) for (const b of B) { if (c[a.edge] !== c[b.edge]) continue; const r = this.between(a, b, heading, extra); if (r) return r; } // Richtungsfahrbahn ohne Ausfahrt: die nächste versuchen
    return null;
  }
  /** Schnellster Weg als Linienzug; `heading`: Blickrichtung beim Fahren (Wenden kostet), null zu Fuß. Leer, wenn es keinen gibt. */
  route(from: P2, to: P2, heading: number | null = null): P2[] {
    const r = this.spur(from, to, heading); if (!r) return [];
    const out: P2[] = []; r.lanes.forEach((l, i) => { const e = this.edges[l >> 1], back = l & 1, s0 = i ? (back ? e.len : 0) : r.from, s1 = i < r.lanes.length - 1 ? (back ? 0 : e.len) : r.to; for (const q of this.cut(e, s0, s1)) { const p = out[out.length - 1]; if (!p || Math.hypot(p.x - q.x, p.z - q.z) > 0.05) out.push(q); } });
    return out;
  }
  private between(A: Snap, B: Snap, heading: number | null, extra: ((lane: number) => number) | null): Spur | null {
    const ea = this.edges[A.edge], eb = this.edges[B.edge], go = (e: RoadEdge) => e.go, zu = (e: RoadEdge) => (extra && e.back === Infinity && e.go < Infinity && this.ways[e.way].cls >= Way.sammel ? e.go * 2.5 + 8 : e.back), hx = heading === null ? 0 : Math.sin(heading), hz = heading === null ? 0 : Math.cos(heading);
    const turn = (dir: 1 | -1) => { if (heading === null) return 0; const p = this.cut(ea, A.s, dir > 0 ? Math.min(ea.len, A.s + 4) : Math.max(0, A.s - 4)), n = p.length, dx = p[n - 1].x - p[0].x, dz = p[n - 1].z - p[0].z; return dx * hx + dz * hz < 0 ? 15 : 0; };
    const auf = (l: number) => (extra ? extra(l) : 0), hin = go(ea) * (1 - A.s / (ea.len || 1)) + turn(1) + auf(A.edge * 2), her = zu(ea) * (A.s / (ea.len || 1)) + turn(-1) + auf(A.edge * 2 + 1); // Der Aufschlag gilt auch für das Stück, auf dem der Wagen steht: Sonst plant er vor einer Sperre immer wieder denselben Weg
    if (A.edge === B.edge && (B.s >= A.s ? go(ea) : zu(ea)) < Infinity) return { lanes: [A.edge * 2 + (B.s >= A.s ? 0 : 1)], from: A.s, to: B.s };
    const N = this.nodes.length, cost = new Float64Array(N).fill(Infinity), via = new Int32Array(N).fill(-1), heap: number[] = [], pri: number[] = [];
    const push = (n: number, p: number) => { let i = heap.length; heap.push(n); pri.push(p); while (i) { const q = (i - 1) >> 1; if (pri[q] <= p) break; heap[i] = heap[q]; pri[i] = pri[q]; i = q; } heap[i] = n; pri[i] = p; };
    const pop = () => { const n = heap[0], l = heap.pop()!, p = pri.pop()!; if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && pri[c + 1] < pri[c]) c++; if (pri[c] >= p) break; heap[i] = heap[c]; pri[i] = pri[c]; i = c; } heap[i] = l; pri[i] = p; } return n; };
    const top = this.foot ? 1.5 : 32, h = (n: number) => Math.hypot(this.nodes[n].x - B.x, this.nodes[n].z - B.z) / top;
    const seed = (n: number, c: number) => { if (c < cost[n]) { cost[n] = c; via[n] = -1; push(n, c + h(n)); } };
    if (go(ea) < Infinity) seed(ea.b, hin); if (zu(ea) < Infinity) seed(ea.a, her);
    const endA = go(eb) < Infinity ? go(eb) * (B.s / (eb.len || 1)) : Infinity, endB = zu(eb) < Infinity ? zu(eb) * (1 - B.s / (eb.len || 1)) : Infinity; let best = Infinity, last = -1; const done = new Uint8Array(N);
    while (heap.length) {
      if (pri[0] >= best) break; const n = pop(); if (done[n]) continue; done[n] = 1; const c = cost[n];
      if (n === eb.a && c + endA < best) { best = c + endA; last = n; } if (n === eb.b && c + endB < best) { best = c + endB; last = n; }
      for (const e of this.nodes[n].e) { const q = this.edges[e]; for (const [m, k] of [[q.b, q.a === n ? go(q) : Infinity], [q.a, q.b === n ? zu(q) : Infinity]] as const) if (k < Infinity) { const l = e * 2 + (m === q.b ? 0 : 1), d = c + k + (extra ? extra(l) : 0); if (d < cost[m]) { cost[m] = d; via[m] = l; push(m, d + h(m)); } } }
    }
    if (last < 0) return null;
    const lanes = [B.edge * 2 + (last === eb.a && best === cost[last] + endA ? 0 : 1)]; let n = last;
    while (via[n] >= 0) { lanes.push(via[n]); const e = this.edges[via[n] >> 1]; n = via[n] & 1 ? e.b : e.a; }
    lanes.push(A.edge * 2 + (n === ea.b && (n !== ea.a || cost[n] === hin) ? 0 : 1)); return { lanes: lanes.reverse(), from: A.s, to: B.s };
  }
  /** Teilstück von `s0` nach `s1` (auch rückwärts). */
  cut(e: RoadEdge, s0: number, s1: number): P2[] {
    const a = Math.min(s0, s1), b = Math.max(s0, s1), p = e.pts, out: P2[] = []; let s = 0;
    const lerp = (k: number, t: number) => ({ x: p[k - 2] + (p[k] - p[k - 2]) * t, z: p[k - 1] + (p[k + 1] - p[k - 1]) * t });
    for (let k = 2; k < p.length; k += 2) { const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) || 1e-6; if (s + l >= a && !out.length) out.push(lerp(k, Math.max(0, (a - s) / l))); if (out.length && s + l < b) out.push({ x: p[k], z: p[k + 1] }); if (s + l >= b) { out.push(lerp(k, Math.min(1, (b - s) / l))); break; } s += l; }
    if (!out.length) out.push({ x: p[p.length - 2], z: p[p.length - 1] }); else if (b > s + 0.01 && out.length < 2) out.push({ x: p[p.length - 2], z: p[p.length - 1] });
    return s1 < s0 ? out.reverse() : out;
  }
}
