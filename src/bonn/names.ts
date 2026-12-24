/**
 * Erfundene Ladennamen für Bonn, je Art acht (Reihenfolge wie `SHOPS` in `format.ts`), und ihr Schriftbild für den Fassaden-Shader: ein
 * Graubild mit einem Feld je Name (vier Spalten), weiß auf schwarz.
 */
import * as THREE from 'three';
import { SHOPS } from './format';

export const PER_KIND = 8;
export const SHOP_SIGNS: Record<(typeof SHOPS)[number], readonly string[]> = {
  laden: ['Rheinlust', 'Kramladen Voss', 'Fundgrube', 'Haus & Tisch', 'Geschenke Adler', 'Wohnart', 'Papier Ohlert', 'Lieblingsstück'],
  baeckerei: ['Bäckerei Hollmann', 'Backhaus am Tor', 'Brotkorb', 'Bäckerei Quirin', 'Konditorei Seidel', 'Mühlenbrot', 'Bäckerei Wenzel', 'Kornkammer'],
  kleidung: ['Modehaus Lind', 'Nadel & Garn', 'Boutique Nora', 'Kaiser Moden', 'Stoffwechsel', 'Zweite Haut', 'Herrenhaus Falk', 'Linie 9'],
  gaststaette: ['Zum Alten Zöllner', 'Em Winkel', 'Brauhaus Drachenfels', 'Ristorante Lago', 'Goldener Anker', 'Taverna Delos', 'Zur Linde', 'Weinhaus Rebstock'],
  cafe: ['Café Sonate', 'Café Opus', 'Kaffeerösterei Baum', 'Café Kirschblüte', 'Milchbart', 'Café Klavier', 'Bohne & Blatt', 'Café am Eck'],
  imbiss: ['Grill Istanbul', 'Pommes Peter', 'Wok Garten', 'Falafel Nour', 'Pizza Subito', 'Rhein Curry', 'Nudelhaus Lin', 'Burger Hof'],
  apotheke: ['Rosen-Apotheke', 'Kurfürsten-Apotheke', 'Schwan-Apotheke', 'Apotheke am Markt', 'Linden-Apotheke', 'Sonnen-Apotheke', 'Brücken-Apotheke', 'Falken-Apotheke'],
  friseur: ['Haarschmiede', 'Salon Petra', 'Schnittpunkt', 'Friseur Kamm', 'Barber Emre', 'Haarwerk', 'Locke & Co.', 'Salon Elise'],
  kiosk: ['Büdchen am Eck', 'Kiosk 53', 'Trinkhalle', 'Späti Rheinblick', 'Kiosk Aydin', 'Zeitung & Tabak', 'Büdchen Jupp', 'Lotto Toto'],
  supermarkt: ['Frischmarkt', 'Kaufmann Krings', 'Markthalle Süd', 'Bio Garten', 'Frischmarkt', 'Nahkauf Rhein', 'Kornblume Bio', 'Minimarkt'],
  optiker: ['Optik Klar', 'Brillen Sommer', 'Augenblick', 'Optik Weber & Sohn', 'Sehwerk', 'Brillenhaus', 'Optik Prisma', 'Durchblick'],
  juwelier: ['Juwelier Goldstein', 'Uhren Hartung', 'Goldschmiede Rau', 'Juwelier Krone', 'Zeitwerk', 'Silberhand', 'Uhren Petri', 'Schmuck Diadem'],
  buch: ['Buchhandlung Lesart', 'Bücher am Hofgarten', 'Antiquariat Ohm', 'Leseratte', 'Buchladen 1770', 'Seitenweise', 'Antiquariat Foliant', 'Comic Planet'],
  bank: ['Rheinische Kreditbank', 'Kurfürstenbank', 'Bank am Tor', 'Siebenberg-Bank', 'Rheinische Kreditbank', 'Kurfürstenbank', 'Stadtbank', 'Siebenberg-Bank'],
  blumen: ['Blumen Iris', 'Blütenzauber', 'Floristik Mai', 'Blumen Rosalie', 'Grüner Daumen', 'Tulpe & Co.', 'Blumeneck', 'Wiesengrün'],
  fahrrad: ['Radhaus', 'Zweirad Koch', 'Speiche 8', 'Fahrrad Lenz', 'Rückenwind', 'Kettenblatt', 'Radwerkstatt', 'Freilauf'],
  schuhe: ['Schuhhaus Leder', 'Sohle 7', 'Schuh-Eck', 'Laufwerk', 'Schuhe Baumann', 'Absatz', 'Barfuß', 'Schuhmacherei Ernst'],
  technik: ['Elektro Wolf', 'Handy-Klinik', 'Funkhaus', 'PC Doktor', 'Hifi Studio', 'Foto Blende', 'Kabel & Strom', 'Digital Punkt'],
  arzt: ['Praxis Dr. Sander', 'Zahnarzt', 'Physio Balance', 'Praxisgemeinschaft', 'Hörgeräte Lauscher', 'Zahnarzt Dr. Behr', 'Sanitätshaus Vital', 'Praxis am Tor'],
  hotel: ['Hotel Beethovenstern', 'Hotel Rheinblick', 'Hotel Kurfürst', 'Pension Mozart', 'Hotel Domhof', 'Hotel Siebengebirge', 'Pension Elsa', 'Hotel Residenz'],
};

/** Feldgröße (Pixel) und Spalten des Schriftbilds. */
const W = 384, H = 48; export const SIGN_COLS = 4, SIGN_ROWS = (SHOPS.length * PER_KIND) / SIGN_COLS;
const FONTS = ['700 36px Georgia, serif', '800 34px Arial, sans-serif', 'italic 700 36px Georgia, serif', '600 33px Verdana, sans-serif', '800 35px "Trebuchet MS", sans-serif', '700 34px "Segoe UI", sans-serif'];

let tex: THREE.DataTexture | null = null;
/** Schriftbild aller Namen; ohne Browser (Tests) ein leeres Bild. */
export function signTexture(): THREE.DataTexture {
  if (tex) return tex; const w = W * SIGN_COLS, h = H * SIGN_ROWS, data = new Uint8Array(w * h);
  const g = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
  if (g) {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    SHOPS.forEach((k, i) => SHOP_SIGNS[k].forEach((n, j) => { const c = i * PER_KIND + j; g.font = FONTS[(i * 5 + j) % FONTS.length]; g.fillText(j % 3 === 1 ? n.toUpperCase() : n, ((c % SIGN_COLS) + 0.5) * W, (Math.floor(c / SIGN_COLS) + 0.5) * H + 2, W - 20); }));
    const px = g.getImageData(0, 0, w, h).data; for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3];
  }
  tex = new THREE.DataTexture(data, w, h, THREE.RedFormat); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
