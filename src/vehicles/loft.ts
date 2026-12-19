import * as THREE from 'three';
import { Skin, clamp01, lerp, type PartMat, type V3 } from './carBody';

/**
 * Baukasten für kastige Karosserien (Fahrerhaus, Kastenwagen, Bus, Wohnaufbau): Die Haut entsteht aus waagerechten Schnitten
 * (Rechteck mit gerundeten Ecken), die je Höhe schmaler werden (`inset`) und vorn zurückweichen (`front`, schräge Frontscheibe,
 * Haube). `cell` bestimmt je Feld das Material: Scheiben sind echte Öffnungen mit Glas und Dichtung, dahinter liegt die Innenhaut.
 * Leuchten, Grill, Fugen und Streifen sind Flicken auf derselben Fläche (`onFront`, `onRear`, `onSide`).
 */
export const SEAL = 0x08090a, LINING = 0x3a3c42;

/** Lage eines Felds: Front, vordere Ecke, Seite, hintere Ecke, Heck. `a`: Front/Heck Anteil der halben Breite, Seite Längsposition (Grundmaß). */
export type Face = 'F' | 'C' | 'S' | 'D' | 'R';
export interface LoftOpts {
  W: number; zF: number; zR: number;
  /** Schnitthöhen von unten nach oben; die letzte schließt das Dach. */
  ys: number[];
  /** Versatz der Front je Höhe (≤ 0) und ab welcher Längsposition er ausläuft. */
  front?: (y: number) => number; zFix?: number;
  /** Versatz des Hecks je Höhe (≥ 0) und Einzug der Seiten. */
  rear?: (y: number) => number; inset?: (y: number) => number;
  /** Trennstellen der Seitenwand (Längsposition im Grundmaß). */
  cols: number[];
  rF: number; rR: number; bowF?: number; bowR?: number;
  axles?: number[]; archR?: number; hub?: number;
  crown?: number;
  cell: (face: Face, side: 1 | -1, a: number, y: number) => PartMat | null;
  /** Innenhaut hinter allen Feldern über `y` (und vor `z`). */
  lining?: { y: number; z: number; color?: number };
  /** Unterseite zeichnen (schließt den Schatten). */
  floor?: boolean;
}

const ARCH_N = 6;
const FRONT_U = [0, 0.45, 0.8], ARC = [Math.PI / 6, Math.PI / 3];

export class Loft {
  readonly skins = new Map<PartMat, Skin>();
  private cols: number[];
  private sF: (y: number) => number; private sR: (y: number) => number; private ins: (y: number) => number;
  readonly endF: number; readonly endR: number;

  constructor(readonly o: LoftOpts) {
    this.sF = o.front ?? (() => 0); this.sR = o.rear ?? (() => 0); this.ins = o.inset ?? (() => 0);
    this.endF = o.zF - (o.bowF ?? 0) - o.rF; this.endR = o.zR + (o.bowR ?? 0) + o.rR;
    const set: number[] = [];
    const put = (z: number) => { if (z < this.endF - 0.03 && z > this.endR + 0.03 && !set.some((q) => Math.abs(q - z) < 0.012)) set.push(z); };
    for (const az of o.axles ?? []) for (let k = 0; k <= ARCH_N; k++) put(az + (o.archR ?? 0) * Math.cos((k / ARCH_N) * Math.PI));
    o.cols.forEach(put);
    this.cols = [this.endR, ...set.sort((a, b) => a - b), this.endF];
    this.build();
  }

  on(m: PartMat) { let s = this.skins.get(m); if (!s) this.skins.set(m, s = new Skin()); return s; }
  half(y: number) { return this.o.W / 2 - this.ins(y); }
  private arch(z: number) {
    let y = -Infinity;
    const { axles = [], archR = 0, hub = 0.33 } = this.o;
    for (const az of axles) { const d = archR * archR - (z - az) ** 2; if (d > 1e-9) y = Math.max(y, hub + Math.sqrt(d)); }
    return y;
  }
  /** Frontfläche bei (x, y), an den Ecken gerundet. */
  zFront(x: number, y: number) { return this.end(x, y, this.o.zF + this.sF(y), this.o.bowF ?? 0, this.o.rF, -1); }
  zRear(x: number, y: number) { return this.end(x, y, this.o.zR + this.sR(y), this.o.bowR ?? 0, this.o.rR, 1); }
  private end(x: number, y: number, z: number, bow: number, r: number, dir: number) {
    const h = this.half(y), ax = Math.min(Math.abs(x), h), d = Math.max(0, ax - (h - r));
    return z + dir * (bow * (ax / h) ** 2 + r - Math.sqrt(Math.max(0, r * r - d * d)));
  }
  /** Wahre Längsposition einer Trennstelle in der Höhe y. */
  private zCol(c: number, y: number) {
    const fix = this.o.zFix ?? this.endR;
    const w = clamp01((c - fix) / (this.endF - fix)), wr = clamp01(1 - (c - this.endR) / 0.5);
    return c + w * this.sF(y) + wr * this.sR(y);
  }

