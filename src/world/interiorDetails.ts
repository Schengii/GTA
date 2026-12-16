import { type Geo, merge, rod, vbox, vcyl } from '../render/vcGeo';
import { ROOM } from './interiorLayout';

/**
 * Zusatzausstattung der kargen Diensträume. Alles hängt an den Wänden, steht hinter dem Tresen oder liegt flach am Boden,
 * braucht also keine Kollision. Ein Teilehaufen je Raum, zusammengefasst zu einer Geometrie mit Vertexfarben.
 */
const { hx, hz, h } = ROOM;
const STEEL = 0x8a9096, DARK = 0x2a2e34, WOOD = 0x7a5a3a, PAPER = 0xece8da;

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
