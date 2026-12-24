import * as THREE from 'three';
import { KIND, Mesher, type Frame, type ProfilePoint } from '../render/mesher';
import { grid, signalState } from '../traffic/signals';
import type { Collider } from '../world/city';
import { CELL } from '../world/dims';
import { streetGeometry } from '../world/propShapes';
import { railMaterial } from '../world/railScene';
import {
  TRACK_HALF, TRAM_CORNER_MASTS, TRAM_LENGTH, TRAM_MASTS, TRAM_MAST_SIDE, TRAM_R, TRAM_SEGS, TRAM_SIGNALS, TRAM_STOPS, tramBeside, tramPoint, type TramSeg,
} from '../world/tramRoute';

/**
 * Strecke der Straßenbahn: Rillengleis (im Asphalt bündig, dazwischen Rasengleis mit Betonlängsbalken, an Haltestellen gepflastert),
 * Kettenfahrleitung mit Masten und Auslegern, hängende Fahrsignale. Je Block ein Netz, das beim Näherkommen gebaut wird.
 */
export const WIRE_Y = 5.6, TRACK_REACH = 330;
const MAST_REACH = 70, TRACK_SHADOW = 100, GAUGE = 0.72, SIGNAL_REACH = 170;
/** Halbe Länge des Kreuzungsbereichs ohne Rasen; Anhebung des Gleises auf dem eigenen Gleiskörper. */
const CROSS = 10.2, BED_Y = 0.035, STOP_HALF = 15;
const RAIL = 0xc4c8cc, JOINT = 0x383b40, GROOVE = 0x101113, CONC = 0xa8a59c, KERB = 0xc6c2b8, GRASS = 0x62734a, PAVE = 0x98928a;
const POLE = 0x39443f, WIRE = 0x17181a, INSUL = 0x7a4630, STEEL = 0x8b9198, MSG = WIRE_Y + 1.0;
type V3 = [number, number, number];

const frame = (s: number, y = 0): Frame => { const p = tramPoint(s); return { x: p.x, y, z: p.z, h: p.heading }; };

/** Rillenschiene: Fuge, blanker Kopf, Rille und Lippe (Fahrkante innen). */
function grooveRail(m: Mesher, f: Frame[], side: 1 | -1) {
  const row: [number, number, number][] = [[-0.12, 0.046, JOINT], [-0.04, 0.052, RAIL], [0.035, 0.03, GROOVE], [0.075, 0.048, 0x8f959b], [0.1, 0.046, JOINT], [0.16, 0.046, JOINT]]; // Abstand nach innen, Höhe, Farbe
  const at = (k: number): ProfilePoint => ({ s: side * (GAUGE - row[k][0]), u: row[k][1], color: row[Math.max(0, k)][2] });
  const p: ProfilePoint[] = row.map((_, k) => at(k));
  // Profile laufen von -s nach +s; auf der Plusseite also umgekehrt, die Farbe gilt für die Fläche bis zum nächsten Punkt
  m.sweep(f, side > 0 ? p.map((q, k) => ({ ...q, color: row[Math.max(0, k - 1)][2] })).reverse() : p, RAIL);
}

/** Eigener Gleiskörper von a bis b (Bogenlänge): Borde, Balken unter den Schienen, dazwischen Rasen oder Pflaster. */
function bed(m: Mesher, a: number, b: number, paved: boolean) {
  const f = [frame(a), frame(b)], C = KIND.concrete, fill = paved ? PAVE : GRASS, kf = paved ? KIND.paving : KIND.grass, u = paved ? 0.07 : 0.062;
  const half: ProfilePoint[] = [
    { s: TRACK_HALF, u: 0, color: KERB, kind: C }, { s: TRACK_HALF - 0.03, u: 0.11, color: KERB, kind: C }, { s: TRACK_HALF - 0.2, u: 0.11, color: KERB, kind: C }, { s: TRACK_HALF - 0.2, u, color: fill, kind: kf },
    { s: GAUGE + 0.28, u, color: CONC, kind: C }, { s: GAUGE - 0.28, u, color: fill, kind: kf },
  ];
  const right = half.map((p) => ({ ...p, s: -p.s })), left = half.map((p, k) => ({ ...p, color: half[Math.max(0, k - 1)].color, kind: half[Math.max(0, k - 1)].kind })).reverse();
  m.sweep(f, [...right, ...left], fill, kf);
}

