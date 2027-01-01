/** Gebäudebrände in Bonn (rein, im Chunk der Stadt): sucht ein brennbares Wohnhaus mit freier Wand zur Straße. Umriss, Traufe und freie Wände gehen an `gameplay/buildingFire.ts`. */
import type { BrandHaus } from '../render/buildingFireFx';
import { Way, WayFlag } from './mapFormat';
import { bonnTown } from './region';
import { SIGHTS } from './sights';
import { solidHit, type SolidData } from './solids';

/** Grundfläche (m²) und Traufhöhe (m) brennbarer Häuser; so nah liegt die Straße vor der Wand, so weit weg bleiben Wahrzeichen (m). */
export const FLAECHE = [55, 900] as const, TRAUFE = [3.5, 24] as const, STRASSE = 20, WAHRZEICHEN = 60;
const innen = (r: ArrayLike<number>, x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };

/** Teilt Wände ab 6 m in Stücke von rund 4 m: So zählt ein Nachbarhaus nur dort, wo es wirklich steht. */
function stueckeln(r: readonly number[]) { const out: number[] = []; for (let i = 0; i < r.length; i += 2) { const ax = r[i], az = r[i + 1], bx = r[(i + 2) % r.length], bz = r[(i + 3) % r.length], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 4)); for (let k = 0; k < n; k++) out.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n); } return out; }

/** Haus `id` als Brandobjekt oder null, wenn es nicht passt; `frei(x, y, z)`: kein Haus an dieser Stelle. */
function pruefe(s: SolidData, id: number, frei: (x: number, y: number, z: number) => boolean): BrandHaus | null {
  const trauf = s.traufe?.[id] ?? NaN, sohle = s.y[id * 3] + 1.5, h = trauf - sohle; if (!(h >= TRAUFE[0] && h <= TRAUFE[1])) return null;
  const ring = stueckeln(Array.from(s.ring.subarray(s.at[id] * 2, s.at[id + 1] * 2))); let f = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { f += ring[j] * ring[i + 1] - ring[i] * ring[j + 1]; x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
  if (Math.abs(f / 2) < FLAECHE[0] || Math.abs(f / 2) > FLAECHE[1]) return null; const x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (SIGHTS.some((q) => Math.hypot(q.x - x, q.z - z) < WAHRZEICHEN)) return null;
  // freie Wände: davor steht kein Nachbarhaus; die Wand zur Straße ist Löschpunkt und Eingang
  const waende: boolean[] = []; let front: BrandHaus['front'], fd = Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    const ax = ring[i], az = ring[i + 1], bx = ring[(i + 2) % ring.length], bz = ring[(i + 3) % ring.length], L = Math.hypot(bx - ax, bz - az) || 1; let nx = (bz - az) / L, nz = -(bx - ax) / L; const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (innen(ring, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
    const ok = L > 0.6 && [0.15, 0.5, 0.85].every((k) => [1.5, h - 0.8].every((y) => frei(ax + (bx - ax) * k + nx * 0.8, sohle + y, az + (bz - az) * k + nz * 0.8))); waende.push(ok); if (!ok || L < 2.5) continue;
    const st = bonnTown.map?.drive.snap(mx + nx * 6, mz + nz * 6, STRASSE, (w) => w.cls >= Way.bundes && w.cls <= Way.zufahrt && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke))); if (!st) continue; const dx = st.x - mx, dz = st.z - mz, d = Math.hypot(dx, dz);
    if (d > STRASSE || d >= fd || dx * nx + dz * nz < d * 0.5) continue; let sicht = true; for (let t = 1; t < d && sicht; t += 1) sicht = frei(mx + (dx / d) * t, sohle + 1.5, mz + (dz / d) * t); if (sicht) { fd = d; front = { x: mx, z: mz, nx, nz }; }
  }
  return front ? { x, z, w: x1 - x0, d: z1 - z0, h, color: 0, ring, waende, sohle, first: Math.max(0, s.y[id * 3 + 1] - trauf), front } : null;
}
/** Nächstes brennbares Haus im Umkreis `r` um (x, z). */
export function brandhaus(kacheln: readonly SolidData[], x: number, z: number, r: number, maxH = Infinity): BrandHaus | null {
  const kand: { s: SolidData; id: number; d: number }[] = [], frei = (px: number, y: number, pz: number) => !kacheln.some((s) => solidHit(s, px, y, pz, 0.3));
  for (const s of kacheln) for (let id = 0; id < s.at.length - 1; id++) { let cx = 0, cz = 0; const n = s.at[id + 1] - s.at[id]; for (let i = s.at[id]; i < s.at[id + 1]; i++) { cx += s.ring[i * 2] / n; cz += s.ring[i * 2 + 1] / n; } const d = Math.hypot(cx - x, cz - z); if (d < r) kand.push({ s, id, d }); }
  kand.sort((a, b) => a.d - b.d); for (const k of kand) { const h = pruefe(k.s, k.id, frei); if (h && h.h <= maxH) return h; } return null;
}
