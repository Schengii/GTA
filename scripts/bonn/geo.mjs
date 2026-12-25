/**
 * Umrechnungen für Bonn. Amtliche Daten liegen in ETRS89/UTM 32N (Meter, Osten E und Norden N), OpenStreetMap in Grad.
 * Spielwelt: 1:1, x nach Osten, z nach Süden; die Mitte des Spiels liegt 10 km östlich des Bonner Hauptbahnhofs.
 */
export const E0 = 376000, N0 = 5621700;
/** Höhe über dem Meer, die im Spiel y = 0 ist: Der Rhein (rund 45,5 m) liegt damit auf der Wasserhöhe des Spiels (-1,5 m). */
export const H0 = 47;
/** So weit (m) um das Stadtgebiet herum kennt das Spiel das echte Gelände (`basis.bin`). */
export const UMLAND = 2480;
export const toGame = (e, n) => [e - E0, N0 - n];
export const toUtm = (x, z) => [x + E0, N0 - z];

const A = 6378137, F = 1 / 298.257222101, K0 = 0.9996, L0 = 9 * Math.PI / 180;
const NN = F / (2 - F), AR = A / (1 + NN) * (1 + NN ** 2 / 4 + NN ** 4 / 64);
const AL = [NN / 2 - 2 * NN ** 2 / 3 + 5 * NN ** 3 / 16, 13 * NN ** 2 / 48 - 3 * NN ** 3 / 5, 61 * NN ** 3 / 240];
/** Breite/Länge (Grad) → UTM 32N (Krüger-Reihe, genauer als 1 mm). */
export function lonLatToUtm(lon, lat) {
  const f = lat * Math.PI / 180, l = lon * Math.PI / 180 - L0, s = Math.sin(f), q = 2 * Math.sqrt(NN) / (1 + NN);
  const t = Math.sinh(Math.atanh(s) - q * Math.atanh(q * s)), xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let e = eta, n = xi;
  for (let j = 1; j <= 3; j++) { e += AL[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); n += AL[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + K0 * AR * e, K0 * AR * n];
}
