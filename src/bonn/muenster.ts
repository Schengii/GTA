/**
 * Begehbares Bonner Münster (nachgeladen nach den Garagen): baut den Innenraum im Maß des Modells `Muenster`, öffnet die Türflügel im Nordportal und beantwortet Boden, Wände und Kamera
 * nach `muensterplan.ts`. Hängt sich wie die Garagen vor die übrigen begehbaren Räume (`bonnTown.unten`). Das Licht steckt in den Farben, damit keine Lampe dazukommt; nur das Glas folgt der Tageszeit.
 */
import * as THREE from 'three';
import type { Ray } from '../combat/hitbox';
import { nightUniform } from '../render/daynight';
import { LANDMARKS, frame, toLocal, toWorld } from './landmarks';
import { BILD, type UV, bodenbild, malen, teil } from './muensterbild';
import { ALTAR, APSIS, BAENKE, BANK, BODEN, CHOR, CHORWAND, INSEL, JOCHE, MITTE, PFEILER, SEITE, STUFE_ALTAR, TREPPE, TUER, WESTCHOR, boden, stoss, strahl } from './muensterplan';
import { type Unten, bonnTown } from './region';
import { Netz } from './station';

type P3 = readonly [number, number, number];
const STEIN = 0xcdc4b1, PUTZ = 0xe8e2d6, ROT = 0xa5432c, GOLD = 0xd2a136, SCHWARZ = 0x25232a, HOLZ = 0x4a3020, HELLHOLZ = 0x7a4a2c, MARMOR = 0xe2dbcc, BRAUN = 0x8a6a52, ZINN = 0xc3c7ca, KERZE = 0xfff0c8, TUERHOLZ = 0x3d342a;
/** Kämpfer und Scheitel: Hochschiff, Seitenschiff, Querarm, Chor. */
const HOCH = [12.6, 18.9], NEBEN = [5.9, 9.4], QUER = [9.8, 15.6], CH = [12.2, 18.4], K = 1.25;
/** Aufbauen und abbauen (m bis zum Portal), Türflügel sichtbar, Tür öffnet. */
const BAU = 70, AB = 130, SICHT = 450, AUF = 7;

/** Spitzbogen über [-1, 1]: Höhe 0 am Rand, 1 im Scheitel. `k` = 1 ist rund. */
const bogen = (u: number, k = K) => { const a = Math.min(1, Math.abs(u)); return Math.sqrt(Math.max(0, k * k - (a + k - 1) ** 2)) / Math.sqrt(k * k - (k - 1) ** 2); };
const stich = (k = K) => Math.sqrt(k * k - (k - 1) ** 2);
/** Öffnung in einer Wand: Mitte, Breite, Unterkante, Kämpfer; `k` = Spitze des Bogens. */
interface Loch { u: number; b: number; y0: number; y1: number; k?: number }
type Ebene = (u: number, y: number, d: number) => P3;

