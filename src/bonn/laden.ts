/**
 * Einteilung der Bonner Ladenfronten, rein und ohne Abhängigkeiten: Welche Läden eine Wand hat, wo Pfeiler, Schaufenster, Tür, Schild und Hauseingang
 * liegen. Der Wand-Shader (`wallMat` in `materials.ts`) zeichnet nach denselben Zahlen, die Bauteile (`ladenfront.ts`) sitzen darauf.
 */
import { SHOPS } from './format';

/** Maße (m): Rand der Wand, halbe Breite eines Pfeilers zwischen zwei Läden, Unter- und Oberkante des Schildbands unter der Decke, Breite einer Scheibe, höchste Scheibe, breitestes Schriftfeld, Streifen für den Hauseingang. */
export const LADEN = { rand: 0.25, pfeiler: 0.22, band: 0.95, bandOben: 0.32, scheibe: 1.7, hoch: 3.3, schrift: 4.2, eingang: 1.6 } as const;
/** Brüstung unter dem Schaufenster als Anteil der Scheibenhöhe; ab dieser Höhe (m) hat das Fenster ein Oberlicht, dessen Kämpfer bei diesem Anteil liegt. */
export const BRUESTUNG = 0.17, OBERLICHT = { ab: 2.85, bei: 0.8 } as const;
/** Kennfarben der Läden (linear), Schriftzüge und Rahmen: dunkles Metall, helles Metall, Holz, Bronze. */
export const KENNFARBE = [[0.42, 0.03, 0.035], [0.02, 0.07, 0.17], [0.02, 0.12, 0.07], [0.03, 0.03, 0.035], [0.6, 0.58, 0.53], [0.05, 0.05, 0.055], [0.2, 0.04, 0.09], [0.5, 0.2, 0.03]] as const;
export const RAHMEN = [[0.035, 0.037, 0.04], [0.36, 0.37, 0.37], [0.07, 0.03, 0.014], [0.09, 0.06, 0.035]] as const;
/** Farben, die zur Ladenart gehören: Apotheke rot auf Weiß, Büdchen gelb, Bank blau. */
const FEST: Partial<Record<(typeof SHOPS)[number], readonly [number, number, number]>> = { apotheke: [0.62, 0.6, 0.56], kiosk: [0.6, 0.42, 0.03], bank: [0.02, 0.08, 0.2] };

/** Feld im Bildatlas `auslagen.webp` (Spalte + 4 · Zeile ab unten, `scripts/blender/bonn_auslagen.py`): Auslage hinter der Scheibe und Rückwand des Raums. */
const VORN = { mode: 16, schuhe: 17, brot: 18, schmuck: 19, brillen: 12, buecher: 13, blumen: 14, gast: 15, cafe: 8, haus: 9, technik: 10, praxis: 11 } as const, HINTEN = { mode: 4, waren: 5, buch: 6, brot: 7, gast: 0, praxis: 1, vitrine: 2, haus: 3 } as const;
export const AUSLAGE: Record<(typeof SHOPS)[number], readonly [keyof typeof VORN, keyof typeof HINTEN]> = {
  laden: ['haus', 'haus'], baeckerei: ['brot', 'brot'], kleidung: ['mode', 'mode'], gaststaette: ['gast', 'gast'], cafe: ['cafe', 'brot'], imbiss: ['cafe', 'gast'], apotheke: ['praxis', 'praxis'], friseur: ['praxis', 'praxis'], kiosk: ['technik', 'waren'],
  supermarkt: ['haus', 'waren'], optiker: ['brillen', 'vitrine'], juwelier: ['schmuck', 'vitrine'], buch: ['buecher', 'buch'], bank: ['praxis', 'praxis'], blumen: ['blumen', 'haus'], fahrrad: ['technik', 'haus'], schuhe: ['schuhe', 'mode'], technik: ['technik', 'haus'], arzt: ['praxis', 'praxis'], hotel: ['gast', 'gast'],
};
export const feldVorn = (k: number) => VORN[AUSLAGE[SHOPS[k - 1]][0]], feldHinten = (k: number) => HINTEN[AUSLAGE[SHOPS[k - 1]][1]];

