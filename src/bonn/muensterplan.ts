/**
 * Grundriss des Bonner Münsters innen, rein: Boden, Wände und Hindernisse im Maß des Modells `Muenster` (`landmarks.ts`; x nach Osten, z nach Süden, y = 0 auf dem Platz).
 * Außenmaße und Joche stehen in `scripts/blender/bonn_muenster.py` und müssen zu ihnen passen. Höhen aus Fotos geschätzt (`docs/BONN-VORLAGEN.md`).
 */
export type P2 = readonly [number, number];
export interface Kasten { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

/** Joche des Langhauses (Mitte der Pfeiler) und Pfeiler dazwischen. */
export const JOCHE: readonly P2[] = [[-32.4, -24], [-24, -15.2], [-15.2, -8.3], [-8.3, -0.9]];
/** Fußboden (überall über dem Gelände, das im Nordwesten bis 0,45 reicht), Halbbreite von Mittelschiff und Chor, Innenseite der Seitenschiffe, Chorboden, Altarraum. */
export const BODEN = 0.5, MITTE = 4.65, CHORWAND = 5.1, SEITE = 11.65, CHOR = 3, ALTAR = 3.5, WESTCHOR = 0.8;
/** Nordportal: Mitte, halbe Breite, Außenkante der Wand, Lage und Höhe der Türflügel. */
export const TUER = { x: -19.7, b: 1.42, aussen: -13.1, blatt: -11.6, h: 4.3 };
/** Vieleck eines Querarms innen (z nach außen, für beide Seiten gespiegelt). */
export const QUERARM: readonly P2[] = [[-0.9, SEITE], [-0.3, SEITE], [-0.3, 12], [0.85, 14.87], [3.67, 16.9], [6.73, 16.9], [9.57, 14.82], [10.5, 12], [10.5, CHORWAND]];
export const TREPPE = { x0: 10.6, x1: 14.6, block: 2, stufen: 16 }, APSIS = { x: 32.9, r: 5.1 }, STUFE_ALTAR = { x0: 25, x1: 25.9 }, INSEL = { x0: 2.9, x1: 7.3, z: 2.3, h: 0.3 };

const kasten = (x0: number, x1: number, z0: number, z1: number, y1: number, y0 = 0): Kasten => ({ x0, x1, z0, z1, y0, y1 });
/** Bankreihen: x der Lehne, je zwei Blöcke rechts und links vom Mittelgang. */
export const BAENKE: readonly number[] = Array.from({ length: 17 }, (_, i) => -29.5 + i * 1.36), BANK = { z0: 1, z1: 3.75, tief: 0.5 };
export const PFEILER: readonly { x: number; b: number; z0: number; z1: number }[] = [-32.4, -24, -15.2, -8.3, -0.9].map((x, i) => ({ x, b: i === 0 || i === 4 ? 1 : 0.92, z0: i === 4 ? 4.1 : 4.35, z1: 5.95 }));
export const VIERUNG_OST = { x0: 10.2, x1: 11.6, z0: 4.1 };

const beide = (l: readonly Kasten[]) => l.flatMap((k) => [k, { ...k, z0: -k.z1, z1: -k.z0 }]);
export const HINDERNISSE: readonly Kasten[] = [
  ...beide(PFEILER.map((p) => kasten(p.x - p.b, p.x + p.b, p.z0, p.z1, 12))), ...beide([kasten(VIERUNG_OST.x0, VIERUNG_OST.x1, VIERUNG_OST.z0, 5.6, 12)]),
  ...beide(BAENKE.map((x) => kasten(x - BANK.tief / 2, x + BANK.tief / 2, BANK.z0, BANK.z1, BODEN + 0.92))),
  kasten(TREPPE.x0, TREPPE.x1, -TREPPE.block, TREPPE.block, CHOR - 0.05), // Podest über dem Eingang der Krypta
  kasten(TREPPE.x0, TREPPE.x0 + 0.18, -TREPPE.block, TREPPE.block, CHOR + 0.95), ...beide([kasten(TREPPE.x0, TREPPE.x1 - 0.7, TREPPE.block - 0.09, TREPPE.block + 0.09, CHOR + 0.95)]),
  kasten(4.2, 5.8, -0.55, 0.55, BODEN + INSEL.h + 1), kasten(3.1, 3.5, 1.45, 1.95, BODEN + INSEL.h + 1.2), // Altar und Ambo in der Vierung
  ...beide([kasten(11.6, 12.7, 3.3, CHORWAND, CHOR + 5, CHOR - 0.2)]), // schwarze Seitenaltäre am Choreingang
  ...beide([kasten(16, 23.4, 4.1, CHORWAND, CHOR + 1.1, CHOR - 0.2)]), // Chorgestühl
  kasten(33.4, 34.9, -1.9, 1.9, ALTAR + 3.6, ALTAR - 0.2), kasten(29.6, 30.8, -5.1, -3.9, ALTAR + 7, ALTAR - 0.2), // Hochaltar, Sakramentshaus
  kasten(-7.4, -6.2, -4.5, -3.4, BODEN + 6), // Kanzel
  kasten(-38.55, -37.2, -0.85, 0.85, 5), ...beide([kasten(-33.95, -33.45, 1.3, 1.8, 5)]), // Kreuz und Säulen unter der Orgelempore
  kasten(-29.4, -28, 7.9, 9.3, BODEN + 1.2), // Taufbecken
  ...beide([kasten(9.4, 10.6, 7.4, 10.4, BODEN + 4.6)]), // Altäre der Querarme
];

const apsis: P2[] = Array.from({ length: 19 }, (_, i) => { const g = (Math.PI * i) / 18; return [APSIS.x + APSIS.r * Math.sin(g), -APSIS.r * Math.cos(g)]; });
const nord: P2[] = QUERARM.map(([x, z]): P2 => [x, -z]), t = TUER;
/** Innenkante aller Außenwände, vom Portal nach Osten ringsum zurück zum Portal. */
export const UMRISS: readonly P2[] = [[t.x + t.b, t.aussen], [t.x + t.b, -SEITE], ...nord, ...apsis, ...[...QUERARM].reverse(), [-32.4, SEITE], [-32.4, CHORWAND], [-38.55, CHORWAND], [-38.55, -CHORWAND], [-32.4, -CHORWAND], [-32.4, -SEITE], [t.x - t.b, -SEITE], [t.x - t.b, t.aussen]];

function drin(ring: readonly P2[], x: number, z: number) { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) on = !on; return on; }
const rampe = (v: number, a: number, b: number, ya: number, yb: number) => ya + (yb - ya) * Math.max(0, Math.min(1, (v - a) / (b - a)));

