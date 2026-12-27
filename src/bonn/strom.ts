/**
 * Freileitungen: Gittermasten, Seile und die Geräte der Umspannwerke. Lage und Höhen stehen in `stromNetz.ts` (aus `scripts/bonn/strom.mjs`), die Modelle
 * in `strom.bin` (`scripts/blender/bonn_strom.py`, liest `MASTFORM` von hier). Unabhängig von den Kacheln, denn Masten sieht man weiter, als diese reichen.
 */
import * as THREE from 'three';
import type { Special } from '../world/specials';
import { LEITUNGEN, MASTEN, SCHIENEN, UMSPANNER } from './stromNetz';

/** Bauarten: Höhe, Ausleger als [Höhe, halbe Breite, Aufhängungen je Seite], Länge der Isolatoren, halbe Breite am Fuß und unter den Auslegern (m). */
export const MASTFORM = [
  { "name": "Strommast-Donau", "h": 47, "arme": [[27.6, 14.2, [8.2, 13.9]], [37.4, 10.6, [10.3]]], "iso": 4.2, "fuss": 3.7, "taille": 1.15 },
  { "name": "Strommast-Tonne", "h": 54, "arme": [[21.5, 14.6, [7.4, 10.8, 14.3]], [30.5, 8.8, [8.5]], [38.6, 11.2, [10.9]], [46.6, 7.9, [7.6]]], "iso": 3.6, "fuss": 4.2, "taille": 1.2 },
  { "name": "Strommast-Doppel", "h": 41, "arme": [[24.4, 11.1, [4.4, 7.6, 10.8]], [32.6, 9, [3.6, 6.2, 8.7]]], "iso": 1.8, "fuss": 3.1, "taille": 0.95 },
  { "name": "Strommast-110", "h": 28, "arme": [[17.4, 4.3, [4.1]], [20.9, 5.4, [5.2]], [24.4, 4, [3.8]]], "iso": 1.7, "fuss": 1.9, "taille": 0.7 }
] as const;
/** Höhe der Schienen in den Umspannwerken und Abstand der drei Leiter (m). */
export const SCHIENE = { "hoch": 6.2, "leiter": 2.1 } as const;
/** Sichtweite der Masten und der kleinen Geräte; bis `NAH` steht der volle Gittermast, dahinter die einfache Fassung (m). */
const WEIT = 3200, KLEIN = 700, NAH = 420;
/** Zugspannung durch Gewicht (m): Durchhang = Spannweite² / (8 · Kette). */
const KETTE = 1500, STUFEN = 10;

const form = (i: number) => MASTFORM[MASTEN[i][0]], teil = (model: string, x: number, y: number, z: number, ry: number, sy = 1): Special => ({ model, x, y, z, ry, sx: 1, sy, sz: 1, color: 0xffffff }) as Special;
/** Aufhängepunkte eines Masts in Spielkoordinaten: erst links, dann rechts der Leitungsrichtung, zuletzt das Erdseil. */
export function aufhaengung(i: number): [number, number, number][] {
  const [, x, z, y, h, ry] = MASTEN[i], f = form(i), k = h / f.h, c = Math.cos(ry), s = Math.sin(ry), out: [number, number, number][] = [];
  for (const m of [-1, 1]) for (const [ay, , us] of f.arme) for (const u of us) out.push([x + c * u * m, y + ay * k - f.iso, z - s * u * m]);
  out.push([x, y + h, z]); return out;
}
/** Alle Seile als Linienstücke: x, y, z je Ende. */
export function seile(): Float32Array {
  const p: number[] = [];
  const spann = (a: readonly number[], b: readonly number[], n: number, tief: number) => { let v = a; for (let k = 1; k <= n; k++) { const t = k / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * tief * t * (1 - t), a[2] + (b[2] - a[2]) * t]; p.push(v[0], v[1], v[2], q[0], q[1], q[2]); v = q; } };
  for (const l of LEITUNGEN) for (let i = 1; i < l.length; i++) {
    const A = aufhaengung(l[i - 1]), B = aufhaengung(l[i]), n = Math.min(A.length, B.length);
    for (let k = 0; k < n; k++) { const a = k === n - 1 ? A[A.length - 1] : A[k], b = k === n - 1 ? B[B.length - 1] : B[k]; const d = Math.hypot(b[0] - a[0], b[2] - a[2]); spann(a, b, STUFEN, ((d * d) / (8 * KETTE)) * (k === n - 1 ? 0.8 : 1)); }
  }
  for (const s of SCHIENEN) for (let i = 3; i < s.length; i += 3) {
    const dx = s[i] - s[i - 3], dz = s[i + 1] - s[i - 2], L = Math.hypot(dx, dz) || 1;
    for (const m of [-1, 0, 1]) { const ox = (-dz / L) * m * SCHIENE.leiter, oz = (dx / L) * m * SCHIENE.leiter; spann([s[i - 3] + ox, s[i - 1] + SCHIENE.hoch, s[i - 2] + oz], [s[i] + ox, s[i + 2] + SCHIENE.hoch, s[i + 1] + oz], 1, 0); }
  }
  return new Float32Array(p);
}
/** Geräte der Umspannwerke: Stützen unter jedem Knick der Schienen, Umspanner. */
export function geraete(): Special[] {
  const out: Special[] = [];
  for (const s of SCHIENEN) for (let i = 0; i < s.length; i += 3) { if (out.some((q) => Math.hypot(q.x - s[i], q.z - s[i + 1]) < 2.6)) continue; const a = Math.max(0, i - 3), b = Math.min(s.length - 3, i + 3); out.push(teil('Strom-Stuetzer', s[i], s[i + 2], s[i + 1], Math.atan2(s[b] - s[a], s[b + 1] - s[a + 1]))); }
  for (const [x, z, y, ry] of UMSPANNER) out.push(teil('Strom-Umspanner', x, y, z, ry)); return out;
}

export const seilMat = new THREE.LineBasicMaterial({ color: 0x3d4347, transparent: true, opacity: 0.6, depthWrite: false });
export class Freileitungen {
  readonly seile: THREE.LineSegments;
  private masten = MASTEN.map(([a, x, z, y, h, ry]) => teil(MASTFORM[a].name, x, y, z, ry, h / MASTFORM[a].h)); private fern = this.masten.map((s) => ({ ...s, model: s.model + '-fern' })); private klein = geraete(); private wo = [NaN, NaN]; private nah: Special[] = [];
  constructor(scene: THREE.Object3D) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(seile(), 3)); g.computeBoundingSphere(); this.seile = new THREE.LineSegments(g, seilMat); this.seile.matrixAutoUpdate = false; scene.add(this.seile); }
  /** Was von hier aus zu sehen ist; neu gesucht wird erst nach 40 m. */
  update(px: number, pz: number): readonly Special[] {
    if (Math.hypot(px - this.wo[0], pz - this.wo[1]) < 40) return this.nah; this.wo = [px, pz]; const um = (r: number) => (s: Special) => Math.hypot(s.x - px, s.z - pz) < r;
    return this.nah = [...this.masten.filter(um(NAH)), ...this.fern.filter(um(WEIT)).filter((s) => !um(NAH)(s)), ...this.klein.filter(um(KLEIN))];
  }
}