class Bau {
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

/** Alle Netze des Innenraums, im Maß des Modells. */
export function baueMuenster(): Bau {
  const b = new Bau(), beide = [-1, 1] as const;
  const eben = (z: number, s: number): Ebene => (u, y, d) => [u, y, s * (z + d)], quer = (x: number, r = 1): Ebene => (u, y, d) => [x + d * r, y, u];
  // Fußboden
  const flach = (x0: number, x1: number, z0: number, z1: number, y: number, farbe = 0xffffff, l = 1.12) => b.f([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], farbe, l, b.boden);
  flach(-32.6, -0.9, -SEITE, SEITE, BODEN); flach(-0.9, 10.6, -17, 17, BODEN); flach(-38.6, -33.2, -CHORWAND, CHORWAND, WESTCHOR); for (let i = 0; i < 2; i++) { const x = -33.2 + i * 0.3, y = WESTCHOR - i * 0.15; b.f([x, y - 0.15, -CHORWAND], [x, y - 0.15, CHORWAND], [x, y, CHORWAND], [x, y, -CHORWAND], MARMOR, 0.8); if (!i) flach(x, x + 0.3, -CHORWAND, CHORWAND, y - 0.15); }
  flach(TREPPE.x1, STUFE_ALTAR.x0, -CHORWAND, CHORWAND, CHOR); flach(TREPPE.x0, TREPPE.x1, -TREPPE.block, TREPPE.block, CHOR); flach(STUFE_ALTAR.x1, 38.1, -CHORWAND, CHORWAND, ALTAR);
  for (let i = 0; i < 3; i++) { const x = STUFE_ALTAR.x0 + i * 0.3, y = CHOR + ((i + 1) * (ALTAR - CHOR)) / 3; b.f([x, y - 0.17, -CHORWAND], [x, y - 0.17, CHORWAND], [x, y, CHORWAND], [x, y, -CHORWAND], MARMOR, 0.75); flach(x, x + 0.3, -CHORWAND, CHORWAND, y); }
  { const m = TUER.b, z = [-12.75, -12.35, -11.95, -SEITE]; for (let i = 0; i < 3; i++) { const y = 0.12 + ((i + 1) * (BODEN - 0.12)) / 3; b.f([TUER.x - m, y - 0.15, z[i]], [TUER.x + m, y - 0.15, z[i]], [TUER.x + m, y, z[i]], [TUER.x - m, y, z[i]], MARMOR, 0.75); flach(TUER.x - m, TUER.x + m, z[i], z[i + 1], y); } for (const s of beide) b.f([TUER.x + s * m, -0.2, TUER.blatt], [TUER.x + s * m, -0.2, -SEITE], [TUER.x + s * m, TUER.h, -SEITE], [TUER.x + s * m, TUER.h, TUER.blatt], STEIN); b.f([TUER.x - m, TUER.h, -12.3], [TUER.x + m, TUER.h, -12.3], [TUER.x + m, TUER.h, -SEITE], [TUER.x - m, TUER.h, -SEITE], STEIN, 0.8); }

  for (const s of beide) { // Langhaus: Arkaden, Laufgang, Obergaden, Seitenschiffe
    JOCHE.forEach(([x0, x1], j) => {
      const m = (x0 + x1) / 2, w = x1 - x0, I = eben(MITTE, s), A = eben(5.55, s), ark: Loch = { u: m, b: w - 1.95, y0: BODEN, y1: NEBEN[0] };
      b.wand(I, x0, x1, BODEN, 10, [ark], PUTZ, 0.9); b.wand(A, x0, x1, BODEN, 9.6, [ark], PUTZ, 0, STEIN, 0.96); b.bogenlinie(I, ark, 0.02, 0.34, STEIN); b.bogenlinie(I, ark, 0.34, 0.4, ROT); b.bogenlinie(A, ark, 0.02, 0.3, STEIN);
      b.kiste(x0, x1, s > 0 ? MITTE - 0.12 : -MITTE, s > 0 ? MITTE : -MITTE + 0.12, 9.98, 10.12, ROT); b.kiste(x0, x1, s > 0 ? MITTE - 0.1 : -MITTE, s > 0 ? MITTE : -MITTE + 0.1, 10.12, 10.2, GOLD);
      const n = 4, tw = Math.min(1.42, (w - 1.5) / n), tri = Array.from({ length: n }, (_, i): Loch => ({ u: m + (i - (n - 1) / 2) * tw, b: tw - 0.3, y0: 10.45, y1: 11.95 })); b.wand(I, x0, x1, 10, 13.6, tri, PUTZ, 0.4); for (const o of tri) b.bogenlinie(I, o, 0.01, 0.13, ROT);
      b.f(eben(MITTE + 0.95, s)(x0, 10.2, 0), eben(MITTE + 0.95, s)(x1, 10.2, 0), eben(MITTE + 0.95, s)(x1, 13.2, 0), eben(MITTE + 0.95, s)(x0, 13.2, 0), 0xb9b2a3, 0.72); for (let i = 0; i <= n; i++) b.saeule(m + (i - n / 2) * tw, s * (MITTE + 0.16), 10.45, 11.98, 0.085, SCHWARZ, 6);
      const ob: Loch[] = [-1, 0, 1].map((i) => ({ u: m + i * 1.3, b: i ? 0.95 : 1.1, y0: 14.1, y1: i ? 15.9 : 16.7 })); b.wand(I, x0, x1, 13.6, 19, ob, PUTZ, 0.62); for (const o of ob) { b.bogenlinie(I, o, 0.01, 0.12, ROT); const z = s * (MITTE + 0.62); b.tafel([o.u - 0.6, 14, z], [o.u + 0.6, 14, z], [o.u + 0.6, 17.5, z], [o.u - 0.6, 17.5, z], BILD.blass, 1.35, b.glas); } for (const i of [-0.65, 0.65]) b.saeule(m + i, s * (MITTE + 0.14), 14.1, 16, 0.1, SCHWARZ, 6);
      b.gewoelbe(x0, x1, -MITTE, MITTE, HOCH[0], HOCH[1]); if (s < 0) b.leuchter(m, 0, 8.4, HOCH[1] - 0.2);
      // Seitenschiff
      const O = eben(SEITE, s), tor = s < 0 && j === 1, fenster: Loch = { u: m, b: 3, y0: 4.4, y1: 4.9 }; b.gewoelbe(x0, x1, s > 0 ? 5.55 : -SEITE, s > 0 ? SEITE : -5.55, NEBEN[0], NEBEN[1], 0xf0e6cf, 0.1); b.leuchter(m, s * 8.7, 4.3, NEBEN[1] - 0.2);
      if (tor) { b.wand(O, x0, x1, BODEN - 0.5, 9.4, [{ u: TUER.x, b: TUER.b * 2, y0: BODEN - 0.5, y1: TUER.h }], PUTZ, 0, STEIN); for (const e of beide) b.saeule(TUER.x + e * (TUER.b + 0.22), -SEITE + 0.1, BODEN, TUER.h, 0.12); b.f([TUER.x - TUER.b, TUER.h, -SEITE - 0.02], [TUER.x + TUER.b, TUER.h, -SEITE - 0.02], [TUER.x + TUER.b, TUER.h + 1.5, -SEITE - 0.02], [TUER.x - TUER.b, TUER.h + 1.5, -SEITE - 0.02], BRAUN, 0.8); b.bogenlinie(O, { u: TUER.x, b: TUER.b * 2, y0: 0, y1: TUER.h }, 0, 0.3, STEIN); }
      else { b.wand(O, x0, x1, BODEN, 9.4, [fenster], PUTZ, 0.1); b.bogenlinie(O, fenster, 0.02, 0.24, STEIN); b.bogenlinie(O, fenster, 0.24, 0.31, ROT); const z = s * (SEITE + 0.1); b.tafel([m - 1.5, 4.35, z], [m + 1.5, 4.35, z], [m + 1.5, 6.45, z], [m - 1.5, 6.45, z], teil(BILD.faecher, 0, 0.3, 1, 1), 1.25, b.glas); // Altarbild unter dem Fenster
        const y = BODEN; b.kiste(m - 1.1, m + 1.1, s > 0 ? SEITE - 0.5 : -SEITE, s > 0 ? SEITE : -SEITE + 0.5, y, y + 1.05, j % 2 ? BRAUN : MARMOR, 0.9); b.kiste(m - 0.85, m + 0.85, s > 0 ? SEITE - 0.18 : -SEITE, s > 0 ? SEITE : -SEITE + 0.18, y + 1.05, y + 3.4, SCHWARZ); const t = s * (SEITE - 0.19); b.tafel([m - 0.7, y + 1.2, t], [m + 0.7, y + 1.2, t], [m + 0.7, y + 3.2, t], [m - 0.7, y + 3.2, t], BILD.altar[(j + (s > 0 ? 1 : 0)) % 3]); for (const e of beide) { b.saeule(m + e * 0.92, s * (SEITE - 0.28), y + 1.05, y + 3.3, 0.07, BRAUN, 6); b.dreh(m + e * 0.6, s * (SEITE - 0.35), [[0.05, y + 1.05], [0.02, y + 1.1], [0.02, y + 1.4], [0, y + 1.5]], [GOLD, KERZE, KERZE], 5, 1.2); } }
    });
    for (const x of [JOCHE[0][0], JOCHE[0][1], JOCHE[1][1], JOCHE[2][1], JOCHE[3][1]]) { // Dienste und Rippenansätze im Seitenschiff
      for (const e of beide) b.saeule(x + e * 0.14 + (x < -32 ? 0.3 : x > -1 ? -0.3 : 0), s * (SEITE - 0.08), BODEN, NEBEN[0], 0.13); }
    b.wand(quer(-32.4), ...(s > 0 ? [5.1, SEITE] : [-SEITE, -5.1]) as [number, number], BODEN, 9.5, [], PUTZ); { const e = s * 8.5, y = BODEN; b.tafel([-32.37, y + 1.3, e - 1.3], [-32.37, y + 1.3, e + 1.3], [-32.37, y + 3.9, e + 1.3], [-32.37, y + 3.9, e - 1.3], BILD.altar[s > 0 ? 2 : 0]); }
  }
  for (const s of beide) for (const p of PFEILER) { // Bündelpfeiler: Kern, Vorlage bis zum Gewölbe, Dienste in den Arkaden
    const z = (a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a]), ende = p.z0 < 4.3; b.kiste(p.x - p.b, p.x + p.b, ...z(p.z0 - 0.02, p.z1), BODEN, BODEN + 0.85, STEIN, 0.96); b.kiste(p.x - p.b + 0.06, p.x + p.b - 0.06, ...z(p.z0 + 0.04, p.z1 - 0.06), BODEN + 0.85, BODEN + 0.93, ROT); b.kiste(p.x - p.b + 0.03, p.x + p.b - 0.03, ...z(p.z0 + 0.01, p.z1 - 0.03), BODEN + 0.93, BODEN + 0.96, STEIN); b.kiste(p.x - p.b + 0.16, p.x + p.b - 0.16, ...z(4.72, 5.6), BODEN + 0.95, NEBEN[0], STEIN);
    b.kiste(p.x - 0.42, p.x + 0.42, ...z(p.z0 + 0.22, MITTE + 0.05), BODEN + 0.95, HOCH[0], STEIN); for (const [dx, r] of ende ? [[-0.42, 0.17], [0, 0.24], [0.42, 0.17]] : [[-0.34, 0.12], [0, 0.2], [0.34, 0.12]]) b.saeule(p.x + dx, s * (p.z0 + 0.22), BODEN + 0.95, HOCH[0] + 0.02, r);
    for (const e of beide) if (Math.abs(p.x + 32.4) > 0.1 || e > 0) for (const q of [4.95, 5.35]) b.saeule(p.x + e * (p.b - 0.1), s * q, BODEN + 0.95, NEBEN[0], 0.17); b.kiste(p.x - 0.45, p.x + 0.45, ...z(5.5, 5.72), BODEN + 0.95, NEBEN[0], STEIN); b.saeule(p.x, s * 5.72, BODEN + 0.95, NEBEN[0], 0.19);
    b.tafel([p.x - 0.2, 3.1, s * (p.z0 - 0.0)], [p.x + 0.2, 3.1, s * (p.z0 - 0.0)], [p.x + 0.2, 3.5, s * (p.z0 - 0.0)], [p.x - 0.2, 3.5, s * (p.z0 - 0.0)], BILD.kreuz);
  }
  for (const [x, w, t] of [[-32.4, 0.5, 0.5], [-24, 0.36, 0.3], [-15.2, 0.36, 0.3], [-8.3, 0.36, 0.3], [-0.9, 0.55, 0.5], [10.6, 0.5, 0.45]]) b.gurt(x, MITTE, HOCH[0], HOCH[1], w, t);
  // Westbau mit Orgel auf der Empore
  for (const s of beide) { b.wand(eben(CHORWAND, s), -38.6, -32.4, WESTCHOR, 19, [], PUTZ, 0, STEIN, 0.85); for (const x of [-37, -35.2]) b.saeule(x, s * (CHORWAND - 0.1), WESTCHOR, 4.6, 0.13, SCHWARZ); }
  b.wand(quer(-38.55, -1), -CHORWAND, CHORWAND, WESTCHOR, 19, [{ u: 0, b: 2, y0: 12.6, y1: 12.7 }], PUTZ, 0.3, STEIN, 0.8); b.tafel([-38.8, 12.5, -1], [-38.8, 12.5, 1], [-38.8, 13.8, 1], [-38.8, 13.8, -1], BILD.rund, 1.5, b.glas); b.gewoelbe(-38.6, -32.4, -CHORWAND, CHORWAND, HOCH[0], HOCH[1], 0xd9d2c4);
  orgel(b);
  // Vierung und Querarme
  b.gewoelbe(-0.9, 10.6, -MITTE, MITTE, HOCH[0], 19.2, PUTZ, 0.14, 0.95);
  const eck: [number, number][] = [[-0.9, 12], [0.75, 14.95], [3.65, 16.95], [6.75, 16.95], [9.65, 14.95], [10.6, 12]], ax = 4.85;
  for (const s of beide) {
    const bg: Loch = { u: ax, b: 9.1, y0: BODEN, y1: QUER[0], k: K }; b.wand(eben(MITTE, s), -0.9, 10.6, BODEN, 19.2, [bg], PUTZ, 0.45); b.bogenlinie(eben(MITTE, s), bg, 0.02, 0.45, STEIN); b.bogenlinie(eben(MITTE, s), bg, 0.45, 0.52, ROT); for (const x of [bg.u - bg.b / 2, bg.u + bg.b / 2]) b.saeule(x, s * (MITTE + 0.2), BODEN, QUER[0], 0.24);
    const sw = (5.55 + SEITE) / 2, off: Loch = { u: s * sw, b: 4.9, y0: BODEN, y1: NEBEN[0] }, [w0, w1] = s > 0 ? [MITTE, 12] : [-12, -MITTE]; b.wand(quer(-0.9), w0, w1, BODEN, QUER[1], [off], PUTZ); for (const d of [-0.02, 0.02]) { b.bogenlinie(quer(-0.9), off, 0.02, 0.35, STEIN, d); b.bogenlinie(quer(-0.9), off, 0.35, 0.42, ROT, d); }
    b.wand(quer(10.6), w0, w1, BODEN, QUER[1], [], PUTZ); b.gewoelbe(-0.9, 10.6, s > 0 ? MITTE : -12, s > 0 ? 12 : -MITTE, QUER[0], QUER[1]); b.leuchter(ax, s * 9.5, 5.4, QUER[1] - 0.2);
    for (let i = 0; i < eck.length - 1; i++) { // Vieleck mit Fenstern und strahlenförmigem Gewölbe
      const [ax0, az0] = eck[i], [bx, bz] = eck[i + 1], l = Math.hypot(bx - ax0, bz - az0), tx = (bx - ax0) / l, tz = (bz - az0) / l, E: Ebene = (u, y, d) => [ax0 + tx * u - tz * -d, y, s * (az0 + tz * u + tx * d * 1)], o: Loch = { u: l / 2, b: 1.25, y0: 7.5, y1: 11.3 };
      b.wand(E, 0, l, BODEN, 13.4, [o], PUTZ, 0.1); b.bogenlinie(E, o, 0.02, 0.22, STEIN); b.bogenlinie(E, o, 0.22, 0.29, ROT); b.tafel(E(o.u - 0.65, 7.45, 0.1), E(o.u + 0.65, 7.45, 0.1), E(o.u + 0.65, 11.95, 0.1), E(o.u - 0.65, 11.95, 0.1), BILD.blass, 1.3, b.glas); b.saeule(ax0, s * az0, BODEN, QUER[0], 0.16);
      const N = 10, M = 8, P = (a: number, t: number): P3 => { const w = E(a * l, 0, 0), v = 1 - t; return [ax + (w[0] - ax) * v, Math.max(QUER[0] + (QUER[1] - QUER[0]) * bogen(v), QUER[0] + 3.3 * bogen(a * 2 - 1)), s * 12 + (w[2] - s * 12) * v]; };
      for (let j = 0; j < N; j++) for (let k = 0; k < M; k++) { const a = (1 - Math.cos((j / N) * Math.PI)) / 2, c = (1 - Math.cos(((j + 1) / N) * Math.PI)) / 2, t = (k / M) ** 1.6, u = ((k + 1) / M) ** 1.6; b.f(P(a, t), P(c, t), P(c, u), P(a, u), PUTZ); }
    }
    altar(b, 10.6, s * 8.9, -1, 0, BODEN, 1); if (s > 0) { b.dreh(9.95, 5.2, [[0.3, 2.6], [0.16, 2.9], [0.24, 3], [0.2, 3.9], [0.1, 4.2], [0.12, 4.4], [0, 4.6]], [SCHWARZ, GOLD, 0x34405e, 0x34405e, 0xc99f7a, GOLD], 8); } // dunkle Madonna auf einer Konsole
  }
  chor(b);
  for (const s of beide) for (const x of BAENKE) { // Bänke: Sitz, Lehne mit Ablage, geschnitzte Wangen
    const z = (a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a]), y = BODEN; b.kiste(x - 0.22, x + 0.16, ...z(BANK.z0 + 0.06, BANK.z1 - 0.06), y + 0.42, y + 0.47, HOLZ, 1.25); b.kiste(x - 0.25, x - 0.2, ...z(BANK.z0 + 0.06, BANK.z1 - 0.06), y + 0.3, y + 0.9, HOLZ, 1.15); b.kiste(x - 0.38, x - 0.18, ...z(BANK.z0 + 0.06, BANK.z1 - 0.06), y + 0.88, y + 0.91, HOLZ, 1.35);
    for (const q of [BANK.z0, BANK.z1 - 0.06]) { b.kiste(x - 0.27, x + 0.2, ...z(q, q + 0.06), y, y + 0.55, HOLZ, 1.05); b.kiste(x - 0.31, x - 0.13, ...z(q, q + 0.06), y + 0.55, y + 0.98, HOLZ, 1.1); }
  }
  kanzel(b); // dazu Taufbecken, Altarinsel und Pietà
  b.dreh(-28.7, 8.6, [[0.5, BODEN], [0.5, BODEN + 0.15], [0.2, BODEN + 0.25], [0.2, BODEN + 0.65], [0.62, BODEN + 0.85], [0.65, BODEN + 1.1], [0.45, BODEN + 1.12], [0.1, BODEN + 1.45], [0, BODEN + 1.6]], [BRAUN, BRAUN, BRAUN, BRAUN, BRAUN, GOLD, GOLD, GOLD], 12);
  const y = BODEN + INSEL.h; b.kiste(INSEL.x0, INSEL.x1, -INSEL.z, INSEL.z, BODEN, y, MARMOR, 0.95); b.kiste(4.35, 5.65, -0.5, 0.5, y, y + 0.88, 0xb9975a); b.kiste(4.2, 5.8, -0.55, 0.55, y + 0.88, y + 0.98, MARMOR, 1.1); b.kiste(3.2, 3.4, 1.6, 1.8, y, y + 1, 0xb9975a); b.f([3.05, y + 0.98, 1.4], [3.05, y + 0.98, 2], [3.5, y + 1.2, 2], [3.5, y + 1.2, 1.4], GOLD); for (const z of [-1.6, 1.2]) b.dreh(6.7, z, [[0.16, y], [0.03, y + 0.1], [0.03, y + 1.2], [0.1, y + 1.25], [0.04, y + 1.27], [0.04, y + 1.6], [0, y + 1.66]], [GOLD, GOLD, GOLD, GOLD, KERZE, KERZE], 6, 1.1);
  b.kiste(-37.9, -37.2, -0.85, 0.85, WESTCHOR, WESTCHOR + 0.8, SCHWARZ, 1.3); b.dreh(-37.6, 0, [[0.62, WESTCHOR + 0.8], [0.5, WESTCHOR + 1.2], [0.24, WESTCHOR + 1.6], [0.1, WESTCHOR + 1.72], [0.14, WESTCHOR + 1.9], [0, WESTCHOR + 2.05]], 0x5b4636, 8, 1.1); b.kiste(-38.3, -38.2, -0.07, 0.07, WESTCHOR + 0.8, WESTCHOR + 3.9, HOLZ, 1.2); b.kiste(-38.3, -38.2, -0.8, 0.8, WESTCHOR + 3, WESTCHOR + 3.14, HOLZ, 1.2);
  for (const e of beide) for (let i = 0; i < 12; i++) { const x = -30.6 + (i % 6) * 0.2, z = e * 10.9 + (i > 5 ? 0.2 : 0), t = BODEN + 0.95 + (i > 5 ? 0.12 : 0); b.dreh(x, z, [[0.03, t], [0.03, t + 0.13], [0, t + 0.2]], [0xb63a2c, KERZE], 5, 1.3); if (!i) b.kiste(-30.8, -29.4, z - 0.15, z + 0.4, BODEN, BODEN + 0.93, SCHWARZ, 1.2); } // Opferkerzen
  return b;
}

