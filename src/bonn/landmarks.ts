/**
 * Wahrzeichen von Bonn, die ein eigenes Modell aus Blender haben (`scripts/blender/bonn_*.py`). In der Nähe steht das Modell, in der Ferne das
 * einfache Haus aus den amtlichen Daten. Ohne Abhängigkeiten: Auch das Hintergrundprogramm und `scripts/bonn/vorlage.mjs` lesen diese Liste.
 * Maß der Modelle: Ursprung unter der Mitte der Schauseite, x von links nach rechts (von außen gesehen), z nach vorn, y = 0 auf `y`.
 */
export interface Landmark {
  model: string;
  /** Linkes und rechtes Ende der Schauseite, von außen gesehen (x, z). */
  a: readonly [number, number]; b: readonly [number, number];
  /** Höhe des Vorplatzes. */
  y: number;
  /** Je ein Punkt in den Häusern, die das Modell ersetzt; leer bei Denkmälern, die frei stehen. */
  over: readonly (readonly [number, number])[];
  /** Ab diesem Abstand (m) steht das einfache Haus. */
  reach: number;
  /** Zusätzliche Hindernisse im Maß des Modells: Oberkante und Umriss [x, z, …]. */
  solids?: readonly { top: number; ring: readonly number[] }[];
  /** Begehbare Rampen und Podeste im Maß des Modells: Breite und Mittellinie [x, y, z, …]. */
  decks?: readonly { w: number; pts: readonly number[] }[];
}

type Parts = Required<Pick<Landmark, 'solids' | 'decks'>>;
const box = (x0: number, x1: number, z0: number, z1: number, top: number) => ({ top, ring: [x0, z0, x1, z0, x1, z1, x0, z1] });
/** Lauf einer Treppe entlang x: begehbare Rampe, darunter Mauerwerk in Scheiben knapp unter den Stufen; `rail`: Geländer an diesen z. */
function flight(p: Parts, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, rail: readonly number[]) {
  (p.decks as object[]).push({ w: z1 - z0, pts: [x0, y0, (z0 + z1) / 2, x1, y1, (z0 + z1) / 2] }); const n = Math.ceil(Math.abs(x1 - x0) / 0.4), out = p.solids as { top: number; ring: number[] }[];
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, y = Math.min(y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n); if (y > 0.35) out.push(box(Math.min(a, b), Math.max(a, b), z0, z1, y - 0.3)); for (const z of rail) out.push(box(Math.min(a, b), Math.max(a, b), z - 0.05, z + 0.05, y + 0.95)); }
}
/** Freitreppe des Alten Rathauses: von der Mitte nach außen auf die Podeste, zurück zum Balkon. */
function townHallStairs(): Parts {
  const p: Parts = { solids: [box(-2.2, 2.2, 0, 2.3, 4.05), box(-2.2, 2.2, 2.27, 2.37, 5.3)], decks: [{ w: 2.4, pts: [-2.2, 4.35, 1.2, 2.2, 4.35, 1.2] }] };
  for (const s of [-1, 1]) {
    flight(p, s * 6, 2.4, s * 2.2, 4.35, 0, 2.3, [2.3]); flight(p, s * 2.2, 0, s * 6, 2.4, 2.3, 4.2, [4.2]);
    const a = Math.min(s * 6, s * 9.2), b = Math.max(s * 6, s * 9.2); (p.decks as object[]).push({ w: 4.2, pts: [a, 2.4, 2.1, b, 2.4, 2.1] });
    (p.solids as object[]).push(box(a, b, 0, 4.2, 2.1), box(a, b, 4.15, 4.25, 3.35), box(s * 9.2 - 0.05, s * 9.2 + 0.05, 0, 4.25, 3.35), box(s * 7.45 - 0.42, s * 7.45 + 0.42, 4.4, 5.25, 4.3));
  }
  return p;
}

