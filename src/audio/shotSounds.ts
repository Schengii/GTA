import type { ShotSound } from '../combat/weapons';

/** Eine Rauschschicht: Dauer (s), Lautstärke, Filterfrequenz (Hz), Filter (l tief, h hoch, b Band), Verzögerung (ms). */
export type Layer = readonly [dur: number, vol: number, freq: number, type: 'l' | 'h' | 'b', delay?: number];

/** Schussgeräusch je Waffe aus Knall, Körper und Nachhall bzw. Mechanik; so klingt jede Waffe anders. 'boom' = Explosion. */
export const SHOT_LAYERS: Record<ShotSound, readonly Layer[]> = {
  pistol: [[0.13, 0.6, 1900, 'l'], [0.03, 0.3, 3800, 'h']],
  magnum: [[0.24, 0.85, 1100, 'l'], [0.04, 0.4, 3000, 'h'], [0.3, 0.2, 420, 'l', 40]],
  smg: [[0.07, 0.5, 2400, 'l'], [0.02, 0.2, 5200, 'h']],
  shotgun: [[0.3, 0.9, 800, 'l'], [0.05, 0.35, 2400, 'h'], [0.05, 0.22, 2600, 'b', 330], [0.05, 0.24, 1900, 'b', 460]], // zuletzt die Pumpe
  autoshot: [[0.22, 0.85, 1000, 'l'], [0.04, 0.3, 2800, 'h'], [0.03, 0.14, 3400, 'b', 90]],
  rifle: [[0.15, 0.7, 2700, 'l'], [0.03, 0.4, 4600, 'h'], [0.2, 0.14, 700, 'l', 50]],
  dmr: [[0.2, 0.8, 2000, 'l'], [0.04, 0.42, 4000, 'h'], [0.32, 0.2, 520, 'l', 60]],
  lmg: [[0.12, 0.75, 1500, 'l'], [0.03, 0.24, 3600, 'h'], [0.03, 0.12, 2400, 'b', 45]], // dumpfer als das Gewehr, dazu der Gurt
  sniper: [[0.3, 0.95, 1500, 'l'], [0.05, 0.5, 4200, 'h'], [0.7, 0.26, 380, 'l', 80]],
  rocket: [[0.9, 0.7, 520, 'l'], [0.5, 0.3, 1800, 'b', 40]],
  silenced: [[0.06, 0.26, 900, 'l'], [0.025, 0.1, 3000, 'b', 35]],
  boom: [[0.7, 1, 220, 'l']],
};