/** Abschlussschwelle am Anfang oder Ende des Gleiskörpers. */
function sill(m: Mesher, s: number) {
  const p = tramPoint(s);
  for (const [o, w] of [[0, 0.98], [-1.15, 0.6], [1.15, 0.6]]) { const q = tramBeside(s, o); m.box(q.x, 0, q.z, w, 0.07, 0.3, KERB, KIND.concrete, p.heading); }
}

/** Gehobene Haltestellenfahrbahn (hell gepflastert) mit Wartelinie und Aufmerksamkeitsstreifen zwischen Gleis und Gehweg. */
function stopLane(m: Mesher, s: number) {
  const strip = (a: number, b: number, r0: number, r1: number, u: number, color: number, kind: typeof KIND[keyof typeof KIND] = KIND.asphalt) => m.sweep([frame(a), frame(b)], [{ s: -r1, u }, { s: -r0, u }], color, kind);
  strip(s - 14, s + 14, 1.52, 6.9, 0.045, 0x8c857c, KIND.paving);
  strip(s - 14.6, s - 14.1, 1.6, 6.9, 0.05, 0xe9e7df); strip(s + 14.1, s + 14.25, 1.6, 6.9, 0.05, 0xe9e7df); // Haltlinie für Autos, Ende der Zone
  strip(s - 13.6, s + 13.6, 1.6, 1.72, 0.052, 0xe9e7df);
  for (let k = 0; k < 4; k++) { const a = s - 16.4, r = 2.3 + k * 1.15; m.quad(...([[a, r], [a + 1, r + 0.4], [a, r + 0.8], [a, r]].map(([t, q]) => { const p = tramBeside(t, q); return [p.x, 0.05, p.z] as V3; }) as [V3, V3, V3, V3]), 0xe9e7df, KIND.asphalt, true); } // Haifischzähne
}

const up = (p: { x: number; z: number }, y: number): V3 => [p.x, y, p.z];

/** Fahrleitungsmast mit Rohrausleger, Zugstange, Isolatoren, Seitenhalter und Mastnummer. */
function mast(m: Mesher, s: number, zig: number, no: number) {
  const foot = tramBeside(s, TRAM_MAST_SIDE), at = (r: number, y: number) => up(tramBeside(s, r), y);
  m.box(foot.x, 0.2, foot.z, 0.56, 0.16, 0.56, CONC, KIND.concrete, foot.heading);
  m.rod(up(foot, 0.3), up(foot, 1.3), 0.17, POLE, 8, 0.15); m.rod(up(foot, 1.3), up(foot, 7.5), 0.13, POLE, 8, 0.085);
  m.box(foot.x, 7.5, foot.z, 0.2, 0.06, 0.2, POLE);
  m.rod(at(7.7, MSG - 0.12), at(0.35, MSG + 0.12), 0.04, STEEL, 5); // Ausleger
  m.rod(at(7.7, 7.35), at(2.3, MSG + 0.08), 0.02, STEEL, 4); // Zugstange
  for (const [r0, r1, y] of [[7.35, 7.1, MSG - 0.1], [0.75, 0.5, MSG + 0.11]]) m.rod(at(r0, y), at(r1, y), 0.085, INSUL, 6);
  m.rod(at(0, MSG + 0.1), at(0, MSG - 0.06), 0.03, INSUL, 5); // Tragseilklemme
  m.rod(at(2.4, MSG + 0.02), at(2.1, WIRE_Y + 0.4), 0.025, STEEL, 4); m.rod(at(2.1, WIRE_Y + 0.4), at(zig, WIRE_Y + 0.03), 0.018, STEEL, 4); // Seitenhalter
  const q = tramBeside(s, TRAM_MAST_SIDE - 0.14); // Mastschild zur Straße
  m.box(q.x, 2.1, q.z, 0.03, 0.26, 0.2, no % 2 ? 0xf0f0ea : 0xe8c22a, KIND.plain, foot.heading);
}