/** Orgel: Brüstung auf zwei Säulen, Rückpositiv, darüber der hohe Prospekt mit schrägen Pfeifenfeldern um das runde Fenster. */
function orgel(b: Bau) {
  const y = 5.1; b.kiste(-38.5, -33.1, -CHORWAND, CHORWAND, y - 0.25, y, HELLHOLZ, 0.75); for (const z of [-1.55, 1.55]) b.saeule(-33.7, z, WESTCHOR, y - 0.25, 0.24);
  const rand: [number, number][] = [[-33.1, -CHORWAND], [-33.1, -2.6], [-32.7, -1.5], [-32.7, 1.5], [-33.1, 2.6], [-33.1, CHORWAND]]; for (let i = 0; i < 5; i++) { const [x0, z0] = rand[i], [x1, z1] = rand[i + 1]; b.f([x0, y - 0.35, z0], [x1, y - 0.35, z1], [x1, y + 0.1, z1], [x0, y + 0.1, z0], ROT); b.f([x0, y + 0.95, z0], [x1, y + 0.95, z1], [x1, y + 1.05, z1], [x0, y + 1.05, z0], HELLHOLZ, 1.2); const n = Math.max(3, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.24)); for (let k = 0; k <= n; k++) b.dreh(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n, [[0.05, y + 0.1], [0.09, y + 0.35], [0.03, y + 0.65], [0.06, y + 0.95]], HELLHOLZ, 5); }
  b.f([-33.1, y - 0.05, -2.6], [-32.7, y - 0.05, -1.5], [-32.7, y - 0.05, 1.5], [-33.1, y - 0.05, 2.6], HELLHOLZ, 0.8);
  /** Pfeifenreihe von (x0,z0) nach (x1,z1), Unterkante y, Höhen h0 bis h1. */
  const reihe = (x0: number, z0: number, x1: number, z1: number, u: number, h0: number, h1: number, n: number) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, r = (Math.hypot(x1 - x0, z1 - z0) / n) * 0.44, h = h0 + (h1 - h0) * t, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; b.dreh(x, z, [[r * 0.25, u], [r, u + 0.45], [r, u + h]], [0x9ba0a4, ZINN], 6); b.kiste(x + r * 0.7, x + r + 0.015, z - r * 0.5, z + r * 0.5, u + 0.48, u + 0.6, SCHWARZ); } };
  b.kiste(-33.6, -32.85, -1.4, 1.4, y + 0.1, y + 0.7, HOLZ, 1.2); for (const s of [-1, 1]) reihe(-32.8, s * 1.3, -32.8, s * 0.05, y + 0.7, 1.9, 1.1, 9);
  b.kiste(-37.6, -35.8, -3.6, 3.6, y, y + 2.9, HOLZ, 1.05); b.kiste(-35.8, -35.2, -3.8, 3.8, y + 2.7, y + 3.1, HOLZ, 1.25); for (let k = 0; k < 24; k++) b.dreh(-35.25, -3.7 + k * 0.32, [[0.04, y + 3.1], [0.08, y + 3.35], [0.05, y + 3.7]], HELLHOLZ, 5);
  reihe(-35.9, -1.5, -35.9, 1.5, y + 3.3, 2.6, 2.6, 17); b.kiste(-37.4, -36.1, -1.6, 1.6, y + 2.9, y + 6, HOLZ, 0.7);
  for (const s of [-1, 1]) { b.kiste(-37.8, -36.3, s > 0 ? 1.65 : -4, s > 0 ? 4 : -1.65, y + 2.9, y + 11, HOLZ, 0.85); reihe(-35.7, s * 1.75, -35.2, s * 3.1, y + 3.3, 5.6, 7.8, 8); reihe(-35.2, s * 3.1, -35.6, s * 4, y + 3.3, 7.8, 6.4, 6); for (const [x, z, h] of [[-35.75, 1.65, 9.4], [-35.15, 3.1, 11.4], [-35.6, 4.08, 10]]) b.kiste(x - 0.08, x + 0.08, s * z - 0.08, s * z + 0.08, y + 2.9, y + h, HOLZ, 1.3); b.f([-35.75, y + 9.2, s * 1.65], [-35.15, y + 11.2, s * 3.1], [-35.15, y + 11.6, s * 3.1], [-35.75, y + 9.6, s * 1.65], HELLHOLZ); b.f([-35.15, y + 11.2, s * 3.1], [-35.6, y + 9.8, s * 4.08], [-35.6, y + 10.2, s * 4.08], [-35.15, y + 11.6, s * 3.1], HELLHOLZ); }
}

