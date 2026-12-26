/**
 * Ausstattung Bonner Gärten (`ThingKind.garten`), Modelle in `garten.bin` aus `scripts/blender/bonn_gaerten.py`. Die Reihenfolge steht in den Kacheln: neue Dinge nur
 * hinten anhängen. `scripts/bonn/gaerten.mjs` stellt sie auf (lädt diese Datei direkt, deshalb ohne Abhängigkeiten), `gartenBauen` in `buildHouses.ts` baut sie ein.
 */
export interface Gartending {
  /** Name des Modells */ name: string; /** Platz, den es braucht (m, Halbmesser) */ r: number; /** Hindernis: Halbmesser und Höhe (m), 0 = keines */ hart: readonly [number, number];
  /** Sichtweite (Ring in `fassaden.ts`) */ ring: 'fine' | 'mid' | 'wide'; /** Länge und Breite (m), auf die das Modell gestreckt wird; 0 = feste Größe */ mass?: readonly [number, number];
}
export const GARTENDINGE = [
  { name: 'Gartensitzgruppe', r: 1.25, hart: [0.75, 0.9], ring: 'mid' },
  { name: 'Sonnenschirm-Garten', r: 0.9, hart: [0.12, 2.3], ring: 'mid' },
  { name: 'Gartengrill', r: 0.45, hart: [0.35, 1], ring: 'fine' },
  { name: 'Pflanzkuebel', r: 0.4, hart: [0.3, 0.6], ring: 'fine' },
  { name: 'Sonnenliege', r: 0.8, hart: [0.4, 0.4], ring: 'fine' },
  { name: 'Trampolin', r: 1.9, hart: [1.6, 2.4], ring: 'mid' },
  { name: 'Gartenschaukel', r: 1.7, hart: [0.3, 2], ring: 'mid' },
  { name: 'Kinderturm', r: 1.9, hart: [0.9, 2.6], ring: 'mid' },
  { name: 'Sandkiste', r: 1, hart: [0, 0], ring: 'fine' },
  { name: 'Waeschespinne', r: 1.4, hart: [0.08, 1.9], ring: 'mid' },
  { name: 'Blumenbeet', r: 1.1, hart: [0, 0], ring: 'mid' },
  { name: 'Gemuesebeet', r: 1.5, hart: [0, 0], ring: 'fine' },
  { name: 'Hochbeet', r: 0.95, hart: [0.7, 0.75], ring: 'fine' },
  { name: 'Gewaechshaus-Garten', r: 1.7, hart: [1.2, 2.1], ring: 'mid' },
  { name: 'Fussballtor', r: 1.2, hart: [0, 0], ring: 'fine' },
  { name: 'Planschbecken', r: 1.2, hart: [0.9, 0.35], ring: 'fine' },
  { name: 'Feuerschale', r: 0.5, hart: [0.3, 0.5], ring: 'fine' },
  { name: 'Vogelhaus', r: 0.3, hart: [0.08, 1.5], ring: 'fine' },
  { name: 'Kompost', r: 0.7, hart: [0.5, 0.8], ring: 'fine' },
  { name: 'Holzstapel', r: 0.9, hart: [0.6, 1.2], ring: 'fine' },
  { name: 'Regentonne', r: 0.4, hart: [0.3, 1], ring: 'fine' },
  { name: 'Schwimmbecken', r: 3, hart: [0, 0], ring: 'mid', mass: [8, 4] },
  { name: 'Gartenpforte', r: 0.6, hart: [0, 0], ring: 'mid', mass: [1.5, 0] },
  { name: 'Gartenpforte-Eisen', r: 0.6, hart: [0, 0], ring: 'mid', mass: [1.5, 0] },
  { name: 'Gartentor', r: 1.6, hart: [0, 0], ring: 'mid', mass: [3.5, 0] },
  { name: 'Rundbecken', r: 2.1, hart: [1.7, 1.1], ring: 'mid', mass: [4, 4] },
] as const satisfies readonly Gartending[];
export type GartenTeil = (typeof GARTENDINGE)[number]['name'];

/** Zahl `n` eines Dings: Stelle in der Liste, dazu Länge und Breite in Viertelmetern. */
export function dingZahl(name: string, l = 0, w = 0): number {
  const i = GARTENDINGE.findIndex((g) => g.name === name); if (i < 0) throw new Error(`Gartending ${name} fehlt`);
  return i + 64 * (Math.round(l * 4) + 128 * Math.round(w * 4));
}
/** Umkehrung: Eintrag und Streckung in Länge (x) und Breite (z). */
export function dingLesen(n: number): { g: Gartending & { name: GartenTeil }; sx: number; sz: number } {
  const g = GARTENDINGE[n % 64], rest = Math.floor(n / 64), l = (rest % 128) / 4, w = Math.floor(rest / 128) / 4, m = 'mass' in g ? g.mass : null;
  return { g, sx: m && m[0] && l ? l / m[0] : 1, sz: m && m[1] && w ? w / m[1] : 1 };
}
