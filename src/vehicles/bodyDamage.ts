/**
 * Sichtbarer Schaden eines Fahrzeugs: abgefallene Bauteile, Beulen und Einschüsse. Rechnet nur, wenn etwas passiert:
 * Ein beschädigter Wagen bekommt eigene Netze mit verschobenen Punkten und ohne die verlorenen Teile, alle anderen teilen sich ihre.
 * Koordinaten sind die des Fahrzeugs (x links, y oben, z vorn).
 */
import * as THREE from 'three';
import { concat, hostOf, shellOf, slice, type Range, type Shell } from './bodyShell';

/** Eindruck: Mitte, Stoßrichtung (waagerecht), Tiefe, Ausdehnung längs zur Wand, senkrecht und in Stoßrichtung. */
export interface Dent { x: number; y: number; z: number; nx: number; nz: number; depth: number; side: number; up: number; into: number }
export interface Hole { x: number; y: number; z: number; nx: number; ny: number; nz: number; glass: boolean; part: string; spin: number }
/** Verlorenes Teil: `x, y, z` Lage am Fahrzeug, `dx, dz` Richtung, in die es fliegt; `wheel` Nummer des Rades. */
export interface Lost { part: string; x: number; y: number; z: number; dx: number; dz: number; wheel?: number }
export interface BodyHit { t: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; part: string; mesh: THREE.Mesh | null; wheel?: number; tire?: boolean }

export const MAX_DENTS = 10, MAX_HOLES = 40;
/** Belastung (Summe aus `strikeLoad` mal Nähe), ab der ein Teil bricht oder abfällt. */
export const LIMIT: Record<string, number> = { mirror: 3, head: 6, tail: 7, cap: 8, win: 11, winB: 15, winF: 22, bumper: 15, tire: 20, door: 23, gate: 26, hood: 25, trunk: 25, wheel: 36 };
/** So viele Schüsse hält eine Scheibe: Frontscheiben sind verklebt, Seitenscheiben zerspringen sofort beim zweiten Treffer. */
export const GLASS_SHOTS: Record<string, number> = { winF: 7, winB: 3 };
export const limitOf = (part: string) => LIMIT[part] ?? LIMIT[part.replace(/(LB|RB|[LRF])$/, '')] ?? Infinity;
/** Belastung aus der Aufprallgeschwindigkeit (m/s). */
export const strikeLoad = (power: number) => Math.max(0, power - 4) * 1.5;
/** Beulentiefe (m) aus der Belastung. */
export const dentDepth = (load: number) => Math.min(0.36, load * 0.0135);

const isGone = (gone: ReadonlySet<string>, part: string) => gone.has(part) || (!!hostOf(part) && gone.has(hostOf(part)!));
/** Ist der Bereich zu sehen? Reste erst, wenn das Teil selbst fehlt, aber noch etwas da ist, woran sie hängen. */
export function shows(r: Range, gone: ReadonlySet<string>): boolean {
  if (r.tag === '~') return false;
  if (r.tag === '!') return gone.has(r.part) && !(hostOf(r.part) && gone.has(hostOf(r.part)!));
  return !isGone(gone, r.part);
}

export interface Hood { z0: number; z1: number; y: number; half: number }

