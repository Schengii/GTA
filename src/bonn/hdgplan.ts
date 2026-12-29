/**
 * Grundriss des Hauses der Geschichte innen, rein: Windfang, Foyer mit Rampen und Galerien, Ausstellungshalle unter dem Glasdach. Maß des Modells `Haus-der-Geschichte` (`landmarks.ts`;
 * +z zur Willy-Brandt-Allee, +x nach Süden). Außenmaße in `scripts/blender/bonn_hdg.py`. Rampe an den Fenstern nach der Fassade, übrige Lage und Höhen aus Fotos geschätzt (`docs/BONN-VORLAGEN.md`).
 */
import { type Kasten, type P2, type Strecke, drin, kasten, rampe, raumplan } from './raumplan';

/** Foyer, Galerie mit Café, Ausstellung; Decke vorn und unter dem Tonnendach. */
export const E0 = 4.2, E1 = 7.2, E2 = 11, VORDACH = 15, DACH = 18;
/** Foyer: Außenwand zur Allee, Rückwand, Westwand, Ende am Laden; hinten rechts die Halle. Vorn links springt die Wand zurück. */
export const VORN = -0.9, HINTEN = -30.5, WEST = -63.4, ECKE = { x: -52, z: -14.5 }, MITTE = -14, OST = 13, HALLE = -9.2;
/** Windfang: x von/bis, vorn; Tür: Mitte, halbe Breite des Felds und der Öffnung, Ebene der Flügel, Höhe. */
export const WINDFANG = { x0: -64.4, x1: -58.8, z: -4.5, h: 6.6 }, TUER = { x: -61.7, auf: 1.2, z: -4.42, h: 6.55 };
/** Rampe an der Allee und an der Rückwand, Stege, Rundbalkone, Tür der Ausstellung in der Wand bei `MITTE`. */
export const RAMPE1 = { x0: -49.2, x1: -24, z: -3.3 }, RAMPE2 = { x0: -49, x1: -17.2, z: -28.1 }, CAFE = { x: -49, z: -16.5 }, STEG = { x: -17.2, z: -7.34 }, KLEIN = { x: -47.5, z: -10, r: 3.2 }, GROSS = { x: -19.5, z: -12, r: 5.2 }, EINLASS = { z0: -29, z1: -25.4, h: 14 };

export const rampe1 = (x: number) => rampe(x, RAMPE1.x0, RAMPE1.x1, E1, E0), rampe2 = (x: number) => rampe(x, RAMPE2.x0, RAMPE2.x1, E1, E2);
const imKreis = (k: { x: number; z: number; r: number }, x: number, z: number) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r ** 2;
/** Stützen im Foyer; an dreien stehen Sitzgruppen. */
export const STUETZEN: readonly P2[] = [[-44, -15], [-34, -12], [-34, -22], [-25, -22]], SITZE: readonly P2[] = [[-44, -15], [-34, -22]];
export const INFO = { x: -50.5, z: -22.5, r: 2.3 }, GARDEROBE = { x0: -61, x1: -51, z: -28.6 }, TISCHE: readonly P2[] = [[-60.5, -19], [-57, -19], [-53.5, -19], [-60.5, -23], [-57, -23], [-52, -23.5]];
/** Stücke der Ausstellung: Mitte, halbe Maße, Höhe. */
export const STUECKE = {
  gelaende: { x: -6.4, z: -26.4, a: 1.75, b: 0.85, h: 1.7 }, ruine: { x: -6.5, z: -29.4, a: 3, b: 0.35, h: 2.8 }, pult: { x: 4.5, z: -29.3, a: 1.5, b: 0.5, h: 2 }, kugel: { x: 0.5, z: -17.6, a: 1.2, b: 1.2, h: 4.4 }, kino: { x: 12.15, z: -18.5, a: 1.25, b: 2.4, h: 2.9 },
  kaefer: { x: 9.2, z: -12.2, a: 2.05, b: 0.8, h: 1.5 }, bus: { x: 2.2, z: -11.8, a: 2.2, b: 0.9, h: 2.1 }, trabant: { x: -5.2, z: -14.2, a: 1.75, b: 0.75, h: 1.45 }, boot: { x: -10.6, z: -11.2, a: 2.1, b: 0.8, h: 1.2 },
} as const;
/** Betonteile der Mauer (x, z), Säulen des gläsernen Tors, Tischreihen des Plenarsaals (Mitte), Vitrinen. */
export const MAUER: readonly P2[] = [[-7.4, -10.6], [-6.1, -10.6], [-2.7, -10.6]], TOR: readonly P2[] = [-13, -14.9, -16.8, -18.7, -20.6, -22.5].flatMap((z): P2[] => [[-11.6, z], [-9, z]]), REIHEN: readonly P2[] = [-26.8, -25.4, -24, -22.6].flatMap((z): P2[] => [[2.1, z], [6.9, z]]), VITRINEN: readonly P2[] = [[-3.4, -21.4], [5.4, -17.4], [11.9, -24.6], [11.9, -27.6]];

