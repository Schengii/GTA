/**
 * Fahrwege des Bonner Verkehrs (rein, testbar): welche Straßenstücke der Verkehr benutzt, wo die Fahrstreifen liegen und welche Linie ein Wagen über
 * die nächsten Kreuzungen fährt. Grundlage sind das Straßennetz (`roadGraph.ts`) und die Kreuzungsregeln (`crossings.ts`).
 */
import type { Pt } from '../traffic/lanePath';
import { type Crossings, type Lane, tangent } from './crossings';
import { type MapWay, Way, WayFlag } from './mapFormat';
import { inBonn } from './region';
import type { RoadGraph } from './roadGraph';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Drehung (rad) von Richtung a nach b, rechts positiv. */
export const turnOf = (a: Pt, b: Pt) => Math.atan2(-a.z * b.x + a.x * b.z, a.x * b.x + a.z * b.z);

/** Einbahnstraße mit Busverkehr gegen die Richtung, breit genug für einen eigenen Streifen: links kommt der Bus entgegen. */
export const zweiSpur = (w: MapWay) => (w.flags & WayFlag.einbahn) !== 0 && (w.flags & WayFlag.busgegen) !== 0 && w.w - w.pl - w.pr >= 46;
/** Lage der Fahrstreifen einer Fahrtrichtung: Meter rechts der Straßenmitte, von links nach rechts (passend zu den Markierungen aus `kacheln.mjs`). */
export function laneOffsets(w: MapWay, back: boolean): number[] {
  const width = w.w / 10, gegen = zweiSpur(w), one = (w.flags & WayFlag.einbahn) !== 0, pl = (back ? w.pr : w.pl) / 10, pr = (back ? w.pl : w.pr) / 10;
  if (w.cls <= Way.schnell) { const e = width / 2 - (w.cls === 0 ? 0.6 : 0.3), n = Math.max(1, w.lanes || 2); if (one) return Array.from({ length: n }, (_, i) => -e + (i + 0.5) * Math.min(3.6, (2 * e) / n)); }
  const n = gegen ? Math.max(2, w.lanes) : Math.max(one ? 1 : 2, w.lanes || (one ? 1 : 2)), free = width - pl - pr, mid = (pl - pr) / 2, step = Math.min(3.5, free / n), x0 = -(n * step) / 2;
  const other = gegen ? (back ? n - 1 : 1) : one ? 0 : back ? Math.ceil(n / 2) : Math.floor(n / 2), out: number[] = []; for (let i = other; i < n; i++) out.push(mid + x0 + (i + 0.5) * step); return out;
}
/** Tempo (m/s), das der Verkehr auf einer Straße fährt. */
export function cruiseOf(w: MapWay): number {
  const v = Math.max(w.speed / 3.6, w.flags & WayFlag.bus ? 5.5 : 0) /* Busspuren im Busbahnhof stehen als Betriebsweg in der Karte */, free = (w.w - w.pl - w.pr) / 10, one = w.flags & WayFlag.einbahn; return Math.min(v, w.cls === Way.spiel ? 3.5 : w.flags & WayFlag.kreisel ? 7 : w.flags & WayFlag.rampe ? 17 : !one && free < 5.2 ? 7 : 30);
}

