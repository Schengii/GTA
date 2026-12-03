import * as THREE from 'three';
import { type Geo, extrudeY, extrudeZ, merge, rod, vbox, vcyl } from '../render/vcGeo';

/**
 * Kampfpanzer aus dem Baukasten (vcGeo): Wanne mit Kettenlaufwerk, Seitenschürzen, Motordeck, Staukästen und Tarnflecken;
 * Keilturm mit Blende, Rohr mit Rauchabsauger und Mündungsbremse, Kommandantenkuppel, Nebelwerfern und Antennen.
 * Die Vertexfarben sind Faktoren auf die Lackfarbe (Weiß = Lack), damit Schaden und Lack über das Material wirken.
 * Nase nach +z, Ursprung am Boden. Die Geometrien werden je Maß zwischengespeichert (geteilt, nie einzeln freigeben).
 */
export interface TankGeo { hull: Geo; turret: Geo; /** Turmdrehpunkt über dem Boden und Versatz nach hinten */ turretY: number; turretZ: number; /** Rohrhöhe und Mündung im Turm */ barrelY: number; barrelEnd: number }

const PAINT = 0xffffff, SHADE = 0xd2d2c8, DARK = 0x3a3a38, TRACK = 0x2e2e2c, RUBBER = 0x262624, STEEL = 0x8a8a84, GLASS = 0x1a2630;
const CAMO_A = 0x8a7a5e, CAMO_B = 0x5e6650;

/** Seitenprofil (Punkte z/y, gegen den Uhrzeigersinn) quer zwischen x0 und x1 extrudiert. */
function extrudeX(pts: readonly [number, number][], x0: number, x1: number, color: number): Geo {
  const g = extrudeZ(pts, -x1, -x0, color);
  g.rotateY(-Math.PI / 2); // Profil-x wird zu z (vorn), die Extrusion läuft über x0..x1
  return g;
}

const cache = new Map<string, TankGeo>();