const st = (s: { x: number; z: number; a: number; b: number; h: number }) => kasten(s.x - s.a, s.x + s.a, s.z - s.b, s.z + s.b, E2 + s.h, E2 - 0.1), um = ([x, z]: P2, a: number, b: number, y0: number, h: number): Kasten => kasten(x - a, x + a, z - b, z + b, y0 + h, y0 - 0.1);
export const HINDERNISSE: readonly Kasten[] = [
  kasten(-63.9, TUER.x - TUER.auf, -4.6, -4.3, 7), kasten(TUER.x + TUER.auf, -58.7, -4.6, -4.3, 7), // Scheiben neben der Tür
  ...STUETZEN.map((p) => um(p, 0.45, 0.45, E0, 14)), ...SITZE.map((p) => um(p, 1.15, 1.15, E0, 1)), um([GROSS.x, GROSS.z], 0.5, 0.5, E0, 6.4),
  kasten(INFO.x - 1.9, INFO.x + 1.9, INFO.z - 1.9, INFO.z + 1.9, E0 + 1.2), kasten(GARDEROBE.x0, GARDEROBE.x1, GARDEROBE.z - 0.4, GARDEROBE.z + 0.4, E0 + 1.15), ...TISCHE.map((p) => um(p, 0.42, 0.42, E1, 0.8)), kasten(-63.4, -62.4, -29, -20, E1 + 1.2, E1 - 0.1),
  ...Object.values(STUECKE).map(st), ...MAUER.map((p) => um(p, 0.6, 0.25, E2, 3.6)), ...TOR.map((p) => um(p, 0.22, 0.22, E2, 4)), ...REIHEN.map((p) => um(p, 1.7, 0.42, E2, 1)), ...VITRINEN.map((p) => um(p, 0.6, 0.5, E2, 2)),
];
/** Grundriss aller Ebenen zusammen; offen ist nur die Seite vor dem Windfang. */
export const UMRISS: readonly P2[] = [[-63.9, -2.4], [-59.5, -2.4], [-59.5, WINDFANG.z], [WINDFANG.x1, WINDFANG.z], [WINDFANG.x1, ECKE.z], [ECKE.x, ECKE.z], [ECKE.x, VORN], [MITTE, VORN], [MITTE, HALLE], [OST, HALLE], [OST, HINTEN], [WEST, HINTEN], [WEST, ECKE.z], [WINDFANG.x0, ECKE.z], [WINDFANG.x0, WINDFANG.z], [-63.9, WINDFANG.z]];

