import { hashCoords } from './rng';
import { BLOCK, CELL, ROAD } from './city';
import { isMainLine } from './network';

/** Ortsname der Stadt. */
export const CITY_NAME = 'Neustadt';

const mod = (a: number, n: number) => ((a % n) + n) % n;

// Je Achse eigene Namen, damit keine Straße waagerecht und senkrecht gleich heißt. Hauptstraßen: 23 Namen je Achse,
// Nebenstraßen: 41 je Achse (Primzahlen: Schrittweite 5 bzw. 7 ergibt innerhalb von 23 Haupt- bzw. 41 Linien keine Wiederholung).
const MAIN_NAMES: Record<'x' | 'z', readonly string[]> = {
  x: [
    'Hauptstraße', 'Bahnhofstraße', 'Goethestraße', 'Schillerallee', 'Kaiserstraße', 'Marktallee', 'Hafenstraße', 'Lessingstraße',
    'Berliner Allee', 'Ringstraße', 'Gartenstraße', 'Industriestraße', 'Universitätsallee', 'Rathausstraße', 'Parkallee', 'Mozartstraße',
    'Bismarckstraße', 'Friedrichstraße', 'Schlossallee', 'Lindenallee', 'Kirchstraße', 'Sonnenallee', 'Poststraße',
  ],
  z: [
    'Wilhelmstraße', 'Königsallee', 'Beethovenstraße', 'Stadionallee', 'Messestraße', 'Brückenstraße', 'Südallee', 'Nordring',
    'Schulstraße', 'Gutenbergstraße', 'Ostallee', 'Westring', 'Humboldtstraße', 'Kantstraße', 'Uhlandstraße', 'Heinestraße',
    'Schubertallee', 'Bachstraße', 'Händelstraße', 'Keplerstraße', 'Röntgenallee', 'Theaterstraße', 'Museumsallee',
  ],
};
const SIDE_NAMES: Record<'x' | 'z', readonly string[]> = {
  x: [
    'Am Markt', 'Rosenweg', 'Birkenweg', 'Mühlenweg', 'Lindenweg', 'Eichenweg', 'Schulweg', 'Kirchgasse',
    'Bäckergasse', 'Fischergasse', 'Gerberweg', 'Tulpenweg', 'Kastanienweg', 'Am Hafen', 'Brunnenweg', 'Wiesenweg',
    'Bergweg', 'Talweg', 'Waldweg', 'Feldweg', 'Schmiedegasse', 'Weberweg', 'Ahornweg', 'Fliederweg',
    'Am Park', 'Am Bahnhof', 'Gärtnerweg', 'Uferweg', 'Sonnenweg', 'Mondgasse', 'Sternweg', 'Veilchenweg',
    'Nelkenweg', 'Buchenweg', 'Tannenweg', 'Kiefernweg', 'Erlenweg', 'Pappelweg', 'Weidenweg', 'Am Teich',
    'Quellenweg',
  ],
  z: [
    'Hohlweg', 'Zollgasse', 'Steingasse', 'Ziegelweg', 'Kohlgasse', 'Salzgasse', 'Pfarrgasse', 'Domgasse',
    'Klostergasse', 'Schlossgasse', 'Burgweg', 'Turmgasse', 'Gerstenweg', 'Roggenweg', 'Haferweg', 'Heideweg',
    'Moorweg', 'Dorfstraße', 'Am Anger', 'Lerchenweg', 'Amselweg', 'Drosselgasse', 'Finkenweg', 'Meisenweg',
    'Schwalbenweg', 'Starweg', 'Rabengasse', 'Eulenweg', 'Falkenweg', 'Habichtweg', 'Kranichweg', 'Storchengasse',
    'Reiherweg', 'Hasenweg', 'Fuchsweg', 'Dachsweg', 'Biberweg', 'Otterweg', 'Igelweg', 'Lärchenweg',
    'Eschenweg',
  ],
};

/** Straßenname einer Linie. axis 'x' = Straße verläuft in x-Richtung (Linie j), 'z' = verläuft in z-Richtung (Linie i). */
export function streetName(axis: 'x' | 'z', line: number): string {
  if (isMainLine(line)) { const m = MAIN_NAMES[axis]; return m[mod(Math.round(line / 3) * 5, m.length)]; }
  // Nebenlinien fortlaufend zählen (zwei je drei Linien), damit 41 Namen für 41 aufeinanderfolgende Nebenstraßen reichen
  const n = SIDE_NAMES[axis], ord = 2 * Math.floor(line / 3) + mod(line, 3) - 1;
  return n[mod(ord * 7, n.length)];
}

export type District = 'Zentrum' | 'Altstadt' | 'Hafenviertel' | 'Wohnviertel' | 'Industriegebiet' | 'Parkviertel';
const OUTER: District[] = ['Altstadt', 'Hafenviertel', 'Wohnviertel', 'Wohnviertel', 'Industriegebiet', 'Parkviertel'];
export const REGION = 5; // Zellen pro Bezirksfeld

/** Stadtbezirk an einer Weltposition (Felder von 5×5 Zellen; Zentrum um den Ursprung). */
export function districtAt(x: number, z: number): District {
  const ri = Math.floor(x / CELL / REGION), rj = Math.floor(z / CELL / REGION);
  if (ri >= -1 && ri <= 0 && rj >= -1 && rj <= 0) return 'Zentrum';
  return OUTER[hashCoords(ri, rj, 77) % OUTER.length];
}

/** Name der nächsten Straße zu einem Weltpunkt (auf der Fahrbahn: diese Straße, auf dem Block: die näheste Randstraße). */
/**
 * Name einer Haltestelle: Straße und nächste Querstraße („Wilhelmstraße / Eulenweg“). Auf einer langen Geraden liegen
 * mehrere Halte an derselben Straße; erst die Querstraße unterscheidet sie.
 */
export function stopName(x: number, z: number): string {
  const half = ROAD / 2;
  const tx = mod(x, CELL), tz = mod(z, CELL);
  const distTo = (t: number) => Math.min(Math.abs(t - (BLOCK + half)), Math.abs(t + CELL - (BLOCK + half)));
  const alongX = distTo(tz) <= distTo(tx); // Straße verläuft in x-Richtung, Querstraßen in z-Richtung
  const main = streetAt(x, z);
  const cross = alongX ? streetName('z', Math.round((x - (BLOCK + half)) / CELL)) : streetName('x', Math.round((z - (BLOCK + half)) / CELL));
  return cross === main ? main : `${main} / ${cross}`;
}

export function streetAt(x: number, z: number): string {
  const half = ROAD / 2;
  const tx = mod(x, CELL), tz = mod(z, CELL);
  // Abstand zur nächsten Straßenmitte je Achse (Straßenmitte liegt bei BLOCK + ROAD/2)
  const distTo = (t: number) => Math.min(Math.abs(t - (BLOCK + half)), Math.abs(t + CELL - (BLOCK + half)));
  const dx = distTo(tx), dz = distTo(tz);
  if (dz <= dx) return streetName('x', Math.round((z - (BLOCK + half)) / CELL));
  return streetName('z', Math.round((x - (BLOCK + half)) / CELL));
}
