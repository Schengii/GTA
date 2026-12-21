import * as THREE from 'three';
import { type Geo, extrudeZ, merge, paint, rod, taperZ, vbox, vcyl } from '../render/vcGeo';

/**
 * Militärjeep (offen, mit Überrollbügel, Fahrer sichtbar) und Radpanzer (8×8, Keilwanne, Waffenstation) aus dem Baukasten (vcGeo).
 * Wie beim Panzer sind die Vertexfarben Faktoren auf die Lackfarbe (Weiß = Lack). Nase nach +z, Ursprung am Boden.
 * Die Geometrien werden je Modell zwischengespeichert (geteilt, nie einzeln freigeben).
 */
export type MilitaryKind = 'jeep' | 'apc' | 'truck';
export interface MilitaryGeo {
  body: Geo; /** Frontscheibe (durchsichtig), nur beim Jeep. */ glass: Geo | null;
  wheelScale: number; axles: number[]; /** Anzahl gelenkter Achsen (von vorn). */ steered: number; track: number;
  head: { x: number; y: number; z: number }; tail: { x: number; y: number; z: number };
  /** Kennzeichen vorn: Höhe und Abstand vor der Fahrzeugfront. */ plateY: number; plateF: number;
  /** Fahrersitz (nur offene Fahrzeuge). */ seat: { x: number; y: number; z: number; s: number } | null;
}

const PAINT = 0xffffff, SHADE = 0xc8c8be, DARK = 0x3a3a38, BLACK = 0x242422, STEEL = 0x8a8a84, GLASS = 0x1a2630, SEAT = 0x5a5844;

/** Seitenprofil (Punkte z/y, gegen den Uhrzeigersinn) quer zwischen x0 und x1 extrudiert. */
function extrudeX(pts: readonly [number, number][], x0: number, x1: number, color: number): Geo {
  const g = extrudeZ(pts, -x1, -x0, color);
  g.rotateY(-Math.PI / 2);
  return g;
}

/** Gewölbter Kotflügel über einem Rad (Bogen von a0 bis a1, 0 = vorn, π/2 = oben). */
function fender(p: Geo[], x0: number, x1: number, y: number, z: number, r: number, a0: number, a1: number, color: number) {
  const n = 6, pt = (k: number, rr: number): [number, number] => { const a = a0 + (a1 - a0) * k / n; return [z + Math.cos(a) * rr, y + Math.sin(a) * rr]; };
  const pts: [number, number][] = [];
  for (let k = 0; k <= n; k++) pts.push(pt(k, r + 0.05));
  for (let k = n; k >= 0; k--) pts.push(pt(k, r));
  p.push(extrudeX(pts, x0, x1, color));
}