/** Geländer entlang eines Kreisbogens außerhalb (links oder rechts) der Geraden x = `ab`. */
export function bogen(k: { x: number; z: number; r: number }, ab: number, s: 1 | -1, n = 14): P2[] { const g = Math.acos(Math.max(-1, Math.min(1, (s * (ab - k.x)) / k.r))); return Array.from({ length: n + 1 }, (_, i) => { const a = -g + (2 * g * i) / n; return [k.x + s * k.r * Math.cos(a), k.z + k.r * Math.sin(a)]; }); }
const zug = (p: readonly P2[], y: number): Strecke[] => p.slice(1).map((b, i) => ({ a: p[i], b, y0: y, y1: y + 1.05, frei: true }));
const kl = Math.sqrt(KLEIN.r ** 2 - (RAMPE1.x0 - KLEIN.x) ** 2), gr = Math.sqrt(GROSS.r ** 2 - (STEG.x - GROSS.x) ** 2);
/** Geländer mit ihrer Bodenhöhe an beiden Enden (auch fürs Bild). */
export const GELAENDER: readonly { p: readonly P2[]; y: (x: number) => number }[] = [
  { p: [[RAMPE1.x1, RAMPE1.z], [RAMPE1.x0, RAMPE1.z]], y: rampe1 }, { p: [[RAMPE1.x0, RAMPE1.z], [RAMPE1.x0, KLEIN.z + kl]], y: () => E1 }, { p: bogen(KLEIN, RAMPE1.x0, 1), y: () => E1 }, { p: [[RAMPE1.x0, KLEIN.z - kl], [RAMPE1.x0, CAFE.z], [CAFE.x, CAFE.z], [CAFE.x, RAMPE2.z]], y: () => E1 }, { p: [[ECKE.x, ECKE.z], [ECKE.x, CAFE.z], [WEST, CAFE.z]], y: () => E1 },
  { p: [[RAMPE2.x0, RAMPE2.z], [RAMPE2.x1, RAMPE2.z]], y: rampe2 }, { p: [[STEG.x, RAMPE2.z], [STEG.x, GROSS.z - gr]], y: () => E2 }, { p: bogen(GROSS, STEG.x, -1, 20), y: () => E2 }, { p: [[STEG.x, STEG.z], [MITTE, STEG.z]], y: () => E2 },
];
const schraeg = (x0: number, x1: number, z: number, y: (x: number) => number, unten?: number): Strecke[] => Array.from({ length: 10 }, (_, i) => { const a = x0 + ((x1 - x0) * i) / 10, b = x0 + ((x1 - x0) * (i + 1)) / 10, h = y((a + b) / 2); return { a: [a, z], b: [b, z], y0: unten ?? h, y1: h + 1.05, frei: true }; });
const wand = (z0: number, z1: number, y0: number, y1: number): Strecke => ({ a: [MITTE, z0], b: [MITTE, z1], y0, y1 });
export const STRECKEN: readonly Strecke[] = [
  ...schraeg(RAMPE1.x0, RAMPE1.x1, RAMPE1.z, rampe1, E0), { a: [ECKE.x, RAMPE1.z], b: [RAMPE1.x0, RAMPE1.z], y0: E0, y1: E1 - 0.2 }, ...schraeg(RAMPE2.x0, RAMPE2.x1, RAMPE2.z, rampe2), ...GELAENDER.filter((g) => g.y !== rampe1 && g.y !== rampe2).flatMap((g) => zug(g.p, g.y(0))),
  wand(HALLE, HINTEN, E0, 10.9 + 0.4), wand(HALLE, EINLASS.z1, E2, DACH), wand(EINLASS.z0, HINTEN, E2, DACH),
];

/** Alle Böden übereinander an einer Stelle. */
export function hoehen(x: number, z: number): number[] {
  if (!drin(UMRISS, x, z)) return []; if (x > MITTE) return [E2]; const h = [E0];
  if (z > RAMPE1.z && x > RAMPE1.x0 && x < RAMPE1.x1) h.push(rampe1(x)); else if ((x >= ECKE.x && x <= RAMPE1.x0 && z >= CAFE.z) || (x <= CAFE.x && z <= CAFE.z) || imKreis(KLEIN, x, z)) h.push(E1);
  if (z < RAMPE2.z && x > RAMPE2.x0 && x < RAMPE2.x1) h.push(rampe2(x)); else if ((x >= STEG.x && z <= STEG.z) || imKreis(GROSS, x, z)) h.push(E2);
  return h;
}
/** Höchster Boden, auf den man von `y` aus treten kann, sonst der unterste; null außerhalb. */
export function boden(x: number, z: number, y = E0): number | null { const h = hoehen(x, z); if (!h.length) return null; let best = h[0]; for (const q of h) if (q <= y + 0.7 && q > best) best = q; return best; }
/** Glastonne: Achse schräg im Raum, halbe Breite, Unterkante des Bogens über einer Stelle (außerhalb der Tonne das flache Dach). */
export const TONNE = { h: 9.3, x0: ECKE.x, r: 17.65, y: 4.45 }, achse = (x: number) => -17.2 + 0.098 * x;
export const oben = (x: number, z: number) => { const s = Math.abs(z - achse(x)); return x < TONNE.x0 || s >= TONNE.h ? DACH : TONNE.y + Math.sqrt(TONNE.r ** 2 - s * s); };
export const decke = (x: number, z: number) => (z > ECKE.z && x < ECKE.x ? WINDFANG.h : x < MITTE && z > achse(x) + TONNE.h ? VORDACH : DACH) - 0.2;
export const { stoss, strahl } = raumplan(UMRISS, (i) => i === 0, HINDERNISSE, boden, { strecken: STRECKEN, hoehen });
