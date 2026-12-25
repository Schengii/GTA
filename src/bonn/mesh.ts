/** Sammelt Dreiecke für ein Netz (reine Zahlen, läuft im Hintergrund). Jede Eigenschaft hat `size` Zahlen je Punkt. */
import earcut from 'three/src/extras/lib/earcut.js';

export interface GeoAttr { array: Float32Array | Uint8Array | Int8Array; size: number; normalized: boolean }
export interface Geo { attrs: Record<string, GeoAttr>; index: Uint32Array }
type Kind = 'f' | 'u8' | 'u8n' | 'i8n';

export class MeshOut {
  private lists: number[][]; private names: string[]; private kinds: [Kind, number][];
  readonly idx: number[] = []; n = 0;
  /** `layout`: Name → [Art, Zahlen je Punkt]; `position` (f, 3) und `normal` (i8n, 3) sind immer dabei. */
  constructor(layout: Record<string, [Kind, number]>) {
    const all: Record<string, [Kind, number]> = { position: ['f', 3], normal: ['i8n', 3], ...layout };
    this.names = Object.keys(all); this.kinds = Object.values(all); this.lists = this.names.map(() => []);
  }
  /** Punkt anlegen; `v` = alle Werte hintereinander in der Reihenfolge des Aufbaus (Farben und Kennzahlen 0–255, Normalen −1…1). */
  vert(...v: number[]): number {
    let o = 0; for (let a = 0; a < this.lists.length; a++) { const l = this.lists[a], s = this.kinds[a][1]; for (let i = 0; i < s; i++) l.push(v[o++]); }
    return this.n++;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  done(): Geo {
    const attrs: Geo['attrs'] = {};
    this.names.forEach((name, a) => {
      const [k, size] = this.kinds[a], l = this.lists[a];
      if (k === 'f') { const f = new Float32Array(l.length); for (let i = 0; i < l.length; i++) f[i] = l[i]; attrs[name] = { array: f, size, normalized: false }; return; }
      if (k === 'i8n') { // auf vier Bytes je Punkt auffüllen (Grafikkarten lesen sonst langsam)
        const n = l.length / size, b = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) b[i * 4 + j] = Math.max(-127, Math.min(127, Math.round(l[i * size + j] * 127)));
        // Ohne Richtung (doppelte Punkte einer Linie) teilt der Shader durch null, und ein einziges Pixel färbt über das Leuchten den halben Bildschirm schwarz
        if (name === 'normal') for (let i = 0; i < b.length; i += 4) if (!b[i] && !b[i + 1] && !b[i + 2]) b[i + 1] = 127;
        attrs[name] = { array: b, size: 4, normalized: true }; return;
      }
      const n = l.length / size, w = size === 3 ? 4 : size, b = new Uint8Array(n * w); for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) b[i * w + j] = Math.max(0, Math.min(255, Math.round(l[i * size + j])));
      attrs[name] = { array: b, size: w, normalized: k === 'u8n' };
    });
    return { attrs, index: Uint32Array.from(this.idx) };
  }
}

/** Zerlegt ein Vieleck (Außenring, Löcher; flache Listen mit `dim` Zahlen je Punkt, die ersten beiden zählen) in Dreiecke. */
export function triangulate(rings: readonly (readonly number[])[], dim = 2): { pts: number[]; tris: number[] } {
  const pts: number[] = [], holes: number[] = [];
  rings.forEach((r, i) => { if (i) holes.push(pts.length / dim); for (const v of r) pts.push(v); });
  return { pts, tris: earcut(pts, holes, dim) };
}
/** Konvexes Vieleck [x, z, …] an einer achsparallelen Geraden abschneiden (`ax` 0 = x, 1 = z); `keep` +1 behält Werte ≥ `at`. */
export function clipHalf(p: readonly number[], ax: 0 | 1, at: number, keep: 1 | -1): number[] {
  const o: number[] = [], n = p.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, a = (p[i + ax] - at) * keep, b = (p[j + ax] - at) * keep;
    if (a >= 0) o.push(p[i], p[i + 1]);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); o.push(ax === 0 ? at : p[i] + (p[j] - p[i]) * t, ax === 1 ? at : p[i + 1] + (p[j + 1] - p[i + 1]) * t); }
  }
  return o;
}
/** Doppelte Fläche mit Vorzeichen (x nach rechts, z nach unten). */
export function area2(p: readonly number[]): number { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s; }