/** Verschiebt den Punkt `p` nach allen Beulen und kippt die Normale `n` passend mit; `hood`: Bei einem Frontschaden wirft sich die Haube auf. */
export function deform(p: THREE.Vector3, n: THREE.Vector3 | null, dents: readonly Dent[], hood: Hood | null) {
  const { x, y, z } = p;
  let front = 0;
  for (const d of dents) {
    if (d.nz < -0.7) front += d.depth;
    const ox = x - d.x, oy = y - d.y, oz = z - d.z, a = ox * d.nz - oz * d.nx, b = ox * d.nx + oz * d.nz;
    const q = (a / d.side) ** 2 + (oy / d.up) ** 2 + (b / d.into) ** 2;
    if (q >= 1) continue;
    const f = (1 - q) ** 2 * d.depth * (1 + 0.4 * Math.sin(x * 13 + z * 7 + 1) * Math.sin(y * 17 + x * 5 - z * 4)); // knittert statt glatt nachzugeben
    p.x += d.nx * f; p.z += d.nz * f;
    if (!n) continue;
    const g = -4 * (1 - q) * d.depth * (d.nx * n.x + d.nz * n.z), ga = g * a / d.side ** 2, gb = g * b / d.into ** 2;
    n.x -= ga * d.nz + gb * d.nx; n.z -= -ga * d.nx + gb * d.nz; n.y -= g * oy / d.up ** 2;
  }
  if (hood && front > 0.08 && z > hood.z0 && y > hood.y) {
    const s = Math.min(1, (z - hood.z0) / (hood.z1 - hood.z0)), amp = Math.min(0.15, (front - 0.08) * 0.8), u = x / hood.half, w = Math.max(0, 1 - u * u * 1.4);
    p.y += amp * Math.sin(s * Math.PI) * w;
    if (n) n.z -= amp * Math.PI / (hood.z1 - hood.z0) * Math.cos(s * Math.PI) * w * n.y;
  }
  if (n && n.lengthSq() !== 1) n.normalize();
}

interface Anchor { x: number; z: number; y: number; hx: number; hz: number }
const anchorCache = new WeakMap<Shell, Map<string, Anchor>>();
/** Lage und Ausdehnung der Bauteile (Grundfassung) aus den Netzen eines Wagens. */
function anchors(shells: Shell[]): Map<string, Anchor> {
  const hit = shells[0] && anchorCache.get(shells[0]);
  if (hit) return hit;
  const box = new Map<string, THREE.Box3>(), v = new THREE.Vector3();
  for (const s of shells) for (const r of s.ranges) {
    if (!r.part || r.tag !== '') continue;
    let b = box.get(r.part);
    if (!b) box.set(r.part, b = new THREE.Box3());
    for (let i = r.start; i < r.start + r.count; i++) b.expandByPoint(v.fromBufferAttribute(s.near.attributes.position as THREE.BufferAttribute, i));
  }
  const out = new Map<string, Anchor>();
  for (const [k, b] of box) out.set(k, { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2, hx: (b.max.x - b.min.x) / 2, hz: (b.max.z - b.min.z) / 2 });
  if (shells[0]) anchorCache.set(shells[0], out);
  return out;
}

/** Netz ohne die offenen Türen bzw. die Netze einer Tür, je Karosserie und Tür einmal gebaut und geteilt (heiler Wagen). */
const doorCache = new WeakMap<Shell, Map<string, THREE.BufferGeometry | null>>();
function cachedCut(shell: Shell, key: string, cut: () => THREE.BufferGeometry | null) {
  let m = doorCache.get(shell);
  if (!m) doorCache.set(shell, m = new Map());
  let g = m.get(key);
  if (g === undefined) m.set(key, g = cut());
  return g;
}

export class BodyDamage {
  readonly gone = new Set<string>();
  readonly holes: Hole[] = [];
  readonly dents: Dent[] = [];
  private load = new Map<string, number>();
  private shots = new Map<string, number>();
  /** Netze stimmen nicht mehr mit dem Schaden überein (in der Ferne wird nicht gerechnet). */
  dirty = false;
  /** Offene Türen (`doorL`, `gateL`, `gateR`): Ihre Teile zeichnet das Türgelenk. */
  readonly open = new Set<string>();
  get ajar() { return this.open.size > 0; }
  constructor(readonly meshes: THREE.Mesh[], private hood: Hood | null) {}

  get shells() { return this.meshes.map((m) => shellOf(m.geometry)).filter((s): s is Shell => !!s); }
  get parts() { return anchors(this.shells); }
  has(part: string) { return this.parts.has(part) && !isGone(this.gone, part); }
  get damaged() { return this.gone.size > 0 || this.dents.length > 0; }