export function tankGeometries(L: number, W: number): TankGeo {
  const key = `${L}|${W}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const hull: Geo[] = [];
  const tw = 0.62, tx = W / 2 - tw / 2; // Kettenbreite, Mitte der Kette
  for (const sx of [-1, 1]) {
    const x = sx * tx;
    // Laufwerk: untere Kette, schräge Enden, Laufrollen, Antriebs- und Leitrad
    hull.push(vbox(tw, 0.12, L * 0.8, x, 0.06, -L * 0.01, TRACK));
    hull.push(vbox(tw, 0.12, 0.9, x, 0.3, L * 0.43, TRACK, 0, -0.75), vbox(tw, 0.12, 0.9, x, 0.32, -L * 0.44, TRACK, 0, 0.8));
    for (let k = 0; k < 7; k++) {
      const z = -L * 0.36 + k * (L * 0.72 / 6);
      hull.push(rod(x - tw * 0.42, 0.4, z, x + tw * 0.42, 0.4, z, 0.34, RUBBER, 10));
      hull.push(rod(x + sx * tw * 0.42, 0.4, z, x + sx * (tw * 0.42 + 0.03), 0.4, z, 0.15, STEEL, 8));
    }
    hull.push(rod(x - tw * 0.45, 0.58, -L * 0.47, x + tw * 0.45, 0.58, -L * 0.47, 0.36, DARK, 12)); // Antriebsrad hinten
    hull.push(rod(x - tw * 0.45, 0.58, L * 0.46, x + tw * 0.45, 0.58, L * 0.46, 0.3, DARK, 10)); // Leitrad vorn
    for (let k = 0; k < 18; k++) hull.push(vbox(tw + 0.04, 0.05, 0.1, x, 0.005, -L * 0.39 + k * (L * 0.78 / 17), DARK)); // Kettenglieder
    // Seitenschürzen mit Fugen
    hull.push(vbox(0.07, 0.48, L * 0.9, sx * (W / 2 + 0.02), 0.78, 0, PAINT));
    for (let k = -3; k <= 3; k++) hull.push(vbox(0.075, 0.48, 0.03, sx * (W / 2 + 0.024), 0.78, k * L * 0.13, SHADE));
    hull.push(vbox(0.075, 0.06, L * 0.9, sx * (W / 2 + 0.024), 0.55, 0, SHADE)); // Unterkante
    // Staukästen auf den Kettenabdeckungen
    hull.push(vbox(0.5, 0.32, 1.3, sx * (W / 2 - 0.3), 1.18, -L * 0.18, SHADE));
    hull.push(vbox(0.5, 0.26, 0.9, sx * (W / 2 - 0.3), 1.15, L * 0.08, SHADE));
  }
  // Wanne: schräge Bugplatte, Motordeck, Heck
  hull.push(extrudeX([[-L * 0.42, 0.32], [L * 0.38, 0.32], [L * 0.5, 0.72], [L * 0.36, 1.02], [-L * 0.48, 1.02], [-L * 0.5, 0.48]], -W * 0.34, W * 0.34, PAINT));
  hull.push(vbox(W + 0.06, 0.07, L * 0.92, 0, 1.0, -L * 0.02, SHADE)); // Kettenabdeckungen
  hull.push(vbox(W * 0.68, 0.06, L * 0.74, 0, 1.05, -L * 0.07, PAINT)); // Deck
  for (let k = 0; k < 7; k++) hull.push(vbox(W * 0.5, 0.03, 0.09, 0, 1.095, -L * 0.42 + k * 0.2, DARK)); // Lüftergitter
  hull.push(vbox(W * 0.56, 0.4, 0.12, 0, 0.75, -L * 0.5 - 0.02, SHADE)); // Heckplatte
  for (const sx of [-1, 1]) {
    hull.push(vbox(0.5, 0.18, 0.12, sx * W * 0.24, 0.98, -L * 0.5 - 0.04, DARK)); // Auspuff
    hull.push(vbox(0.18, 0.12, 0.2, sx * W * 0.2, 0.42, L * 0.5 + 0.02, DARK)); // Abschlepphaken
    hull.push(vbox(0.32, 0.22, 0.06, sx * W * 0.28, 0.98, L * 0.42, DARK)); // Scheinwerferschutz
  }
  hull.push(vcyl(0.3, 0.3, 0.06, -W * 0.16, 1.07, L * 0.3, SHADE, 10)); // Fahrerluke
  for (let k = -1; k <= 1; k++) hull.push(vbox(0.14, 0.08, 0.06, -W * 0.16 + k * 0.17, 1.12, L * 0.36, GLASS)); // Winkelspiegel
  // Tarnflecken auf Deck und Bug
  for (const [x, z, w, d, c] of [[0.6, 1.4, 0.9, 0.7, CAMO_A], [-0.7, -0.6, 1.0, 0.9, CAMO_B], [0.4, -1.9, 0.8, 0.6, CAMO_A], [-0.5, 2.1, 0.7, 0.5, CAMO_B]] as const)
    hull.push(vbox(w, 0.012, d, x, 1.085, z, c));
  for (const sx of [-1, 1]) hull.push(vbox(0.011, 0.3, 1.2, sx * (W / 2 + 0.06), 0.82, sx * 0.8, CAMO_B), vbox(0.011, 0.25, 0.9, sx * (W / 2 + 0.06), 0.8, -sx * 1.6, CAMO_A));

  // Turm (Ursprung am Drehpunkt, Unterkante y = 0)
  const tur: Geo[] = [];
  const th = 0.72;
  tur.push(extrudeY([[-1.22, -1.5], [1.22, -1.5], [1.28, 0.55], [0.62, 1.55], [-0.62, 1.55], [-1.28, 0.55]], 0, th, PAINT));
  tur.push(extrudeY([[-1.1, -1.35], [1.1, -1.35], [1.14, 0.5], [0.55, 1.38], [-0.55, 1.38], [-1.14, 0.5]], th, th + 0.08, SHADE)); // Dachplatte
  tur.push(vbox(2.0, 0.5, 0.75, 0, 0.32, -1.85, SHADE)); // Turmheck (Staukorb)
  for (let k = 0; k < 5; k++) tur.push(rod(-1.0 + k * 0.5, 0.55, -2.22, -1.0 + k * 0.5, 0.82, -2.22, 0.025, DARK, 4));
  tur.push(rod(-1.0, 0.82, -2.22, 1.0, 0.82, -2.22, 0.025, DARK, 4));
  const by = 0.4;
  tur.push(vbox(0.82, 0.52, 0.42, 0, by, 1.62, SHADE)); // Blende
  tur.push(rod(0, by, 1.8, 0, by, 2.6, 0.15, PAINT, 10)); // Rohrwiege
  tur.push(rod(0, by, 2.6, 0, by, 6.0, 0.1, PAINT, 10)); // Rohr
  tur.push(rod(0, by, 3.4, 0, by, 3.4 + 0.5, 0.15, SHADE, 10)); // Rauchabsauger
  for (let k = 0; k < 3; k++) tur.push(rod(0, by, 2.75 + k * 1.05, 0, by, 2.79 + k * 1.05, 0.12, DARK, 10)); // Wärmeschutzhülle (Bänder)
  tur.push(rod(0, by, 5.85, 0, by, 6.25, 0.14, DARK, 10)); // Mündung
  tur.push(vcyl(0.38, 0.42, 0.3, 0.55, th, -0.45, SHADE, 12)); // Kommandantenkuppel
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; tur.push(vbox(0.12, 0.09, 0.06, 0.55 + Math.sin(a) * 0.36, th + 0.2, -0.45 + Math.cos(a) * 0.36, GLASS, a)); }
  tur.push(vbox(0.32, 0.36, 0.5, 0.82, th + 0.15, 0.55, SHADE), vbox(0.28, 0.22, 0.04, 0.82, th + 0.2, 0.81, GLASS)); // Richtschützenoptik
  tur.push(vcyl(0.32, 0.32, 0.06, -0.55, th + 0.02, -0.55, SHADE, 10)); // Ladeschützenluke
  tur.push(rod(-0.55, th + 0.45, -0.25, -0.55, th + 0.45, 0.65, 0.035, DARK, 6), vbox(0.1, 0.4, 0.1, -0.55, th + 0.25, -0.25, DARK)); // MG
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) tur.push(rod(sx * 1.2, 0.45 + k * 0.09, 0.2, sx * 1.42, 0.5 + k * 0.09, 0.42, 0.045, DARK, 6)); // Nebelwerfer
    tur.push(rod(sx * 0.9, th + 0.05, -1.6, sx * 0.9, th + 2.1, -1.65, 0.012, DARK, 3)); // Antennen
    tur.push(vbox(0.02, 0.45, 1.3, sx * 1.25, 0.38, -0.4, sx > 0 ? CAMO_A : CAMO_B)); // Tarnfleck
  }
  tur.push(vbox(1.0, 0.012, 0.8, -0.3, th + 0.085, 0.3, CAMO_B));
  const g: TankGeo = { hull: merge(hull), turret: merge(tur), turretY: 1.08, turretZ: -0.35, barrelY: by, barrelEnd: 6.25 };
  g.hull.computeBoundingSphere(); g.turret.computeBoundingSphere();
  cache.set(key, g);
  return g;
}

/** Material-Hinweis: das Lackmaterial muss Vertexfarben nutzen (Faktor auf die Lackfarbe). */
export function useVertexPaint(m: THREE.MeshPhongMaterial) {
  m.vertexColors = true;
  m.needsUpdate = true;
}
