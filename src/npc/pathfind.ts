/** Grobe Wegfindung (A* auf einem Raster) für Fahrzeuge im Gelände. Rein, ohne Welt: `blocked(x, z, px, pz)` sagt, ob die Fahrt von (x, z) nach (px, pz) unmöglich ist. */
export interface Pt { x: number; z: number }

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function findPath(
  sx: number, sz: number, tx: number, tz: number,
  blocked: (x: number, z: number, px: number, pz: number) => boolean,
  cell = 24, margin = 240, maxNodes = 4000,
): Pt[] | null {
  const minX = Math.min(sx, tx) - margin, minZ = Math.min(sz, tz) - margin;
  const w = Math.ceil((Math.abs(sx - tx) + 2 * margin) / cell), h = Math.ceil((Math.abs(sz - tz) + 2 * margin) / cell);
  const cx = (i: number) => minX + (i + 0.5) * cell, cz = (j: number) => minZ + (j + 0.5) * cell;
  const idx = (i: number, j: number) => j * w + i;
  const si = Math.min(w - 1, Math.max(0, Math.floor((sx - minX) / cell))), sj = Math.min(h - 1, Math.max(0, Math.floor((sz - minZ) / cell)));
  const ti = Math.min(w - 1, Math.max(0, Math.floor((tx - minX) / cell))), tj = Math.min(h - 1, Math.max(0, Math.floor((tz - minZ) / cell)));
  const g = new Float32Array(w * h).fill(Infinity), from = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h);
  const open: number[] = [idx(si, sj)];
  g[idx(si, sj)] = 0;
  const f = (n: number) => g[n] + Math.hypot(cx(n % w) - tx, cz(Math.floor(n / w)) - tz);
  let visited = 0;
  while (open.length && visited++ < maxNodes) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f(open[k]) < f(open[bi])) bi = k;
    const n = open.splice(bi, 1)[0];
    if (done[n]) continue;
    done[n] = 1;
    const ni = n % w, nj = Math.floor(n / w);
    if (ni === ti && nj === tj) {
      const path: Pt[] = [];
      for (let m = n; m !== -1 && m !== idx(si, sj); m = from[m]) path.push({ x: cx(m % w), z: cz(Math.floor(m / w)) });
      path.reverse();
      path.push({ x: tx, z: tz });
      return path;
    }
    for (const [di, dj] of DIRS) {
      const i = ni + di, j = nj + dj;
      if (i < 0 || j < 0 || i >= w || j >= h) continue;
      const m = idx(i, j);
      if (done[m]) continue;
      if (blocked(cx(ni), cz(nj), cx(i), cz(j))) continue;
      const ng = g[n] + Math.hypot(di, dj) * cell;
      if (ng < g[m]) { g[m] = ng; from[m] = n; open.push(m); }
    }
  }
  return null;
}
