/** Wände, Möbel und Kamera begehbarer Bauten, rein: aus Umriss, Hindernissen und Bodenhöhe im Maß des Modells (`muensterplan.ts`, `hallenplan.ts`). */
export type P2 = readonly [number, number];
export interface Kasten { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
export const kasten = (x0: number, x1: number, z0: number, z1: number, y1: number, y0 = 0): Kasten => ({ x0, x1, z0, z1, y0, y1 });
export function drin(ring: readonly P2[], x: number, z: number) { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) on = !on; return on; }
export const rampe = (v: number, a: number, b: number, ya: number, yb: number) => ya + (yb - ya) * Math.max(0, Math.min(1, (v - a) / (b - a)));

/** Wand oder Geländer auf einer von mehreren Ebenen: hält in der Höhe von `y0` bis `y1`; `frei`: Man sieht darüber und hindurch. */
export interface Strecke { a: P2; b: P2; y0: number; y1: number; frei?: boolean }
/** Bau mit mehreren Ebenen: zusätzliche Wände und alle Bodenhöhen an einer Stelle. */
export interface Ebenen { strecken: readonly Strecke[]; hoehen(x: number, z: number): number[] }

/** Baut die Abfragen; `offen`: Stücke des Umrisses (ab Ecke i), die eine offene Tür sind. */
export function raumplan(umriss: readonly P2[], offen: (i: number) => boolean, hindernisse: readonly Kasten[], boden: (x: number, z: number, y?: number) => number | null, ebenen?: Ebenen) {
  /** Schiebt einen Kreis aus Wänden und Möbeln; null = steht frei, undefined = nicht in der Halle. */
  function stoss(x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined {
    if (!drin(umriss, x, z)) return undefined; let nx = x, nz = z, weg = false;
    for (let lauf = 0; lauf < 3; lauf++) {
      let neu = false;
      for (const k of hindernisse) { if (y > k.y1 - 0.5 || y < k.y0 - 1.6) continue;
        const qx = Math.max(k.x0, Math.min(k.x1, nx)), qz = Math.max(k.z0, Math.min(k.z1, nz)), dx = nx - qx, dz = nz - qz, d = Math.hypot(dx, dz); if (d >= r) continue; neu = weg = true;
        if (d > 1e-6) { nx = qx + (dx / d) * r; nz = qz + (dz / d) * r; continue; }
        const l = nx - k.x0, re = k.x1 - nx, o = nz - k.z0, u = k.z1 - nz, m = Math.min(l, re, o, u); if (m === l) nx = k.x0 - r; else if (m === re) nx = k.x1 + r; else if (m === o) nz = k.z0 - r; else nz = k.z1 + r;
      }
      for (let i = 0; i < umriss.length; i++) { if (offen(i)) continue;
        const [ax, az] = umriss[i], [bx, bz] = umriss[(i + 1) % umriss.length], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1, s = Math.max(0, Math.min(1, ((nx - ax) * ux + (nz - az) * uz) / l2)), dx = nx - ax - ux * s, dz = nz - az - uz * s, d = Math.hypot(dx, dz);
        if (d < r && d > 1e-6) { nx += (dx / d) * (r - d); nz += (dz / d) * (r - d); neu = weg = true; }
      }
      if (ebenen) for (const q of ebenen.strecken) { if (y > q.y1 - 0.5 || y < q.y0 - 1.6) continue; const ux = q.b[0] - q.a[0], uz = q.b[1] - q.a[1], l2 = ux * ux + uz * uz || 1, s = Math.max(0, Math.min(1, ((nx - q.a[0]) * ux + (nz - q.a[1]) * uz) / l2)), dx = nx - q.a[0] - ux * s, dz = nz - q.a[1] - uz * s, d = Math.hypot(dx, dz); if (d < r && d > 1e-6) { nx += (dx / d) * (r - d); nz += (dz / d) * (r - d); neu = weg = true; } }
      if (!neu) break;
    }
    return weg ? { x: nx, z: nz } : null;
  }
  
  /** Erster Treffer eines Strahls (Kamera, Kugeln) an Wand, Möbel oder Boden; null = keiner bis `max` oder Start außerhalb. */
  function strahl(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    if (!drin(umriss, ox, oz)) return null; let best = max, da = false; const nimm = (s: number) => { if (s >= 0 && s < best) { best = s; da = true; } };
    for (let i = 0; i < umriss.length; i++) { if (offen(i)) continue; const [ax, az] = umriss[i], [bx, bz] = umriss[(i + 1) % umriss.length], ux = bx - ax, uz = bz - az, n = dx * uz - dz * ux; if (Math.abs(n) < 1e-9) continue; const s = ((ax - ox) * uz - (az - oz) * ux) / n, v = ((ax - ox) * dz - (az - oz) * dx) / n; if (v >= 0 && v <= 1) nimm(s); }
    for (const k of hindernisse) { let a = 0, b = best; for (const [o, d, lo, hi] of [[ox, dx, k.x0, k.x1], [oy, dy, k.y0, k.y1], [oz, dz, k.z0, k.z1]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { a = 1; b = 0; } continue; } const p = (lo - o) / d, q = (hi - o) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } if (a <= b && a > 0) nimm(a); }
    if (ebenen) {
      for (const q of ebenen.strecken) { if (q.frei) continue; const ux = q.b[0] - q.a[0], uz = q.b[1] - q.a[1], n = dx * uz - dz * ux; if (Math.abs(n) < 1e-9) continue; const s = ((q.a[0] - ox) * uz - (q.a[1] - oz) * ux) / n, v = ((q.a[0] - ox) * dz - (q.a[1] - oz) * dx) / n, h = oy + dy * s; if (v >= 0 && v <= 1 && h > q.y0 && h < q.y1) nimm(s); }
      for (let s = 0.3; s < best; s += 0.3) { const h = oy + dy * s, vor = h - dy * 0.3; if (ebenen.hoehen(ox + dx * s, oz + dz * s).some((e) => (vor > e && h <= e) || (vor < e && h >= e))) { nimm(s); break; } }
    } else if (dy < -1e-6) for (let s = 0.4; s < best; s += 0.4) { const h = boden(ox + dx * s, oz + dz * s); if (h !== null && oy + dy * s < h) { nimm(s); break; } }
    return da ? best : null;
  }
  return { stoss, strahl };
}