export const LANDMARKS: readonly Landmark[] = [
  { ...townHallStairs(), model: 'Altes-Rathaus', a: [-9870.2, -396.4], b: [-9882.9, -373.4], y: 13.15, over: [[-9865, -380], [-9847.6, -383.3]], reach: 260 },
  { model: 'Muenster', a: [-10139.64, -217.02], b: [-10070.76, -204.52], y: 11.2, over: [[-10106, -212], [-10091.5, -217]], reach: 420 },
  { model: 'Beethoven-Haus', a: [-9988.9, -590.0], b: [-9989.1, -583.0], y: 9.9, over: [[-9983, -586.5]], reach: 200 },
  { model: 'Sterntor', a: [-10188.31, -426.51], b: [-10177.79, -409.49], y: 12, over: [[-10186, -423], [-10182.7, -411], [-10183, -420]], reach: 240 },
  { model: 'Postpalais', a: [-10169.3, -316.7], b: [-10151.7, -336.1], y: 12.5, over: [[-10166, -329]], reach: 260 },
  { model: 'Hauptbahnhof', a: [-10261.85, -74.59], b: [-10323.95, -106.91], y: 9.2, over: [[-10278, -69]], reach: 320, decks: [{ w: 11.3, pts: [0, 0, 2.5, 0, 0.9, 0.4] }, { w: 9.5, pts: [0, 0.9, 0.45, 0, 0.9, 0] }] },
  { model: 'Beethoven-Denkmal', a: [-10140.09, -301.59], b: [-10133.91, -308.41], y: 13, over: [], reach: 220, solids: [box(-4.6, 4.6, -4.6, 4.6, 0.95), box(-1.75, 1.75, -1.75, 1.75, 8)] },
];

/** Lage des Modells in der Welt. */
export function frame(l: Landmark) {
  const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], w = Math.hypot(dx, dz), c = dx / w, s = -dz / w; // Drehung um y: x' = (c, −s), z' = (s, c)
  return { x: (l.a[0] + l.b[0]) / 2, y: l.y, z: (l.a[1] + l.b[1]) / 2, w, c, s, ry: Math.atan2(s, c) };
}
export type Frame = ReturnType<typeof frame>;
export const toWorld = (f: Frame, x: number, z: number): [number, number] => [f.x + x * f.c + z * f.s, f.z - x * f.s + z * f.c];
export const toLocal = (f: Frame, x: number, z: number): [number, number] => [(x - f.x) * f.c - (z - f.z) * f.s, (x - f.x) * f.s + (z - f.z) * f.c];

/** Hindernisse und begehbare Flächen aller Wahrzeichen, die eine Kachel berühren, in Zentimetern ab ihrer Ecke (`size` = Kachelgröße in m). */
export function sightParts(ox: number, oz: number, size: number) {
  const solids: { base: number; top: number; ring: number[] }[] = [], decks: { kind: number; w: number; pts: number[] }[] = [], cm = (v: number) => Math.round(v * 100);
  const hits = (p: number[], step: number, r: number) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < p.length; i += step) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + step - 1]); z1 = Math.max(z1, p[i + step - 1]); } return x1 > -r && z1 > -r && x0 < cm(size) + r && z0 < cm(size) + r; };
  for (const l of LANDMARKS) {
    const f = frame(l); if (Math.abs(f.x - ox - size / 2) > size * 1.5 || Math.abs(f.z - oz - size / 2) > size * 1.5) continue;
    for (const s of l.solids ?? []) { const ring: number[] = []; for (let i = 0; i < s.ring.length; i += 2) { const [x, z] = toWorld(f, s.ring[i], s.ring[i + 1]); ring.push(cm(x - ox), cm(z - oz)); } if (hits(ring, 2, 0)) solids.push({ base: cm(l.y - 0.5), top: cm(l.y + s.top), ring }); }
    for (const d of l.decks ?? []) { const pts: number[] = []; for (let i = 0; i < d.pts.length; i += 3) { const [x, z] = toWorld(f, d.pts[i], d.pts[i + 2]); pts.push(cm(x - ox), cm(l.y + d.pts[i + 1]), cm(z - oz)); } if (hits(pts, 3, cm(d.w))) decks.push({ kind: 0, w: cm(d.w), pts }); }
  }
  return { solids, decks };
}

/** Denkmäler ohne Haus, die in dieser Kachel stehen. */
export const freeSights = (ox: number, oz: number, size: number) => LANDMARKS.filter((l) => { const f = frame(l); return !l.over.length && f.x >= ox && f.x < ox + size && f.z >= oz && f.z < oz + size; });

/** Liegt (x, z) in diesem Umriss [x, z, …]? */
export function inRing(r: ArrayLike<number>, x: number, z: number): boolean {
  let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[j + 1] > z) !== (r[i + 1] > z) && x < ((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]) on = !on; return on;
}
/** Wahrzeichen, zu dem ein Haus gehört (Umrisse in Zentimetern ab der Kachelecke), sonst null. */
export function landmarkOf(solids: readonly { ring: readonly number[] }[], ox: number, oz: number): Landmark | null {
  for (const l of LANDMARKS) for (const [x, z] of l.over) if (solids.some((s) => inRing(s.ring, (x - ox) * 100, (z - oz) * 100))) return l; return null;
}