export class TrafficNet {
  /** Stücke in Fahrtrichtung, auf denen Verkehr fährt: alle hängen zusammen oder führen aus der Stadt heraus, keines endet in einer Sackgasse. */
  readonly good: Uint8Array;
  constructor(readonly graph: RoadGraph, readonly rules: Crossings) {
    const E = graph.edges, N = graph.nodes, n = E.length * 2, use = new Uint8Array(n);
    for (let e = 0; e < E.length; e++) {
      const q = E[e], w = graph.ways[q.way], a = N[q.a], b = N[q.b]; if (w.cls > Way.spiel || w.flags & WayFlag.bus || q.len < 0.3 || q.a === q.b || (!inBonn(a.x, a.z) && !inBonn(b.x, b.z))) continue;
      if (!(w.flags & WayFlag.einbahn) && w.w - w.pl - w.pr < 42 && (w.cls > Way.sammel || q.len > 30)) continue; // zu schmal für Gegenverkehr; kurze Engstellen auf größeren Straßen zählen nicht
      if (q.go < Infinity && !rules.shut.has(e * 2)) use[e * 2] = 1; if (q.back < Infinity && !rules.shut.has(e * 2 + 1)) use[e * 2 + 1] = 1;
    }
    this.good = use; const reach = (seeds: Lane[], fwd: boolean) => { const seen = new Uint8Array(n), stack = [...seeds]; for (const l of seeds) seen[l] = 1; while (stack.length) for (const m of fwd ? this.next(stack.pop()!) : this.before(stack.pop()!)) if (!seen[m]) { seen[m] = 1; stack.push(m); } return seen; };
    let best = 0, core = use, from = -1; // Kern: von einer großen Straße aus erreichbar und mit Weg zurück dorthin
    for (let l = 0, tries = 0; l < n && tries < 12; l += 97) { if (!use[l] || graph.ways[E[l >> 1].way].cls > Way.sammel) continue; tries++; const a = reach([l], true), b = reach([l], false); let c = 0; for (let i = 0; i < n; i++) c += a[i] &= b[i]; if (c > best) { best = c; core = a; from = l; } if (c * 3 > n) break; }
    if (from >= 0) { const rein = [from], raus = [from]; for (let l = 0; l < n; l++) if (use[l]) { if (this.open(this.start(l))) rein.push(l); if (this.open(this.end(l))) raus.push(l); } const a = reach(rein, true), b = reach(raus, false); for (let i = 0; i < n; i++) a[i] &= b[i]; core = a; } // dazu die Straßen aus der Stadt heraus und in sie hinein
    this.good = core;
  }
  /** Staus, sobald der Verkehr läuft (`stau.ts`). */
  staus: import('./stau').Staus | null = null;
  private alle: Uint8Array | null = null;
  /** Sperrt Straßenstücke (Hochwasser); Straßen, die nur noch dorthin führen, fallen mit weg. `null` gibt alles frei. */
  sperre(zu: Uint8Array | null) {
    if (this.alle) { this.good.set(this.alle); this.alle = null; } if (!zu) return; this.alle = this.good.slice(); for (let l = 0; l < this.good.length; l++) if (zu[l >> 1]) this.good[l] = 0;
    for (let weg = 1; weg; ) { weg = 0; for (let l = 0; l < this.good.length; l++) if (this.good[l] && !this.open(this.end(l)) && !this.next(l).length) { this.good[l] = 0; weg++; } }
  }
  /** Darf ein Linienbus dort fahren? Auch über Busstraßen, in Gegenrichtung freigegebene Einbahnstraßen, Betriebswege und Straßen, die für Gegenverkehr zu eng sind. */
  bus(l: Lane): boolean { const e = this.graph.edges[l >> 1], w = this.way(l); return e.len > 0.3 && e.a !== e.b && (w.cls <= Way.zufahrt || !!(w.flags & WayFlag.bus)) && (!(l & 1) || !(w.flags & WayFlag.einbahn) || !!(w.flags & WayFlag.busgegen)) && w.w - w.pl - w.pr >= 28; }
  /** Knoten am Stadtrand: Hier kommt der Verkehr an und verschwindet wieder. */
  open(node: number) { const { x, z } = this.graph.nodes[node]; return [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].some(([a, b]) => !inBonn(x + a, z + b)); }
  end(l: Lane) { const e = this.graph.edges[l >> 1]; return l & 1 ? e.a : e.b; }
  start(l: Lane) { const e = this.graph.edges[l >> 1]; return l & 1 ? e.b : e.a; }
  way(l: Lane) { return this.graph.ways[this.graph.edges[l >> 1].way]; }
  /** Spitzkehre von `a` nach `b`: Wendestelle oder die Gegenfahrbahn hinter einer Trennung, dort käme kein Wagen herum. */
  private hairpin(a: Lane, b: Lane) { return Math.abs(turnOf(this.dirEnd(a), this.dirStart(b))) > 2.55; }
  /** Stücke, in die man am Ende abbiegen kann (nie wenden). */
  next(l: Lane): Lane[] { const n = this.end(l), out: Lane[] = []; for (const e of this.graph.nodes[n].e) { if (e === l >> 1) continue; const m = e * 2 + (this.graph.edges[e].a === n ? 0 : 1); if (this.good[m] && !this.hairpin(l, m)) out.push(m); } return out; }
  /** Stücke, die am Anfang einmünden. */
  before(l: Lane): Lane[] { const n = this.start(l), out: Lane[] = []; for (const e of this.graph.nodes[n].e) { if (e === l >> 1) continue; const m = e * 2 + (this.graph.edges[e].b === n ? 0 : 1); if (this.good[m] && !this.hairpin(m, l)) out.push(m); } return out; }
  /** Punkt und Richtung `s` Meter ab Beginn in Fahrtrichtung. */
  at(l: Lane, s: number): { x: number; z: number; tx: number; tz: number } {
    const e = this.graph.edges[l >> 1], p = e.pts, back = l & 1; let q = back ? e.len - s : s;
    for (let k = 2; ; k += 2) {
      const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], d = Math.hypot(dx, dz) || 1e-6; if (q > d && k + 2 < p.length) { q -= d; continue; }
      const t = clamp(q / d, 0, 1), f = back ? -1 / d : 1 / d; return { x: p[k - 2] + dx * t, z: p[k - 1] + dz * t, tx: dx * f, tz: dz * f };
    }
  }
  /** Richtung am Ende (oder Anfang) eines Stücks. */
  dirEnd(l: Lane): Pt { const e = this.graph.edges[l >> 1], t = tangent(e.pts, l & 1 ? 0 : e.len), f = l & 1 ? -1 : 1; return { x: t.x * f, z: t.z * f }; }
  dirStart(l: Lane): Pt { const e = this.graph.edges[l >> 1], t = tangent(e.pts, l & 1 ? e.len : 0), f = l & 1 ? -1 : 1; return { x: t.x * f, z: t.z * f }; }

  /** Wohin es am Ende weitergeht: geradeaus und auf großen Straßen häufiger, Wohnstraßen seltener. */
  choose(l: Lane, rnd: () => number, long = false): Lane {
    const all = this.next(l), w = this.way(l), d = this.dirEnd(l), k = all.map((m) => {
      const q = this.way(m), a = Math.abs(turnOf(d, this.dirStart(m))); let v = a < 0.5 ? 3 : a < 2.4 ? 1 : 0.02; if (q.name && q.name === w.name) v *= 1.6; if (q.cls >= Way.wohn) v *= w.cls >= Way.wohn ? 0.6 : 0.25; if (q.cls === Way.spiel) v *= 0.3; if (long && (q.cls >= Way.wohn || a > 1.9)) v *= 0.05; return v; }); // Lastwagen bleiben auf den großen Straßen
    let r = rnd() * k.reduce((a, b) => a + b, 0); for (let i = 0; i < all.length; i++) if ((r -= k[i]) <= 0) return all[i]; return all[all.length - 1] ?? -1;
  }
  /** Dasselbe für Müllabfuhr und Kehrmaschine: in die Viertel statt auf die großen Straßen, enge Kehren und zugeparkte Gassen nur zur Not. */
  chooseDienst(l: Lane, rnd: () => number): Lane {
    const all = this.next(l), d = this.dirEnd(l), k = all.map((m) => { const q = this.way(m), a = Math.abs(turnOf(d, this.dirStart(m))); return (q.cls >= Way.haupt && q.cls <= Way.wohn ? 1 : 0.08) * (q.cls >= Way.sammel ? 2 : 1) * (a > 1.9 || !dienstBreit(q) ? 0.02 : 1) * (this.next(m).length ? 1 : 0.001); });
    let r = rnd() * k.reduce((a, b) => a + b, 0); for (let i = 0; i < all.length; i++) if ((r -= k[i]) <= 0) return all[i]; return all[all.length - 1] ?? -1;
  }
}

