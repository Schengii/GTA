import { type Geo, merge, rod, vbox, vcyl } from '../render/vcGeo';
import { ROOM } from './interiorLayout';

/**
 * Zusatzausstattung der kargen Diensträume. Alles hängt an den Wänden, steht hinter dem Tresen oder liegt flach am Boden,
 * braucht also keine Kollision. Ein Teilehaufen je Raum, zusammengefasst zu einer Geometrie mit Vertexfarben.
 */
const { hx, hz, h } = ROOM;
const STEEL = 0x8a9096, DARK = 0x2a2e34, WOOD = 0x7a5a3a, PAPER = 0xece8da;

/** Fenster an beiden Seitenwänden mit Rahmen und Sprosse. */
function windows(p: Geo[], zs: readonly number[], sky: number, frame: number) {
  for (const sx of [-1, 1]) for (const z of zs) {
    const x = sx * (hx - 0.04);
    p.push(vbox(0.06, 1.35, 1.75, x, 2.25, z, frame), vbox(0.07, 1.15, 1.55, x - sx * 0.01, 2.25, z, sky), vbox(0.08, 1.15, 0.06, x - sx * 0.02, 2.25, z, frame));
  }
}
/** Regal an einer Seitenwand mit Kisten in wechselnden Farben. */
function shelf(p: Geo[], sx: number, z: number, len: number, colors: readonly number[]) {
  const x = sx * (hx - 0.22);
  for (const y of [0.7, 1.5, 2.3]) {
    p.push(vbox(0.42, 0.05, len, x, y, z, STEEL));
    for (let k = 0; k * 0.55 < len - 0.4; k++) p.push(vbox(0.34, 0.26 + ((k + y * 10) % 3) * 0.07, 0.4, x, y + 0.18, z - len / 2 + 0.35 + k * 0.55, colors[(k + Math.round(y)) % colors.length]));
  }
  for (const dz of [-len / 2, len / 2]) p.push(vbox(0.42, 2.4, 0.05, x, 1.2, z + dz, DARK));
}
/** Leuchtleisten an der Decke. */
function lamps(p: Geo[]) { for (const x of [-4, 4]) for (const z of [-1.6, 2.2]) p.push(vbox(1.8, 0.08, 0.35, x, h - 0.06, z, 0xfdfbe8)); }
const clock = (p: Geo[], x: number) => p.push(rod(x, 3.15, -hz + 0.05, x, 3.15, -hz + 0.11, 0.3, DARK, 16), rod(x, 3.15, -hz + 0.1, x, 3.15, -hz + 0.13, 0.25, PAPER, 16), vbox(0.03, 0.18, 0.02, x, 3.22, -hz + 0.14, DARK), vbox(0.13, 0.03, 0.02, x + 0.05, 3.15, -hz + 0.14, DARK));

