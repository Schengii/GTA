import { type Geo, extrudeZ, merge, rod, vbox, vcyl } from '../render/vcGeo';

/**
 * Militärjeep (offen, mit Überrollbügel) und Radpanzer (Keilwanne, Dachlafette) aus dem Baukasten (vcGeo).
 * Wie beim Panzer sind die Vertexfarben Faktoren auf die Lackfarbe (Weiß = Lack). Nase nach +z, Ursprung am Boden.
 * Die Geometrien werden je Modell zwischengespeichert (geteilt, nie einzeln freigeben).
 */
export type MilitaryKind = 'jeep' | 'apc';
export interface MilitaryGeo { body: Geo; wheelScale: number; axles: number[]; track: number; head: { x: number; y: number; z: number }; tail: { x: number; y: number; z: number } }

const PAINT = 0xffffff, SHADE = 0xc8c8be, DARK = 0x3a3a38, BLACK = 0x242422, STEEL = 0x8a8a84, GLASS = 0x1a2630;

/** Seitenprofil (Punkte z/y, gegen den Uhrzeigersinn) quer zwischen x0 und x1 extrudiert. */
function extrudeX(pts: readonly [number, number][], x0: number, x1: number, color: number): Geo {
  const g = extrudeZ(pts, -x1, -x0, color);
  g.rotateY(-Math.PI / 2);
  return g;
}

function jeep(L: number, W: number): MilitaryGeo {
  const p: Geo[] = [], hl = L / 2, hw = W / 2;
  p.push(vbox(W * 0.78, 0.22, L * 0.94, 0, 0.55, 0, DARK)); // Rahmen
  p.push(extrudeX([[0.55, 0.62], [hl - 0.1, 0.62], [hl - 0.1, 1.12], [0.55, 1.26]], -hw * 0.66, hw * 0.66, PAINT)); // Motorhaube
  for (let k = -3; k <= 3; k++) p.push(vbox(0.07, 0.34, 0.04, k * 0.13, 0.88, hl - 0.07, BLACK)); // Kühlergrill
  p.push(vbox(W * 0.98, 0.16, 0.18, 0, 0.6, hl + 0.02, DARK)); // Stoßstange
  p.push(rod(-0.5, 0.62, hl + 0.1, -0.5, 1.06, hl + 0.1, 0.035, DARK), rod(0.5, 0.62, hl + 0.1, 0.5, 1.06, hl + 0.1, 0.035, DARK), rod(-0.5, 1.06, hl + 0.1, 0.5, 1.06, hl + 0.1, 0.035, DARK)); // Rammbügel
  for (const sx of [-1, 1]) {
    p.push(vbox(0.34, 0.09, 1.05, sx * (hw - 0.12), 1.0, hl - 0.85, SHADE), vbox(0.34, 0.09, 1.05, sx * (hw - 0.12), 1.0, -hl + 0.85, SHADE)); // Kotflügel
    p.push(vbox(0.1, 0.5, 1.5, sx * (hw - 0.14), 0.9, -0.1, PAINT)); // halbhohe Türen
    p.push(vbox(0.1, 0.42, 1.05, sx * (hw - 0.14), 0.86, -1.5, PAINT)); // Bordwand hinten
    p.push(vbox(0.24, 0.06, 1.4, sx * (hw - 0.05), 0.5, -0.1, DARK)); // Trittbrett
    p.push(rod(sx * (hw - 0.18), 1.2, 0.5, sx * (hw - 0.18), 1.85, 0.38, 0.045, DARK)); // Scheibenrahmen
    p.push(rod(sx * (hw - 0.18), 1.05, -0.85, sx * (hw - 0.18), 1.9, -0.85, 0.055, BLACK), rod(sx * (hw - 0.18), 1.9, -0.85, sx * (hw - 0.18), 1.12, -1.85, 0.05, BLACK)); // Überrollbügel
    p.push(vbox(0.46, 0.14, 0.46, sx * 0.4, 0.86, -0.25, BLACK), vbox(0.46, 0.55, 0.12, sx * 0.4, 1.18, -0.52, BLACK)); // Sitze
  }
  p.push(rod(-hw + 0.18, 1.9, -0.85, hw - 0.18, 1.9, -0.85, 0.055, BLACK));
  p.push(vbox(W * 0.8, 0.07, 0.07, 0, 1.85, 0.38, DARK), vbox(W * 0.8, 0.07, 0.07, 0, 1.24, 0.5, DARK));
  p.push(vbox(W * 0.76, 0.52, 0.025, 0, 1.55, 0.44, GLASS, 0, -0.18)); // flache Frontscheibe
  p.push(vbox(W * 0.8, 0.3, 0.3, 0, 1.1, 0.42, PAINT)); // Armaturenbrett
  p.push(vbox(W * 0.84, 0.42, 0.1, 0, 0.86, -hl + 0.1, PAINT)); // Heckklappe
  p.push(rod(0.2, 1.05, -hl - 0.12, 0.2, 1.05, -hl + 0.06, 0.38, BLACK, 12), rod(0.2, 1.05, -hl - 0.14, 0.2, 1.05, -hl - 0.12, 0.16, STEEL, 8)); // Ersatzrad
  p.push(vbox(0.22, 0.34, 0.14, -0.55, 0.98, -hl - 0.04, SHADE), vbox(0.22, 0.34, 0.14, -0.28, 0.98, -hl - 0.04, SHADE)); // Kanister
  p.push(rod(-hw + 0.2, 1.1, -hl + 0.2, -hw + 0.2, 2.7, -hl + 0.2, 0.012, BLACK, 4)); // Antenne
  return { body: merge(p), wheelScale: 1.15, axles: [hl - 0.85, -hl + 0.85], track: hw - 0.12, head: { x: hw * 0.5, y: 0.9, z: hl - 0.07 }, tail: { x: hw - 0.25, y: 0.9, z: -hl + 0.03 } };
}

