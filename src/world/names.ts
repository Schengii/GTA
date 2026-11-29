import { hashCoords } from './rng';
import { BLOCK, CELL, ROAD } from './city';
import { isMainLine } from './network';

/** Ortsname der Stadt. */
export const CITY_NAME = 'Neustadt';

const mod = (a: number, n: number) => ((a % n) + n) % n;

// Hauptstraßen (31 Namen, Primzahl: innerhalb von 31 Hauptlinien eindeutig) und Nebenstraßen (61 Namen)
const MAIN_NAMES = [
  'Hauptstraße', 'Bahnhofstraße', 'Goethestraße', 'Schillerallee', 'Kaiserstraße', 'Marktallee', 'Hafenstraße', 'Lessingstraße',
  'Berliner Allee', 'Ringstraße', 'Gartenstraße', 'Industriestraße', 'Universitätsallee', 'Rathausstraße', 'Parkallee', 'Mozartstraße',
  'Bismarckstraße', 'Friedrichstraße', 'Schlossallee', 'Lindenallee', 'Kirchstraße', 'Sonnenallee', 'Poststraße', 'Wilhelmstraße',
  'Königsallee', 'Beethovenstraße', 'Stadionallee', 'Messestraße', 'Brückenstraße', 'Südallee', 'Nordring',
];
const SIDE_NAMES = [
  'Am Markt', 'Rosenweg', 'Birkenweg', 'Mühlenweg', 'Lindenweg', 'Eichenweg', 'Schulweg', 'Kirchgasse', 'Bäckergasse', 'Fischergasse',
  'Gerberweg', 'Tulpenweg', 'Kastanienweg', 'Am Hafen', 'Brunnenweg', 'Wiesenweg', 'Bergweg', 'Talweg', 'Waldweg', 'Feldweg',
  'Schmiedegasse', 'Weberweg', 'Ahornweg', 'Fliederweg', 'Am Park', 'Am Bahnhof', 'Gärtnerweg', 'Uferweg', 'Sonnenweg', 'Mondgasse',
  'Sternweg', 'Veilchenweg', 'Nelkenweg', 'Buchenweg', 'Tannenweg', 'Kiefernweg', 'Erlenweg', 'Pappelweg', 'Weidenweg', 'Am Teich',
  'Quellenweg', 'Hohlweg', 'Zollgasse', 'Steingasse', 'Ziegelweg', 'Kohlgasse', 'Salzgasse', 'Pfarrgasse', 'Domgasse', 'Klostergasse',
  'Schlossgasse', 'Burgweg', 'Turmgasse', 'Gerstenweg', 'Roggenweg', 'Haferweg', 'Heideweg', 'Moorweg', 'Dorfstraße', 'Am Anger', 'Lerchenweg',
];

/** Straßenname einer Linie. axis 'x' = Straße verläuft in x-Richtung (Linie j), 'z' = verläuft in z-Richtung (Linie i). */
export function streetName(axis: 'x' | 'z', line: number): string {
  const off = axis === 'x' ? 0 : 11;
  if (isMainLine(line)) return MAIN_NAMES[mod(Math.round(line / 3) * 5 + off, MAIN_NAMES.length)];
  return SIDE_NAMES[mod(line * 7 + off * 3, SIDE_NAMES.length)];
}

export type District = 'Zentrum' | 'Altstadt' | 'Hafenviertel' | 'Wohnviertel' | 'Industriegebiet' | 'Parkviertel';
const OUTER: District[] = ['Altstadt', 'Hafenviertel', 'Wohnviertel', 'Wohnviertel', 'Industriegebiet', 'Parkviertel'];
const REGION = 5; // Zellen pro Bezirksfeld

/** Stadtbezirk an einer Weltposition (Felder von 5×5 Zellen; Zentrum um den Ursprung). */
export function districtAt(x: number, z: number): District {
  const ri = Math.floor(x / CELL / REGION), rj = Math.floor(z / CELL / REGION);
  if (ri >= -1 && ri <= 0 && rj >= -1 && rj <= 0) return 'Zentrum';
  return OUTER[hashCoords(ri, rj, 77) % OUTER.length];
}

/** Name der nächsten Straße zu einem Weltpunkt (auf der Fahrbahn: diese Straße, auf dem Block: die näheste Randstraße). */
export function streetAt(x: number, z: number): string {
  const half = ROAD / 2;
  const tx = mod(x, CELL), tz = mod(z, CELL);
  // Abstand zur nächsten Straßenmitte je Achse (Straßenmitte liegt bei BLOCK + ROAD/2)
  const distTo = (t: number) => Math.min(Math.abs(t - (BLOCK + half)), Math.abs(t + CELL - (BLOCK + half)));
  const dx = distTo(tx), dz = distTo(tz);
  if (dz <= dx) return streetName('x', Math.round((z - (BLOCK + half)) / CELL));
  return streetName('z', Math.round((x - (BLOCK + half)) / CELL));
}