function jeep(L: number, W: number): MilitaryGeo {
  const p: Geo[] = [], hl = L / 2, hw = W / 2, aF = hl - 0.85, aR = -hl + 0.85, bx = hw * 0.8;
  p.push(vbox(W * 0.6, 0.2, L * 0.94, 0, 0.5, 0, DARK)); // Rahmen
  for (const z of [aF, aR]) p.push(rod(-hw + 0.1, 0.4, z, hw - 0.1, 0.4, z, 0.06, BLACK, 6)); // Achsen
  // Motorhaube mit gerundeter Vorderkante, schmaler als die Kotflügel; Lüftungsschlitze, Riemen
  p.push(extrudeX([[0.5, 0.6], [hl - 0.12, 0.6], [hl - 0.1, 1.06], [hl - 0.16, 1.15], [hl - 0.3, 1.19], [0.5, 1.28]], -hw * 0.62, hw * 0.62, PAINT));
  for (let k = 0; k < 5; k++) p.push(vbox(0.5, 0.015, 0.05, 0, 1.262 - k * 0.006, 0.75 + k * 0.1, BLACK));
  p.push(vbox(0.78, 0.46, 0.03, 0, 0.88, hl - 0.105, SHADE)); // Kühlermaske mit sieben Schlitzen
  for (let k = -3; k <= 3; k++) p.push(vbox(0.06, 0.34, 0.03, k * 0.105, 0.9, hl - 0.09, BLACK));
  p.push(vbox(W * 0.96, 0.15, 0.16, 0, 0.56, hl + 0.04, DARK)); // Stoßstange
  p.push(rod(-0.16, 0.66, hl + 0.06, 0.16, 0.66, hl + 0.06, 0.07, STEEL, 8)); // Seilwinde
  for (const sx of [-1, 1]) p.push(rod(sx * 0.46, 0.62, hl + 0.1, sx * 0.46, 1.08, hl + 0.06, 0.03, DARK), vbox(0.1, 0.12, 0.1, sx * 0.72, 0.56, hl + 0.16, STEEL));
  p.push(rod(-0.46, 1.08, hl + 0.06, 0.46, 1.08, hl + 0.06, 0.03, DARK), rod(-0.46, 0.86, hl + 0.08, 0.46, 0.86, hl + 0.08, 0.025, DARK)); // Rammbügel
  // Wanne: Boden, Seitenwände mit Türausschnitt, Heck
  p.push(vbox(bx * 2, 0.08, 2.75, 0, 0.64, -0.85, DARK));
  p.push(vbox(bx * 2, 0.5, 0.07, 0, 0.88, -hl + 0.12, PAINT), vbox(0.5, 0.3, 0.03, -0.1, 0.9, -hl + 0.075, SHADE));
  p.push(vbox(bx * 2, 0.62, 0.06, 0, 0.94, 0.48, PAINT), vbox(bx * 1.9, 0.2, 0.26, 0, 1.14, 0.36, DARK)); // Spritzwand, Armaturenbrett
  for (const sx of [-1, 1]) {
    const x0 = sx > 0 ? bx - 0.06 : -bx, x1 = sx > 0 ? bx : -bx + 0.06;
    p.push(extrudeX([[-hl + 0.1, 0.62], [0.5, 0.62], [0.5, 1.24], [0.36, 1.24], [0.2, 0.86], [-0.5, 0.86], [-0.72, 1.14], [-hl + 0.1, 1.14]], x0, x1, PAINT)); // Seite mit Einstieg
    for (const [z, a0, a1] of [[aF, 0.25, 2.5], [aR, 0.35, 2.8]] as const) fender(p, sx > 0 ? hw * 0.6 : -hw - 0.02, sx > 0 ? hw + 0.02 : -hw * 0.6, 0.4, z, 0.52, a0, a1, SHADE);
    p.push(vbox(0.22, 0.05, 1.3, sx * (hw - 0.1), 0.5, -0.02, DARK)); // Trittbrett
    p.push(rod(sx * bx, 1.22, 0.48, sx * (bx - 0.04), 1.86, 0.3, 0.035, PAINT)); // Scheibenrahmen
    p.push(rod(sx * (bx - 0.03), 1.05, -0.85, sx * (bx - 0.03), 1.88, -0.85, 0.045, BLACK, 8), rod(sx * (bx - 0.03), 1.88, -0.85, sx * (bx - 0.03), 1.14, -1.85, 0.04, BLACK, 8)); // Überrollbügel
    p.push(vbox(0.46, 0.13, 0.46, sx * 0.4, 0.8, -0.33, SEAT), vbox(0.46, 0.58, 0.11, sx * 0.4, 1.12, -0.6, SEAT, 0, -0.14)); // Sitze
    p.push(rod(sx * (bx + 0.02), 1.3, 0.45, sx * (hw + 0.1), 1.42, 0.42, 0.015, BLACK, 4), vbox(0.15, 0.2, 0.03, sx * (hw + 0.13), 1.5, 0.42, BLACK)); // Spiegel
    p.push(rod(sx * hw * 0.5, 0.9, hl - 0.16, sx * hw * 0.5, 0.9, hl - 0.06, 0.125, DARK, 12)); // Lampentopf
  }
  p.push(rod(-bx + 0.03, 1.88, -0.85, bx - 0.03, 1.88, -0.85, 0.045, BLACK, 8), vbox(1.1, 0.12, 0.42, 0, 0.82, -1.5, SEAT)); // Querholm, Rückbank
  p.push(vbox(bx * 2 - 0.04, 0.05, 0.05, 0, 1.86, 0.3, PAINT), vbox(bx * 2, 0.05, 0.05, 0, 1.24, 0.475, PAINT), vbox(0.03, 0.6, 0.03, 0, 1.55, 0.39, PAINT, 0, -0.28)); // Scheibenrahmen
  const w = new THREE.TorusGeometry(0.18, 0.018, 4, 12).rotateX(-0.6).translate(0.4, 1.2, 0.12);
  p.push(paint(w, BLACK), rod(0.4, 1.18, 0.14, 0.4, 1.1, 0.3, 0.02, BLACK)); // Lenkrad
  p.push(rod(0.2, 1.0, -hl - 0.14, 0.2, 1.0, -hl + 0.08, 0.38, BLACK, 14), rod(0.2, 1.0, -hl - 0.16, 0.2, 1.0, -hl - 0.14, 0.19, SHADE, 10), rod(0.2, 1.0, -hl - 0.18, 0.2, 1.0, -hl - 0.16, 0.06, DARK, 8)); // Ersatzrad
  for (const x of [-0.62, -0.36]) { p.push(vbox(0.23, 0.38, 0.14, x, 0.92, -hl + 0.0, SHADE), vbox(0.12, 0.04, 0.05, x, 1.13, -hl + 0.0, DARK), vbox(0.15, 0.2, 0.15, x, 0.9, -hl + 0.0, PAINT)); } // Kanister
  p.push(rod(-bx + 0.02, 0.98, -0.9, -bx - 0.0, 0.98, -1.75, 0.018, 0x6a4c2a, 5)); // Spatenstiel
  p.push(rod(-bx + 0.06, 1.1, -hl + 0.2, -bx + 0.06, 2.7, -hl + 0.2, 0.012, BLACK, 4)); // Antenne
  const glass = vbox(bx * 2 - 0.1, 0.6, 0.015, 0, 1.55, 0.385, 0xffffff, 0, -0.28);
  return { body: merge(p), glass, wheelScale: 1.15, axles: [aF, aR], steered: 1, track: hw - 0.14, head: { x: hw * 0.5, y: 0.9, z: hl - 0.06 }, tail: { x: hw - 0.3, y: 0.86, z: -hl + 0.13 }, plateY: 0.56, plateF: 0.135, seat: { x: 0.4, y: 0.88, z: -0.3, s: 0.95 } };
}

