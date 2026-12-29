/** Werkzeug für begehbare Bauten in Bonn (Münster, Empfangshalle): Netze mit Licht in den Farben und die Klasse, die Raum, Türen, Boden und Wände ins Spiel hängt. */
import * as THREE from 'three';
import type { Ray } from '../combat/hitbox';
import { nightUniform } from '../render/daynight';
import { LANDMARKS, frame, toLocal, toWorld } from './landmarks';
import type { Unten } from './region';
import { Netz } from './station';

export type P3 = readonly [number, number, number];
export type UV = readonly [number, number, number, number];
/** Ausschnitt eines Bildes, a und b von 0 bis 1. */
export const teil = (q: UV, a0: number, b0: number, a1: number, b1: number): UV => [q[0] + (q[2] - q[0]) * a0, q[1] + (q[3] - q[1]) * b0, q[0] + (q[2] - q[0]) * a1, q[1] + (q[3] - q[1]) * b1];
export const STEIN = 0xcdc4b1, PUTZ = 0xe8e2d6, ROT = 0xa5432c, GOLD = 0xd2a136, SCHWARZ = 0x25232a, HOLZ = 0x4a3020, HELLHOLZ = 0x7a4a2c, MARMOR = 0xe2dbcc, BRAUN = 0x8a6a52, ZINN = 0xc3c7ca, KERZE = 0xfff0c8, TUERHOLZ = 0x3d342a;
const K = 1.25;

/** Spitzbogen über [-1, 1]: Höhe 0 am Rand, 1 im Scheitel. `k` = 1 ist rund. */
export const bogen = (u: number, k = K) => { const a = Math.min(1, Math.abs(u)); return Math.sqrt(Math.max(0, k * k - (a + k - 1) ** 2)) / Math.sqrt(k * k - (k - 1) ** 2); };
export const stich = (k = K) => Math.sqrt(k * k - (k - 1) ** 2);
/** Öffnung in einer Wand: Mitte, Breite, Unterkante, Kämpfer; `k` = Spitze des Bogens. */
export interface Loch { u: number; b: number; y0: number; y1: number; k?: number }
export type Ebene = (u: number, y: number, d: number) => P3;

