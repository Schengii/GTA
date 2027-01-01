/** Häuser als Hindernis: Grundriss-Vielecke einer Kachel mit einem Raster (8 m) dazu. Reine Rechnung; gebaut im Hintergrund, abgefragt im Spiel. */
import { CHUNK_SIZE } from '../world/dims';
import { type BonnTile, type House, Style } from './format';
import { landmarkOf } from './landmarks';

const G = 8, GN = CHUNK_SIZE / G;
/** Oberkanten bis so hoch (m) über den Füßen sind eine Stufe, keine Wand (Brückenkopf neben der Fahrbahn). */
const STEP = 0.25;
/** `ring`: Ecken aller Körper [x, z, …] in Weltkoordinaten, `at`: Anfang je Körper, `y`: [Fuß, Oberkante, ab dieser Höhe der Füße stößt man an] je Körper; `cell`/`list`: Körper je Rasterfeld. */
export interface SolidData { ox: number; oz: number; ring: Float32Array; at: Uint32Array; y: Float32Array; cell: Uint32Array; list: Uint16Array; /** Traufhöhe je Körper (m), NaN = kein gewöhnliches Haus (`brand.ts`) */ traufe?: Float32Array }

/** `extra`: weitere Körper in Zentimetern ab der Kachelecke (Treppen und Sockel der Wahrzeichen). */
export function buildSolids(t: BonnTile, ox: number, oz: number, extra: readonly { base: number; top: number; ring: number[] }[] = []): SolidData {
  const ring: number[] = [], at = [0], y: number[] = [], traufe: number[] = [], cells: number[][] = Array.from({ length: GN * GN }, () => []);
  for (const h of [...t.houses.filter((q) => q.style !== Style.dach && !landmarkOf(q.solids, ox, oz)?.open), ...extra.map((e) => ({ base: e.base, solids: [e as House['solids'][number]] }))]) for (const s of h.solids) {
    if (s.top - h.base < 20 || s.ring.length < 6) continue; const id = y.length / 3; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < s.ring.length; i += 2) { const x = s.ring[i] / 100, z = s.ring[i + 1] / 100; ring.push(ox + x, oz + z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    at.push(ring.length / 2); traufe.push('eave' in h && s.unten === undefined ? Math.min((h as House).eave, s.top) / 100 : NaN); if (s.unten === undefined) y.push(h.base / 100 - 1.5, s.top / 100, h.base / 100 - 4.5); else y.push(s.unten / 100, s.top / 100, s.unten / 100 - 1.4); // unter einer Durchfahrt läuft und fährt man hindurch
    for (let j = Math.max(0, Math.floor(z0 / G)); j <= Math.min(GN - 1, Math.floor(z1 / G)); j++) for (let i = Math.max(0, Math.floor(x0 / G)); i <= Math.min(GN - 1, Math.floor(x1 / G)); i++) cells[j * GN + i].push(id);
  }
  const cell = new Uint32Array(GN * GN + 1), list: number[] = []; cells.forEach((c, i) => { cell[i] = list.length; list.push(...c); }); cell[GN * GN] = list.length;
  return { ox, oz, ring: Float32Array.from(ring), at: Uint32Array.from(at), y: Float32Array.from(y), cell, list: Uint16Array.from(list), traufe: Float32Array.from(traufe) };
}

const raender = new WeakMap<SolidData, readonly number[]>();
/** Kasten um alle Häuser der Kachel (x0, z0, x1, z1); er reicht über die Kachel hinaus. */
function rand(s: SolidData) { let b = raender.get(s); if (!b) { const q = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < s.ring.length; i += 2) { q[0] = Math.min(q[0], s.ring[i]); q[1] = Math.min(q[1], s.ring[i + 1]); q[2] = Math.max(q[2], s.ring[i]); q[3] = Math.max(q[3], s.ring[i + 1]); } raender.set(s, (b = q)); } return b; }
const seen = new Set<number>();
/** Ruft `f` je Körper in der Nähe einmal auf. */
function near(s: SolidData, x: number, z: number, r: number, f: (id: number) => void) {
  const b = rand(s); if (x + r < b[0] || z + r < b[1] || x - r > b[2] || z - r > b[3]) return;
  const c = (v: number) => Math.max(0, Math.min(GN - 1, Math.floor(v / G))), i0 = c(x - r - s.ox), i1 = c(x + r - s.ox), j0 = c(z - r - s.oz), j1 = c(z + r - s.oz); seen.clear(); // Häuser ragen über den Kachelrand: Dort zählt das Randfeld
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = s.cell[j * GN + i]; k < s.cell[j * GN + i + 1]; k++) { const id = s.list[k]; if (!seen.has(id)) { seen.add(id); f(id); } }
}
/** Nächster Punkt auf dem Rand und ob (x, z) innen liegt. */
function edge(s: SolidData, id: number, x: number, z: number): { d: number; nx: number; nz: number; inside: boolean } {
  let d2 = Infinity, bx = 0, bz = 0, inside = false; const a = s.at[id], b = s.at[id + 1];
  for (let i = a, j = b - 1; i < b; j = i++) {
    const ax = s.ring[j * 2], az = s.ring[j * 2 + 1], cx = s.ring[i * 2], cz = s.ring[i * 2 + 1], dx = cx - ax, dz = cz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * k, pz = az + dz * k, q = (px - x) ** 2 + (pz - z) ** 2;
    if (q < d2) { d2 = q; bx = px; bz = pz; } if ((az > z) !== (cz > z) && x < ((cx - ax) * (z - az)) / (cz - az) + ax) inside = !inside;
  }
  const d = Math.sqrt(d2) || 1e-6; return { d, nx: (x - bx) / d, nz: (z - bz) / d, inside };
}