/** Radpanzer 8×8: gepanzerte Keilwanne mit Aufsatzplatten, Waffenstation und acht Stollenrädern. */
function apc(L: number, W: number): MilitaryGeo {
  const p: Geo[] = [], hl = L / 2, hw = W / 2, axles = [hl - 0.95, hl - 2.2, -hl + 2.25, -hl + 1.0];
  // Wanne unten, Oberwanne mit schrägen Seiten (Querschnitt) und Keilnase
  p.push(extrudeX([[-hl + 0.1, 0.55], [hl - 0.75, 0.55], [hl, 1.18], [hl - 0.2, 1.32], [-hl, 1.32], [-hl, 0.8]], -hw * 0.62, hw * 0.62, PAINT));
  const upper = extrudeZ([[-hw, 1.22], [hw, 1.22], [hw * 0.98, 1.42], [hw * 0.74, 1.98], [-hw * 0.74, 1.98], [-hw * 0.98, 1.42]], -hl, hl, PAINT);
  p.push(taperZ(taperZ(upper, hl - 2.2, 1.28, 1.98, 0.3), hl - 2.2, 1.1, 1.22, 1));
  for (const sx of [-1, 1]) {
    for (const z of axles) fender(p, sx > 0 ? hw * 0.62 : -hw, sx > 0 ? hw : -hw * 0.62, 0.52, z, 0.6, 0.55, 2.6, DARK);
    const tilt = Math.atan2(0.24 * hw, 0.56);
    for (let k = 0; k < 4; k++) { const g = vbox(0.05, 0.46, 0.86, 0, 0, 0, SHADE); g.rotateZ(sx * tilt).translate(sx * (hw * 0.86 + 0.03), 1.7, -hl + 0.62 + k * 0.96); p.push(g); } // Aufsatzpanzerung
    for (let k = 0; k < 8; k++) p.push(vbox(0.03, 0.05, 0.05, sx * (hw + 0.005), 1.33, -hl + 0.3 + k * 0.62, DARK)); // Bolzen
    p.push(vbox(0.06, 0.26, 0.6, sx * (hw - 0.0), 1.34, -hl + 2.85, DARK)); // Auspuffgitter
    for (let k = 0; k < 3; k++) p.push(rod(sx * (0.62 + k * 0.11), 2.05, -0.02, sx * (0.68 + k * 0.13), 2.2, 0.22, 0.045, DARK, 8)); // Nebelwerfer
    p.push(rod(sx * hw * 0.8, 1.44, hl - 0.5, sx * (hw + 0.12), 1.72, hl - 0.6, 0.016, BLACK, 4), vbox(0.18, 0.24, 0.04, sx * (hw + 0.14), 1.8, hl - 0.6, BLACK)); // Spiegel
    p.push(vbox(0.34, 0.2, 0.14, sx * hw * 0.62, 1.2, hl - 0.12, DARK)); // Lampenkasten
    p.push(rod(sx * 0.4, 0.98, hl - 0.16, sx * 0.4, 0.98, hl - 0.04, 0.06, STEEL, 8)); // Abschleppösen
  }
  for (const x of [-0.42, 0.42]) p.push(vbox(0.5, 0.05, 0.34, x, 1.82, hl - 1.28, SHADE, 0, 0.5), vbox(0.4, 0.12, 0.05, x, 1.86, hl - 1.14, GLASS, 0, -0.5)); // Fahrerluken mit Winkelspiegeln
  p.push(vbox(0.9, 0.03, 0.7, -0.0, 1.5, hl - 0.62, SHADE, 0, 0.62)); // Wartungsklappe am Bug
  p.push(extrudeX([[hl - 0.2, 1.2], [hl + 0.02, 1.2], [hl - 0.04, 1.34]], -hw * 0.5, hw * 0.5, DARK)); // Wellenabweiser
  // Waffenstation
  p.push(vcyl(0.46, 0.52, 0.14, 0, 1.98, -0.5, SHADE, 14), extrudeX([[-0.95, 2.12], [-0.12, 2.12], [0.1, 2.26], [-0.1, 2.52], [-0.85, 2.52]], -0.34, 0.34, PAINT));
  p.push(rod(0, 2.34, 0, 0, 2.34, 1.25, 0.045, BLACK, 8), rod(0, 2.34, 0, 0, 2.34, 0.5, 0.075, DARK, 8), rod(0, 2.34, 1.1, 0, 2.34, 1.32, 0.07, BLACK, 8)); // Maschinenkanone
  p.push(vbox(0.24, 0.26, 0.4, 0.48, 2.36, -0.4, DARK), vbox(0.18, 0.16, 0.02, 0.48, 2.38, -0.19, GLASS), vbox(0.22, 0.24, 0.5, -0.47, 2.32, -0.5, SHADE)); // Optik, Munitionskasten
  p.push(vcyl(0.3, 0.32, 0.07, 0, 1.98, -1.75, SHADE, 12), vcyl(0.3, 0.32, 0.07, 0.5, 1.98, 0.5, SHADE, 12)); // Luken
  p.push(vbox(1.3, 1.0, 0.07, 0, 1.36, -hl - 0.02, SHADE), vbox(0.62, 0.8, 0.04, 0.28, 1.36, -hl - 0.065, PAINT), vbox(0.06, 0.16, 0.05, 0.06, 1.38, -hl - 0.1, BLACK)); // Heckrampe mit Tür
  for (const x of [-0.85, -0.62]) p.push(vbox(0.18, 0.4, 0.14, x * 1.12, 1.2, -hl - 0.08, SHADE)); // Kanister
  p.push(rod(-hw * 0.6, 1.95, -hl + 0.3, -hw * 0.6, 3.4, -hl + 0.2, 0.012, BLACK, 4), rod(hw * 0.6, 1.95, -hl + 0.3, hw * 0.6, 3.1, -hl + 0.2, 0.012, BLACK, 4)); // Antennen
  return { body: merge(p), glass: null, wheelScale: 1.45, axles, steered: 2, track: hw - 0.18, head: { x: hw * 0.62, y: 1.2, z: hl - 0.05 }, tail: { x: hw - 0.2, y: 1.28, z: -hl + 0.05 }, plateY: 0.86, plateF: -0.3, seat: null };
}