/** Barockaltar aus schwarzem Marmor mit Säulen und Bild; Rückwand bei (x, z), Schauseite nach (nx, nz). */
function altar(b: Bau, x: number, z: number, nx: number, nz: number, y: number, m: number) {
  const P = (u: number, h: number, d: number): P3 => [x + nx * d * m - nz * u * m, y + h * m, z + nz * d * m + nx * u * m], K = (u0: number, u1: number, d0: number, d1: number, h0: number, h1: number, f: number, l = 1) => { const a = P(u0, h0, d0), c = P(u1, h1, d1); b.kiste(Math.min(a[0], c[0]), Math.max(a[0], c[0]), Math.min(a[2], c[2]), Math.max(a[2], c[2]), a[1], c[1], f, l); };
  K(-1.4, 1.4, 0, 1.1, 0, 0.9, BRAUN, 0.9); K(-1.5, 1.5, 0, 1.2, 0.9, 1, MARMOR); K(-1.25, 1.25, 0, 0.35, 1, 4, SCHWARZ, 1.1); b.tafel(P(-0.75, 1.35, 0.36), P(0.75, 1.35, 0.36), P(0.75, 3.7, 0.36), P(-0.75, 3.7, 0.36), BILD.altar[z > 0 ? 1 : 2]);
  for (const s of [-1, 1]) { const p = P(s * 1.08, 0, 0.55); b.saeule(p[0], p[2], y + 1.05 * m, y + 3.9 * m, 0.11 * m, BRAUN); const q = P(s * 0.6, 0, 0.8); b.dreh(q[0], q[2], [[0.1, y + m], [0.03, y + 1.1 * m], [0.03, y + 1.5 * m], [0.025, y + 1.8 * m], [0, y + 1.88 * m]], [GOLD, GOLD, KERZE, KERZE], 6, 1.15); const f = P(s * 1.05, 0, 0.45); b.dreh(f[0], f[2], [[0.2, y + 4.2 * m], [0.13, y + 4.7 * m], [0.05, y + 4.75 * m], [0.08, y + 4.87 * m], [0, y + 4.95 * m]], [MARMOR, MARMOR, MARMOR, GOLD], 6); }
  K(-1.4, 1.4, 0, 0.75, 3.9, 4.2, SCHWARZ, 1.3); K(-0.6, 0.6, 0, 0.3, 4.2, 5.2, SCHWARZ, 1.1); K(-0.7, 0.7, 0, 0.45, 5.2, 5.32, GOLD); const t = P(0, 0, 0.3); b.dreh(t[0], t[2], [[0.28, y + 5.32 * m], [0.17, y + 5.8 * m], [0.06, y + 5.85 * m], [0.09, y + 5.98 * m], [0, y + 6.08 * m]], MARMOR, 6);
}