  /** Teil abnehmen; `false`, wenn es fehlt oder schon weg ist. */
  drop(part: string, dx = 0, dz = 0): Lost | null {
    if (!this.has(part)) return null;
    this.gone.add(part);
    this.dirty = true;
    const a = this.parts.get(part)!, side = Math.abs(dx) + Math.abs(dz) > 0.01;
    return { part, x: a.x, y: a.y, z: a.z, dx: side ? dx : Math.sign(a.x) * (Math.abs(a.x) > 0.4 ? 1 : 0), dz: side ? dz : Math.abs(a.x) > 0.4 ? 0 : Math.sign(a.z) };
  }

  /** Stoß am Punkt (x, z) mit Richtung (nx, nz) in den Wagen hinein: Beule, Belastung der nahen Teile. Liefert, was dabei abfällt. */
  strike(x: number, z: number, nx: number, nz: number, power: number): Lost[] {
    const load = strikeLoad(power), out: Lost[] = [];
    if (load <= 0) return out;
    const side = Math.abs(nx) > Math.abs(nz), depth = dentDepth(load), reach = 0.5 + load * 0.045; // harte Schläge reichen weiter
    if (depth > 0.015) this.addDent({ x, y: 0.62, z, nx, nz, depth, side: side ? 0.75 : 0.95, up: 0.62, into: 0.85 });
    for (const [part, a] of this.parts) {
      if (!this.has(part)) continue;
      const d = Math.hypot(Math.max(0, Math.abs(x - a.x) - a.hx), Math.max(0, Math.abs(z - a.z) - a.hz)), glass = part.startsWith('win');
      let w = Math.max(0, 1 - d / reach);
      if (glass) w = Math.max(w * 0.9, 0.3); // der Schlag läuft durch die ganze Karosserie
      if (side && (part === 'hood' || part === 'trunk')) w *= 0.5;
      if (!side && part.startsWith('door')) w = 0;
      if (w > 0 && this.stress(part, load * w)) { const l = this.drop(part, -nx, -nz); if (l) out.push(l); }
    }
    return out;
  }
  /** Belastung sammeln; `true`, sobald die Grenze erreicht ist. */
  stress(part: string, amount: number) {
    const s = (this.load.get(part) ?? 0) + amount;
    this.load.set(part, s);
    return s >= limitOf(part);
  }
  private addDent(d: Dent) {
    const near = this.dents.find((o) => Math.hypot(o.x - d.x, o.z - d.z) < 0.45 && o.nx * d.nx + o.nz * d.nz > 0.7);
    if (near) near.depth = Math.min(0.42, near.depth + d.depth * 0.6);
    else {
      if (this.dents.length >= MAX_DENTS) this.dents.splice(this.dents.reduce((m, o, i, a) => (o.depth < a[m].depth ? i : m), 0), 1);
      this.dents.push(d);
    }
    this.dirty = true;
  }

  /** Einschuss: Leuchten und Spiegel brechen, Scheiben bekommen Löcher und zerspringen, Blech behält das Loch. */
  shot(h: BodyHit): Lost | null {
    const p = h.part, glass = p.startsWith('win');
    if (/^(head|tail|mirror)/.test(p)) return this.drop(p, h.nx, h.nz);
    if (glass) {
      const n = (this.shots.get(p) ?? 0) + 1;
      this.shots.set(p, n);
      if (n >= (GLASS_SHOTS[p] ?? 2)) return this.drop(p, h.nx, h.nz);
    }
    const mat = h.mesh?.material as THREE.Material | undefined;
    this.holes.push({ x: h.x, y: h.y, z: h.z, nx: h.nx, ny: h.ny, nz: h.nz, glass: glass || !!mat?.transparent, part: p, spin: (h.x * 37 + h.y * 91 + h.z * 53) % 6.283 });
    if (this.holes.length > MAX_HOLES) this.holes.shift();
    return null;
  }
  /** Löcher, die noch zu sehen sind (ihr Teil sitzt noch am Wagen und wird nicht vom Türgelenk gezeichnet). */
  visibleHoles() { return this.holes.filter((h) => !isGone(this.gone, h.part) && !isGone(this.open, h.part)); }