const ROOMS: Record<string, (p: Geo[]) => void> = {
  military: (p) => {
    for (let k = 0; k < 3; k++) { // Funk- und Rechnerschränke hinter dem Tresen
      const x = 4.2 + k * 0.95;
      p.push(vbox(0.85, 2.2, 0.5, x, 1.15, -hz + 0.4, 0x3a4030));
      for (let r = 0; r < 6; r++) p.push(vbox(0.6, 0.12, 0.03, x, 0.55 + r * 0.28, -hz + 0.67, DARK), vbox(0.07, 0.05, 0.02, x - 0.2 + (r % 3) * 0.2, 0.55 + r * 0.28, -hz + 0.69, r % 2 ? 0x46e07a : 0xe0a21f));
    }
    p.push(vbox(2.9, 1.5, 0.05, -4.9, 2.15, -hz + 0.1, WOOD), vbox(2.75, 1.35, 0.03, -4.9, 2.15, -hz + 0.14, 0xb9b48a)); // Lagekarte
    for (const [x, y, c] of [[-5.7, 2.4, 0xc9302c], [-5.0, 1.9, 0x2a6bff], [-4.2, 2.5, 0xc9302c], [-3.9, 1.8, 0x2a6bff]] as const) p.push(vcyl(0.07, 0.07, 0.05, x, y, -hz + 0.18, c, 8));
    shelf(p, -1, 3.3, 2.6, [0x5a6444, 0x4a5238, 0x6a6a48]);
    p.push(vbox(1.4, 0.02, 9.4, 0, 0.12, 0.4, 0x5a6038)); // Läufer zur Theke
    clock(p, 2.9); lamps(p);
  },
  hangar: (p) => {
    for (const sx of [-1, 1]) p.push(vbox(0.14, 0.02, 8.4, sx * 2.6, 0.12, 0.6, 0xe0b400)); // Bodenmarkierung
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, x = 4.4; p.push(rod(x, 2.35, -hz + 0.16, x + Math.sin(a) * 0.95, 2.35 + Math.cos(a) * 0.95, -hz + 0.16, 0.08, DARK, 6)); } // Propeller an der Wand
    p.push(rod(4.4, 2.35, -hz + 0.1, 4.4, 2.35, -hz + 0.3, 0.2, STEEL, 10));
    p.push(rod(-3.4, 0.9, -hz + 0.75, -2.2, 0.9, -hz + 0.75, 0.42, STEEL, 14), rod(-3.55, 0.9, -hz + 0.75, -3.4, 0.9, -hz + 0.75, 0.28, DARK, 12), vbox(1.1, 0.5, 0.7, -2.8, 0.28, -hz + 0.75, 0xc9a227)); // Triebwerk auf dem Bock
    for (let k = 0; k < 3; k++) p.push(vcyl(0.28, 0.28, 0.85, 2.4 + k * 0.62, 0.1, -hz + 0.55, k === 1 ? 0xc9302c : 0x2a5a9a, 12)); // Fässer
    shelf(p, -1, -0.2, 3.4, [0xc9302c, 0x2a5a9a, 0xe0a21f, STEEL]);
    for (let k = 0; k < 9; k++) p.push(vbox(0.06, 0.05 + (k % 3) * 0.03, 0.55 - (k % 4) * 0.06, hx - 0.06, 2.4, -2.6 + k * 0.4, DARK)); // Werkzeugwand
    p.push(vbox(0.05, 1.0, 4.0, hx - 0.02, 2.35, -1.0, 0x9a7a4a));
    clock(p, -5.6); lamps(p);
  },
  airport: (p) => {
    windows(p, [-1.2, 1.2, 3.6], 0x9fd0f0, 0xdfe3e8);
    for (const sx of [-1, 1]) { // Förderbänder und Waagen neben dem Schalter
      p.push(vbox(2.2, 0.3, 0.7, sx * 4.3, 0.25, -3.0, DARK), vbox(2.2, 0.05, 0.6, sx * 4.3, 0.43, -3.0, STEEL));
      p.push(vbox(0.55, 0.38, 0.3, sx * 4.0, 0.66, -3.0, sx > 0 ? 0x8a2c1a : 0x2a3a6a), vbox(0.4, 0.3, 0.34, sx * 4.8, 0.62, -3.0, 0x3c6d4f));
    }
    for (let k = 0; k < 3; k++) p.push(vbox(1.3, 0.55, 0.06, -4.8 + k * 1.5, 2.45, -hz + 0.1, DARK), vbox(1.15, 0.4, 0.03, -4.8 + k * 1.5, 2.45, -hz + 0.14, 0x1f5fbf)); // Schalterschilder
    for (let k = 0; k < 7; k++) p.push(vbox(0.7, 0.02, 0.18, 0, 0.12, -1.6 + k * 1.0, 0x2f80e0)); // Wegweiser am Boden
    clock(p, 5.0); lamps(p);
  },
  hospital: (p) => {
    windows(p, [-1.4, 2.2], 0xbfe0f4, 0xf2f5f7);
    for (const sx of [-1, 1]) {
      p.push(rod(sx * 4.6, 2.35, 2.2, sx * (hx - 0.05), 2.35, 2.2, 0.025, STEEL), vbox(2.6, 1.5, 0.03, sx * 6.65, 1.55, 2.2, 0x9ad0c0)); // Vorhang zwischen den Betten
      for (const z of [1.0, 3.4]) p.push(vbox(0.08, 0.4, 0.55, sx * (hx - 0.08), 1.35, z, DARK), vbox(0.09, 0.05, 0.4, sx * (hx - 0.1), 1.37, z, 0x46e07a)); // Überwachungsmonitore
      p.push(vbox(1.4, 1.9, 0.45, sx * 4.4, 1.05, -hz + 0.4, 0xf2f5f7)); // Schränke
      for (let k = 0; k < 8; k++) p.push(vbox(0.2, 0.24, 0.05, sx * 4.4 - 0.45 + (k % 4) * 0.3, 1.2 + Math.floor(k / 4) * 0.45, -hz + 0.65, k % 3 ? 0x5aa0d8 : 0xd0202a));
    }
    p.push(vbox(0.5, 0.02, 8.4, -1.9, 0.12, 0.6, 0x5aa0d8), vbox(0.5, 0.02, 8.4, 1.9, 0.12, 0.6, 0x7ac08a)); // Leitlinien
    clock(p, -2.9); lamps(p);
  },
};

/** Ausstattung der Art `kind` oder null, wenn der Raum keine Zusätze hat. */
export function detailGeometry(kind: string): Geo | null {
  const build = ROOMS[kind];
  if (!build) return null;
  const parts: Geo[] = [];
  build(parts);
  return merge(parts);
}
export const DETAILED_ROOMS = Object.keys(ROOMS);