/** Fahrdraht (Zickzack) und durchhängendes Tragseil mit Hängern zwischen zwei Masten. */
function span(m: Mesher, a: number, b: number, za: number, zb: number) {
  const L = b - a, n = 6, sag = (t: number) => MSG - 0.06 - 0.55 * (1 - (2 * t - 1) ** 2), wire = (t: number, y: number) => up(tramBeside(a + L * t, za + (zb - za) * t), y);
  m.rod(wire(0, WIRE_Y), wire(1, WIRE_Y), 0.02, WIRE, 3);
  for (let k = 0; k < n; k++) m.rod(up(tramPoint(a + (L * k) / n), sag(k / n)), up(tramPoint(a + (L * (k + 1)) / n), sag((k + 1) / n)), 0.016, WIRE, 3);
  for (let k = 1; k < n; k++) m.rod(up(tramPoint(a + (L * k) / n), sag(k / n)), wire(k / n, WIRE_Y), 0.007, WIRE, 3);
}

/** Bogen: Gleis, Fahrdraht als Polygon, Eckmast mit Querspanndrähten. */
function corner(m: Mesher, seg: TramSeg) {
  const n = 12, f = Array.from({ length: n + 1 }, (_, k) => frame(seg.s0 + (seg.len * k) / n - (k === n ? 1e-5 : 0)));
  for (const sd of [1, -1] as const) grooveRail(m, f, sd);
  for (let k = 0; k < n; k += 2) m.rod([f[k].x, WIRE_Y, f[k].z], [f[k + 2].x, WIRE_Y, f[k + 2].z], 0.02, WIRE, 3);
  const c = TRAM_CORNER_MASTS.find((q) => q.seg === seg)!;
  m.box(c.x, 0.2, c.z, 0.7, 0.18, 0.7, CONC, KIND.concrete);
  m.rod([c.x, 0.3, c.z], [c.x, 8, c.z], 0.19, POLE, 8, 0.12); m.box(c.x, 8, c.z, 0.26, 0.06, 0.26, POLE);
  for (const t of [0.06, 0.35, 0.65, 0.94]) {
    const w = tramPoint(seg.s0 + seg.len * t), e = (k: number): V3 => [c.x + (w.x - c.x) * k, 7.4 + (WIRE_Y + 0.03 - 7.4) * k, c.z + (w.z - c.z) * k];
    m.rod(e(0), e(1), 0.012, WIRE, 3); m.rod(e(0.86), e(0.9), 0.05, INSUL, 5);
  }
}

/** Lage der Fahrsignale: hängend rechts über der Fahrspur kurz hinter der Haltlinie, Mast am Gehweg. */
const signalAt = (s: number) => ({ head: tramBeside(s + 1.6, 2.15), foot: tramBeside(s + 1.6, 8.15) });
const SIGNAL_Y = 4.2;
function signalFrame(m: Mesher, s: number) {
  const { head, foot } = signalAt(s), y = SIGNAL_Y + 1.25, h = head.heading;
  m.box(foot.x, 0.2, foot.z, 0.5, 0.14, 0.5, CONC, KIND.concrete, h);
  m.rod(up(foot, 0.3), up(foot, 6.3), 0.12, POLE, 8, 0.08); m.rod(up(foot, y - 0.25), up(head, y), 0.05, POLE, 6); m.rod(up(foot, 6.2), up(tramBeside(s + 1.6, 3.6), y), 0.015, STEEL, 3);
  m.rod(up(head, SIGNAL_Y + 1.1), up(head, y), 0.04, POLE, 4);
  const back = { x: head.x - Math.sin(h) * 0.17, z: head.z - Math.cos(h) * 0.17 };
  m.box(head.x, SIGNAL_Y, head.z, 0.42, 1.12, 0.3, 0x16181b, 0, h, true);
  for (let k = 0; k < 3; k++) { // Schuten und dunkle Streuscheiben
    const yy = SIGNAL_Y + 0.86 - k * 0.35, v = { x: head.x - Math.sin(h) * 0.24, z: head.z - Math.cos(h) * 0.24 };
    m.box(v.x, yy + 0.14, v.z, 0.34, 0.025, 0.2, 0x16181b, 0, h, true); m.box(back.x, yy - 0.13, back.z, 0.28, 0.26, 0.05, 0x25282c, 0, h);
  }
}
/** Leuchtbilder: waagerechter Balken (Halt), Punkt (Halt erwarten), senkrechter Balken (Fahrt). */
export type TramAspect = 'halt' | 'erwarten' | 'fahrt' | 'aus';
export function tramAspect(time: number, axis: 'x' | 'z'): TramAspect {
  if (grid.out) return 'aus';
  const l = signalState(time, axis);
  return l === 'green' ? 'fahrt' : l === 'yellow' ? 'erwarten' : 'halt';
}
const BARS: Record<Exclude<TramAspect, 'aus'>, [number, number, number]> = { halt: [0.22, 0.065, 0.86], erwarten: [0.09, 0.09, 0.51], fahrt: [0.065, 0.22, 0.16] };