/** Vergoldete Kanzel am Pfeiler vor der Vierung: Korb auf Rückgrat, Rückwand, Schalldeckel. */
function kanzel(b: Bau) {
  const x = -6.85, z = -3.95, y = BODEN; b.dreh(x, z, [[0, y + 1.1], [0.16, y + 1.25], [0.1, y + 1.45], [0.4, y + 1.9], [0.85, y + 2.4], [0.98, y + 2.55], [0.9, y + 2.65], [0.88, y + 3.65], [1, y + 3.72], [1, y + 3.82], [0.88, y + 3.82]], [GOLD, GOLD, HELLHOLZ, GOLD, HELLHOLZ, GOLD, 0x8f5a34, GOLD, GOLD, GOLD], 8, 1.12);
  for (let i = 0; i < 8; i++) { const g = ((i + 0.5) / 8) * Math.PI * 2; b.dreh(x + Math.cos(g) * 0.9, z + Math.sin(g) * 0.9, [[0.05, y + 2.6], [0.07, y + 3.1], [0.05, y + 3.7]], GOLD, 5, 1.15); } b.kiste(x - 0.4, x + 0.4, z - 0.6, z - 0.5, y + 3.7, y + 5.4, HELLHOLZ); for (const e of [-0.42, 0.42]) b.kiste(x + e - 0.05, x + e + 0.05, z - 0.62, z - 0.45, y + 3.7, y + 5.4, GOLD);
  b.dreh(x, z, [[0, y + 5.35], [1.05, y + 5.35], [1.15, y + 5.5], [1.05, y + 5.7], [0.7, y + 5.8], [0.42, y + 6.05], [0.16, y + 6.4], [0.22, y + 6.55], [0, y + 6.75]], [HELLHOLZ, HELLHOLZ, GOLD, GOLD, GOLD, GOLD, GOLD, GOLD], 8, 1.1); for (let i = 0; i < 8; i++) { const g = ((i + 0.5) / 8) * Math.PI * 2; b.dreh(x + Math.cos(g) * 0.95, z + Math.sin(g) * 0.95, [[0.1, y + 5.7], [0.14, y + 5.9], [0.04, y + 6.25], [0, y + 6.35]], GOLD, 5, 1.15); }
}