/** Breit genug für Müllwagen (ohne Parkstreifen gemessen) und keine Spielstraße. */
export const dienstBreit = (w: MapWay) => w.cls <= Way.wohn && (w.w - w.pl - w.pr) / 10 >= (w.flags & WayFlag.einbahn ? 3.4 : 5.4);

/** Teilstrecke eines Wegs: Straßenstück, Streifen (Meter rechts der Mitte) und Wegmeter ihres Anfangs. */
export interface Leg { lane: Lane; way: MapWay; len: number; off: number; /** Streifen von rechts gezählt */ right: number; v: number; /** Drehung (rad) beim Einbiegen, 0 = keine andere Wahl oder geradeaus */ turn: number; /** Infinity, solange der Anfang noch nicht gezeichnet ist */ s0: number; /** bis hierher gezeichnet */ done: number }
/** Kreuzung auf dem Weg. */
export interface Gate { /** Wegmeter der (letzten) Kreuzungsmitte */ s: number; end: number; /** Wegmeter der Haltelinie */ stop: number; node: number; leg: Leg; next: Leg; /** Drehung (rad), rechts positiv */ turn: number; /** Richtung der Zufahrt */ d: Pt; /** Hat sich entschieden durchzufahren */ go: boolean; /** Vorfahrt: 0 niemand kreuzt, 1 ich habe Vorfahrt, 2 rechts vor links, 3 ich muss warten */ rule: 0 | 1 | 2 | 3; /** Am Haltschild gestanden */ halted: boolean }
export interface RoutePt extends Pt { s: number }
interface Raw extends Pt { r: number; gate?: Gate; /** Meter hinter der Kreuzungsmitte */ past?: number; leg?: Leg; at?: number }