/** Hindernisse der Strecke (Masten, Signalmasten) für `city.extraColliders`. */
export function trackColliders(track?: TramTrack): Collider[] {
  const at = (p: { x: number; z: number }, r: number, fell?: () => () => void): Collider => ({ x: p.x, z: p.z, r, h: 7, ...(fell && { fell }) });
  return [...TRAM_MASTS.map((s) => at(tramBeside(s, TRAM_MAST_SIDE), 0.2)), ...TRAM_CORNER_MASTS.map((c) => at(c, 0.22)), ...TRAM_SIGNALS.map((g, i) => at(signalAt(g.s).foot, 0.15, track && (() => track.fell(i))))];
}

/** Blöcke der Strecke: Gerade `seg`, Zelle `c` ab der Kreuzungsmitte; `last` hängt den folgenden Bogen an. */
interface Piece { seg: TramSeg; c: number; arc: TramSeg | null; x: number; z: number; mesh: THREE.Mesh | null }
export const trackPieces = (): Piece[] => TRAM_SEGS.flatMap((seg, i) => {
  if (seg.kind !== 'line') return [];
  const n = Math.round((seg.len + 2 * TRAM_R) / CELL);
  return Array.from({ length: n }, (_, c) => { const p = tramPoint(seg.s0 + c * CELL + CELL / 2 - TRAM_R); return { seg, c, arc: c === n - 1 ? TRAM_SEGS[i + 1] : null, x: p.x, z: p.z, mesh: null }; });
});

