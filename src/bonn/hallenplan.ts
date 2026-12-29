/**
 * Grundriss der Empfangshalle im Bonner Hauptbahnhof, rein: Vorhalle, Halle, Durchgang zu Gleis 1. Maß des Modells `Bonn-Hauptbahnhof` (`landmarks.ts`; +z zur Stadt, y = 0 auf dem Gehweg).
 * Außenmaße und Türen stehen in `scripts/blender/bonn_bahnhof.py` und müssen dazu passen. Höhen und Einrichtung aus Fotos geschätzt (`docs/BONN-VORLAGEN.md`).
 */
import { type Kasten, type P2, drin, kasten, rampe, raumplan } from './raumplan';

/** Hallenboden (oberste Stufe der Freitreppe), Bahnsteig von Gleis 1, halbe Breite, Innenseite der Schauwand, der Wand zum Durchgang und der Rückwand. */
export const BODEN = 0.9, STEIG = 1.86, BREIT = 8.2, VORN = -1.9, MITTE = -12.4, WAND = 0.5, HINTEN = -18.35, DECKE = 11.9, SOCKEL = 4.3;
/** Vorhalle hinter den Säulen; drei Eingänge: Mitten, halbe Breite des Felds, halbe Breite der offenen Tür, Ebene der Scheiben, Höhe der Flügel. */
export const VORHALLE = { x: 4.7, z: 0.45, h: 5.9 }, EINGANG = { x: [-3.187, 0, 3.187], b: 1.243, auf: 0.62, z: -1.66, h: 3.3 };
/** Türen zum Bahnsteig, Durchgänge unter der Anzeigetafel (Mitte, halbe Breite), Stufen dahinter. */
export const AUSGANG = { x: [-5.112, 0, 5.112], b: 0.95, z: -18.5, h: 4.3 }, BOGEN = { x: [-4.9, 0, 4.9], b: 2.05, h: 4.7 }, STUFEN = { von: -13.8, bis: -15.9, n: 7 };
/** Einrichtung: Auskunft, Bänke (Mitte, z), Automaten an den Seitenwänden, Schließfächer. */
export const AUSKUNFT = { x0: 4.7, x1: 7.1, z0: -10.9, z1: -9.4 }, BAENKE: readonly P2[] = [[-3.4, -6.4], [3.4, -6.4]], BANK = { x: 1.3, z: 0.62 }, AUTOMATEN: readonly number[] = [-2.75, -3.65], FAECHER = { x0: 7.6, z0: -18.2, z1: -16.1 };

const beide = (l: readonly Kasten[]) => l.flatMap((k) => [k, { ...k, x0: -k.x1, x1: -k.x0 }]), E = EINGANG, A = AUSGANG;
export const HINDERNISSE: readonly Kasten[] = [
  ...beide([kasten(3.96, 4.8, -0.72, 0.12, 6), kasten(1.03, 1.87, -0.72, 0.12, 6)]), // Säulen der Vorhalle
  ...beide([kasten(E.x[2] - E.b, E.x[2] - E.auf, VORN, E.z + 0.1, 6), kasten(E.x[2] + E.auf, 4.8, VORN, E.z + 0.1, 6), kasten(E.auf, E.b, VORN, E.z + 0.1, 6), kasten(E.b, E.x[2] - E.b, VORN, -1.6, 6)]), // Scheiben und Pfeiler zwischen den Türen
  ...beide([kasten(BOGEN.x[2] + BOGEN.b, BREIT, MITTE - WAND, MITTE, 12), kasten(BOGEN.b, BOGEN.x[2] - BOGEN.b, MITTE - WAND, MITTE, 12)]),
  kasten(AUSKUNFT.x0, AUSKUNFT.x1, AUSKUNFT.z0, AUSKUNFT.z1, BODEN + 2.4), ...BAENKE.map(([x, z]) => kasten(x - BANK.x, x + BANK.x, z - BANK.z, z + BANK.z, BODEN + 0.85)),
  ...beide(AUTOMATEN.map((z) => kasten(BREIT - 0.6, BREIT, z - 0.42, z + 0.42, BODEN + 1.9))), kasten(FAECHER.x0, BREIT, FAECHER.z0, FAECHER.z1, STEIG + 2),
  ...beide([kasten(BOGEN.b + 0.35, BOGEN.b + 0.43, STUFEN.bis - 0.1, STUFEN.von + 0.1, STEIG + 1)]), // Handläufe
  ...beide([kasten(1.65, 2.05, -11.9, -11.5, BODEN + 1)]), // Abfallbehälter
];
/** So weit reicht der Raum vor den Türen auf den Bahnsteig: bis hinter den Umriss des Hauses aus der Karte, der dort sonst niemanden hineinließe. */
const AUSSEN = -19.9;
/** Innenkante der Wände; offen sind die Seite zur Freitreppe und die drei Türen zum Bahnsteig. */
export const UMRISS: readonly P2[] = [[-VORHALLE.x, VORHALLE.z], [VORHALLE.x, VORHALLE.z], [VORHALLE.x, VORN], [BREIT, VORN], [BREIT, HINTEN], ...[...A.x].reverse().flatMap((x): P2[] => [[x + A.b, HINTEN], [x + A.b + 0.6, AUSSEN], [x - A.b - 0.6, AUSSEN], [x - A.b, HINTEN]]), [-BREIT, HINTEN], [-BREIT, VORN], [-VORHALLE.x, VORN]];
const offen = (i: number) => i === 0 || (UMRISS[i][1] === AUSSEN && UMRISS[i + 1][1] === AUSSEN);

/** Höhe des Fußbodens; null außerhalb. */
export function boden(x: number, z: number): number | null { return drin(UMRISS, x, z) ? rampe(z, STUFEN.bis, STUFEN.von, STEIG, BODEN) : null; }
export const decke = (_x: number, z: number) => (z > VORN ? VORHALLE.h - 0.4 : z < MITTE ? 5 : DECKE - 0.4);
export const { stoss, strahl } = raumplan(UMRISS, offen, HINDERNISSE, boden);