/** Gestalt des Ladens aus Art (1 …) und Spielart (0 bis 15), dieselbe Rechnung im Shader: Name 0–7, Kennfarbe, Schild (0 Band, 1 Einzelbuchstaben auf der Wand, 2 Tafel, 3 dunkles Band), Rahmen. */
export const gestalt = (art: number, va: number) => ({ name: va % 8, kenn: (va * 3 + art * 5) % 8, schild: (va * 7 + art) % 4, rahmen: (va * 5 + art * 3) % 4, nische: (va * 3 + art) % 5 < 2 });
export const kennfarbe = (art: number, va: number): readonly number[] => FEST[SHOPS[art - 1]] ?? KENNFARBE[gestalt(art, va).kenn];

/** Laden an einer Wand: Einheit `i` von `un`, von `a` bis `b` (m ab der linken Kante), Art (Stelle in `SHOPS` + 1), Spielart. */
export interface Laden { i: number; a: number; b: number; art: number; va: number }
/** Streifen für den Eingang zu den Wohnungen: links (−1) oder rechts (1) neben den Läden, 0 = keiner. */
export const eingangSeite = (L: number, door: boolean, seed: number, un: number): -1 | 0 | 1 => (door && (L - 2 * LADEN.rand - LADEN.eingang) / un > 3.6 ? (seed % 2 ? -1 : 1) : 0);
/** Bereich der Läden (m) ohne Rand und Hauseingang. */
export function ladenzeile(L: number, side: -1 | 0 | 1): [number, number] { return [LADEN.rand + (side < 0 ? LADEN.eingang : 0), L - LADEN.rand - (side > 0 ? LADEN.eingang : 0)]; }
/**
 * Teilt die Wand unter ihre Läden auf: mindestens so viele Einheiten wie Läden in der Karte, sonst je 7,5 m eine, aber keine unter 2,6 m. Jeder Laden bekommt die
 * nächste freie Einheit, übrige Einheiten gehören dem nächsten Laden (große Geschäfte haben mehrere Schaufenster).
 */
export function laeden(L: number, shops: readonly (readonly [number, number])[], seed: number, door: boolean): { un: number; side: -1 | 0 | 1; list: Laden[] } {
  if (!shops.length || L < 1.4) return { un: 0, side: 0, list: [] };
  const un = Math.max(1, Math.min(15, Math.max(shops.length, Math.floor(L / 7.5)), Math.floor((L - 0.5) / 2.6))), side = eingangSeite(L, door, seed, un), [a, b] = ladenzeile(L, side), w = (b - a) / un, wem = new Array<number>(un).fill(-1);
  shops.forEach(([s], j) => { let best = -1, bd = Infinity; for (let i = 0; i < un; i++) if (wem[i] < 0) { const d = Math.abs(a + (i + 0.5) * w - s / 100); if (d < bd) { bd = d; best = i; } } if (best >= 0) wem[best] = j; });
  const fest = wem.map((j, i) => [j, i] as const).filter(([j]) => j >= 0);
  const list = wem.map((j, i): Laden => { const q = j >= 0 ? j : fest.reduce((m, n) => (Math.abs(n[1] - i) < Math.abs(m[1] - i) ? n : m))[0], art = shops[q][1] + 1; return { i, a: a + i * w, b: a + (i + 1) * w, art, va: (seed * 7 + q * 5 + art * 3 + (seed >> 4)) % 16 }; });
  return { un, side, list };
}
/** Scheiben eines Ladens: Anzahl, Breite, Nummer der Tür; Höhe von Decke, Schildband und Scheibe über dem Boden (`gh` = Höhe des Erdgeschosses). */
export function scheiben(q: Pick<Laden, 'a' | 'b'>, gh: number) {
  const uw = q.b - q.a, n = Math.max(uw < 3 ? 1 : 2, Math.floor((uw - 2 * LADEN.pfeiler) / LADEN.scheibe + 0.5)), w = (uw - 2 * LADEN.pfeiler) / n, band = gh - LADEN.band, hoch = Math.min(band - 0.12, LADEN.hoch); return { n, w, tuer: Math.floor(n * 0.5), band, hoch, bruestung: hoch * BRUESTUNG };
}
