/** Wiesen der Rheinaue: Umriss des Parks und Flecken mit hohem Gras (Gras, Blumen und Picknickplätze fragen hier). Rein, ohne Abhängigkeiten. */
const UMRISS = [-7850, 1560, -7640, 1590, -7290, 1725, -6550, 2115, -6550, 2290, -6960, 2330, -6960, 2540, -7230, 2540, -7230, 2190, -7390, 2190, -7600, 2110, -7790, 1990];
export function inAue(x: number, z: number): boolean {
  if (x < -7850 || x > -6550 || z < 1560 || z > 2540) return false; let on = false; const r = UMRISS;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[j + 1] > z !== r[i + 1] > z && x < ((r[i] - r[j]) * (z - r[j + 1])) / (r[i + 1] - r[j + 1]) + r[j]) on = !on; return on;
}
const zufall = (i: number, j: number) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
/** Weiches Rauschen 0..1 mit Gitterweite 1. */
export function rauschen(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (zufall(i, j) * (1 - a) + zufall(i + 1, j) * a) * (1 - b) + (zufall(i, j + 1) * (1 - a) + zufall(i + 1, j + 1) * a) * b;
}
/** Ungemähte Stellen: 0 = kurzer Rasen, 1 = hohes Gras. `wiese` = die Karte nennt die Fläche Wiese. */
export function hochgras(x: number, z: number, wiese: boolean): number {
  const v = rauschen(x / 23, z / 23) * 0.7 + rauschen(x / 7 + 40, z / 7) * 0.3, ab = wiese ? 0.3 : 0.6; return !wiese && !inAue(x, z) ? 0 : Math.max(0, Math.min(1, (v - ab) / 0.1));
}