/** Hochchor über der Krypta: Treppen, Schranken, ausgemalte Wände, Gestühl, Altäre, Apsis mit Buntglas und Goldmosaik. */
function chor(b: Bau) {
  const { x0, x1, block, stufen } = TREPPE, W = CHORWAND;
  for (const s of [-1, 1]) {
    const z = (a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a]); for (let i = 0; i < stufen; i++) { const h = (CHOR - BODEN) / stufen, x = x0 + ((x1 - x0) * i) / stufen; b.kiste(x, x + (x1 - x0) / stufen + 0.02, ...z(block, W), BODEN + i * h, BODEN + (i + 1) * h, 0x7c746a, 0.95); } b.f([x0, BODEN, s * block], [x1, CHOR, s * block], [x1, CHOR, s * block], [x0, CHOR, s * block], BRAUN, 0.95);
    for (let x = x0 + 0.15; x < x1 - 0.7; x += 0.36) b.dreh(x, s * block, [[0.06, CHOR], [0.09, CHOR + 0.3], [0.04, CHOR + 0.6], [0.07, CHOR + 0.82]], SCHWARZ, 6, 1.4); b.kiste(x0, x1 - 0.7, ...z(block - 0.09, block + 0.09), CHOR + 0.82, CHOR + 0.95, BRAUN); b.stein.stab([x0, BODEN + 0.95, s * (W - 0.12)], [x1, CHOR + 0.95, s * (W - 0.12)], 0.035, 0xb08a3a);
    altar(b, 12.15, s * (W - 0.05), 0, -s, CHOR, 0.82);
    // Wände: Brokat, Fries, zwei Reihen Bilder, darüber Fenster
    const E: Ebene = (u, y, d) => [u, y, s * (W + d)], joch = [[10.6, 19.6], [19.6, 28.6]] as const, f0 = CHOR - 0.1; joch.forEach(([a, c], j) => { const m = (a + c) / 2, o: Loch = { u: m + (j ? -2.25 : 2.25), b: 1.25, y0: 12.5, y1: 15.7 }; b.wand(E, a, c, BODEN, 18.8, [o], 0xe6dcc4, 0.45); b.bogenlinie(E, o, 0.02, 0.2, STEIN); b.bogenlinie(E, o, 0.2, 0.27, ROT); b.tafel(E(o.u - 0.65, 12.4, 0.45), E(o.u + 0.65, 12.4, 0.45), E(o.u + 0.65, 16.4, 0.45), E(o.u - 0.65, 16.4, 0.45), BILD.apsis[j * 3 + 1], 1.25, b.glas);
      const n = 4, t0 = a + 0.5, t1 = c - 0.5, X = (i: number) => t0 + ((t1 - t0) * i) / n; for (let i = 0; i < n; i++) { for (const [y0, y1] of [[f0, CHOR + 2.2]]) b.tafel(E(X(i), y0, -0.015), E(X(i + 1), y0, -0.015), E(X(i + 1), y1, -0.015), E(X(i), y1, -0.015), BILD.gruen, 0.95); if (i % 2 === 0) b.tafel(E(X(i), CHOR + 2.2, -0.015), E(X(i + 2), CHOR + 2.2, -0.015), E(X(i + 2), CHOR + 2.8, -0.015), E(X(i), CHOR + 2.8, -0.015), BILD.fries); }
      for (const [y0, v] of [[CHOR + 2.8, 0], [CHOR + 5.9, 1]]) b.tafel(E(t0, y0, -0.015), E(t1, y0, -0.015), E(t1, y0 + 3.05, -0.015), E(t0, y0 + 3.05, -0.015), v ? teil(BILD.fresko, 1, 0, 0, 1) : BILD.fresko, 0.95); b.kiste(a, c, ...z(W - 0.1, W), CHOR + 8.95, CHOR + 9.2, GOLD); b.gewoelbe(a, c, -W, W, CH[0], CH[1], 0xe9e0cb, 0.16); });
    for (const x of [19.6, 28.4]) for (const [dx, r, c] of [[-0.3, 0.13, STEIN], [0, 0.2, 0xc08e3e], [0.3, 0.13, STEIN]]) b.saeule(x + dx, s * (W - 0.12), x > 28 ? ALTAR : CHOR, CH[0], r, c);
    for (const x of [16, 17.05, 18.1, 19.15, 20.2, 21.25, 22.3]) { b.kiste(x, x + 1, ...z(W - 0.95, W - 0.5), CHOR, CHOR + 0.45, HOLZ, 1.2); b.kiste(x + 0.98, x + 1.05, ...z(W - 1, W - 0.05), CHOR, CHOR + 0.95, HOLZ, 1.1); } b.kiste(16, 23.35, ...z(W - 0.12, W - 0.04), CHOR, CHOR + 1.6, HOLZ, 1.05);
    // Vorjoch der Apsis: Tür und Bilder
    b.wand(E, 28.6, APSIS.x, ALTAR - 0.5, 16.5, [], 0x9aa38c); b.tafel(E(28.9, ALTAR, -0.015), E(32.8, ALTAR, -0.015), E(32.8, ALTAR + 2, -0.015), E(28.9, ALTAR + 2, -0.015), BILD.gruen, 0.9); for (const [y0, v] of [[ALTAR + 2.6, 0.33], [ALTAR + 5.4, 0]]) b.tafel(E(28.9, y0, -0.015), E(32.8, y0, -0.015), E(32.8, y0 + 2.75, -0.015), E(28.9, y0 + 2.75, -0.015), teil(BILD.fresko, v, 0, v + 0.45, 1), 0.92); b.tafel(E(28.9, ALTAR + 2, -0.015), E(32.8, ALTAR + 2, -0.015), E(32.8, ALTAR + 2.6, -0.015), E(28.9, ALTAR + 2.6, -0.015), BILD.fries);
    b.kiste(31.2, 32.4, ...z(W - 0.05, W), ALTAR, ALTAR + 2.5, 0x4a1c16, 1.2); b.kiste(27.3, 27.7, ...z(1.5, 3.3), ALTAR, ALTAR + 0.95, 0xa27a34); // Tür zur Sakristei, Brüstung vor dem Altar
  }
  b.f([x0, BODEN, -block], [x0, BODEN, block], [x0, CHOR, block], [x0, CHOR, -block], BRAUN, 1.05); b.kiste(x0 - 0.06, x0, -0.9, 0.9, BODEN, BODEN + 2.1, 0xb08a3a); b.kiste(x0 - 0.09, x0 - 0.06, -0.72, 0.72, BODEN, BODEN + 1.9, 0x3f5a50, 1.2); for (let i = 0; i < 8; i++) b.kiste(x0 - 0.12, x0 - 0.09, -0.7 + i * 0.19, -0.66 + i * 0.19, BODEN, BODEN + 1.9, GOLD); b.kiste(x0, x0 + 0.18, -block, block, CHOR, CHOR + 0.95, 0x8d7440); b.tafel([x0 - 0.01, CHOR + 0.08, -0.9], [x0 - 0.01, CHOR + 0.08, 0.9], [x0 - 0.01, CHOR + 0.9, 0.9], [x0 - 0.01, CHOR + 0.9, -0.9], BILD.gold, 1.2);
  b.gurt(19.6, W, CH[0], CH[1], 0.32, 0.28); b.gurt(28.5, W, CH[0], CH[1], 0.4, 0.4); b.wand(quer1(28.7), -W, W, 11, 19, [{ u: 0, b: 2 * W - 0.02, y0: 11, y1: 11.01 }], 0xb7a26a);
  for (let i = 0; i < 14; i++) { const P = (k: number, x: number): P3 => { const g = (k / 14) * Math.PI; return [x, 11 + 5.1 * Math.sin(g), -W * Math.cos(g)]; }; b.tafel(P(i, 28.7), P(i + 1, 28.7), P(i + 1, APSIS.x), P(i, APSIS.x), teil(BILD.mosaik, i / 14, 0.55, (i + 1) / 14, 0.95), 0.75); }
  for (let i = 0; i < 28; i++) { const P = (k: number, kuppel: boolean): P3 => { const g = (k / 28) * Math.PI; return [APSIS.x - 0.01, kuppel ? 10 + 5.7 * Math.sin(g) : 11 + 5.3 * Math.sin(g), -(kuppel ? 4.95 : W + 0.1) * Math.cos(g)]; }; b.f(P(i, false), P(i + 1, false), P(i + 1, true), P(i, true), GOLD, 0.9); } // Stirn zwischen Tonne und Halbkuppel
  // Apsis: Sockel, rote Bogenreihe mit sieben Fenstern, Gesims, Halbkuppel
  const R = APSIS.r, A = (g: number, r: number, y: number): P3 => [APSIS.x + r * Math.sin(g), y, -r * Math.cos(g)], n = 9; for (let i = 0; i < n; i++) {
    const g0 = (i / n) * Math.PI, g1 = ((i + 1) / n) * Math.PI, m = (g0 + g1) / 2, l = 2 * R * Math.sin((g1 - g0) / 2), a = A(g0, R, 0), c = A(g1, R, 0), nx = Math.sin(m), nz = -Math.cos(m), E: Ebene = (u, y, d) => [a[0] + ((c[0] - a[0]) * u) / l + nx * d, y, a[2] + ((c[2] - a[2]) * u) / l + nz * d], o: Loch = { u: l / 2, b: 1.02, y0: 5.7, y1: 8.6 }, offen = i > 0 && i < 8;
    b.wand(E, 0, l, ALTAR - 0.2, 10, offen ? [o] : [], 0x8a5140, 0.25, 0x6f3a30); b.tafel(E(0, ALTAR, -0.015), E(l, ALTAR, -0.015), E(l, ALTAR + 1.75, -0.015), E(0, ALTAR + 1.75, -0.015), BILD.rot); b.f(E(0, 5.3, -0.02), E(l, 5.3, -0.02), E(l, 5.5, -0.02), E(0, 5.5, -0.02), GOLD); if (offen) { b.bogenlinie(E, o, 0.02, 0.16, 0xb98a6a); b.tafel(E(l / 2 - 0.52, 5.65, 0.25), E(l / 2 + 0.52, 5.65, 0.25), E(l / 2 + 0.52, 9.15, 0.25), E(l / 2 - 0.52, 9.15, 0.25), BILD.apsis[i - 1], 1.5, b.glas); } if (i) b.saeule(...(([x, , z]) => [x, z] as [number, number])(A(g0, R - 0.08, 0)), 5.5, 9.6, 0.09, 0x6f3a30, 6);
  }
  const q = 27, h = 8; for (let i = 0; i < q; i++) { const g = (i / q) * Math.PI, k = ((i + 1) / q) * Math.PI; b.f(A(g, R + 0.05, 9.6), A(k, R + 0.05, 9.6), A(k, R - 0.22, 10), A(g, R - 0.22, 10), 0xc9bfa6); for (let j = 0; j < h; j++) { const e0 = (j / h) * (Math.PI / 2), e1 = ((j + 1) / h) * (Math.PI / 2), r0 = (R + 0.02) * Math.cos(e0), r1 = (R + 0.02) * Math.cos(e1), y0 = 10 + 5.9 * Math.sin(e0), y1 = 10 + 5.9 * Math.sin(e1); b.tafel(A(g, r0, y0), A(k, r0, y0), A(k, r1, y1), A(g, r1, y1), teil(BILD.mosaik, i / q, j / h, (i + 1) / q, (j + 1) / h), 1.05); } }
  // Hochaltar und Sakramentshaus
  const y = ALTAR; for (let i = 0; i < 3; i++) b.kiste(32.2 + i * 0.35, 35.3, -2.6 + i * 0.3, 2.6 - i * 0.3, y + i * 0.12 - 0.05, y + (i + 1) * 0.12, 0x9c8f80); b.kiste(33.5, 34.6, -1.75, 1.75, y + 0.36, y + 1.35, MARMOR); b.kiste(33.35, 34.7, -1.85, 1.85, y + 1.35, y + 1.47, 0xb9975a); b.kiste(34, 34.8, -1.75, 1.75, y + 1.47, y + 2, 0xb9975a); b.kiste(34.05, 34.8, -1.75, 1.75, y + 2, y + 2.95, MARMOR); b.kiste(33.9, 34.8, -0.5, 0.5, y + 1.47, y + 3.4, MARMOR, 1.05); b.kiste(33.86, 33.9, -0.25, 0.25, y + 1.6, y + 2.2, GOLD, 1.25); b.kiste(33.87, 33.9, -0.3, 0.3, y + 2.35, y + 3.2, SCHWARZ); b.dreh(34.3, 0, [[0.5, y + 3.4], [0.35, y + 3.7], [0, y + 4.1]], GOLD, 8);
  for (const s of [-1, 1]) for (const z of [0.75, 1.35]) { b.dreh(33.98, s * z, [[0.13, y + 2.05], [0.1, y + 2.6], [0.05, y + 2.64], [0.07, y + 2.76], [0, y + 2.84]], 0xf4efe2, 6, 1.1); b.kiste(33.44, 33.5, s * z - 0.22, s * z + 0.22, y + 0.55, y + 1.2, 0xf4efe2); }
  { const x = 30.2, z = -4.55, S = (r: number, u: number, o: number, f: number) => b.kiste(x - r, x + r, z - r, z + r, u, o, f); S(0.5, y, y + 0.9, MARMOR); S(0.62, y + 0.9, y + 1.05, SCHWARZ); S(0.45, y + 1.05, y + 2.5, MARMOR); b.kiste(x - 0.25, x + 0.25, z + 0.45, z + 0.48, y + 1.2, y + 2.35, GOLD); S(0.6, y + 2.5, y + 2.65, BRAUN); S(0.38, y + 2.65, y + 3.9, MARMOR); S(0.5, y + 3.9, y + 4.05, SCHWARZ); S(0.28, y + 4.05, y + 5.1, MARMOR); S(0.38, y + 5.1, y + 5.2, BRAUN); b.dreh(x, z, [[0.2, y + 5.2], [0.12, y + 5.9], [0.07, y + 5.95], [0.09, y + 6.1], [0, y + 6.2]], MARMOR, 6); for (const [dx, dz] of [[-0.5, 0.5], [0.5, 0.5]]) for (const [u, o] of [[1.05, 2.5], [2.65, 3.9]]) b.saeule(x + dx, z + dz, y + u, y + o, 0.06, BRAUN, 6); }
  { const x = 28.9, z = 2.9; b.dreh(x, z, [[0.45, y], [0.4, y + 0.3], [0.3, y + 0.6], [0.42, y + 1], [0.24, y + 1.4], [0.36, y + 1.9], [0.2, y + 2.3], [0.34, y + 2.6], [0, y + 2.85]], 0xe9e3d4, 9, 1.05); } // freie Marmorskulptur
}
const quer1 = (x: number): Ebene => (u, y, d) => [x + d, y, u];

const steinMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), tuerMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
let gemalt: { bild: THREE.MeshBasicMaterial; glas: THREE.MeshBasicMaterial; boden: THREE.MeshBasicMaterial } | null = null;
/** Erst beim ersten Bau gemalt: Das kostet einen Moment und Speicher. */
const materialien = () => (gemalt ??= ((map: THREE.Texture | null) => { const m = (t: THREE.Texture | null) => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, ...(t && { map: t }) }); return { bild: m(map), glas: m(map), boden: m(bodenbild()) }; })(malen()));

/** Ein Türflügel, Band im Ursprung, Blatt nach +x (`s` = 1) oder -x. */
function fluegel(s: number): THREE.BufferGeometry {
  const n = new Netz([0, 0]), b = TUER.b, h = TUER.h - BODEN; n.kiste([(s * b) / 2, 0.02, 0], [1, 0], b / 2 - 0.01, 0.045, h, 0x2c2620, 1); for (const d of [-0.05, 0.05]) for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) n.kiste([s * (0.27 + i * 0.44), 0.14 + j * 0.6, d], [1, 0], 0.18, 0.02, 0.5, TUERHOLZ, 1.25); for (const d of [-0.1, 0.1]) n.kiste([s * (b - 0.13), 1.05, d], [1, 0], 0.025, 0.02, 0.4, GOLD, 1); const g = n.geo(); g.computeVertexNormals(); return g;
}

