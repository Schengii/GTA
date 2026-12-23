import * as THREE from 'three';

/** Rasterweite der Fernstufe (m): in 70 m Abstand rund zwei Bildpunkte. */
const CELL = 0.15;
/** Kleinere Netze lohnen die zweite Fassung nicht. */
const MIN_TRIS = 120;
const cache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Grobe Fassung eines Fahrzeugteils für die Ferne: Ecken im selben Rasterfeld fallen zusammen, Dreiecke ohne Fläche (Fugen,
 * Griffe, Nieten, Rundungen) entfallen. `lift` hebt Flicken (Leuchten, Streifen) an, weil ihr Abstand zur Haut im Raster verloren geht.
 * `size`: Rasterweite (Tiere feiner); je Geometrie zählt der erste Aufruf.
 */
export function farGeometry(src: THREE.BufferGeometry, lift = 0, size = CELL): THREE.BufferGeometry {
  const hit = cache.get(src);
  if (hit) return hit;
  const g = src.index ? src.toNonIndexed() : src, p = g.attributes.position, n = g.attributes.normal, cnt = p.count;
  if (cnt / 3 < MIN_TRIS || !n) { cache.set(src, src); return src; }
  const ids = new Map<number, number>(), cell = new Int32Array(cnt), sum: number[] = [];
  for (let i = 0; i < cnt; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = ((Math.round(x / size) + 4096) * 16384 + Math.round(y / size) + 4096) * 16384 + Math.round(z / size) + 4096;
    let c = ids.get(k);
    if (c === undefined) { c = ids.size; ids.set(k, c); sum.push(0, 0, 0, 0); }
    cell[i] = c; sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
  }
  const keep: number[] = [], seen = new Set<string>();
  for (let i = 0; i < cnt; i += 3) {
    const a = cell[i], b = cell[i + 1], c = cell[i + 2];
    if (a === b || b === c || a === c) continue;
    const m = Math.min(a, b, c), key = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`; // gleicher Umlauf = deckungsgleich
    if (seen.has(key)) continue;
    seen.add(key); keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const s = attr.itemSize, arr = new Float32Array(keep.length * s);
    keep.forEach((v, o) => {
      for (let k = 0; k < s; k++) arr[o * s + k] = name === 'position' ? sum[cell[v] * 4 + k] / sum[cell[v] * 4 + 3] + n.getComponent(v, k) * lift : attr.getComponent(v, k);
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  cache.set(src, out); cache.set(out, out);
  return out;
}