/** Fortlaufender Weg eines Wagens: Punkte der Fahrlinie mit Wegmetern, Teilstrecken und Kreuzungen; wächst vorn nach Bedarf (`extend`). */
export class Route {
  readonly pts: RoutePt[] = [];
  readonly legs: Leg[] = [];
  readonly gates: Gate[] = [];
  /** Wegmeter des letzten fertigen Punkts. */
  s = 0;
  private raw: Raw[] = [];
  private ended = false;
  private then: Lane;
  constructor(readonly net: TrafficNet, lane: Lane, from: number, readonly long: boolean, private rnd: () => number = Math.random, private pick?: (l: Lane) => Lane | undefined) {
    this.then = this.after(lane); const leg = this.leg(lane, this.then, Math.floor(rnd() * 3)), p = this.point(leg, from); leg.done = from; leg.s0 = -from; this.legs.push(leg); this.pts.push({ x: p.x, z: p.z, s: 0 }); this.raw.push({ ...p, r: 0 });
  }
  private after(l: Lane) { return this.pick?.(l) ?? this.net.choose(l, this.rnd, this.long); }
  private point(leg: Leg, s: number): Pt { const p = this.net.at(leg.lane, s); return { x: p.x - p.tz * leg.off, z: p.z + p.tx * leg.off }; }
  private leg(lane: Lane, then: Lane, right: number): Leg {
    const { net } = this, way = net.way(lane), o = laneOffsets(way, (lane & 1) === 1), t = then < 0 ? 0 : turnOf(net.dirEnd(lane), net.dirStart(then)); let k = Math.min(right, o.length - 1);
    if (o.length > 1 && then >= 0 && this.net.next(lane).length > 1) { if (t > 0.45) k = 0; else if (t < -0.45) k = o.length - 1; else if (way.cls <= Way.schnell && net.way(then).flags & WayFlag.rampe) k = t > 0 ? 0 : k; }
    return { lane, way, len: net.graph.edges[lane >> 1].len, off: o[o.length - 1 - k], right: k, v: cruiseOf(way), turn: 0, s0: Infinity, done: 0 };
  }

  /** Verlängert den Weg, bis er `to` Wegmeter reicht. */
  extend(to: number) { for (let guard = 0; this.s < to && this.then >= 0 && guard < 60; guard++) this.grow(); if (this.then < 0 && !this.ended) this.finish(); }
  /** Wegmeter vor `s` vergessen (Punkte räumt der Fahrer selbst ab). */
  trim(s: number) { while (this.legs.length > 1 && this.legs[1].s0 < s) this.legs.shift(); while (this.gates.length && this.gates[0].end < s) this.gates.shift(); }

