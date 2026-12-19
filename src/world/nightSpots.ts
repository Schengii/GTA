import { groundHeight, type Box } from './city';
import { BLOCK, CELL } from './dims';
import { hashCoords } from './rng';

/*
 * Lagen der Nachtbeleuchtung an gewöhnlichen Häusern (rein, nur Hashes der Lage): Wandleuchten an Hof- und Straßenseiten und
 * Leuchtreklamen an Straßenecken der Häuser. Gezeichnet von `nightScene.ts`.
 */
/** Höhe der Wandleuchten über den Namensschildern der Ladenzeile (die enden bei 4,0 m). */
export const LAMP_Y = 4.35;
export const NEON_WORDS = ['HOTEL', 'BAR', 'PIZZA', 'KINO', 'CLUB', 'CAFÉ', 'KEBAB', 'SPÄTI'] as const;
export const NEON_H = 3.4, NEON_W = 0.85;
/** Sichtweite des Scheins und der Gehäuse, Plätze in den Instanzpuffern (Test: reichen überall in der Stadt). */
export const NIGHT_REACH = 120, FIXTURE_REACH = 75, LAMP_CAP = 420, SIGN_CAP = 90, GLOW_CAP = 1300;
/** Leuchte an der Wand: (nx, nz) zeigt von der Wand weg. `tone` 0 warm, 1 neutral, 2 kalt; `flicker`: defekte Röhre. */
export interface WallLamp { x: number; z: number; nx: number; nz: number; tone: 0 | 1 | 2; flicker: boolean }
/** Leuchtreklame quer zur Wand, Mitte der Tafel (x, y, z); `word` Nummer in `NEON_WORDS`, `hue` Farbe. */
export interface Neon { x: number; y: number; z: number; nx: number; nz: number; word: number; hue: number }

const mod = (v: number) => ((v % CELL) + CELL) % CELL;
/** Abstand zur nächsten Bordsteinkante innerhalb des Blocks (negativ: Fahrbahn). */
const inBlock = (x: number, z: number) => { const a = mod(x), b = mod(z); return Math.min(a, BLOCK - a, b, BLOCK - b); };

export function nightSpots(boxes: readonly Box[]): { lamps: WallLamp[]; neons: Neon[] } {
  const lamps: WallLamp[] = [], neons: Neon[] = [];
  const blocked = (x: number, z: number, self: Box) => boxes.some((b) => b !== self && (b.y ?? 0) < LAMP_Y && Math.abs(b.x - x) < b.w / 2 + 0.3 && Math.abs(b.z - z) < b.d / 2 + 0.3);
  for (const b of boxes) {
    if (!b.row || b.h < 5.5) continue;
    for (const [side, nx, nz] of [[0, 1, 0], [1, -1, 0], [2, 0, 1], [3, 0, -1]] as const) {
      const half = nx ? b.w / 2 : b.d / 2, fw = nx ? b.d : b.w, fx = b.x + nx * half, fz = b.z + nz * half;
      if (fw < 4) continue;
      const h = (k: number) => hashCoords(Math.round(b.x * 4) + side, Math.round(b.z * 4), 7300 + k) % 1000;
      const street = inBlock(fx + nx * 7, fz + nz * 7) < 0; // Hofseiten liegen weiter als 7 m von der Fahrbahn
      const free = (x: number, z: number) => inBlock(x, z) > 0.2 && !blocked(x, z, b) && Math.abs(groundHeight(x, z, 0.6) - 0.25) < 0.06;
      const at = (t: number, out: number): [number, number] => [fx + nx * out + (nx ? 0 : t), fz + nz * out + (nx ? t : 0)];
      const sign = street && b.h > 9 && fw > 8 && h(1) < 360;
      const n = street ? (h(2) < 600 ? 1 : 0) : Math.max(1, Math.round(fw / 11));
      for (let k = 0; k < n; k++) {
        const t = ((k + 0.5) / n - 0.5) * fw, [px, pz] = at(t, 0.9);
        if (!free(px, pz)) continue;
        const [x, z] = at(t, 0), r = h(10 + k);
        lamps.push({ x, z, nx, nz, tone: r < 620 ? 0 : r < 850 ? 1 : 2, flicker: !street && h(30 + k) < 70 });
      }
      if (sign) {
        const t = (h(3) < 500 ? -1 : 1) * (fw / 2 - 0.9), [px, pz] = at(t, 0.9);
        if (!free(px, pz)) continue;
        const [x, z] = at(t, 0.15 + NEON_W / 2);
        neons.push({ x, y: 4.5 + NEON_H / 2, z, nx, nz, word: h(4) % NEON_WORDS.length, hue: h(5) % 5 });
      }
    }
  }
  return { lamps, neons };
}