  /** Netze an den Schaden anpassen. */
  refresh() {
    this.dirty = false;
    const gone = this.ajar ? new Set([...this.gone, ...this.open]) : this.gone;
    for (const m of this.meshes) {
      const shell = shellOf(m.geometry);
      if (!shell) continue;
      if (m.userData.ownGeo) { m.geometry.dispose(); m.userData.ownGeo = false; }
      if (!this.damaged) { m.geometry = this.ajar ? ajarGeometry(shell, this.open) : shell.near; continue; }
      const g = slice(shell, (r) => shows(r, gone)) ?? new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
      this.bend(g);
      g.userData.shell = shell;
      m.geometry = g;
      m.userData.ownGeo = true;
    }
  }
  /** Zurück auf die geteilten Netze (Fernfassung, Reparatur); die eigenen werden frei. */
  release() {
    for (const m of this.meshes) {
      const shell = shellOf(m.geometry);
      if (!shell) continue;
      if (m.userData.ownGeo) { m.geometry.dispose(); m.userData.ownGeo = false; }
      m.geometry = shell.near;
    }
    this.dirty = this.damaged || this.ajar;
  }
  bend(g: THREE.BufferGeometry) {
    if (!this.dents.length) return g;
    const pos = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array, p = new THREE.Vector3(), n = new THREE.Vector3();
    /** Quader um alle Beulen (und die Haube): Dreiecke außerhalb bleiben, wie sie sind. */
    const box = new THREE.Box3();
    for (const d of this.dents) { const r = Math.max(d.side, d.into); box.expandByPoint(p.set(d.x - r, d.y - d.up, d.z - r)).expandByPoint(p.set(d.x + r, d.y + d.up, d.z + r)); }
    if (this.hood && this.dents.some((d) => d.nz < -0.7)) box.expandByPoint(p.set(-this.hood.half, this.hood.y, this.hood.z0)).expandByPoint(p.set(this.hood.half, this.hood.y + 0.4, this.hood.z1));
    const { min, max } = box;
    for (let t = 0; t < pos.length; t += 9) {
      if (Math.max(pos[t], pos[t + 3], pos[t + 6]) < min.x || Math.min(pos[t], pos[t + 3], pos[t + 6]) > max.x || Math.max(pos[t + 2], pos[t + 5], pos[t + 8]) < min.z || Math.min(pos[t + 2], pos[t + 5], pos[t + 8]) > max.z || Math.min(pos[t + 1], pos[t + 4], pos[t + 7]) > max.y) continue;
      let moved = 0;
      for (let i = t; i < t + 9; i += 3) {
        p.set(pos[i], pos[i + 1], pos[i + 2]); n.set(nor[i], nor[i + 1], nor[i + 2]);
        deform(p, n, this.dents, this.hood);
        moved = Math.max(moved, Math.abs(p.x - pos[i]) + Math.abs(p.y - pos[i + 1]) + Math.abs(p.z - pos[i + 2]));
        pos[i] = p.x; pos[i + 1] = p.y; pos[i + 2] = p.z; nor[i] = n.x; nor[i + 1] = n.y; nor[i + 2] = n.z;
      }
      if (moved < 0.01) continue;
      // geknicktes Blech: Normalen zur Fläche des Dreiecks ziehen, damit die Kanten im Licht stehen
      p.set(pos[t + 3] - pos[t], pos[t + 4] - pos[t + 1], pos[t + 5] - pos[t + 2]).cross(n.set(pos[t + 6] - pos[t], pos[t + 7] - pos[t + 1], pos[t + 8] - pos[t + 2])).normalize();
      const k = Math.min(0.7, moved * 9);
      for (let i = t; i < t + 9; i += 3) {
        n.set(nor[i], nor[i + 1], nor[i + 2]);
        n.addScaledVector(p, k * (n.dot(p) < 0 ? -1 : 1)).normalize();
        nor[i] = n.x; nor[i + 1] = n.y; nor[i + 2] = n.z;
      }
    }
    return g;
  }
  repair() {
    this.gone.clear(); this.load.clear(); this.shots.clear(); this.holes.length = 0; this.dents.length = 0;
    this.release();
    if (this.ajar) this.refresh();
  }