  /** Der Weg führt aus der Stadt: bis zum Ende und ein Stück geradeaus weiter. */
  private finish() { const A = this.legs[this.legs.length - 1], p = this.net.at(A.lane, A.len), q = this.point(A, A.len); this.verts(A, A.len); for (const m of [0, 40, 80]) this.push({ x: q.x + p.tx * m, z: q.z + p.tz * m, r: 20 }); this.ended = true; }
  private grow() {
    const { net } = this, A = this.legs[this.legs.length - 1], lane = this.then; this.then = this.after(lane); const B = this.leg(lane, this.then, A.right);
    const da = net.dirEnd(A.lane), db = net.dirStart(lane), turn = turnOf(da, db), node = net.end(A.lane), n = net.graph.nodes[node], cut = (l: Leg, m: number) => Math.max(l.done, l.len - Math.min(l.len * 0.45, m));
    const gate = this.gate(A, B, node, turn, da), fork = net.next(A.lane).length > 1; if (fork) B.turn = Math.abs(turn) > 0.45 ? turn : B.way.flags & WayFlag.rampe && A.way.cls <= Way.schnell && !(A.way.flags & WayFlag.rampe) ? 0.5 : 0; let first: Raw;
    if (Math.abs(turn) < 0.35) { // geradeaus: Streifen wechselt auf ein paar Metern
      const L = clamp(Math.abs(B.off - A.off) * 8, 3, 34), a = cut(A, L / 2), b = Math.min(B.len * 0.45, L / 2); this.verts(A, a); this.push({ ...this.point(A, a), r: 40 }); first = { ...this.point(B, b), r: 40 }; B.done = b;
    } else {
      const pa = { x: n.x - da.z * A.off, z: n.z + da.x * A.off }, pb = { x: n.x - db.z * B.off, z: n.z + db.x * B.off }, det = da.x * db.z - da.z * db.x, t = ((pb.x - pa.x) * db.z - (pb.z - pa.z) * db.x) / det; // Schnitt der beiden Spurlinien
      const m = 11, r = turn > 0 ? (this.long ? 10 : 6.5) : this.long ? 13 : 9; this.verts(A, cut(A, m)); B.done = Math.min(B.len * 0.45, m);
      if (Math.abs(turn) < 2.5 && Math.abs(t) < 14) first = { x: pa.x + da.x * t, z: pa.z + da.z * t, r }; else { this.push({ ...pa, r: 5 }); first = { ...pb, r: 5 }; }
    }
    first.leg = B; first.at = Math.abs(turn) < 0.35 ? B.done : 0; if (gate) { first.gate = gate; first.past = first.at; } this.legs.push(B); this.push(first);
  }
  /** Zwischenpunkte einer Teilstrecke bis `to` Meter. */
  private verts(leg: Leg, to: number) {
    const e = this.net.graph.edges[leg.lane >> 1], p = e.pts, back = leg.lane & 1, n = p.length / 2; let s = 0;
    for (let i = 1; i < n - 1; i++) {
      const k = (back ? n - 1 - i : i) * 2, j = back ? k + 2 : k - 2, m = back ? k - 2 : k + 2, ax = p[k] - p[j], az = p[k + 1] - p[j + 1], bx = p[m] - p[k], bz = p[m + 1] - p[k + 1], la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; s += la; if (s <= leg.done + 1) continue; if (s >= to - 1) break;
      const nx = -az / la - bz / lb, nz = ax / la + bx / lb, l = Math.hypot(nx, nz) || 1, f = leg.off / Math.max(0.7, l / 2); this.push({ x: p[k] + (nx / l) * f, z: p[k + 1] + (nz / l) * f, r: 14, leg, at: s });
    }
    leg.done = Math.max(leg.done, to);
  }
  /** Neuer Eckpunkt; der vorletzte wird abgerundet und kommt in die Fahrlinie. */
  private push(p: Raw) {
    const R = this.raw, q = R[R.length - 1]; if (Math.hypot(p.x - q.x, p.z - q.z) < 0.4) { if (p.gate) { q.gate = p.gate; q.past = p.past; } if (p.leg) { q.leg = p.leg; q.at = p.at; } if (R.length > 1) return; }
    R.push(p); if (R.length < 3) return; const [a, b, c] = R; R.shift();
    const la = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6, lb = Math.hypot(c.x - b.x, c.z - b.z) || 1e-6, u = { x: (b.x - a.x) / la, z: (b.z - a.z) / la }, w = { x: (c.x - b.x) / lb, z: (c.z - b.z) / lb }, t = Math.abs(turnOf(u, w)), T = t < 0.06 ? 0 : Math.min(b.r * Math.tan(Math.min(t, 2.7) / 2), la * 0.48, lb * 0.48); let sa = this.s;
    if (T < 0.15) { this.add(b.x, b.z); sa = this.s; }
    else {
      const h = (4 / 3) * Math.tan(t / 4) * (T / Math.tan(Math.min(t, 3) / 2)), ax = b.x - u.x * T, az = b.z - u.z * T, ex = b.x + w.x * T, ez = b.z + w.z * T, n = Math.max(2, Math.ceil(t / 0.2));
      for (let i = 0; i <= n; i++) { const f = i / n, g = 1 - f, k0 = g * g * g, k1 = 3 * g * g * f, k2 = 3 * g * f * f, k3 = f * f * f; this.add(ax * k0 + (ax + u.x * h) * k1 + (ex - w.x * h) * k2 + ex * k3, az * k0 + (az + u.z * h) * k1 + (ez - w.z * h) * k2 + ez * k3); if (!i) sa = this.s; }
    }
    const mid = (sa + this.s) / 2; if (b.leg) b.leg.s0 = mid - (b.at ?? 0);
    if (b.gate) { const g = b.gate, room = g.stop; g.s = g.end = mid - (b.past ?? 0); g.stop = g.s - room; const l = this.gates[this.gates.length - 1]; if (l && g.stop < l.end + 6 && !(l.next.way.flags & WayFlag.kreisel)) { l.end = g.s; l.rule = Math.max(l.rule, Math.min(g.rule, 2)) as Gate['rule']; } else this.gates.push(g); } // Knoten einer großen Kreuzung gelten als eine
  }
  private add(x: number, z: number) { const l = this.pts[this.pts.length - 1], d = l ? Math.hypot(x - l.x, z - l.z) : 0; if (l && d < 0.05) return; this.s += d; this.pts.push({ x, z, s: this.s }); }

