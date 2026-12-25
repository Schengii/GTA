/**
 * Allgemeine Denkmäler, Wegekreuze, Plastiken und Brunnen (`scripts/blender/bonn_mal.py` → `mal.bin`). Welche Form wo steht, entscheidet der
 * Kachelbau nach Art und Werkstoff in der Karte (`scripts/bonn/denkmale.mjs`); die Nummer eines Dings ist seine Stelle in dieser Liste.
 */
/** Modell, Halbmesser des Hindernisses (m, 0 = keins), Höhe, Sichtweite. Neue Formen nur hinten anfügen, sonst passen die Kacheln nicht mehr. */
export const MALE = [
  ['Stolperstein', 0, 0, 28], ['Stele', 0.45, 2.2, 110], ['Gedenkstein', 0.75, 1.4, 90], ['Standbild-Bronze', 1.05, 4.5, 170], ['Standbild-Stein', 0.8, 3.9, 160], ['Bueste', 0.45, 2.5, 100], ['Ehrenmal', 1.5, 3.1, 170],
  ['Wegekreuz', 0.5, 2.7, 120], ['Bildstock', 0.55, 3, 120], ['Jupitersaeule', 0.75, 6.4, 190], ['Roemischer-Grabstein', 0.5, 2.3, 100], ['Plastik-Stahl', 1, 3.2, 140], ['Plastik-Rost', 1.2, 2.7, 140], ['Plastik-Stein', 0.7, 2.4, 130],
  ['Plastik-Bronze', 0.7, 3.1, 140], ['Plastik-Figur', 0.8, 2.3, 130], ['Installation', 0.6, 2.7, 140], ['Brunnen-Schale', 1.95, 2.4, 150], ['Brunnen-Gross', 4.1, 0.6, 200], ['Brunnen-Figur', 2.4, 3.8, 180], ['Brunnen-Quelle', 1.1, 1.1, 110], ['Geisterrad', 0.5, 1.5, 70], ['Standbild-Marmor', 0.95, 4, 160],
] as const satisfies readonly (readonly [string, number, number, number])[];
export type MalForm = (typeof MALE)[number][0];
/** Aufgestellte Form in Weltkoordinaten. */
export interface Mal { form: number; x: number; y: number; z: number; ry: number; /** Maßstab */ s: number }
/** Zahl im Kachelformat ↔ Form und Maßstab (Brunnen in ihrer echten Größe). */
export const malZahl = (form: number, s = 1) => form + 64 * (s === 1 ? 0 : Math.round(s * 20));
export const malLesen = (n: number): { form: number; s: number } => ({ form: n % 64, s: n < 64 ? 1 : Math.floor(n / 64) / 20 });