export class Muenster implements Unten {
  private readonly l = LANDMARKS.find((q) => q.model === 'Muenster')!; private readonly f = frame(this.l); private readonly gruppe = new THREE.Group(); private readonly fl: THREE.Mesh[] = []; private netz: THREE.Group | null = null;
  /** Portal in Weltmaßen; `in`: Der Spieler ist in der Kirche; `auf`: Türflügel 0 = zu, 1 = offen. */
  readonly tuer = toWorld(this.f, TUER.x, TUER.aussen); in = false; auf = 0;
  constructor(scene: THREE.Object3D, private sonst: Unten | null) {
    this.gruppe.name = 'bonn-muenster-innen'; this.gruppe.position.set(this.f.x, this.l.y, this.f.z); this.gruppe.rotation.y = Math.atan2(this.f.s, this.f.c); this.gruppe.visible = false; scene.add(this.gruppe);
    for (const s of [1, -1]) { const m = new THREE.Mesh(fluegel(s), tuerMat); m.position.set(TUER.x - s * TUER.b, BODEN - 0.01, TUER.blatt); this.gruppe.add(m); this.fl.push(m); }
  }
  private lokal(x: number, z: number) { return Math.abs(x - this.f.x) + Math.abs(z - this.f.z) < 80 ? toLocal(this.f, x, z) : null; }
  /** Unter dem Gewölbe, nicht auf dem Dach darüber. */
  private raum(x: number, y: number, z: number): [number, number] | null { const p = this.lokal(x, z), h = y - this.l.y; if (!p || h < -2.5 || h > (Math.abs(p[1]) < 5.2 ? 18 : p[0] < -0.9 ? 9 : 14.5)) return null; return boden(p[0], p[1]) === null ? null : p; }
  /** `kx`, `kz`: Kamera. Steht sie mit in der Kirche, entfällt das Außenmodell, dessen Mauerwerk sonst in die Seitenschiffe ragt. */
  update(dt: number, x: number, y: number, z: number, kx = x, kz = z) {
    const d = Math.hypot(x - this.tuer[0], z - this.tuer[1]); this.in = !!this.raum(x, y, z); const k = this.in ? toLocal(this.f, kx, kz) : null; bonnTown.drin = k && k[1] > -SEITE && boden(...k) !== null ? 'Muenster' : null; this.gruppe.visible = d < SICHT; if (!this.netz && (d < BAU || this.in)) this.baue(); else if (this.netz && d > AB && !this.in) this.weg();
    const ziel = d < AUF && Math.abs(y - this.l.y) < 4 ? 1 : 0; this.auf += Math.max(-dt * 0.8, Math.min(dt * 1.2, ziel - this.auf)); this.fl.forEach((m, i) => { m.rotation.y = (i ? 1 : -1) * this.auf * 1.5; }); // nach innen
    if (this.netz) { this.netz.visible = this.in || (this.auf > 0 && d < 60); if (gemalt) gemalt.glas.color.setScalar(1 - 0.86 * nightUniform.value); }
  }
  private baue() { const b = baueMuenster(), m = materialien(), g = new THREE.Group(); for (const [n, q] of [[b.stein, steinMat], [b.bild, m.bild], [b.glas, m.glas], [b.boden, m.boden]] as const) { const o = new THREE.Mesh(n.geo(), q); o.updateMatrix(); o.matrixAutoUpdate = false; g.add(o); } this.netz = g; this.gruppe.add(g); }
  private weg() { this.netz?.removeFromParent(); this.netz?.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.netz = null; }
  boden(x: number, z: number, y: number) { const p = this.raum(x, y, z); return p ? this.l.y + boden(p[0], p[1])! : this.sonst?.boden(x, z, y) ?? null; }
  innen(x: number, y: number, z: number) { return !!this.raum(x, y, z) || !!this.sonst?.innen(x, y, z); }
  stoss(x: number, z: number, r: number, y: number) { const p = this.raum(x, y, z), s = p ? stoss(p[0], p[1], r, y - this.l.y) : undefined; if (s === undefined) return this.sonst?.stoss(x, z, r, y); if (!s) return null; const [a, b] = toWorld(this.f, s.x, s.z); return { x: a - x, z: b - z }; }
  strahl(r: Ray, maxT: number) { const p = this.raum(r.ox, r.oy, r.oz); if (!p) return this.sonst?.strahl(r, maxT) ?? null; const [a, b] = toLocal(this.f, r.ox + r.dx, r.oz + r.dz); return strahl(p[0], r.oy - this.l.y, p[1], a - p[0], r.dy, b - p[1], maxT); }
}
/** Zum Vorbereiten der Shader. */
export const muensterMuster = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(fluegel(1), tuerMat)); return g; };
