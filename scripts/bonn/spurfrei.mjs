/**
 * Hält die Fahrbahnen frei: Die Breite vieler Straßen ist geschätzt, deshalb stünden Bäume, Laternen und Zäune aus der Karte sonst am Rand auf dem
 * Asphalt und der Verkehr käme nicht durch. Punkte rücken an den Rand, Linien längs der Straße ebenso; was eine Straße quert, wird dort unterbrochen.
 */
import { RANK, isBridge, isTunnel } from './strassen.mjs';

/** `strassen`: Wege in der Nähe mit Breite `w`. */
export function spurfrei(strassen) {
  const seg = [], zelle = new Map(), Z = 12, key = (i, j) => i * 65536 + j; for (const w of strassen) { const k = RANK[w.t.highway]; if (k === undefined || k > 6 || isTunnel(w.t) || isBridge(w.t) || w.w < 2) continue; for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], dx = w.p[i][0] - ax, dz = w.p[i][1] - az, l = Math.hypot(dx, dz); if (l > 0.05) seg.push({ ax, az, dx: dx / l, dz: dz / l, l, h: w.w / 2 }); } }
  for (const s of seg) { const r = s.h + 1.5, bx = s.ax + s.dx * s.l, bz = s.az + s.dz * s.l; for (let i = Math.floor((Math.min(s.ax, bx) - r) / Z); i <= Math.floor((Math.max(s.ax, bx) + r) / Z); i++) for (let j = Math.floor((Math.min(s.az, bz) - r) / Z); j <= Math.floor((Math.max(s.az, bz) + r) / Z); j++) { const l = zelle.get(key(i, j)); if (l) l.push(s); else zelle.set(key(i, j), [s]); } }
  /** Stelle, die am weitesten in einer Fahrbahn liegt (`r` = Halbmesser des Dings); null = frei. */
  const tief = (x, z, r) => {
    let best = null; for (const s of zelle.get(key(Math.floor(x / Z), Math.floor(z / Z))) ?? []) { const t = (x - s.ax) * s.dx + (z - s.az) * s.dz, u = Math.max(0, Math.min(s.l, t)), px = x - s.ax - s.dx * u, pz = z - s.az - s.dz * u, d = Math.hypot(px, pz), p = s.h + r - d; if (p > 0.02 && (!best || p > best.p)) best = { p, s, d, nx: d > 0.05 ? px / d : -s.dz, nz: d > 0.05 ? pz / d : s.dx }; }
    return best;
  };
  /** Lage neben der Fahrbahn, höchstens `max` m entfernt; null = dort ist kein Platz. */
  const punkt = (x, z, r, max = 2.5) => { let a = x, b = z; for (let i = 0; i < 4; i++) { const t = tief(a, b, r); if (!t) return Math.hypot(a - x, b - z) <= max ? [a, b] : null; a += t.nx * (t.p + 0.03); b += t.nz * (t.p + 0.03); if (Math.hypot(a - x, b - z) > max + 1) return null; } return null; };
  /** Linie in Stücken, die keine Fahrbahn berühren. */
  const linie = (p, r) => {
    const q = []; for (let i = 0; i < p.length; i++) { if (i) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, n = Math.ceil(Math.hypot(dx, dz)); for (let k = 1; k < n; k++) q.push([ax + (dx * k) / n, az + (dz * k) / n, dx / n, dz / n]); } const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)]; q.push([p[i][0], p[i][1], b[0] - a[0], b[1] - a[1], true]); }
    if (!q.some(([x, z]) => tief(x, z, r))) return [p]; const out = []; let on = [];
    const zu = () => { if (on.length > 1) { const f = [on[0]]; let von = 0; for (let i = 1; i < on.length - 1; i++) { const a = on[von], c = on[i + 1], ex = c[0] - a[0], ez = c[1] - a[1], l = Math.hypot(ex, ez) || 1; let g = 0; for (let k = von + 1; k <= i && g <= 0.06; k++) g = Math.max(g, Math.abs((on[k][0] - a[0]) * ez - (on[k][1] - a[1]) * ex) / l); /* alle übersprungenen Punkte prüfen, sonst wird eine Kurve zur Geraden */ if (on[i][2] || g > 0.06) { f.push(on[i]); von = i; } } f.push(on[on.length - 1]); let s = 0; for (let i = 1; i < f.length; i++) s += Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]); if (s > 0.8) out.push(f.map((v) => [v[0], v[1]])); } on = []; };
    for (const [x, z, dx, dz, ecke] of q) { const t = tief(x, z, r); if (!t) { if (on.length && tief((x + on.at(-1)[0]) / 2, (z + on.at(-1)[1]) / 2, 0)) zu(); on.push([x, z, ecke]); continue; } const l = Math.hypot(dx, dz) || 1; if (Math.abs((dx * t.s.dx + dz * t.s.dz) / l) < 0.75) { zu(); continue; } const n = punkt(x, z, r, 3.5); if (n && on.length && tief((n[0] + on.at(-1)[0]) / 2, (n[1] + on.at(-1)[1]) / 2, 0)) zu(); /* auf die andere Straßenseite gerückt: kein Zaun quer über die Fahrbahn */ if (n) on.push([n[0], n[1], false]); else zu(); }
    zu(); return out;
  };
  return { tief, punkt, linie };
}