/** Truppentransporter 6×6: Fahrerhaus mit Haube, Pritsche mit Spriegeln und Plane, Sitzbänke hinten, drei Stollenachsen. */
function truck(L: number, W: number): MilitaryGeo {
  const p: Geo[] = [], hl = L / 2, hw = W / 2, axles = [hl - 1.3, -hl + 2.7, -hl + 1.3], bedZ = -hl * 0.12, bedL = L * 0.58;
  p.push(vbox(W * 0.7, 0.22, L * 0.96, 0, 0.62, 0, DARK)); // Rahmen
  for (const z of axles) p.push(rod(-hw + 0.1, 0.5, z, hw - 0.1, 0.5, z, 0.07, BLACK, 6)); // Achsen
  // Haube und Fahrerhaus: Haube niedrig mit Kühlermaske, Kabine hoch mit Scheiben
  p.push(extrudeX([[hl - 1.9, 0.8], [hl - 0.08, 0.8], [hl - 0.06, 1.62], [hl - 0.2, 1.7], [hl - 1.9, 1.7]], -hw * 0.82, hw * 0.82, PAINT));
  p.push(vbox(hw * 1.3, 0.62, 0.04, 0, 1.2, hl - 0.04, SHADE));
  for (let k = -3; k <= 3; k++) p.push(vbox(0.07, 0.5, 0.04, k * 0.19, 1.2, hl - 0.015, BLACK));
  p.push(vbox(W * 0.96, 0.16, 0.2, 0, 0.7, hl + 0.02, DARK), rod(-0.2, 0.78, hl + 0.1, 0.2, 0.78, hl + 0.1, 0.07, STEEL, 8)); // Stoßstange, Winde
  const cabZ = hl - 3.1;
  p.push(vbox(W * 0.9, 1.0, 1.7, 0, 1.5, cabZ, PAINT), vbox(W * 0.9, 0.12, 1.75, 0, 2.06, cabZ, SHADE)); // Kabine, Dach
  p.push(vbox(W * 0.86, 0.6, 0.03, 0, 1.75, cabZ + 0.86, GLASS, 0, -0.15)); // Frontscheibe
  for (const sx of [-1, 1]) {
    p.push(vbox(0.03, 0.46, 1.1, sx * (hw * 0.9 + 0.005), 1.78, cabZ + 0.02, GLASS)); // Seitenscheibe
    p.push(vbox(0.22, 0.05, 1.2, sx * hw * 0.95, 0.66, cabZ, DARK)); // Trittbrett
    p.push(rod(sx * (hw * 0.9 + 0.1), 1.4, cabZ + 0.9, sx * (hw * 0.9 + 0.2), 1.9, cabZ + 0.9, 0.018, BLACK, 4), vbox(0.04, 0.3, 0.2, sx * (hw * 0.9 + 0.24), 1.85, cabZ + 0.9, BLACK)); // Spiegel
    for (const z of axles) fender(p, sx > 0 ? hw * 0.7 : -hw - 0.02, sx > 0 ? hw + 0.02 : -hw * 0.7, 0.5, z, 0.62, 0.3, 2.84, SHADE);
    p.push(vbox(0.34, 0.2, 0.12, sx * hw * 0.78, 1.2, hl - 0.08, DARK)); // Lampenkasten
  }
  // Pritsche: Boden, Bordwände, Spriegel, Plane (Keilprofil), Heckklappe, Sitzbänke
  p.push(vbox(W * 0.94, 0.12, bedL, 0, 1.0, bedZ, DARK));
  p.push(vbox(W * 0.94, 0.5, 0.06, 0, 1.3, bedZ + bedL / 2 - 0.03, PAINT), vbox(W * 0.94, 0.5, 0.07, 0, 1.3, bedZ - bedL / 2, PAINT));
  for (const sx of [-1, 1]) {
    p.push(vbox(0.06, 0.5, bedL, sx * hw * 0.94, 1.3, bedZ, PAINT));
    p.push(vbox(0.1, 0.4, bedL * 0.7, sx * (hw * 0.94 - 0.35), 1.34, bedZ, SEAT)); // Sitzbank längs
  }
  const tarp = extrudeZ([[-hw * 0.9, 1.52], [hw * 0.9, 1.52], [hw * 0.82, 2.3], [hw * 0.45, 2.78], [-hw * 0.45, 2.78], [-hw * 0.82, 2.3]], bedZ - bedL / 2, bedZ + bedL / 2 - 0.05, 0xb8b8a2);
  p.push(tarp);
  for (let k = 0; k <= 4; k++) { const z = bedZ - bedL / 2 + 0.2 + k * (bedL - 0.5) / 4; p.push(rod(-hw * 0.9, 1.5, z, -hw * 0.45, 2.8, z, 0.03, BLACK, 4), rod(hw * 0.9, 1.5, z, hw * 0.45, 2.8, z, 0.03, BLACK, 4)); }
  p.push(vbox(0.4, 0.2, 0.18, hw * 0.7, 0.72, bedZ + 1.0, SHADE), vbox(0.5, 0.34, 0.5, -hw * 0.7, 0.78, bedZ - 0.5, DARK)); // Tank, Werkzeugkiste
  p.push(rod(-hw * 0.55, 1.6, hl - 3.5, -hw * 0.55, 3.4, hl - 3.6, 0.012, BLACK, 4)); // Antenne
  return { body: merge(p), glass: null, wheelScale: 1.35, axles, steered: 1, track: hw - 0.12, head: { x: hw * 0.78, y: 1.2, z: hl - 0.02 }, tail: { x: hw - 0.35, y: 0.9, z: -hl + 0.02 }, plateY: 0.72, plateF: 0.22, seat: null };
}

const cache = new Map<string, MilitaryGeo>();
export function militaryGeometry(kind: MilitaryKind, L: number, W: number): MilitaryGeo {
  const key = `${kind}|${L}|${W}`;
  let hit = cache.get(key);
  if (!hit) cache.set(key, hit = (kind === 'jeep' ? jeep : kind === 'truck' ? truck : apc)(L, W));
  return hit;
}