  /** Halber Umlauf (x ≥ 0) eines Schnitts von der Heckmitte zur Frontmitte. */
  private ring(sx: number, y: number): V3[] {
    const h = this.half(y), { rF, rR } = this.o, out: V3[] = [];
    for (const u of [...FRONT_U, 1]) { const x = u * (h - rR); out.push([sx * x, y, this.zRear(x, y)]); }
    for (const a of ARC) { const x = h - rR + rR * Math.sin(a); out.push([sx * x, y, this.zRear(x, y)]); }
    for (const c of this.cols) { const yy = Math.max(y, this.arch(c)); out.push([sx * this.half(yy), yy, this.zCol(c, y)]); }
    for (const a of [...ARC].reverse()) { const x = h - rF + rF * Math.sin(a); out.push([sx * x, y, this.zFront(x, y)]); }
    for (const u of [1, ...[...FRONT_U].reverse()]) { const x = u * (h - rF); out.push([sx * x, y, this.zFront(x, y)]); }
    return out;
  }

  private build() {
    const { ys, cell, lining } = this.o, nc = this.cols.length;
    const faces: { f: Face; a: number }[] = [];
    const us = [...FRONT_U, 1], mid = (a: number[], i: number) => (a[i] + a[i + 1]) / 2;
    for (let i = 0; i < 3; i++) faces.push({ f: 'R', a: mid(us, i) });
    for (let i = 0; i < 3; i++) faces.push({ f: 'D', a: 1 });
    for (let i = 0; i + 1 < nc; i++) faces.push({ f: 'S', a: mid(this.cols, i) });
    for (let i = 0; i < 3; i++) faces.push({ f: 'C', a: 1 });
    for (let i = 2; i >= 0; i--) faces.push({ f: 'F', a: mid(us, i) });
    for (const sx of [1, -1] as const) {
      const rings = ys.map((y) => this.ring(sx, y));
      const mats = ys.slice(1).map((y, j) => faces.map((q) => cell(q.f, sx, q.a, (y + ys[j]) / 2)));
      for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i < faces.length; i++) {
        const m = mats[j][i], f = faces[i].f;
        const out: V3 = f === 'F' ? [0, 0.4, 1] : f === 'R' ? [0, 0.2, -1] : f === 'S' ? [sx, 0.3, 0] : [sx, 0.4, f === 'C' ? 1 : -1];
        const p = [rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i]];
        if (m !== null) this.on(m).quad(p[0], p[1], p[2], p[3], out);
        if (m === 'glass' || m === null) {
          const same = (jj: number, ii: number) => { const q = mats[jj]?.[ii]; return q === 'glass' || q === null; };
          this.seal(p, out, [same(j - 1, i), same(j, i + 1) || (i === faces.length - 1), same(j + 1, i), same(j, i - 1) || i === 0]);
        } else if (lining && (ys[j] + ys[j + 1]) / 2 > lining.y && (p[0][2] + p[1][2]) / 2 > lining.z) {
          const n = new THREE.Vector3(...out).setY(0).normalize().multiplyScalar(0.035);
          const q = p.map((v): V3 => [v[0] - n.x, v[1], v[2] - n.z]);
          this.on(lining.color ?? LINING).quad(q[0], q[1], q[2], q[3], [-out[0], -out[1], -out[2]]);
        }
      }
    }
    this.roof();
    if (this.o.floor !== false) { const y = ys[0], x = this.half(y) - 0.02, a = this.endR - 0.02, b = this.endF + 0.02; this.on('paint').quad([-x, y, a], [x, y, a], [x, y, b], [-x, y, b], [0, -1, 0]); }
    this.liner();
  }

  /** Schwarze Dichtung am Rand einer Scheibe; Kanten zu Nachbarscheiben bleiben frei. */
  private seal(p: V3[], out: V3, open: boolean[]) {
    const v = p.map((q) => new THREE.Vector3(...q)), c = v[0].clone().add(v[1]).add(v[2]).add(v[3]).multiplyScalar(0.25);
    const n = v[2].clone().sub(v[0]).cross(v[3].clone().sub(v[1])).normalize();
    if (n.dot(new THREE.Vector3(...out)) < 0) n.negate();
    v.forEach((q) => q.addScaledVector(n, 0.005)); c.addScaledVector(n, 0.005);
    for (let k = 0; k < 4; k++) {
      if (open[k]) continue;
      const a = v[k], b = v[(k + 1) % 4], d = b.clone().sub(a).normalize().cross(n);
      if (d.dot(c.clone().sub(a)) < 0) d.negate();
      d.multiplyScalar(0.032);
      const t = (q: THREE.Vector3): V3 => [q.x, q.y, q.z];
      this.on(SEAL).quad(t(a), t(b), t(b.clone().add(d)), t(a.clone().add(d)), out);
    }
  }

  private roof() {
    const { ys, crown = 0.04, lining } = this.o, y = ys[ys.length - 1], r = this.ring(1, y);
    const z0 = r[0][2], z1 = r[r.length - 1][2], us = [-1, -0.5, 0, 0.5, 1];
    // Querreihen: an den gerundeten Enden dem Umriss nach, dazwischen genügt ein Stück
    const pick = r.filter((_, i) => i < 7 || i > r.length - 8 || i === r.length >> 1);
    const rows = pick.map((q) => us.map((u): V3 => [u * q[0], y + crown * (1 - u * u) * clamp01(Math.min(q[2] - z0, z1 - q[2]) / 0.35), q[2]]));
    this.on('paint').grid(rows, [0, 1, 0]);
    if (lining) { const x = this.half(y) + 0.02, a = Math.max(lining.z, z0 + 0.05); this.on(lining.color ?? LINING).quad([-x, y - 0.05, a], [x, y - 0.05, a], [x, y - 0.05, z1 + 0.05], [-x, y - 0.05, z1 + 0.05], [0, -1, 0]); }
  }

  /** Innenschale der Radkästen mit Rückwand. */
  private liner() {
    const { axles = [], archR = 0, hub = 0.33, W } = this.o, s = axles.length ? this.on(SEAL) : null;
    for (const az of axles) for (const sx of [-1, 1]) {
      const pt = (k: number, x: number): V3 => { const a = (k / ARCH_N) * Math.PI; return [sx * x, hub + archR * Math.sin(a) + 0.004, az + archR * Math.cos(a)]; };
      for (let k = 1; k <= ARCH_N; k++) {
        const m = ((k - 0.5) / ARCH_N) * Math.PI, o = (q: number) => this.half(pt(q, 0)[1]) - 0.003, b = W * 0.25;
        s!.quad(pt(k - 1, o(k - 1)), pt(k, o(k)), pt(k, b), pt(k - 1, b), [0, -Math.sin(m), -Math.cos(m)]);
        s!.tri(pt(k - 1, b), pt(k, b), [sx * b, hub, az], [sx, 0, 0]);
      }
    }
  }

  private levels(y0: number, y1: number) { return [y0, ...this.o.ys.filter((y) => y > y0 + 0.015 && y < y1 - 0.015), y1]; }
  /** Flicken auf der Front (oder in eine eigene Haut `m`): x0..x1, y0..y1, `off` Abstand; `skew` verschiebt die Oberkante seitlich. */
  onFront(m: PartMat | Skin, x0: number, x1: number, y0: number, y1: number, off = 0.012, nx = 2, skew = 0) { this.face(m, x0, x1, y0, y1, off, nx, skew, 1); }
  onRear(m: PartMat | Skin, x0: number, x1: number, y0: number, y1: number, off = 0.012, nx = 1, skew = 0) { this.face(m, x0, x1, y0, y1, off, nx, skew, -1); }
  /** Viereck auf dem Heck aus vier Ecken (x, y) reihum. */
  rearQuad(m: PartMat, c: [number, number][], off: number) {
    const p = c.map(([x, y]): V3 => [x, y, this.zRear(x, y) - off]);
    this.on(m).quad(p[0], p[1], p[2], p[3], [0, 0, -1]);
  }
  private face(m: PartMat | Skin, x0: number, x1: number, y0: number, y1: number, off: number, nx: number, skew: number, e: 1 | -1) {
    const r = e > 0 ? this.o.rF : this.o.rR, s = m instanceof Skin ? m : this.on(m);
    const rows = this.levels(y0, y1).map((y) => Array.from({ length: nx + 1 }, (_, i): V3 => {
      const h = this.half(y), x = Math.max(-h + 0.01, Math.min(h - 0.01, lerp(x0, x1, i / nx) + skew * (y - y0) / (y1 - y0)));
      const k = clamp01((Math.abs(x) - (h - r)) / r);
      return [x + Math.sign(x) * off * k, y, (e > 0 ? this.zFront(x, y) : this.zRear(x, y)) + e * off * Math.sqrt(1 - k * k * 0.8)];
    }));
    s.grid(rows, [0, 0.1, e]);
  }
  /** Flicken auf der Seitenwand (gerader Teil) von z0 bis z1; `skew` verschiebt die Oberkante längs. */
  onSide(m: PartMat | Skin, sx: number, z0: number, z1: number, y0: number, y1: number, off = 0.01, skew = 0) {
    (m instanceof Skin ? m : this.on(m)).grid(this.levels(y0, y1).map((y) => [z0, z1].map((z): V3 => [sx * (this.half(y) + off), y, z + skew * (y - y0) / (y1 - y0)])), [sx, 0.1, 0]);
  }
  parts(crease = 0.62): { g: THREE.BufferGeometry; mat: PartMat }[] {
    const out: { g: THREE.BufferGeometry; mat: PartMat }[] = [];
    for (const [mat, s] of this.skins) if (!s.empty) out.push({ g: s.geo(mat === 'paint' || mat === 'glass' ? crease : 0), mat });
    return out;
  }
}
