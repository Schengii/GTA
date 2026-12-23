/**
 * Karosserie-Netze aus einzelnen Bauteilen (Kennung aus `scripts/blender/autos.py`): Alle Teile eines Materials liegen in **einem** Netz,
 * die Bauteile sind Bereiche darin. So kostet ein heiler Wagen keinen Zeichenaufruf mehr, und trotzdem lässt sich jedes Teil entfernen.
 * Reihenfolge im Puffer: Grundfassung, Feinheiten (`+`, nur nah), Reste (`!`, erst nach dem Verlust sichtbar), Fernfassung (`~`).
 * Mittlere und ferne Fassung entstehen daraus beim ersten Gebrauch: Grundfassung im 3-cm-Raster bzw. grob mit eigenen Flächen (`farGeo.ts`).
 */
import * as THREE from 'three';
import { farGeometry } from './farGeo';

export type Tag = '' | '+' | '!' | '~';
export interface Range { part: string; tag: Tag; start: number; count: number }
export interface Shell { near: THREE.BufferGeometry; ranges: Range[]; total: number }
export interface Piece { g: THREE.BufferGeometry; part?: string }

const ORDER: Tag[] = ['', '+', '!', '~'];
export function splitPart(id = ''): { part: string; tag: Tag } {
  const c = id.slice(-1);
  return c === '+' || c === '!' || c === '~' ? { part: id.slice(0, -1), tag: c } : { part: id, tag: '' };
}

/** Teile, die an einem anderen hängen: Fällt die Tür ab, gehen Scheibe und Spiegel mit. */
const HOST: Record<string, string> = { winL: 'doorL', mirrorL: 'doorL', winR: 'doorR', mirrorR: 'doorR' };
export const hostOf = (part: string): string | undefined => HOST[part];

/** Punkte aneinanderhängen (nicht indizierte Netze mit gleichen Attributen). */
export function concat(list: THREE.BufferGeometry[], names: string[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), n = list.reduce((s, g) => s + g.attributes.position.count, 0);
  for (const name of names) {
    const size = list[0].attributes[name].itemSize, arr = new Float32Array(n * size);
    let at = 0;
    for (const g of list) { const a = g.attributes[name]; arr.set(a.array as Float32Array, at); at += a.count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

/** Netz mit Bauteil-Bereichen bauen; ohne jede Kennung bleibt es ein gewöhnliches Netz mit einem einzigen Bereich. */
export function buildShell(pieces: Piece[]): Shell {
  const list = pieces.map((p) => ({ g: p.g, ...splitPart(p.part) })).sort((a, b) => ORDER.indexOf(a.tag) - ORDER.indexOf(b.tag));
  const near = concat(list.map((p) => p.g), ['position', 'normal', 'color'].filter((n) => pieces[0].g.attributes[n]));
  const ranges: Range[] = [], end = { '': 0, '+': 0, '!': 0, '~': 0 };
  let at = 0;
  for (const p of list) {
    const count = p.g.attributes.position.count, last = ranges[ranges.length - 1];
    if (last && last.part === p.part && last.tag === p.tag) last.count += count;
    else ranges.push({ part: p.part, tag: p.tag, start: at, count });
    end[p.tag] = at += count;
  }
  const fine = Math.max(end[''], end['+']), shell: Shell = { near, ranges, total: at };
  if (fine < at) near.setDrawRange(0, fine);
  near.userData.shell = shell;
  return shell;
}

export const shellOf = (g: THREE.BufferGeometry): Shell | undefined => g.userData.shell as Shell | undefined;

/** Ausgewählte Bereiche als eigenes Netz. */
export function slice(shell: Shell, want: (r: Range) => boolean): THREE.BufferGeometry | null {
  const keep = shell.ranges.filter(want), n = keep.reduce((s, r) => s + r.count, 0);
  if (!n) return null;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(shell.near.attributes)) {
    const size = a.itemSize, arr = new Float32Array(n * size);
    let at = 0;
    for (const r of keep) { arr.set((a.array as Float32Array).subarray(r.start * size, (r.start + r.count) * size), at); at += r.count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

/** Rasterweite der mittleren Fassung (m): ab rund 24 m unter einem Bildpunkt, dünne Fugen und Drähte entfallen. */
export const MID_CELL = 0.03;
const midCache = new WeakMap<Shell, THREE.BufferGeometry>();
/** Mittlere Fassung: ohne Feinheiten, kleinste Rundungen zusammengelegt. */
export function midShell(shell: Shell, lift: number): THREE.BufferGeometry {
  let g = midCache.get(shell);
  if (g) return g;
  const base = slice(shell, (r) => r.tag === '') ?? shell.near;
  g = farGeometry(base, lift, MID_CELL);
  g.userData.shell = shell;
  midCache.set(shell, g);
  return g;
}

const farSrc = new WeakMap<Shell, THREE.BufferGeometry>();
/** Grobe Fassung für die Ferne: Grundfassung und die eigens dafür gebauten Flächen (`~`), ohne Feinheiten und Reste. */
export function farShell(shell: Shell, lift: number): THREE.BufferGeometry {
  let src = farSrc.get(shell);
  if (!src) farSrc.set(shell, src = shell.ranges.length > 1 ? slice(shell, (r) => r.tag === '' || r.tag === '~') ?? shell.near : shell.near);
  const far = farGeometry(src, lift);
  far.userData.shell = shell; // Rückweg zur nahen Fassung
  return far;
}
