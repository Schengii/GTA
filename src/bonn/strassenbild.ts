/**
 * Sperren, Tore und Leiteinrichtungen am Bonner Straßenrand (Modelle `scripts/blender/bonn_strassenbild.py` → `strassenbild.bin`), Einträge der Liste `FREIZEIT`.
 * Standorte aus `scripts/bonn/strassenbild.mjs`: Schranken, Tore, Umlaufsperren und Pfosten stehen, wo OpenStreetMap sie verzeichnet, Leitpfosten nach Regelabstand.
 * Maß: x quer zum Weg, z in Wegrichtung, Mitte des Wegs bei 0. Auf Straßen stehen Schranken und Tore offen, damit Verkehr und Einsatzwagen durchkommen.
 */
import type { Freizeitding } from './freizeit.ts';

export const STRASSENBILD = [
  { name: 'Umlaufsperre', r: 0, ring: 'mid', mass: [2.5, 0], hart: [[-1.25, -0.42, -0.88, -0.8, 1.05], [0.42, 1.25, 0.8, 0.88, 1.05]] },
  { name: 'Schlagbaum', r: 0, ring: 'mid', mass: [4, 0], hart: [[-2.2, -1.9, -0.15, 0.15, 1.2], [-1.9, 2, -0.05, 0.05, 1.1]], wirft: true },
  { name: 'Schranke-offen', r: 0, ring: 'mid', mass: [5, 0], hart: [[-2.75, -2.4, -0.2, 0.2, 1.1]], wirft: true },
  { name: 'Tor-offen', r: 0, ring: 'mid', mass: [4, 0], hart: [[-2.1, -1.95, -1.95, 0.08, 1.5], [1.95, 2.1, -1.95, 0.08, 1.5]], wirft: true },
  { name: 'Pforte-offen', r: 0, ring: 'mid', mass: [1.3, 0], hart: [[-0.72, -0.62, -0.06, 0.06, 1.2], [0.62, 0.72, -1.15, 0.06, 1.2]] },
  { name: 'Sperrpfosten', r: 0, ring: 'mid', hart: [[-0.05, 0.05, -0.05, 0.05, 0.95]] },
  { name: 'Betonblock', r: 0, ring: 'mid', hart: [[-0.6, 0.6, -0.3, 0.3, 0.6]] },
  { name: 'Findling', r: 0, ring: 'mid', hart: [[-0.45, 0.45, -0.4, 0.4, 0.6]] },
  { name: 'Hoehenbegrenzer', r: 0, ring: 'mid', mass: [4, 0], hart: [[-2.1, -1.95, -0.08, 0.08, 2.4], [1.95, 2.1, -0.08, 0.08, 2.4]], wirft: true },
  { name: 'Leitpfosten-Bonn', r: 0, ring: 'mid' },
  { name: 'Kreiselbeet', r: 1.2, ring: 'mid' },
] as const satisfies readonly Freizeitding[];
