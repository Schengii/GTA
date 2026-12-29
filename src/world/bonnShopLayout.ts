/**
 * Begehbare Bonner Läden: Aufstellung der Möbel je Ladenart (klein, gehört zum Hauptbundle). `bonnRooms.ts` stellt danach die Modelle auf, die
 * Kollision (`bonnBoxes`) rechnet mit denselben Plätzen und den Grundrissen aus `FUSS`; ein Test vergleicht diese mit den Modellen.
 */
import type { BonnKind } from '../gameplay/bonnShops';
import type { Guest, InteriorBox } from './interiorLayout';

/** Grundriss der Modelle (m, vor der Drehung): x0, x1, z0, z1. */
export const FUSS = {
  Brotwand: [-1.72, 1.72, 0, 0.53], Kleiderwand: [-1.2, 1.2, 0, 0.48], Kleiderkarussell: [-0.58, 0.58, -0.58, 0.58], Pullovertisch: [-0.8, 0.8, -0.48, 0.48], Kleiderpuppe: [-0.35, 0.35, -0.2, 0.2],
  Umkleiden: [-1.21, 1.21, 0, 1.23], Standspiegel: [-0.36, 0.36, -0.36, 0.08], Schuhwand: [-1.2, 1.2, 0, 0.36], Anprobebank: [-0.8, 0.8, -0.26, 0.57], Brillenwand: [-1.2, 1.2, 0, 0.33], Sehtest: [-0.63, 0.65, -0.37, 0.37],
  Apothekenwand: [-1.6, 1.6, 0, 0.47], Buechertisch: [-0.85, 0.85, -0.5, 0.5], Geschenketisch: [-0.85, 0.85, -0.5, 0.52], Bindetisch: [-1, 1, -0.4, 0.4], Blumenwand: [-1.2, 1.2, 0, 0.57], Vorfuehrtisch: [-1, 1, -0.45, 0.45],
  Bildschirmwand: [-1.6, 1.6, 0, 0.44], Ladenrad: [-0.88, 0.88, -0.3, 0.3], Zubehoerwand: [-1.2, 1.25, 0, 0.37], Obststand: [-0.84, 0.84, 0.05, 0.88], Kuehltruhe: [-1.21, 1.21, -0.48, 0.48], Kassentisch: [-1.52, 1.52, -0.47, 0.56],
  Zapftheke: [-2.5, 2.5, -0.45, 0.53], Rueckbuefett: [-2.23, 2.23, -0.01, 0.5], Wirtshaustisch: [-0.85, 0.85, -1, 1],
  Baeckertheke: [-2.05, 2.05, -0.48, 0.48], Tresen: [-2.81, 2.81, -0.51, 0.55], Tresenkurz: [-1.41, 1.41, -0.51, 0.55], Tabakregal: [-2.12, 2.12, -0.01, 0.29], Warenregal: [-1.65, 1.65, -0.48, 0.48], Getraenkewand: [-2.9, 2.9, -0.46, 0.52],
  Zeitungsstaender: [-0.7, 0.7, -0.24, 0.24], Kaffeestation: [-1.33, 1.33, -0.5, 0.52], Cafetisch: [-0.44, 0.44, -0.44, 0.44], Schalenstuhl: [-0.22, 0.22, -0.25, 0.23], Barhocker: [-0.21, 0.21, -0.2, 0.2], Buecherwand: [-0.65, 0.65, -0.26, 0.26],
  Buecherregal: [-0.65, 0.65, -0.17, 0.17], Sessel: [-0.5, 0.5, -0.5, 0.48], Couchtisch: [-0.6, 0.6, -0.33, 0.33], Schreibtisch: [-0.95, 0.95, -0.43, 0.43], Stuhl: [-0.21, 0.21, -0.26, 0.21], Pflanze: [-0.3, 0.3, -0.3, 0.3], Produktregal: [-0.9, 0.9, 0, 0.33],
  Preisstaender: [-0.3, 0.3, -0.19, 0.19], Prospektstaender: [-0.25, 0.25, -0.17, 0.2], Werkbank: [-1.2, 1.2, -0.4, 0.54], Wartebank: [-0.8, 0.8, -0.3, 0.26], Behandlungsliege: [-1, 1.05, -0.38, 0.38], Trennvorhang: [-1.35, 1.35, -0.05, 0.05],
  Medikamentenschrank: [-1.01, 1.01, -0.23, 0.26], Aktenschrank: [-0.3, 0.3, -0.3, 0.35], Waschplatz: [-0.49, 0.57, 0, 0.58], Schmuckvitrine: [-0.72, 0.72, -0.47, 0.47],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type LadenMoebel = keyof typeof FUSS;
/** Platz: Modell, x, z, Drehung, Farbe des Bezugs, Höhe über dem Boden (hängende Teile ab 0,4 m versperren nichts). */
export type Platz = readonly [LadenMoebel, number, number, number?, number?, number?];

const R = Math.PI / 2, HX = 8, HZ = 5.6;
/** An der linken, rechten und hinteren Wand (Rücken des Modells an der Wand). */
const links = (m: LadenMoebel, z: number, farbe?: number, y?: number): Platz => [m, -HX + 0.02, z, R, farbe, y], rechts = (m: LadenMoebel, z: number, farbe?: number, y?: number): Platz => [m, HX - 0.02, z, -R, farbe, y], hinten = (m: LadenMoebel, x: number, farbe?: number, y?: number): Platz => [m, x, -HZ + 0.02, 0, farbe, y];
/** Verkaufstisch: Das Personal steht dahinter, davor endet der begehbare Bereich. */
const THEKE = -1.9;
const cafetisch = (x: number, z: number, farbe: number): Platz[] => [['Cafetisch', x, z], ['Schalenstuhl', x - 0.75, z, R, farbe], ['Schalenstuhl', x + 0.75, z, -R, farbe]];
const ecken = (farbe: number): Platz[] => [['Pflanze', -HX + 0.75, HZ - 0.75, 0.4, farbe], ['Pflanze', HX - 0.75, HZ - 0.75, 2, farbe]];

export const EINRICHTUNG: Record<BonnKind, readonly Platz[]> = {
  bakery: [['Baeckertheke', 0, THEKE], hinten('Brotwand', -1.78), hinten('Brotwand', 1.78), ...[0.4, 3.0].flatMap((z) => [...cafetisch(-5.4, z, 0xb98a5a), ...cafetisch(5.4, z, 0xb98a5a)]), hinten('Produktregal', -5.6, 0, 0.45), hinten('Produktregal', 5.6, 0, 0.45), ['Pflanze', -HX + 0.8, -2.4, 1, 0xd8c8a4], ['Pflanze', HX - 0.8, -2.4, 2, 0xd8c8a4]],
  clothes: [['Tresenkurz', 0, THEKE, 0, 0xe9e4d8], hinten('Kleiderwand', -4.6, 0xcfc4b0), hinten('Kleiderwand', 4.6, 0xcfc4b0), links('Kleiderwand', -0.4, 0xcfc4b0), links('Kleiderwand', 2.3, 0xcfc4b0), rechts('Kleiderwand', 0.2, 0xcfc4b0), rechts('Umkleiden', 3.4, 0x6e2f3a),
    ['Kleiderkarussell', -4.6, 0.2, 0, 0x8c2f34], ['Kleiderkarussell', -4.6, 2.7, 1, 0x2b3a55], ['Pullovertisch', 3.9, 0.1, 0, 0x8c2f34], ['Kleiderpuppe', -2.7, 4.6, 0.3 + Math.PI, 0x7a5a3c], ['Kleiderpuppe', 2.7, 4.6, -0.3 + Math.PI, 0x2f4a3c], ['Standspiegel', 4.6, 4.8, Math.PI], ['Pflanze', -HX + 0.75, HZ - 0.75, 0.4, 0xd8d0c0]],
  shoes: [['Tresenkurz', 0, THEKE, 0, 0x7a4a2c], ...[-4.6, 4.6].map((x) => hinten('Schuhwand', x, 0x8a3a2c)), ...[-0.5, 2.1].flatMap((z) => [links('Schuhwand', z, 0x8a3a2c), rechts('Schuhwand', z, 0x8a3a2c)]),
    ['Anprobebank', -4.4, 1.6, -R, 0x8a3a2c], ['Anprobebank', 4.4, 1.6, R, 0x8a3a2c], ['Standspiegel', -5.4, 4.8, Math.PI], ['Geschenketisch', 5.0, 4.4, 0, 0xc09a68], ['Pflanze', -HX + 0.75, HZ - 0.75, 0.4, 0xd8d0c0]],
  optician: [['Tresenkurz', 0, THEKE, 0, 0x2f5a6a], hinten('Brillenwand', -4.4, 0x2f5a6a), hinten('Brillenwand', 4.4, 0x2f5a6a), ...[-0.3, 2.3].flatMap((z) => [links('Brillenwand', z, 0x2f5a6a), rechts('Brillenwand', z, 0x2f5a6a)]),
    ['Schreibtisch', 4.4, 1.0, 0, 0x2f5a6a], ['Stuhl', 4.0, 1.9, Math.PI, 0xc8d0d0], ['Stuhl', 4.8, 1.9, Math.PI, 0xc8d0d0], ['Sehtest', -4.5, 1.4, 0, 0x2a3f4a], ...ecken(0xe4e6e2)],
  pharmacy: [['Tresen', 0, THEKE, 0, 0xf0efe8], ...[-3.3, 0, 3.3].map((x) => hinten('Apothekenwand', x)), ['Warenregal', -4.3, 2.0, R, 0xc8141c], ['Warenregal', 4.3, 2.0, -R, 0xc8141c], ...[0.7, 3.95].flatMap((z) => [links('Apothekenwand', z), rechts('Apothekenwand', z)]), ['Prospektstaender', 2.3, 5.0, Math.PI]],
  newsstand: [['Tresenkurz', 0, THEKE, 0, 0xd8a020], hinten('Tabakregal', 0, undefined, 1.12), ['Getraenkewand', -HX + 0.46, 1.75, R, 0xd8a020], ['Warenregal', -4.0, 2.2, R, 0xd8a020], ...[-0.2, 1.4, 3.0].map((z): Platz => ['Zeitungsstaender', HX - 0.3, z, -R]), ['Kaffeestation', 4.6, -4.95], ...cafetisch(4.3, 3.4, 0x2f3338), ['Prospektstaender', 2.3, 5.0, Math.PI]],
  grocery: [['Kassentisch', 0, THEKE, 0, 0x2f7a44], ['Getraenkewand', -HX + 0.46, 1.6, R, 0x2f7a44], ['Warenregal', -4.0, 2.0, R, 0x2f7a44], ['Warenregal', 3.6, 1.9, R, 0x2f7a44], ...[0.1, 1.95, 3.8].map((z) => rechts('Obststand', z)), ['Kuehltruhe', -5.6, -4.6, 0, 0x2f7a44], ['Kuehltruhe', 5.6, -4.6, 0, 0x2f7a44], ...[-1.75, 1.75].map((x): Platz => ['Warenregal', x, -5.1, 0, 0x2f7a44])],
  books: [['Tresenkurz', 0, THEKE, 0, 0x5e3d26], ...[-6.6, -5.25, -3.9, 3.9, 5.25, 6.6].map((x): Platz => ['Buecherwand', x, -HZ + 0.28]), ...[-1.2, 0.12, 1.44, 2.76].flatMap((z): Platz[] => [['Buecherwand', -HX + 0.28, z, R], ['Buecherwand', HX - 0.28, z, -R]]),
    ['Buechertisch', -4.0, 0.4], ['Buechertisch', -4.0, 3.2], ['Buechertisch', 4.0, 0.4], ['Sessel', 3.6, 3.6, R * 0.8, 0x7a2f2a], ['Sessel', 5.9, 3.6, -R * 0.8, 0x7a2f2a], ['Couchtisch', 4.75, 3.9], ...ecken(0xb8a88c)],
  flowers: [['Tresenkurz', 0, THEKE, 0, 0x4f6f52], ...[-4.5, 4.5].map((x) => hinten('Blumenwand', x)), ...[-0.2, 2.4].map((z) => links('Blumenwand', z)), rechts('Blumenwand', -0.2), ['Bindetisch', 5.0, 2.6], ['Geschenketisch', -4.0, 1.4, R, 0xe4ddd0], ...ecken(0xa8623c), ['Pflanze', -3.0, 4.6, 1, 0xe4e0d6], ['Pflanze', 3.0, 4.6, 3, 0x4a5a6a]],
  bikes: [['Tresenkurz', 0, THEKE, 0, 0x2a5f8a], ...[-4.6, 4.6].map((x) => hinten('Zubehoerwand', x, 0x2a5f8a)), ...[-0.4, 0.75, 1.9, 3.05].map((z, i): Platz => ['Ladenrad', -4.9, z, 0.12, [0xb8322c, 0x2a5f8a, 0x2f3338, 0x3f7a52][i]]), ...[0.75, 1.9].map((z, i): Platz => ['Ladenrad', 4.7, z, Math.PI - 0.12, [0xe0a020, 0xd8d4ca][i]]), rechts('Zubehoerwand', 1.4, 0x2a5f8a), ['Werkbank', 5.0, 4.9, Math.PI], ['Pflanze', -HX + 0.75, HZ - 0.75, 0.4, 0x3a4a5a]],
  tech: [['Tresenkurz', 0, THEKE, 0, 0x2f3f52], ...[-4.7, 4.7].map((x) => hinten('Bildschirmwand', x, 0x2f7ac8)), links('Bildschirmwand', 1.4, 0x2f7ac8), rechts('Bildschirmwand', 1.4, 0x2f7ac8), ...[0.2, 3.2].flatMap((z): Platz[] => [['Vorfuehrtisch', -3.9, z], ['Vorfuehrtisch', 3.9, z]]), ...ecken(0xe4e6e8)],
  doctor: [['Tresenkurz', 0, THEKE, 0, 0xe4ebec], ...[-6.6, -5.98, -5.36, -4.74].map((x): Platz => ['Aktenschrank', x, -HZ + 0.36, 0, 0xb4c0c4]), ['Medikamentenschrank', 5.2, -HZ + 0.28], ['Wartebank', -HX + 0.4, 0.3, R, 0x3f7a86], ['Wartebank', -HX + 0.4, 2.3, R, 0x3f7a86], ['Wartebank', -4.4, HZ - 0.45, Math.PI, 0x3f7a86], ['Couchtisch', -5.6, 1.3, R, 0xc09a68],
    ['Behandlungsliege', 5.6, 1.0, 0, 0x3f7a86], ['Trennvorhang', 5.9, 2.6, 0, 0xa8ccd0], ['Waschplatz', HX - 0.02, -0.4, -R], ['Prospektstaender', 2.4, 5.0, Math.PI], ...ecken(0xe4e6e2)],
  gifts: [['Tresenkurz', 0, THEKE, 0, 0x8a4a5a], ...[-6.3, -4.2, 4.2, 6.3].map((x) => hinten('Produktregal', x, undefined, 0.45)), ...[-0.4, 1.6, 3.6].flatMap((z) => [links('Produktregal', z, undefined, 0.45), rechts('Produktregal', z, undefined, 0.45)]), ['Geschenketisch', -4.1, 0.2, 0, 0xd9d0bc], ['Geschenketisch', -4.1, 3.0, 0, 0x7a9a90], ['Geschenketisch', 4.1, 0.2, 0, 0x7a9a90], ['Buechertisch', 4.1, 3.0], ['Prospektstaender', 2.3, 5.0, Math.PI]],
  tavern: [['Zapftheke', 0, THEKE], hinten('Rueckbuefett', 0), ...[0.2, 3.4].flatMap((z): Platz[] => [['Wirtshaustisch', -5.3, z, 0, 0x5a2a24], ['Wirtshaustisch', 5.3, z, 0, 0x5a2a24]]), ...[-1.8, -0.6, 0.6, 1.8].map((x): Platz => ['Barhocker', x, -0.75, 0, 0x5a2a24]), ['Wirtshaustisch', -5.6, -3.9, 0, 0x5a2a24], ['Wirtshaustisch', 5.6, -3.9, 0, 0x5a2a24]],
};

/** Kundschaft: im Wirtshaus und beim Bäcker sitzend, sonst vor den Regalen. */
export const BONN_GUESTS: Partial<Record<BonnKind, readonly Guest[]>> = {
  bakery: [{ x: -6.15, z: 0.4, ry: R, seat: 0.48 }, { x: 6.15, z: 3.0, ry: -R, seat: 0.48 }, { x: 4.65, z: 3.0, ry: R, seat: 0.48 }],
  clothes: [{ x: -5.9, z: 1.2, ry: -R }, { x: 3.7, z: 1.1, ry: Math.PI }], shoes: [{ x: -4.7, z: 1.1, ry: -R, seat: 0.48 }, { x: 6.9, z: 0.3, ry: R }], optician: [{ x: 4.0, z: 1.8, ry: Math.PI, seat: 0.46 }, { x: -6.7, z: 2.6, ry: -R }],
  pharmacy: [{ x: 5.7, z: 1.4, ry: R }], newsstand: [{ x: 6.9, z: 0.8, ry: R }], grocery: [{ x: -5.6, z: 2.6, ry: -R }, { x: 6.2, z: 1.2, ry: R }], books: [{ x: 5.75, z: 3.55, ry: -R * 0.8, seat: 0.45 }, { x: -4.4, z: 1.35, ry: Math.PI }], flowers: [{ x: -6.6, z: 1.0, ry: -R }],
  bikes: [{ x: 6.7, z: 0.9, ry: R }], tech: [{ x: -4.3, z: 1.1, ry: Math.PI }, { x: 4.2, z: 2.3, ry: 0 }], doctor: [{ x: -HX + 0.55, z: 0.0, ry: R, seat: 0.46 }, { x: -4.1, z: HZ - 0.6, ry: Math.PI, seat: 0.46 }], gifts: [{ x: 4.4, z: 1.2, ry: Math.PI }],
  tavern: [{ x: -5.6, z: -0.52, ry: 0, seat: 0.51 }, { x: -4.9, z: 0.92, ry: Math.PI, seat: 0.51 }, { x: 5.0, z: 2.68, ry: 0, seat: 0.51 }, { x: 5.6, z: 4.12, ry: Math.PI, seat: 0.51 }, { x: -1.8, z: -0.75, ry: Math.PI, seat: 0.82 }],
};

/** Kollisionskästen einer Ladenart, aus Plätzen und Grundrissen gerechnet (schräg stehende Möbel bekommen den umschließenden Kasten). */
export function bonnBoxes(kind: BonnKind): InteriorBox[] {
  return EINRICHTUNG[kind].filter((p) => (p[5] ?? 0) < 0.4).map(([m, x, z, ry = 0]) => {
    const [x0, x1, z0, z1] = FUSS[m], c = Math.cos(ry), s = Math.sin(ry), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2;
    return { x: x + mx * c + mz * s, z: z - mx * s + mz * c, hx: Math.abs(c) * hx + Math.abs(s) * hz, hz: Math.abs(s) * hx + Math.abs(c) * hz };
  });
}