/** Verschiebung, die einen Kreis aus den Häusern holt, oder null. Mit `y` zählen nur Häuser, die so hoch reichen. */
export function solidPush(s: SolidData, x: number, z: number, r: number, y?: number): { x: number; z: number } | null {
  let px = 0, pz = 0, hit = false;
  for (let pass = 0; pass < 3; pass++) { // Ecken zwischen zwei Häusern: mehrmals nachschieben
    let moved = false;
    near(s, x + px, z + pz, r, (id) => {
      if (y !== undefined && (y > s.y[id * 3 + 1] - STEP || y < s.y[id * 3 + 2])) return; const e = edge(s, id, x + px, z + pz);
      if (e.inside) { px -= e.nx * (e.d + r); pz -= e.nz * (e.d + r); moved = hit = true; } else if (e.d < r) { px += e.nx * (r - e.d); pz += e.nz * (r - e.d); moved = hit = true; }
    });
    if (!moved) break;
  }
  return hit ? { x: px, z: pz } : null;
}
/** Steckt eine Kugel in einem Haus? */
export function solidHit(s: SolidData, x: number, y: number, z: number, r: number): boolean {
  let hit = false; near(s, x, z, r, (id) => { if (hit || y - r > s.y[id * 3 + 1] || y + r < s.y[id * 3]) return; const e = edge(s, id, x, z); if (e.inside || e.d < r) hit = true; }); return hit;
}
/** Erster Treffer eines Strahls (Einheitsrichtung) auf Wände oder flache Dächer, oder null. */
export function solidRay(s: SolidData, r: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }, maxT: number): number | null {
  let best = maxT; const len = Math.hypot(r.dx, r.dz), tested = new Set<number>(), step = G * 0.7, n = Math.ceil((maxT * len) / step);
  const b = rand(s), x0 = b[0] - G, x1 = b[2] + G, z0 = b[1] - G, z1 = b[3] + G;
  for (let q = 0; q <= n; q++) {
    const t = n ? (q / n) * maxT : 0, x = r.ox + r.dx * t, z = r.oz + r.dz * t; if (t - G > best) break; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    near(s, x, z, step, (id) => {
      if (tested.has(id)) return; tested.add(id); const lo = s.y[id * 3], hi = s.y[id * 3 + 1], a = s.at[id], b = s.at[id + 1];
      for (let i = a, j = b - 1; i < b; j = i++) { const ax = s.ring[j * 2], az = s.ring[j * 2 + 1], ex = s.ring[i * 2] - ax, ez = s.ring[i * 2 + 1] - az, det = r.dx * ez - r.dz * ex; if (Math.abs(det) < 1e-9) continue; const T = ((ax - r.ox) * ez - (az - r.oz) * ex) / det, U = ((ax - r.ox) * r.dz - (az - r.oz) * r.dx) / det; if (T < 0 || T >= best || U < 0 || U > 1) continue; const y = r.oy + r.dy * T; if (y >= lo && y <= hi) best = T; }
      if (r.dy < -1e-6) { const T = (hi - r.oy) / r.dy; if (T >= 0 && T < best && edge(s, id, r.ox + r.dx * T, r.oz + r.dz * T).inside) best = T; }
    });
  }
  return best < maxT ? best : null;
}