export function buildPiece({ seg, c, arc }: Pick<Piece, 'seg' | 'c' | 'arc'>, felled?: ReadonlySet<number>): Mesher {
  const m = new Mesher(), s0 = seg.s0 + c * CELL - TRAM_R, end = seg.s0 + seg.len - 1e-4, lo = Math.max(seg.s0, s0), hi = Math.min(end, s0 + CELL);
  const stop = TRAM_STOPS.find((t) => t.s > s0 && t.s < s0 + CELL), a = s0 + CROSS, b = s0 + CELL - CROSS;
  // Schienen: im Kreuzungsbereich bündig, auf dem Gleiskörper wenige Zentimeter höher
  const f = [frame(lo), frame(a - 2), frame(a, BED_Y), frame(b, BED_Y), frame(b + 2), frame(hi)];
  for (const sd of [1, -1] as const) grooveRail(m, f, sd);
  if (stop) { bed(m, a, stop.s - STOP_HALF, false); bed(m, stop.s - STOP_HALF, stop.s + STOP_HALF, true); bed(m, stop.s + STOP_HALF, b, false); stopLane(m, stop.s); } else bed(m, a, b, false);
  sill(m, a); sill(m, b);
  // Fahrleitung: zwei Masten je Block, Spannfelder bis zum ersten Mast des nächsten Blocks
  const on = TRAM_MASTS.filter((s) => s > seg.s0 && s < end), k0 = c * 2, zig = (k: number) => (k % 2 ? 0.2 : -0.2);
  for (const k of [k0, k0 + 1]) {
    mast(m, on[k], zig(k), k);
    if (k + 1 < on.length) span(m, on[k], on[k + 1], zig(k), zig(k + 1));
  }
  const tail = (s: number, z: number, e: number) => { m.rod(up(tramBeside(s, z), WIRE_Y), up(tramPoint(e), WIRE_Y), 0.02, WIRE, 3); m.rod(up(tramPoint(s), MSG - 0.06), up(tramPoint(e), WIRE_Y + 0.02), 0.014, WIRE, 3); };
  if (c === 0) tail(on[0], zig(0), seg.s0);
  if (arc) { tail(on[on.length - 1], zig(on.length - 1), end); corner(m, arc); }
  TRAM_SIGNALS.forEach((g, i) => { const d = (((g.s - s0) % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH; if (d < CELL && !felled?.has(i)) signalFrame(m, g.s); });
  return m;
}

/** Zeichnet die Strecke rund um den Spieler und schaltet die Fahrsignale. */
export class TramTrack {
  readonly group = new THREE.Group();
  private pieces = trackPieces();
  private lamps: { mesh: THREE.Mesh; axis: 'x' | 'z'; x: number; z: number }[] = [];
  private bars: Record<string, THREE.BufferGeometry> = {};
  /** Zurüstung der Masten aus Blender (Gussfuß, Isolatoren, Nachspannung), nur nahe am Spieler. */
  private masts: THREE.InstancedMesh | null = null;
  private mastKey = '';
  /** Umgefahrene Signalmasten (Index in TRAM_SIGNALS). */
  private felled = new Set<number>();

  constructor() {
    this.group.name = 'tram-track';
    for (const [k, [w, h, y]] of Object.entries(BARS)) this.bars[k] = (k === 'erwarten' ? new THREE.CircleGeometry(w, 10) : new THREE.PlaneGeometry(w, h)).rotateY(Math.PI).translate(0, SIGNAL_Y + y, -0.205);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.5) });
    for (const g of TRAM_SIGNALS) {
      const { head } = signalAt(g.s), mesh = new THREE.Mesh(this.bars.halt, mat);
      mesh.position.set(head.x, 0, head.z); mesh.rotation.y = head.heading; mesh.visible = false;
      this.group.add(mesh); this.lamps.push({ mesh, axis: g.axis, x: head.x, z: head.z });
    }
  }

  /** Signalmast `i` kippt um: Mast und Leuchtbild verschwinden (Blöcke werden neu gebaut). Liefert die Rückstellung. */
  fell(i: number): () => void {
    this.felled.add(i);
    this.rebuildAround(i);
    return () => { this.felled.delete(i); this.rebuildAround(i); };
  }

  private rebuildAround(i: number) {
    const gs = TRAM_SIGNALS[i].s;
    for (const p of this.pieces) {
      if (!p.mesh) continue;
      const s0 = p.seg.s0 + p.c * CELL - TRAM_R, d = (((gs - s0) % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH;
      if (d < CELL) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh = null; }
    }
  }

  /** Masten im Umkreis `MAST_REACH` mit dem feinen Modell ausstatten; neu gesetzt wird nur, wenn sich die Auswahl ändert. */
  private dressMasts(px: number, pz: number) {
    const near = TRAM_MASTS.map((s, i) => ({ i, p: tramBeside(s, TRAM_MAST_SIDE) })).filter(({ p }) => Math.hypot(p.x - px, p.z - pz) < MAST_REACH), key = near.map((n) => n.i).join();
    if (key === this.mastKey) return;
    this.mastKey = key;
    if (!this.masts) {
      const m = this.masts = new THREE.InstancedMesh(streetGeometry('Fahrleitung'), new THREE.MeshLambertMaterial({ vertexColors: true }), TRAM_MASTS.length);
      m.name = 'tram-masts'; m.frustumCulled = false; m.receiveShadow = true;
      this.group.add(m);
    }
    const mx = new THREE.Matrix4();
    near.forEach(({ i, p }, k) => { const g = tramPoint(TRAM_MASTS[i]); this.masts!.setMatrixAt(k, mx.makeRotationY(Math.atan2(p.z - g.z, g.x - p.x) + Math.PI).setPosition(p.x, 0, p.z)); }); // Bauraum: Gleis nach -x
    this.masts.count = near.length; this.masts.visible = near.length > 0; this.masts.instanceMatrix.needsUpdate = true;
  }

  update(px: number, pz: number, time: number) {
    this.dressMasts(px, pz);
    let next: Piece | null = null, best = Infinity;
    for (const p of this.pieces) {
      const d = Math.max(0, Math.hypot(p.x - px, p.z - pz) - CELL / 2);
      if (p.mesh) { p.mesh.visible = d < TRACK_REACH; p.mesh.castShadow = d < TRACK_SHADOW; } else if (d < TRACK_REACH && d < best) { next = p; best = d; }
    }
    if (next) { // je Bild höchstens ein Block
      const o = next.mesh = new THREE.Mesh(buildPiece(next, this.felled).build(), railMaterial());
      o.name = 'tram-block'; o.receiveShadow = true; o.castShadow = best < TRACK_SHADOW; o.matrixAutoUpdate = false;
      this.group.add(o);
    }
    for (const l of this.lamps) {
      const a = tramAspect(time, l.axis);
      l.mesh.visible = a !== 'aus' && !this.felled.has(this.lamps.indexOf(l)) && Math.hypot(l.x - px, l.z - pz) < SIGNAL_REACH;
      if (a !== 'aus') l.mesh.geometry = this.bars[a];
    }
  }
}