export class Bau {
  readonly stein = new Netz([0, 0]); readonly bild = new Netz([0, 0]); readonly glas = new Netz([0, 0]); readonly boden = new Netz([0, 0]);
  /** Viereck mit Licht aus Neigung und Höhe: Decken weich, Stirnseiten dunkler, unten etwas wärmer und dunkler. */
  f(a: P3, b: P3, c: P3, d: P3, farbe: number, l = 1, n = this.stein, uv?: UV) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, m = Math.hypot(nx, ny, nz) || 1, s = (0.8 + 0.12 * Math.abs(nz / m) + 0.06 * Math.abs(ny / m) + 0.035 * (nx / m)) * l;
    const h = (p: P3) => s * (0.8 + 0.2 * Math.min(1, Math.max(0, p[1] / 5))); n.viereck([a, b, c, d], farbe, [h(a), h(b), h(c), h(d)], uv);
  }
  /** Wand mit Bogenöffnungen; `tief`: Tiefe der Laibung. */
  wand(E: Ebene, u0: number, u1: number, y0: number, y1: number, l: readonly Loch[], farbe: number, tief = 0, laib = STEIN, hell = 1) {
    const Q = (a: number, b: number, c: number, d: number) => { if (b - a > 1e-3 && d - c > 1e-3) this.f(E(a, c, 0), E(b, c, 0), E(b, d, 0), E(a, d, 0), farbe, hell); }; let x = u0;
    for (const o of [...l].sort((p, q) => p.u - q.u)) {
      const r = o.b / 2, a = o.u - r, k = o.k ?? 1, N = 10; Q(x, a, y0, y1); Q(a, o.u + r, y0, o.y0); x = o.u + r; const p = Array.from({ length: N + 1 }, (_, i): [number, number] => { const v = -Math.cos((i / N) * Math.PI); return [o.u + v * r, o.y1 + bogen(v, k) * stich(k) * r]; });
      for (let i = 0; i < N; i++) this.f(E(p[i][0], p[i][1], 0), E(p[i + 1][0], p[i + 1][1], 0), E(p[i + 1][0], y1, 0), E(p[i][0], y1, 0), farbe, hell);
      if (tief) { const ring: [number, number][] = [[a, o.y0], ...p, [x, o.y0]]; for (let i = 0; i < ring.length - 1; i++) this.f(E(...ring[i], 0), E(...ring[i + 1], 0), E(...ring[i + 1], tief), E(...ring[i], tief), laib, hell * 0.92); if (o.y0 > y0) this.f(E(a, o.y0, 0), E(x, o.y0, 0), E(x, o.y0, tief), E(a, o.y0, tief), laib, hell); }
    } Q(x, u1, y0, y1);
  }
  /** Gemalter Streifen entlang eines Bogens auf der Wand. */
  bogenlinie(E: Ebene, o: Loch, d0: number, d1: number, farbe: number, tief = -0.012) { const r = o.b / 2, k = o.k ?? 1, N = 14, P = (i: number, d: number): P3 => { const v = -Math.cos((i / N) * Math.PI); return E(o.u + v * (r + d), o.y1 + bogen(v, k) * (stich(k) * r + d), tief); }; for (let i = 0; i < N; i++) this.f(P(i, d0), P(i + 1, d0), P(i + 1, d1), P(i, d1), farbe); }
  /** Drehkörper um eine senkrechte Achse aus [Halbmesser, Höhe]. */
  dreh(x: number, z: number, p: readonly (readonly [number, number])[], farbe: number | readonly number[], n = 8, l = 1) { for (let j = 0; j < p.length - 1; j++) { const c = typeof farbe === 'number' ? farbe : farbe[Math.min(j, farbe.length - 1)]; for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n) * Math.PI * 2, h = ((i + 1.5) / n) * Math.PI * 2; this.f([x + Math.cos(g) * p[j][0], p[j][1], z + Math.sin(g) * p[j][0]], [x + Math.cos(h) * p[j][0], p[j][1], z + Math.sin(h) * p[j][0]], [x + Math.cos(h) * p[j + 1][0], p[j + 1][1], z + Math.sin(h) * p[j + 1][0]], [x + Math.cos(g) * p[j + 1][0], p[j + 1][1], z + Math.sin(g) * p[j + 1][0]], c, l); } } }
  /** Säule oder Dienst mit Sockel und vergoldetem Kapitell. */
  saeule(x: number, z: number, y0: number, y1: number, r: number, farbe = STEIN, n = 8) { const k = Math.min(0.75, r * 2.6); this.dreh(x, z, [[r * 1.35, y0], [r * 1.3, y0 + r * 0.7], [r, y0 + r * 1.1], [r, y1 - k], [r * 1.12, y1 - k + 0.03], [r * 1.12, y1 - k + 0.1], [r * 1.6, y1 - 0.12], [r * 1.75, y1 - 0.1], [r * 1.75, y1]], [farbe === SCHWARZ ? MARMOR : farbe, farbe, farbe, ROT, ROT, GOLD, GOLD, ROT], n); }
  kiste(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, farbe: number, l = 1) { const p = (x: number, y: number, z: number): P3 => [x, y, z]; this.f(p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), farbe, l); this.f(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), farbe, l); this.f(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), farbe, l); this.f(p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1), p(x1, y1, z0), farbe, l); this.f(p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), farbe, l * 1.06); this.f(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), farbe, l * 0.7); }
  /** Kreuzgewölbe über einem Rechteck mit gemalten Rippen und Schlussstein. */
  gewoelbe(x0: number, x1: number, z0: number, z1: number, yk: number, ys: number, farbe = PUTZ, rippe = 0.12, loch = 0) {
    const N = 14, s = (i: number) => -Math.cos((i / N) * Math.PI), H = (u: number, v: number) => yk + (ys - yk) * Math.max(bogen(u), bogen(v)), P = (u: number, v: number, d = 0): P3 => [(x0 + x1) / 2 + (u * (x1 - x0)) / 2, H(u, v) - d, (z0 + z1) / 2 + (v * (z1 - z0)) / 2];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = [P(s(i), s(j)), P(s(i + 1), s(j)), P(s(i + 1), s(j + 1)), P(s(i), s(j + 1))] as const, laengs = i + 0.5 < N / 2 === j + 0.5 < N / 2; if (laengs) this.f(q[0], q[1], q[2], q[3], farbe); else this.f(q[1], q[2], q[3], q[0], farbe); }
    const lx = x1 - x0, lz = z1 - z0, l = Math.hypot(lx, lz); for (const t of [-1, 1]) for (const [a, b, c, d] of [[-1, -0.72, ROT, 0.03], [-0.72, 0.72, GOLD, 0.05], [0.72, 1, ROT, 0.03]]) for (let i = 0; i < 2 * N; i++) { const v = (k: number) => -Math.cos((k / (2 * N)) * Math.PI), R = (k: number, e: number): P3 => { const u = v(k), p = P(u, u * t, d); return [p[0] - ((lz * t) / l) * e * rippe, p[1], p[2] + (lx / l) * e * rippe]; }; this.f(R(i, a), R(i + 1, a), R(i + 1, b), R(i, b), c); }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; if (loch) { this.dreh(mx, mz, [[loch, ys - 0.22], [loch * 1.22, ys - 0.24], [loch * 1.25, ys]], [GOLD, ROT], 20); this.dreh(mx, mz, [[0, ys - 0.1], [loch, ys - 0.1]], 0x2a2522, 20); for (const e of [-0.4, 0.4]) this.dreh(mx + e, mz, [[0, ys - 0.16], [0.13, ys - 0.16]], 0xffffff, 8, 1.4); } else this.dreh(mx, mz, [[0, ys - 0.22], [0.22, ys - 0.2], [0.3, ys]], [GOLD, ROT], 10);
  }
  /** Gurtbogen quer (bei x) oder längs: Band der Breite `b` und Dicke `t` unter dem Gewölbe, mit roter Begleitlinie. */
  gurt(x: number, h: number, yk: number, ys: number, b: number, t: number, farbe = STEIN) {
    const N = 20, P = (i: number, e: number, d: number): P3 => { const v = -Math.cos((i / N) * Math.PI); return [x + e, yk + (ys - yk - d) * bogen(v), v * (h - d)]; };
    for (let i = 0; i < N; i++) { this.f(P(i, -b, t), P(i + 1, -b, t), P(i + 1, b, t), P(i, b, t), farbe); for (const e of [-b, b]) { this.f(P(i, e, t), P(i + 1, e, t), P(i + 1, e, -0.1), P(i, e, -0.1), farbe, 0.94); const g = e + Math.sign(e) * 0.01; this.f(P(i, g, 0.02), P(i + 1, g, 0.02), P(i + 1, g, 0.12), P(i, g, 0.12), ROT); } }
  }
  /** Hängeleuchter mit Kugellampen. */
  leuchter(x: number, z: number, y: number, oben: number) { this.kiste(x - 0.02, x + 0.02, z - 0.02, z + 0.02, y, oben, SCHWARZ); this.dreh(x, z, [[0.5, y], [0.52, y + 0.03], [0.5, y + 0.06]], SCHWARZ, 10); for (let i = 0; i < 6; i++) { const g = (i / 6) * Math.PI * 2, a = x + Math.cos(g) * 0.52, b = z + Math.sin(g) * 0.52; this.stein.stab([a, y + 0.05, b], [x + 0.03, y + 0.65, z], 0.012, SCHWARZ); this.dreh(a, b, [[0, y - 0.22], [0.09, y - 0.15], [0.1, y - 0.08], [0, y]], KERZE, 6, 1.5); } }
  tafel(a: P3, b: P3, c: P3, d: P3, uv: UV, l = 1, n = this.bild) { this.f(a, b, c, d, 0xffffff, l, n, uv); }
}


