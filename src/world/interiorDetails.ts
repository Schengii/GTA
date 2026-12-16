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


const METAL = 0x5a5d62, WHITE = 0xf2f5f7;
/** Gewehr, flach an die Wand gehängt (Lauf entlang z). */
function rifle(p: Geo[], x: number, y: number, z: number) {
  p.push(rod(x, y, z, x, y, z + 1.0, 0.022, DARK, 5), vbox(0.05, 0.09, 0.34, x, y - 0.02, z + 1.15, WOOD), vbox(0.05, 0.1, 0.16, x, y - 0.1, z + 0.45, DARK));
}
/** Gelb-schwarzes Warnschild an der Rückwand. */
function hazard(p: Geo[], x: number, y: number) { p.push(vbox(0.7, 0.5, 0.03, x, y, -hz + 0.05, 0xe0b400), vbox(0.5, 0.06, 0.04, x, y, -hz + 0.07, DARK), vbox(0.06, 0.26, 0.04, x, y, -hz + 0.07, DARK)); }
/** Deckenrohre und Kabeltrasse. */
function pipes(p: Geo[], z: number) { p.push(rod(-hx, h - 0.2, z, hx, h - 0.2, z, 0.07, STEEL, 6), rod(-hx, h - 0.35, z + 0.25, hx, h - 0.35, z + 0.25, 0.04, 0x8a4a2a, 5)); }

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
    // Funk und Rechner auf dem Tresen, Rifles an den Ständern, Wappen und zweite Karte
    p.push(vbox(0.7, 0.28, 0.4, 2.0, 1.3, -2.0, 0x3a4030), rod(2.3, 1.44, -2.0, 2.3, 2.0, -2.0, 0.015, DARK, 4), vbox(0.45, 0.03, 0.32, -2.0, 1.17, -2.0, DARK), vbox(0.45, 0.3, 0.02, -2.0, 1.33, -2.2, DARK), vbox(0.22, 0.08, 0.2, -0.4, 1.19, -2.0, 0x2a2e34));
    for (let k = 0; k < 4; k++) p.push(rod(hx - 0.42, 0.9, -2.6 + k * 0.7, hx - 0.42, 2.0, -2.6 + k * 0.7, 0.022, DARK, 5), vbox(0.07, 0.3, 0.07, hx - 0.42, 1.0, -2.6 + k * 0.7, WOOD));
    p.push(vbox(0.05, 0.9, 1.5, -hx + 0.1, 2.3, -1.4, WOOD), vbox(0.04, 0.78, 1.38, -hx + 0.14, 2.3, -1.4, 0x3a5a2a), vbox(0.03, 0.3, 0.3, -hx + 0.17, 2.4, -1.4, 0xe0b400)); // Wappen
    p.push(vbox(0.06, 1.2, 2.4, -hx + 0.1, 2.2, 0.3, WOOD), vbox(0.05, 1.08, 2.28, -hx + 0.14, 2.2, 0.3, 0xb9b48a)); // zweite Karte
    p.push(vbox(1.1, 0.1, 0.8, 4.0, 0.08, 0.4, 0x3a4030)); // Teppich unter der Antreteflaeche
    pipes(p, -2.2);
    clock(p, 2.9); lamps(p);
  },
  armory: (p) => {
    for (const z of [-1.0, 0.6, 2.2]) for (const y of [1.2, 1.75, 2.3]) rifle(p, -hx + 0.14, y, z - 0.5); // Waffenwand links
    p.push(vbox(0.08, 1.7, 4.6, -hx + 0.07, 1.75, 0.55, 0x3a3226));
    shelf(p, 1, -2.7, 3.0, [0x5a6444, 0x4a5238, 0x8a7a50, 0xe0b400]); // Munitionsregal
    for (let k = 0; k < 6; k++) p.push(vcyl(0.15, 0.17, 0.1, -6.6 + k * 0.3, 2.65, -hz + 0.18, k % 2 ? 0x4a5238 : 0x5a6444, 8), vbox(0.3, 0.05, 0.14, -6.6 + k * 0.3, 2.45, -hz + 0.18, DARK)); // Helme
    hazard(p, 5.4, 2.7); hazard(p, -3.9, 3.0);
    p.push(vbox(5.6, 0.02, 0.1, 0, 0.12, -0.5, 0xe0b400), vbox(0.05, 0.02, 3.0, -2.8, 0.12, -2.0, 0xe0b400), vbox(0.05, 0.02, 3.0, 2.8, 0.12, -2.0, 0xe0b400)); // Wartelinie
    for (let k = 0; k < 3; k++) p.push(vbox(0.5, 0.9, 0.3, 3.2 + k * 0.6, 1.9, -hz + 0.2, METAL), vbox(0.4, 0.12, 0.02, 3.2 + k * 0.6, 2.2, -hz + 0.36, 0xe0b400)); // Westenfach
    p.push(vbox(0.18, 0.5, 0.18, 5.6, 1.15, 0.4, 0xc9302c), vbox(0.5, 0.04, 0.35, 5.0, 0.97, 0.4, DARK)); // Reinigungsplatz
    pipes(p, 1.8); clock(p, -5.0); lamps(p);
  },
  barracks: (p) => {
    for (let k = 0; k < 4; k++) { const x = -6.0 + k * 0.9; // Spindtueren mit Luftschlitzen und Nummern
      p.push(vbox(0.7, 1.85, 0.03, x, 1.1, -hz + 0.77, 0x5a6444), vbox(0.34, 0.03, 0.02, x, 1.75, -hz + 0.79, DARK), vbox(0.34, 0.03, 0.02, x, 1.68, -hz + 0.79, DARK), vbox(0.12, 0.08, 0.02, x, 1.5, -hz + 0.79, PAPER), vbox(0.05, 0.12, 0.04, x + 0.25, 1.1, -hz + 0.79, STEEL)); }
    for (const sx of [-1, 1]) for (const z of [0.6, 3.4]) { // Fusskisten, Stiefel, Kissen
      p.push(vbox(0.45, 0.4, 0.9, sx * 4.3, 0.22, z, 0x4a4036), vbox(0.5, 0.05, 0.95, sx * 4.3, 0.44, z, 0x6a5a3a), vbox(0.22, 0.14, 0.09, sx * 4.0, 0.1, z - 0.32, DARK), vbox(0.22, 0.14, 0.09, sx * 4.0, 0.1, z + 0.32, DARK), vbox(0.35, 0.1, 0.5, sx * 6.5, 0.55, z, WHITE));
    }
    p.push(vbox(0.06, 1.2, 1.8, hx - 0.05, 2.0, 1.2, 0x6a5a3a), vbox(0.05, 1.08, 1.68, hx - 0.09, 2.0, 1.2, PAPER)); // Dienstplan
    for (let k = 0; k < 5; k++) p.push(vbox(0.04, 0.05, 1.4, hx - 0.12, 2.35 - k * 0.2, 1.2, k % 2 ? 0x6a8e3a : DARK));
    for (const z of [-3.9, -2.9]) p.push(vbox(0.5, 0.12, 0.7, hx - 0.3, 0.9, z, WHITE), vbox(0.05, 0.3, 0.05, hx - 0.15, 1.05, z, STEEL), vbox(0.04, 0.6, 0.6, hx - 0.06, 1.55, z, 0xbfe4f0)); // Waschbecken, Spiegel
    p.push(vbox(0.5, 0.5, 0.5, 2.2, 0.25, 4.7, 0x3a3226), vbox(0.45, 0.45, 0.45, 2.1, 0.25, 4.2, 0x5a4a32), vbox(0.3, 0.12, 0.3, 2.0, 0.56, 4.7, 0x8a8e94)); // Hocker mit Helm
    p.push(vbox(0.06, 0.8, 1.2, -hx + 0.08, 2.1, -1.0, WOOD), vbox(0.04, 0.68, 1.08, -hx + 0.12, 2.1, -1.0, 0xb9b48a)); // Kartenausschnitt
    pipes(p, -2.8); clock(p, -2.4); lamps(p);
  },
  infirmary: (p) => {
    for (const sx of [-1, 1]) {
      p.push(vbox(2.1, 1.2, 0.03, sx * 5.85, 1.45, 2.1, 0x9ec5d6), rod(sx * 4.8, 2.1, 2.1, sx * 6.9, 2.1, 2.1, 0.02, STEEL, 4)); // Vorhang zwischen den Betten
      for (const z of [0.8, 3.4]) p.push(vbox(0.4, 0.55, 0.45, sx * 7.5, 0.3, z - 0.55 * (z > 2 ? -1 : 1), 0xdfe3e6), vbox(0.45, 0.04, 0.5, sx * 7.5, 0.6, z - 0.55 * (z > 2 ? -1 : 1), STEEL)); // Nachttische
    }
    p.push(vbox(0.5, 0.45, 0.2, 6.6, 1.5, -hz + 0.15, 0x2a7a3a), vbox(0.3, 0.08, 0.04, 6.6, 1.5, -hz + 0.27, WHITE), vbox(0.08, 0.3, 0.04, 6.6, 1.5, -hz + 0.27, WHITE)); // Erste-Hilfe-Kasten
    p.push(vbox(0.4, 0.3, 0.16, 7.3, 1.45, -hz + 0.14, 0xe0b400), vbox(0.12, 0.12, 0.04, 7.3, 1.45, -hz + 0.24, 0xc9302c)); // Defibrillator
    for (const x of [-7.3, -6.9, -6.5]) p.push(vcyl(0.12, 0.12, 1.0, x, 0.1, -hz + 0.45, x === -6.9 ? 0x2a7a3a : 0x2a5a9a, 10)); // Sauerstoffflaschen
    p.push(vbox(0.6, 0.35, 0.03, -2.6, 2.2, -hz + 0.05, WHITE), vbox(0.4, 0.04, 0.04, -2.6, 2.3, -hz + 0.08, DARK), vbox(0.3, 0.04, 0.04, -2.6, 2.2, -hz + 0.08, DARK), vbox(0.2, 0.04, 0.04, -2.6, 2.1, -hz + 0.08, DARK)); // Sehtafel
    p.push(vbox(0.3, 0.4, 0.15, 3.0, 1.35, -hz + 0.12, WHITE), vbox(0.2, 0.12, 0.04, 3.0, 1.4, -hz + 0.22, 0x5aa0d8)); // Desinfektionsspender
    pipes(p, -2.6); clock(p, 3.7); lamps(p);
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
