/** Rasterkarte der ganzen Gegend (0,5 m je Zelle, ein Byte): schnelle Fragen wie „Straßenland?“, „Haus?“, „Wasser?“. Liegt in geteiltem Speicher für alle Rechenprozesse. */
export const CELL = 0.5;
export const BIT = { strasse: 1, haus: 2, wasser: 4, wald: 8, gruen: 16, fahrbahn: 32, bahn: 64, dach: 128 };

export class Raster {
  constructor(box, shared) {
    [this.x0, this.z0, this.x1, this.z1] = box;
    this.w = Math.ceil((this.x1 - this.x0) / CELL); this.h = Math.ceil((this.z1 - this.z0) / CELL);
    this.shared = shared ?? new SharedArrayBuffer(this.w * this.h); this.d = new Uint8Array(this.shared);
  }
  at(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.d[j * this.w + i]; }
  /** Vieleck (Ringe, gerade-ungerade-Regel) mit einem Bit füllen. */
  fill(rings, bit) {
    let a = Infinity, b = -Infinity; for (const r of rings) for (const p of r) { if (p[1] < a) a = p[1]; if (p[1] > b) b = p[1]; }
    const j0 = Math.max(0, Math.floor((a - this.z0) / CELL)), j1 = Math.min(this.h - 1, Math.ceil((b - this.z0) / CELL)); if (j1 < j0) return;
    const zeilen = Array.from({ length: j1 - j0 + 1 }, () => []); // Schnittstellen je Zeile, Kante für Kante gesammelt: Große Flächen haben Tausende Kanten, von denen jede nur wenige Zeilen kreuzt
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
      const [ax, az] = r[i], [bx, bz] = r[k]; if (az === bz) continue; const m0 = Math.max(j0, Math.floor((Math.min(az, bz) - this.z0) / CELL - 0.5) - 1), m1 = Math.min(j1, Math.ceil((Math.max(az, bz) - this.z0) / CELL - 0.5) + 1);
      for (let j = m0; j <= m1; j++) { const z = this.z0 + (j + 0.5) * CELL; if ((az > z) !== (bz > z)) zeilen[j - j0].push(ax + ((bx - ax) * (z - az)) / (bz - az)); }
    }
    for (let j = j0; j <= j1; j++) {
      const xs = zeilen[j - j0].sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const i0 = Math.max(0, Math.ceil((xs[i] - this.x0) / CELL - 0.5)), i1 = Math.min(this.w - 1, Math.floor((xs[i + 1] - this.x0) / CELL - 0.5));
        for (let q = j * this.w + i0; q <= j * this.w + i1; q++) this.d[q] |= bit;
      }
    }
  }
  /** Strecke ab (x, z) in Richtung (dx, dz) bis `test(Bits)` wahr ist; `max`, wenn nichts kommt. */
  ray(x, z, dx, dz, max, test) { for (let t = 0; t <= max; t += 0.25) if (test(this.at(x + dx * t, z + dz * t))) return t; return max; }
}