/** Höhe des Fußbodens; null außerhalb der Kirche. */
export function boden(x: number, z: number): number | null {
  if (!drin(UMRISS, x, z)) return null;
  if (z < -SEITE) if (Math.abs(x - t.x) <= t.b) return rampe(z, t.aussen, -11.95, -0.14, BODEN); // Schwelle im Portal
  if (x < -32.4) return rampe(x, -33.3, -32.5, WESTCHOR, BODEN);
  if (x > TREPPE.x0 && Math.abs(z) < CHORWAND + 0.01) {
    if (x < TREPPE.x1) return Math.abs(z) <= TREPPE.block ? CHOR : rampe(x, TREPPE.x0, TREPPE.x1, BODEN, CHOR);
    return rampe(x, STUFE_ALTAR.x0, STUFE_ALTAR.x1, CHOR, ALTAR);
  }
  return BODEN + (x > INSEL.x0 && x < INSEL.x1 && Math.abs(z) < INSEL.z ? INSEL.h : 0);
}

/** Schiebt einen Kreis aus Wänden und Möbeln; null = steht frei, undefined = nicht in der Kirche. */
export function stoss(x: number, z: number, r: number, y: number): { x: number; z: number } | null | undefined {
  if (!drin(UMRISS, x, z)) return undefined; let nx = x, nz = z, weg = false;
  for (let lauf = 0; lauf < 3; lauf++) {
    let neu = false;
    for (const k of HINDERNISSE) { if (y > k.y1 - 0.5 || y < k.y0 - 1.6) continue;
      const qx = Math.max(k.x0, Math.min(k.x1, nx)), qz = Math.max(k.z0, Math.min(k.z1, nz)), dx = nx - qx, dz = nz - qz, d = Math.hypot(dx, dz); if (d >= r) continue; neu = weg = true;
      if (d > 1e-6) { nx = qx + (dx / d) * r; nz = qz + (dz / d) * r; continue; }
      const l = nx - k.x0, re = k.x1 - nx, o = nz - k.z0, u = k.z1 - nz, m = Math.min(l, re, o, u); if (m === l) nx = k.x0 - r; else if (m === re) nx = k.x1 + r; else if (m === o) nz = k.z0 - r; else nz = k.z1 + r;
    }
    for (let i = 0; i < UMRISS.length - 1; i++) { // das letzte Stück ist die offene Tür
      const [ax, az] = UMRISS[i], [bx, bz] = UMRISS[i + 1], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1, s = Math.max(0, Math.min(1, ((nx - ax) * ux + (nz - az) * uz) / l2)), dx = nx - ax - ux * s, dz = nz - az - uz * s, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-6) { nx += (dx / d) * (r - d); nz += (dz / d) * (r - d); neu = weg = true; }
    }
    if (!neu) break;
  }
  return weg ? { x: nx, z: nz } : null;
}

/** Erster Treffer eines Strahls (Kamera, Kugeln) an Wand, Möbel oder Boden; null = keiner bis `max` oder Start außerhalb. */
export function strahl(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
  if (!drin(UMRISS, ox, oz)) return null; let best = max, da = false; const nimm = (s: number) => { if (s >= 0 && s < best) { best = s; da = true; } };
  for (let i = 0; i < UMRISS.length - 1; i++) { const [ax, az] = UMRISS[i], [bx, bz] = UMRISS[i + 1], ux = bx - ax, uz = bz - az, n = dx * uz - dz * ux; if (Math.abs(n) < 1e-9) continue; const s = ((ax - ox) * uz - (az - oz) * ux) / n, v = ((ax - ox) * dz - (az - oz) * dx) / n; if (v >= 0 && v <= 1) nimm(s); }
  for (const k of HINDERNISSE) { let a = 0, b = best; for (const [o, d, lo, hi] of [[ox, dx, k.x0, k.x1], [oy, dy, k.y0, k.y1], [oz, dz, k.z0, k.z1]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { a = 1; b = 0; } continue; } const p = (lo - o) / d, q = (hi - o) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } if (a <= b && a > 0) nimm(a); }
  if (dy < -1e-6) for (let s = 0.4; s < best; s += 0.4) { const h = boden(ox + dx * s, oz + dz * s); if (h !== null && oy + dy * s < h) { nimm(s); break; } }
  return da ? best : null;
}
