/** Gärten im Spiel: stellt die Ausstattung aus `gartendinge.ts` auf, öffnet Einfriedungen vor Haustüren und macht Zäune zu Hindernissen. Reine Rechnung im Hintergrund. */
import { type BonnTile, GARTENLINIE, LineKind, ThingKind } from './format';
import { type Sammler } from './fassaden';
import { dingLesen } from './gartendinge';
import { split } from './buildGround';

const hash = (x: number, z: number, k = 0) => { const h = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
/** Stoffe von Schirmen, Liegen und Schaukeln (0..1): Natur, Grün, Rot, Blau, Grau, Gelb. */
const STOFFE: readonly (readonly [number, number, number])[] = [[0.82, 0.77, 0.66], [0.3, 0.42, 0.3], [0.56, 0.22, 0.18], [0.22, 0.34, 0.5], [0.42, 0.43, 0.44], [0.78, 0.62, 0.3]];

/** Stellt Gartenmöbel, Tore und Becken der Kachel auf; `boden(x, z)` in Kachelmetern. */
export function gartenBauen(t: BonnTile, aus: Sammler, boden: (x: number, z: number) => number, ox: number, oz: number) {
  for (const o of t.things) {
    if (o.kind !== ThingKind.garten) continue; const { g, sx, sz } = dingLesen(o.n), x = o.x / 100, z = o.z / 100, ry = (o.ry / 256) * Math.PI * 2, r = g.r * Math.max(sx, sz);
    aus.wand(ox + x, boden(x, z) + 0.8, oz + z, r + 0.6, 0, 0, STOFFE[Math.floor(hash(ox + x, oz + z) * STOFFE.length)], ry); aus.teil(g.name, ox + x, boden(x, z), oz + z, sx, 1, sz);
  }
}

/** Halbe Breite (cm) der Öffnung für den Weg zur Haustür. */
const OFFEN = 70;
/** Schneidet aus einem Linienzug alles heraus, was näher als `r` an (x, z) liegt. */
function ohneKreis(p: readonly number[], x: number, z: number, r: number): number[][] {
  const out: number[][] = []; let cur: number[] = []; const ende = () => { if (cur.length > 2) out.push(cur); cur = []; };
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az, a = dx * dx + dz * dz || 1, b = (ax - x) * dx + (az - z) * dz, w = b * b - a * ((ax - x) ** 2 + (az - z) ** 2 - r * r), q = Math.sqrt(Math.max(0, w)), t0 = (-b - q) / a, t1 = (-b + q) / a, an = (t: number) => [ax + dx * t, az + dz * t];
    if (w <= 0 || t0 >= 1 || t1 <= 0) { if (!cur.length) cur.push(ax, az); cur.push(p[i], p[i + 1]); continue; }
    if (t0 > 0) { if (!cur.length) cur.push(ax, az); cur.push(...an(t0)); } ende(); if (t1 < 1) cur.push(...an(t1), p[i], p[i + 1]);
  }
  ende(); return out;
}
/** Öffnet Zäune, Mauern und Hecken an Grundstücksgrenzen dort, wo der Weg zur Haustür sie quert. */
export function durchgaenge(t: Pick<BonnTile, 'lines'>, luecken: readonly (readonly [number, number])[]) {
  if (luecken.length) t.lines = t.lines.flatMap((l) => (l.name !== GARTENLINIE ? [l] : luecken.reduce((teile, [x, z]) => teile.flatMap((p) => ohneKreis(p, x, z, OFFEN)), [l.pts]).map((pts) => ({ ...l, pts }))));
}

/** Einfriedungen der Gärten als schmale Grundrisse (cm ab der Kachelecke), je Stück höchstens 5 m lang, damit sie dem Hang folgen. */
export function zaunkoerper(t: Pick<BonnTile, 'lines'>, Y: (x: number, z: number) => number): { base: number; top: number; ring: number[]; unten?: number }[] {
  const out: { base: number; top: number; ring: number[]; unten?: number }[] = [];
  for (const l of t.lines) {
    if (l.name !== GARTENLINIE) continue; const p = split(l.pts.map((v) => v / 100), 5), w = l.kind === LineKind.hecke ? l.b / 2 : l.kind === LineKind.mauer ? 14 : 6;
    for (let i = 2; i < p.length; i += 2) {
      const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], d = Math.hypot(bx - ax, bz - az); if (d < 0.05) continue; const nx = (-(bz - az) / d) * w, nz = ((bx - ax) / d) * w, ya = Y(ax, az), yb = Y(bx, bz);
      const base = Math.round(Math.min(ya, yb) * 100); // Zäune an der Bahn laufen auch über Unterführungen: Darunter halten sie niemanden auf
      out.push({ base, ...(l.kind === LineKind.zaun && l.b === 3 && { unten: base - 30 }), top: Math.round(((ya + yb) / 2) * 100 + l.a), ring: [ax * 100 + nx, az * 100 + nz, bx * 100 + nx, bz * 100 + nz, bx * 100 - nx, bz * 100 - nz, ax * 100 - nx, az * 100 - nz] });
    }
  }
  return out;
}