  /** Kreuzung am Ende von A (null = kein anderer kommt dort entgegen). `stop` ist zunächst der Abstand der Haltelinie von der Mitte. */
  private gate(A: Leg, B: Leg, node: number, turn: number, d: Pt): Gate | null {
    const { net } = this, g = net.graph, l = g.nodes[node].e; if (l.length < 3) return null; const me = net.rules.rank(A.lane); let room = 3, rule: Gate['rule'] = 0;
    for (const e of l) {
      if (e === A.lane >> 1) continue; const q = g.edges[e], w = g.ways[q.way], o = q.a === node ? tangent(q.pts, 0) : tangent(q.pts, q.len), side = Math.abs(o.x * d.z - o.z * d.x);
      if (side > 0.5) room = Math.max(room, w.w / 20 / side + 1.3); const into = q.a === node ? q.back : q.go; if (into === Infinity) continue; // nur Ausfahrt
      const him = net.rules.rank(e * 2 + (q.a === node ? 1 : 0)); if (e === B.lane >> 1 && Math.abs(turn) < 0.35 && him === me) { rule = Math.max(rule, 1) as Gate['rule']; continue; } rule = Math.max(rule, him > me ? 1 : him === me ? 2 : 3) as Gate['rule'];
    }
    return rule ? { s: 0, end: 0, stop: Math.min(room, Math.max(1.5, A.len * 0.9)), node, leg: A, next: B, turn, d, go: false, rule, halted: false } : null;
  }
}