  /** Ein Bauteil samt allem, was daran hängt, als ein Netz mit Farbe je Punkt; `color` nennt die Farbe eines Materials (`null`: Punktfarben). */
  extract(part: string, color: (m: THREE.Material) => THREE.Color | null): THREE.BufferGeometry | null {
    const list: THREE.BufferGeometry[] = [];
    for (const m of this.meshes) {
      const shell = shellOf(m.geometry);
      // Anhängsel nur, wenn sie noch dran sind; das Teil selbst steht hier schon auf der Verlustliste
      const g = shell && slice(shell, (r) => (r.tag === '' || r.tag === '+') && (r.part === part || (hostOf(r.part) === part && !this.gone.has(r.part))));
      if (!g) continue;
      const c = color(m.material as THREE.Material);
      if (c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
      if (g.attributes.color) list.push(g);
    }
    return list.length ? this.bend(concat(list, ['position', 'normal', 'color'])) : null;
  }

  /** Teile einer Tür für ihr Gelenk: je Material ein Netz, am heilen Wagen geteilt. */
  doorMeshes(part: string): { mesh: THREE.Mesh; own: boolean }[] {
    const out: { mesh: THREE.Mesh; own: boolean }[] = [], plain = !this.damaged;
    for (const m of this.meshes) {
      const shell = shellOf(m.geometry);
      if (!shell) continue;
      const cut = () => slice(shell, (r) => (r.part === part || hostOf(r.part) === part) && shows(r, this.gone));
      const g = plain ? cachedCut(shell, part, cut) : cut();
      if (g && !plain) this.bend(g);
      if (!g || !m.visible) continue;
      const mesh = new THREE.Mesh(g, m.material);
      mesh.castShadow = m.castShadow;
      out.push({ mesh, own: !plain });
    }
    return out;
  }

  /** Erster Treffer eines Strahls (Fahrzeugkoordinaten) auf die sichtbaren Netze. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach = 12): BodyHit | null {
    let best: BodyHit | null = null, t = reach;
    for (const m of this.meshes) {
      const shell = shellOf(m.geometry);
      if (!shell || !m.visible) continue;
      const a = shell.near.attributes.position.array as Float32Array;
      for (const r of shell.ranges) {
        if (!shows(r, this.gone)) continue;
        for (let i = r.start * 3, e = i + r.count * 3; i < e; i += 9) { // Möller-Trumbore, beidseitig
          const e1x = a[i + 3] - a[i], e1y = a[i + 4] - a[i + 1], e1z = a[i + 5] - a[i + 2], e2x = a[i + 6] - a[i], e2y = a[i + 7] - a[i + 1], e2z = a[i + 8] - a[i + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
          if (det < 1e-9 && det > -1e-9) continue;
          const inv = 1 / det, tx = ox - a[i], ty = oy - a[i + 1], tz = oz - a[i + 2], u = (tx * px + ty * py + tz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const k = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (k <= 0 || k >= t) continue;
          t = k;
          let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
          const l = (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1) / Math.hypot(nx, ny, nz);
          nx *= l; ny *= l; nz *= l;
          best = { t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, nx, ny, nz, part: r.part, mesh: m };
        }
      }
    }
    return best;
  }
  /** Lage eines Lochs auf dem verbeulten Blech. */
  place(h: { x: number; y: number; z: number; nx: number; ny: number; nz: number }, p: THREE.Vector3, n: THREE.Vector3) { p.set(h.x, h.y, h.z); n.set(h.nx, h.ny, h.nz); deform(p, n, this.dents, this.hood); }
}

function ajarGeometry(shell: Shell, open: ReadonlySet<string>) {
  return cachedCut(shell, `-${[...open].sort()}`, () => {
    if (!shell.ranges.some((r) => isGone(open, r.part))) return shell.near;
    const g = slice(shell, (r) => shows(r, open)) ?? shell.near;
    if (g !== shell.near) g.userData.shell = shell;
    return g;
  })!;
}