export interface Feld { u0: number; u1: number; y0: number; y1: number }
/** Wand mit rechteckigen Öffnungen: unter `sockel` Farbe `unten`, darüber `oben`; `tief`: Laibungen. */
export function rechteckwand(b: Bau, E: Ebene, u0: number, u1: number, y0: number, y1: number, l: readonly Feld[], tief: number, sockel: number, unten: number, oben: number) {
  const cut = (v: number[], a: number, c: number) => [...new Set(v.filter((q) => q >= a - 1e-6 && q <= c + 1e-6))].sort((p, q) => p - q), us = cut([u0, u1, ...l.flatMap((o) => [o.u0, o.u1])], u0, u1), ys = cut([y0, y1, sockel, ...l.flatMap((o) => [o.y0, o.y1])], y0, y1);
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { const u = (us[i] + us[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (l.some((o) => u > o.u0 && u < o.u1 && y > o.y0 && y < o.y1)) continue; b.f(E(us[i], ys[j], 0), E(us[i + 1], ys[j], 0), E(us[i + 1], ys[j + 1], 0), E(us[i], ys[j + 1], 0), y < sockel ? unten : oben); }
  if (tief) for (const o of l) { const ring: [number, number][] = [[o.u0, o.y0], [o.u0, o.y1], [o.u1, o.y1], [o.u1, o.y0]], f = o.y0 < sockel ? unten : oben; for (let i = 0; i < 3; i++) b.f(E(...ring[i], 0), E(...ring[i + 1], 0), E(...ring[i + 1], tief), E(...ring[i], tief), f, 0.9); if (o.y0 > y0) b.f(E(o.u0, o.y0, 0), E(o.u1, o.y0, 0), E(o.u1, o.y0, tief), E(o.u0, o.y0, tief), oben, 0.95); }
}
/** Bild auf einer Wandebene, `d` vor (negativ) oder hinter ihr. `um`: gespiegelt, wenn die Ebene von rechts nach links läuft. */
export const bildAuf = (b: Bau, E: Ebene, o: Feld, d: number, uv: UV, um: boolean, l = 1.15, n = b.bild) => { const [a, c] = um ? [o.u1, o.u0] : [o.u0, o.u1]; b.tafel(E(a, o.y0, d), E(c, o.y0, d), E(c, o.y1, d), E(a, o.y1, d), uv, l, n); };

export const steinMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), tuerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
export interface Bilder { bild: THREE.MeshBasicMaterial; glas: THREE.MeshBasicMaterial; boden: THREE.MeshBasicMaterial }
export const bilder = (map: THREE.Texture | null, boden: THREE.Texture | null): Bilder => { const m = (t: THREE.Texture | null) => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, ...(t && { map: t }) }); return { bild: m(map), glas: m(map), boden: m(boden) }; };
/** Eine Tür: Mitte im Maß des Modells, ihre Flügel und wie sie sich bewegen (`auf` 0 = zu, 1 = offen). */
export interface Tuer { x: number; z: number; fluegel: { geo: THREE.BufferGeometry; mat?: THREE.Material; x: number; y: number; z: number }[]; bewege(m: THREE.Object3D, i: number, auf: number): void }
/** Beschreibung eines begehbaren Baus im Maß seines Modells. */
export interface Raum {
  model: string; name: string; tueren: Tuer[]; /** Boden unter den Füßen; `y` wählt die Ebene */ boden(x: number, z: number, y?: number): number | null; stoss(x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined; strahl(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null;
  /** Bis zu dieser Höhe reicht der Raum (darüber steht man auf dem Dach). */ decke(x: number, z: number): number; baue(): Bau; bilder(): Bilder;
}
/** Aufbauen und abbauen (m bis zur Tür), Türflügel sichtbar, Tür öffnet. */
const BAU = 70, AB = 130, SICHT = 450, AUF = 7;

export class Innenraum implements Unten {
  protected readonly l; protected readonly f; protected readonly gruppe = new THREE.Group(); private readonly fl: THREE.Mesh[][] = []; protected netz: THREE.Group | null = null; private gemalt: Bilder | null = null;
  /** Türen in Weltmaßen; `in`: Der Spieler ist im Raum; `offen`: je Tür 0 = zu, 1 = offen. */
  readonly tueren: [number, number][]; in = false; offen: number[];
  constructor(scene: THREE.Object3D, private raum: Raum, private sonst: Unten | null) {
    this.l = LANDMARKS.find((q) => q.model === raum.model)!; this.f = frame(this.l); this.gruppe.name = raum.name; this.gruppe.position.set(this.f.x, this.l.y, this.f.z); this.gruppe.rotation.y = Math.atan2(this.f.s, this.f.c); this.gruppe.visible = false; scene.add(this.gruppe);
    this.tueren = raum.tueren.map((t) => toWorld(this.f, t.x, t.z)); this.offen = raum.tueren.map(() => 0); for (const t of raum.tueren) this.fl.push(t.fluegel.map((q) => { const m = new THREE.Mesh(q.geo, q.mat ?? tuerMat); m.position.set(q.x, q.y, q.z); this.gruppe.add(m); return m; }));
  }
  get tuer() { return this.tueren[0]; }
  get auf() { return Math.max(...this.offen); }
  private lokal(x: number, z: number) { return Math.abs(x - this.f.x) + Math.abs(z - this.f.z) < 130 ? toLocal(this.f, x, z) : null; }
  /** Im Raum, nicht auf dem Dach darüber. */
  private hier(x: number, y: number, z: number): [number, number] | null { const p = this.lokal(x, z), h = y - this.l.y; if (!p || h < -2.5 || h > this.raum.decke(p[0], p[1])) return null; return this.raum.boden(p[0], p[1], h) === null ? null : p; }
  update(dt: number, x: number, y: number, z: number) {
    const ab = this.tueren.map((t) => Math.hypot(x - t[0], z - t[1])), d = Math.min(...ab); this.in = !!this.hier(x, y, z); this.gruppe.visible = d < SICHT; if (!this.netz && (d < BAU || this.in)) this.baue(); else if (this.netz && d > AB && !this.in) this.weg();
    this.raum.tueren.forEach((t, k) => { const ziel = ab[k] < AUF && Math.abs(y - this.l.y - t.fluegel[0].y) < 4 ? 1 : 0, a = (this.offen[k] += Math.max(-dt * 0.8, Math.min(dt * 1.2, ziel - this.offen[k]))); this.fl[k].forEach((m, i) => t.bewege(m, i, a)); });
    if (this.netz) { this.netz.visible = this.in || (this.auf > 0 && d < 60); this.gemalt!.glas.color.setScalar(1 - 0.86 * nightUniform.value); this.lebe(dt, d); }
  }
  /** Bewegtes im Raum (Tafeln, Leute), solange er gebaut ist. */
  protected lebe(_dt: number, _d: number) {}
  protected baue() { const b = this.raum.baue(), m = (this.gemalt ??= this.raum.bilder()), g = new THREE.Group(); for (const [n, q] of [[b.stein, steinMat], [b.bild, m.bild], [b.glas, m.glas], [b.boden, m.boden]] as const) { const o = new THREE.Mesh(n.geo(), q); o.updateMatrix(); o.matrixAutoUpdate = false; g.add(o); } this.netz = g; this.gruppe.add(g); }
  protected weg() { this.netz?.removeFromParent(); this.netz?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.netz = null; }
  boden(x: number, z: number, y: number) { const p = this.hier(x, y, z); return p ? this.l.y + this.raum.boden(p[0], p[1], y - this.l.y)! : this.sonst?.boden(x, z, y) ?? null; }
  innen(x: number, y: number, z: number) { return !!this.hier(x, y, z) || !!this.sonst?.innen(x, y, z); }
  stoss(x: number, z: number, r: number, y: number) { const p = this.hier(x, y, z), s = p ? this.raum.stoss(p[0], p[1], r, y - this.l.y) : undefined; if (s === undefined) return this.sonst?.stoss(x, z, r, y); if (!s) return null; const [a, b] = toWorld(this.f, s.x, s.z); return { x: a - x, z: b - z }; }
  strahl(r: Ray, maxT: number) { const p = this.hier(r.ox, r.oy, r.oz); if (!p) return this.sonst?.strahl(r, maxT) ?? null; const [a, b] = toLocal(this.f, r.ox + r.dx, r.oz + r.dz); return this.raum.strahl(p[0], r.oy - this.l.y, p[1], a - p[0], r.dy, b - p[1], maxT); }
}
const RAHMEN = 0x2b2d31;
/** Schiebeflügel: außen dunkles Glas, innen hell, Rahmen ringsum. Ursprung unten in der Mitte. */
export function fluegel(b: number, h: number, hell: boolean): THREE.BufferGeometry {
  const n = new Netz([0, 0]), r = 0.045; for (const s of [-1, 1]) n.kiste([s * (b - r), 0, 0], [1, 0], r, 0.03, h, RAHMEN, 1); for (const y of [0, h * 0.42, h - 0.09]) n.kiste([0, y, 0], [1, 0], b, 0.03, 0.09, RAHMEN, 1); n.viereck([[-b, 0, 0.008], [b, 0, 0.008], [b, h, 0.008], [-b, h, 0.008]], hell ? 0x8fa3ad : 0x31404a); n.viereck([[b, 0, -0.008], [-b, 0, -0.008], [-b, h, -0.008], [b, h, -0.008]], hell ? 0x31404a : 0x8fa3ad); const g = n.geo(); g.computeVertexNormals(); return g;
}
export const schiebe = (xm: number, z: number, y: number, weg: number, geo: THREE.BufferGeometry, b: number) => ({ x: xm, z, fluegel: [-1, 1].map((s) => ({ geo, x: xm + s * b, y, z })), bewege: (m: THREE.Object3D, i: number, auf: number) => { m.position.x = xm + (i ? 1 : -1) * (b + auf * weg); } });
/** Türflügel aller Bauten zum Vorbereiten der Shader. */
export const muster = (r: Raum) => { const g = new THREE.Group(); for (const t of r.tueren) for (const q of t.fluegel) g.add(new THREE.Mesh(q.geo, q.mat ?? tuerMat)); return g; };