function apc(L: number, W: number): MilitaryGeo {
  const p: Geo[] = [], hl = L / 2, hw = W / 2;
  // Wanne: Keilnase, oben eingezogene Seiten
  p.push(extrudeX([[-hl, 0.75], [hl - 0.5, 0.75], [hl, 1.25], [hl - 1.5, 1.95], [-hl + 0.15, 1.95], [-hl, 1.7]], -hw * 0.72, hw * 0.72, PAINT));
  p.push(vbox(W * 0.62, 0.35, L * 0.86, 0, 0.62, -0.1, DARK)); // Unterboden
  for (const sx of [-1, 1]) {
    p.push(extrudeX([[-hl + 0.05, 1.2], [hl - 0.2, 1.2], [hl - 0.9, 1.62], [-hl + 0.05, 1.62]], sx > 0 ? hw * 0.7 : -hw, sx > 0 ? hw : -hw * 0.7, SHADE)); // Seitenkästen über den Rädern
    for (let k = 0; k < 3; k++) p.push(vbox(0.04, 0.09, 0.24, sx * hw * 0.725, 1.78, 0.3 - k * 0.9, GLASS)); // Sehschlitze
    p.push(vbox(0.05, 0.55, 0.9, sx * (hw + 0.01), 1.4, -1.9, DARK)); // Staufach
    p.push(rod(sx * 0.62, 1.55, hl - 0.7, sx * 0.62, 1.68, hl - 0.95, 0.07, DARK, 8)); // Nebelwerfer
  }
  for (const sx of [-1, 1]) p.push(vbox(0.62, 0.26, 0.04, sx * 0.4, 1.75, hl - 1.06, GLASS, 0, -1.13)); // Fahrersichtfenster in der Schräge
  p.push(vcyl(0.52, 0.62, 0.36, 0, 1.95, -0.5, SHADE, 10)); // Drehkranz
  p.push(vbox(0.7, 0.26, 0.75, 0, 2.42, -0.45, PAINT)); // Lafette
  p.push(rod(0, 2.46, -0.1, 0, 2.46, 1.15, 0.05, BLACK), rod(0, 2.46, 0.9, 0, 2.46, 1.2, 0.075, BLACK, 8)); // Maschinenkanone
  p.push(vcyl(0.3, 0.3, 0.08, -0.55, 1.95, 0.55, DARK, 10), vcyl(0.3, 0.3, 0.08, 0.55, 1.95, 0.55, DARK, 10)); // Luken
  p.push(vbox(1.1, 0.95, 0.06, 0, 1.28, -hl - 0.01, SHADE), vbox(0.08, 0.14, 0.05, 0.35, 1.3, -hl - 0.05, BLACK)); // Hecktür
  p.push(rod(hw * 0.6, 1.9, -hl + 0.3, hw * 0.6, 3.3, -hl + 0.3, 0.012, BLACK, 4)); // Antenne
  return { body: merge(p), wheelScale: 1.5, axles: [hl - 1.0, hl - 2.4, -hl + 0.85], track: hw - 0.14, head: { x: hw - 0.38, y: 1.37, z: hl - 0.32 }, tail: { x: hw - 0.25, y: 1.4, z: -hl + 0.01 } };
}

const cache = new Map<string, MilitaryGeo>();
export function militaryGeometry(kind: MilitaryKind, L: number, W: number): MilitaryGeo {
  const key = `${kind}|${L}|${W}`;
  let hit = cache.get(key);
  if (!hit) cache.set(key, hit = (kind === 'jeep' ? jeep : apc)(L, W));
  return hit;
}
