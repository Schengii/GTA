import * as THREE from 'three';
import type { Geo } from './vcGeo';

/**
 * Sammler für große zusammengefasste Netze mit Vertexfarben und Oberflächenkennung (`aKind`, gelesen von `patchRailMaterial`).
 * Schreibt Quader, Vierecke und längs einer Strecke gezogene Querschnitte direkt in Zahlenlisten: viel schneller als
 * Tausende `BoxGeometry` zu bauen und zu verschmelzen. Rein (kein DOM), in Node testbar.
 */
export const KIND = { plain: 0, ballast: 1, concrete: 2, mesh: 3, asphalt: 4, glow: 5, ceiling: 6, paving: 7, grass: 8, striped: 9, stone: 10, brick: 11, window: 12, darkWindow: 13 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];
type V3 = readonly [number, number, number];
/** Punkt einer Strecke: Lage (y = Bezugshöhe) und Richtung wie `Vehicle.heading` (Blick nach (sin h, cos h)). */
export interface Frame { x: number; y: number; z: number; h: number }
/** Punkt eines Querschnitts: `s` quer (positiv = Seite (cos h, -sin h)), `u` hoch; Farbe und Art gelten für die Fläche bis zum nächsten Punkt. */
export interface ProfilePoint { s: number; u: number; color?: number; kind?: Kind }

const rgb = new Map<number, V3>();
const colorOf = (c: number): V3 => {
  let v = rgb.get(c);
  if (!v) { const k = new THREE.Color(c); rgb.set(c, v = [k.r, k.g, k.b]); }
  return v;
};

export class Mesher {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private kin: number[] = [];
  /** Anzahl der Dreiecke bisher. */
  get tris() { return this.pos.length / 9; }

  private tri(a: V3, b: V3, c: V3, n: V3, col: V3, kind: number) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) { this.nor.push(n[0], n[1], n[2]); this.col.push(col[0], col[1], col[2]); this.kin.push(kind); }
  }

  /** Viereck a→b→c→d (von außen gesehen gegen den Uhrzeigersinn); `both` zeichnet auch die Rückseite. */
  quad(a: V3, b: V3, c: V3, d: V3, color: number, kind: Kind = 0, both = false): this {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const col = colorOf(color), n: V3 = [nx, ny, nz];
    this.tri(a, b, c, n, col, kind); this.tri(a, c, d, n, col, kind);
    if (both) { const m: V3 = [-nx, -ny, -nz]; this.tri(a, c, b, m, col, kind); this.tri(a, d, c, m, col, kind); }
    return this;
  }

  /** Quader: Mitte (x, z), Unterkante y, Maße w (x), h, d (z), gedreht um die Hochachse. `bottom` = Unterseite mitzeichnen. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: Kind = 0, ry = 0, bottom = false): this {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
    const p = (lx: number, ly: number, lz: number): V3 => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
    const a = p(-hw, 0, hd), b = p(hw, 0, hd), e = p(hw, 0, -hd), f = p(-hw, 0, -hd);
    const A = p(-hw, h, hd), B = p(hw, h, hd), E = p(hw, h, -hd), F = p(-hw, h, -hd);
    this.quad(A, B, E, F, color, kind).quad(a, b, B, A, color, kind).quad(b, e, E, B, color, kind).quad(e, f, F, E, color, kind).quad(f, a, A, F, color, kind);
    if (bottom) this.quad(f, e, b, a, color, kind);
    return this;
  }

  /** Stab von a nach b mit `seg` Seiten, ohne Deckel (Drähte, Rohre); `r2` = Halbmesser am Ende b. */
  rod(a: V3, b: V3, r: number, color: number, seg = 4, r2 = r): this {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, fx = dx / l, fy = dy / l, fz = dz / l;
    let px = fz, pz = -fx; // erste Richtung quer zum Stab (waagerecht), die zweite aus dem Kreuzprodukt
    if (Math.abs(fy) > 0.98) { px = 1; pz = 0; }
    const pl = Math.hypot(px, pz); px /= pl; pz /= pl;
    const qx = fy * pz, qy = fz * px - fx * pz, qz = -fy * px, col = colorOf(color);
    const dir = (k: number): V3 => { const t = (k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [px * c + qx * s, qy * s, pz * c + qz * s]; };
    const at = (o: V3, n: V3, rad: number): V3 => [o[0] + n[0] * rad, o[1] + n[1] * rad, o[2] + n[2] * rad];
    for (let k = 0; k < seg; k++) {
      const n0 = dir(k), n1 = dir(k + 1), nm = dir(k + 0.5), a0 = at(a, n0, r), a1 = at(a, n1, r), b0 = at(b, n0, r2), b1 = at(b, n1, r2);
      this.tri(a0, a1, b1, nm, col, 0); this.tri(a0, b1, b0, nm, col, 0);
    }
    return this;
  }

  /** Querschnitt längs der Strecke ziehen. Punkte von -s nach +s ergeben Flächen mit Normale nach oben; die Enden bleiben offen. */
  sweep(frames: readonly Frame[], profile: readonly ProfilePoint[], color: number, kind: Kind = 0): this {
    const at = (f: Frame, p: ProfilePoint): V3 => [f.x + Math.cos(f.h) * p.s, f.y + p.u, f.z - Math.sin(f.h) * p.s];
    for (let i = 0; i + 1 < frames.length; i++) for (let k = 0; k + 1 < profile.length; k++) {
      const A = frames[i], B = frames[i + 1], p = profile[k], q = profile[k + 1];
      this.quad(at(A, p), at(B, p), at(B, q), at(A, q), p.color ?? color, p.kind ?? kind);
    }
    return this;
  }

  /** Fertige Geometrie (`vcGeo`) anhängen; sie wird dabei freigegeben. */
  add(g: Geo, kind: Kind = 0): this {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.getX(i), c.getY(i), c.getZ(i)); this.kin.push(kind); }
    g.dispose();
    return this;
  }

  /** Netz fertigstellen und den Sammler leeren. */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kin, 1));
    g.computeBoundingSphere();
    this.pos = []; this.nor = []; this.col = []; this.kin = [];
    return g;
  }
}

/** Gerade Strecke entlang x (Ost) von x0 bis x1; `s` zeigt dabei nach Norden (-z). */
export const straightX = (x0: number, x1: number, y: number, z: number): Frame[] => [{ x: x0, y, z, h: Math.PI / 2 }, { x: x1, y, z, h: Math.PI / 2 }];
