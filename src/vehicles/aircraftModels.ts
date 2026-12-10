import * as THREE from 'three';
import type { PlaneVariant } from './aircraft';
import { type Geo, extrudeY, extrudeZ, merge, paint, rod, vbox } from '../render/vcGeo';

/**
 * Detaillierte Modelle für Flugzeuge und Hubschrauber aus dem Baukasten (vcGeo): gedrehter Rumpf (Lathe), gepfeilte
 * Tragflächen mit Winglets, Triebwerksgondeln mit Pylonen, Fensterreihe, Cockpitscheiben, Fahrwerk, Positionslichter;
 * Hubschrauber mit Glaskanzel, verjüngtem Heckausleger, Triebwerksverkleidung, Kufen und vier Rotorblättern.
 * Alles Vertexfarben, je Modell ein Mesh (plus drehende Teile). Nase nach +z, Ursprung am Boden, Maßstab über die Gruppe.
 * Die Geometrien sind je Farbe zwischengespeichert und geteilt: nie mit `ownGeometry` markieren.
 */
export const aircraftMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x444444 });

const WHITE = 0xf2f3f5, BELLY = 0xc9ccd2, METAL = 0x9aa0a8, DARK = 0x23262b, GLASS = 0x1c2a38, TIRE = 0x161616, RED = 0xd0201a, GREEN = 0x18b04a;

/** Drehkörper entlang z aus (Radius, z)-Punkten, Mitte auf Höhe y. */
function latheZ(prof: readonly [number, number][], y: number, color: number, seg = 16, sy = 1): Geo {
  const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.001), z)), seg);
  g.rotateX(Math.PI / 2); // Drehachse y wird zu z (y-Werte des Profils zeigen danach nach +z)
  if (sy !== 1) g.scale(1, sy, 1);
  g.translate(0, y, 0);
  return paint(g, color);
}

/** Stab von a nach b mit Radius r0 am Anfang und r1 am Ende. */
function cone(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number, color: number, seg = 10): Geo {
  const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  return paint(g, color);
}

/** Seitenprofil (z/y) quer von x0 bis x1 (Seitenleitwerk). */
function extrudeX(pts: readonly [number, number][], x0: number, x1: number, color: number): Geo {
  const g = extrudeZ(pts, -x1, -x0, color);
  g.rotateY(-Math.PI / 2);
  return g;
}

function wheel(x: number, y: number, z: number, r: number, w: number): Geo[] {
  return [rod(x - w / 2, y, z, x + w / 2, y, z, r, TIRE, 10), rod(x - w / 2 - 0.01, y, z, x + w / 2 + 0.01, y, z, r * 0.45, METAL, 8)];
}

export type { PlaneVariant };
export interface PlaneGeo { body: Geo; prop: Geo | null; propZ: number; propY: number }
const planeCache = new Map<string, PlaneGeo>();

/** Abdunkeln einer Lackfarbe (Faktor je Kanal). */
const shade = (c: number, f: number) => (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f);

/** Kampfjet: spitze Nase, Kanzel, Deltaflügel, zwei geneigte Seitenleitwerke, zwei Schubdüsen. */
function fighterGeometry(color: number): Geo {
  const cy = 1.2, wing = shade(color, 0.86), dark = shade(color, 0.6), p: Geo[] = [];
  p.push(latheZ([[0.5, -6.4], [0.8, -5.2], [0.9, -2.0], [0.82, 2.0], [0.62, 4.6], [0.34, 6.6], [0.03, 8.4]], cy, color, 16, 0.85));
  p.push(latheZ([[0.05, 2.2], [0.4, 3.0], [0.44, 4.0], [0.3, 5.0], [0.03, 5.6]], cy + 0.52, GLASS, 12)); // Kanzel
  for (const sx of [-1, 1]) {
    const delta: [number, number][] = [[sx * 0.6, 2.6], [sx * 5.0, -3.2], [sx * 5.0, -4.2], [sx * 0.6, -4.6]];
    const tail: [number, number][] = [[sx * 0.5, -4.8], [sx * 2.9, -6.6], [sx * 2.9, -7.2], [sx * 0.5, -6.4]];
    if (sx < 0) { delta.reverse(); tail.reverse(); }
    p.push(extrudeY(delta, cy - 0.16, cy - 0.02, wing), extrudeY(tail, cy - 0.1, cy + 0.02, wing));
    p.push(vbox(0.12, 0.06, 0.4, sx * 5.04, cy - 0.09, -3.7, sx > 0 ? GREEN : RED));
    p.push(vbox(0.5, 0.65, 3.2, sx * 0.95, cy - 0.2, 0.4, color), vbox(0.4, 0.5, 0.08, sx * 0.95, cy - 0.2, 2.02, DARK)); // Lufteinlauf
    const fin = extrudeX([[-3.6, cy + 0.5], [-5.8, cy + 0.5], [-6.7, cy + 2.7], [-5.7, cy + 2.7]], sx * 0.62 - 0.06, sx * 0.62 + 0.06, dark);
    p.push(fin);
    p.push(cone(sx * 0.42, cy, -7.1, sx * 0.42, cy, -6.3, 0.3, 0.4, DARK, 12), rod(sx * 0.42, cy, -7.14, sx * 0.42, cy, -7.1, 0.2, 0x1c1c1c, 12));
    p.push(vbox(0.7, 0.02, 0.7, sx * 2.8, cy - 0.01, -2.6, dark)); // Hoheitszeichen
  }
  p.push(rod(0, 0.35, 4.6, 0, cy - 0.55, 4.6, 0.07, METAL, 6), ...wheel(0, 0.3, 4.6, 0.3, 0.22));
  for (const sx of [-1, 1]) p.push(rod(sx * 1.4, 0.38, -1.8, sx * 0.7, cy - 0.4, -1.8, 0.08, METAL, 6), ...wheel(sx * 1.4, 0.35, -1.8, 0.35, 0.3));
  return merge(p);
}

/** Flugzeug (Maßstab 1: Rumpf 15 m): Kleinjet/Verkehrsflugzeug (`jet`) oder Propellermaschine mit Schulterdecker-Flügel. `military`: Tarnlack ohne Kabinenfenster, als Jet der Kampfjet. */
export function planeGeometry(color: number, jet: boolean, military = false, variant: PlaneVariant = 'high'): PlaneGeo {
  const key = `${color}|${jet}|${military}|${variant}`;
  const hit = planeCache.get(key);
  if (hit) return hit;
  if (military && jet) {
    const res: PlaneGeo = { body: fighterGeometry(color), prop: null, propZ: 0, propY: 1.2 };
    planeCache.set(key, res);
    return res;
  }
  const p: Geo[] = [];
  const cy = 1.2, ultra = variant === 'ultra', R = ultra ? 0.58 : 0.85, slim = R / 0.85;
  const skin = military ? color : WHITE, under = military ? shade(color, 0.72) : BELLY;
  const panel = military ? shade(color, 0.86) : 0xdadde2, trim = military ? shade(color, 0.6) : color;
  // Rumpf: Heck läuft schlank und leicht nach oben aus, Nase rund
  const hull: [number, number][] = [[0.05, -7.5], [0.3, -7.0], [0.55, -6.0], [0.78, -4.5], [0.85, -3.0], [0.85, 4.2], [0.8, 5.4], [0.65, 6.4], [0.42, 7.1], [0.15, 7.5], [0.02, 7.6]];
  p.push(latheZ(hull.map(([r, z]): [number, number] => [r * slim, z]), cy, skin, 18));
  p.push(latheZ([[0.5 * slim, -3.0], [R + 0.004, -2.9], [R + 0.004, 4.0], [0.5 * slim, 4.1]], cy - 0.12 * slim, under, 18, 0.9)); // dunklere Bauchseite (leicht abgesetzt)
  // Zierlinie und Leitwerk in Lackfarbe
  for (const sx of [-1, 1]) {
    if (!military) p.push(vbox(0.03, 0.16, 10.6, sx * (R + 0.005), cy + 0.08, 0.6, color), vbox(0.03, 0.05, 10.6, sx * (R + 0.006), cy - 0.08, 0.6, color));
    // Fensterreihe (Kabine), Tür
    for (let k = 0; k < (military || ultra ? 0 : jet ? 14 : variant === 'high' ? 6 : 2); k++) p.push(vbox(0.03, 0.2, 0.18, sx * (R + 0.008), cy + 0.36, -2.6 + k * (jet ? 0.5 : 0.7), GLASS));
    p.push(vbox(0.03, 1.0 * slim, 0.55, sx * (R + 0.007), cy + 0.05, 4.4, under));
    // Cockpitscheiben
    p.push(vbox(0.4 * slim, 0.22, 0.5, sx * 0.42 * slim, cy + 0.42 * slim, 6.3, GLASS, sx * 0.55, -0.35));
  }
  p.push(vbox(0.5 * slim, 0.2, 0.3, 0, cy + 0.5 * slim, 6.55, GLASS, 0, -0.6));
  // Tragflächen: gepfeilt (Jet) bzw. gerade, hoch angesetzt (Propeller)
  const wy = jet || variant === 'low' || variant === 'biplane' ? cy - 0.45 : ultra ? cy + 1.35 : cy + 0.72, span = jet ? 8.6 : ultra ? 9.4 : variant === 'biplane' ? 6.2 : 8.0;
  for (const sx of [-1, 1]) {
    const root = jet ? [[0.6, 1.6], [0.6, -1.6]] : [[0.4, 0.9], [0.4, -0.7]];
    const tip = jet ? [[span, -2.5], [span, -3.4]] : [[span, 0.5], [span, -0.4]];
    const pts: [number, number][] = [[sx * root[0][0], root[0][1]], [sx * tip[0][0], tip[0][1]], [sx * tip[1][0], tip[1][1]], [sx * root[1][0], root[1][1]]];
    if (sx < 0) pts.reverse();
    p.push(extrudeY(pts, wy, wy + 0.18, jet ? panel : skin));
    p.push(vbox(0.12, 0.05, 0.4, sx * (span + 0.05), wy + 0.09, jet ? -2.8 : 0.1, sx > 0 ? GREEN : RED)); // Positionslicht
    if (jet) {
      p.push(extrudeX([[-2.5, wy + 0.1], [-3.4, wy + 0.1], [-3.8, wy + 1.0], [-3.4, wy + 1.0]], sx * span - 0.06, sx * span + 0.06, trim)); // Winglet
      // Triebwerk mit Pylon, Einlauf und Schubdüse
      const ex = sx * 3.3, ey = wy - 0.55;
      p.push(cone(ex, ey, -0.6, ex, ey, 2.0, 0.42, 0.55, METAL, 14));
      p.push(rod(ex, ey, 2.0, ex, ey, 2.06, 0.5, DARK, 14));
      p.push(cone(ex, ey, -1.2, ex, ey, -0.6, 0.25, 0.42, DARK, 12));
      p.push(vbox(0.16, 0.5, 1.8, ex, ey + 0.45, 0.2, 0xdadde2));
      p.push(vbox(0.02, 0.3, 1.2, ex + sx * 0.5, ey, 0.6, color)); // Zierstreifen an der Gondel
    } else if (variant === 'biplane') { // zweiter Flügel oben, Stiele und Baldachin
      const top = cy + 1.45;
      p.push(extrudeY(pts, top, top + 0.16, trim));
      p.push(rod(sx * 4.2, wy, 0.5, sx * 4.2, top, 0.5, 0.06, METAL, 6), rod(sx * 4.2, wy, -0.4, sx * 4.2, top, -0.4, 0.06, METAL, 6), rod(sx * 0.45, cy + 0.7, 0.2, sx * 0.9, top, 0.2, 0.05, METAL, 6));
    } else if (variant === 'low') {
      p.push(vbox(0.3, 0.5, 1.2, sx * (span + 0.02), wy + 0.2, 0.05, trim)); // Flügelendtank
    } else {
      p.push(rod(sx * 0.82 * slim, cy - 0.3 * slim, 0.2, sx * 3.2, wy, 0.2, 0.06, METAL, 6)); // Flügelstrebe
      if (ultra) p.push(rod(sx * 0.3, cy + 0.4, 0.5, sx * 0.4, wy, 0.5, 0.05, METAL, 6)); // Stiele zum aufgesetzten Flügel
    }
  }
  // Höhenleitwerk und Seitenleitwerk
  for (const sx of [-1, 1]) {
    const pts: [number, number][] = [[sx * 0.2, -5.6], [sx * 3.0, -7.0], [sx * 3.0, -7.6], [sx * 0.2, -7.2]];
    if (sx < 0) pts.reverse();
    p.push(extrudeY(pts, cy + 0.15, cy + 0.27, panel));
  }
  p.push(extrudeX([[-4.6, cy + 0.5], [-7.0, cy + 0.5], [-7.7, cy + 3.4], [-6.6, cy + 3.4]], -0.1, 0.1, trim));
  p.push(vbox(0.06, 0.12, 0.3, 0, cy + 3.45, -7.1, RED)); // Leuchtfeuer oben
  // Fahrwerk: Bugrad und zwei Hauptfahrwerke
  p.push(rod(0, 0.35, 5.0, 0, cy - 0.6, 5.0, 0.06, METAL, 6), ...wheel(0, 0.3, 5.0, 0.3, 0.22));
  for (const sx of [-1, 1]) {
    const gx = sx * (jet ? 1.5 : 1.3), gz = jet ? -0.9 : -0.2;
    p.push(rod(gx, 0.38, gz, sx * 0.7, cy - 0.5, gz, 0.08, METAL, 6), ...wheel(gx, 0.35, gz, 0.35, 0.3));
    if (jet) p.push(...wheel(gx, 0.35, gz - 0.8, 0.35, 0.3), rod(gx, 0.36, gz, gx, 0.36, gz - 0.8, 0.06, METAL, 4));
  }
  // Propeller: Nabenhaube am Rumpf, Blätter als eigenes Teil (dreht sich)
  let prop: Geo | null = null;
  if (!jet) {
    p.push(cone(0, cy, 7.4, 0, cy, 8.1, 0.32, 0.04, trim, 12));
    const blades: Geo[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2, b = vbox(0.18, 1.45, 0.05, 0, 0.78, 0, DARK);
      b.rotateZ(a); blades.push(b);
    }
    prop = merge(blades);
  }
  const res: PlaneGeo = { body: merge(p), prop, propZ: 7.65, propY: cy };
  planeCache.set(key, res);
  return res;
}

export interface HeliGeo { body: Geo; rotor: Geo; tail: Geo; rotorY: number; tailPos: [number, number, number] }
const heliCache = new Map<string, HeliGeo>();

/** Hubschrauber: Rumpf in `color`, Zierstreifen in `accent`, Unterseite `belly`. */
export function heliGeometry(color: number, accent = 0xffffff, belly = 0xe8ecf2): HeliGeo {
  const key = `${color}|${accent}|${belly}`;
  const hit = heliCache.get(key);
  if (hit) return hit;
  const p: Geo[] = [];
  // Rumpf: abgerundete Kabine, dahinter Triebwerksverkleidung
  const cab = new THREE.SphereGeometry(1, 18, 12); cab.scale(1.12, 0.95, 2.35); cab.translate(0, 1.5, 0.1);
  p.push(paint(cab, color));
  const low = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45); low.scale(1.13, 0.96, 2.36); low.translate(0, 1.5, 0.1);
  p.push(paint(low, belly));
  const glass = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI, 0.25, Math.PI * 0.42); glass.scale(1.0, 0.88, 1.35); // vordere Hälfte (z > 0)
  glass.translate(0, 1.55, 1.15);
  p.push(paint(glass, GLASS));
  for (const sx of [-1, 1]) {
    p.push(vbox(0.03, 0.12, 2.6, sx * 1.11, 1.45, -0.1, accent)); // Zierstreifen
    p.push(vbox(0.03, 0.75, 0.9, sx * 1.09, 1.5, -0.5, GLASS)); // Seitenfenster
    p.push(vbox(0.03, 0.9, 0.05, sx * 1.1, 1.5, 0.15, DARK)); // Türfuge
  }
  p.push(vbox(1.1, 0.55, 2.2, 0, 2.45, -0.6, color), vbox(0.9, 0.12, 1.6, 0, 2.75, -0.5, METAL)); // Triebwerk
  for (const sx of [-1, 1]) p.push(rod(sx * 0.35, 2.45, -1.7, sx * 0.45, 2.55, -2.1, 0.13, DARK, 8)); // Abgasrohre
  // Heckausleger, Leitwerk, Endrohr
  p.push(cone(0, 1.85, -1.8, 0, 2.15, -6.8, 0.42, 0.16, color, 12));
  p.push(extrudeX([[-6.3, 2.1], [-7.2, 2.1], [-7.5, 3.4], [-7.0, 3.4]], -0.06, 0.06, color));
  p.push(vbox(1.8, 0.07, 0.5, 0, 2.15, -6.0, color));
  p.push(vbox(0.06, 0.12, 0.3, 0, 3.45, -7.3, RED));
  // Kufen mit Streben
  for (const sx of [-1, 1]) {
    p.push(rod(sx * 1.0, 0.08, -1.3, sx * 1.0, 0.08, 1.4, 0.06, DARK, 6), rod(sx * 1.0, 0.08, 1.4, sx * 1.0, 0.3, 1.8, 0.06, DARK, 6));
    for (const z of [-0.8, 0.9]) p.push(rod(sx * 1.0, 0.08, z, sx * 0.55, 0.75, z, 0.05, DARK, 6));
    p.push(vbox(0.06, 0.06, 0.2, sx * 1.15, 1.3, 1.6, sx > 0 ? GREEN : RED));
  }
  p.push(rod(0, 2.8, -0.2, 0, 3.05, -0.2, 0.14, DARK, 10)); // Rotormast
  // Hauptrotor (Ursprung am Mast): vier Blätter, Nabe
  const r: Geo[] = [rod(0, -0.05, 0, 0, 0.1, 0, 0.26, METAL, 10)];
  for (let k = 0; k < 4; k++) { const b = vbox(0.3, 0.05, 5.4, 0, 0.02, 2.8, DARK); b.rotateY((k / 4) * Math.PI * 2); r.push(b); }
  for (let k = 0; k < 4; k++) { const t = vbox(0.31, 0.055, 0.35, 0, 0.02, 5.35, 0xe0b400); t.rotateY((k / 4) * Math.PI * 2); r.push(t); } // gelbe Blattspitzen
  // Heckrotor (Ursprung an der Nabe, dreht um x)
  const t: Geo[] = [rod(-0.12, 0, 0, 0.12, 0, 0, 0.08, METAL, 8)];
  for (let k = 0; k < 2; k++) { const b = vbox(0.04, 1.3, 0.16, 0.1, 0, 0, DARK); b.rotateX((k / 2) * Math.PI + 0.3); t.push(b); }
  const res: HeliGeo = { body: merge(p), rotor: merge(r), tail: merge(t), rotorY: 3.05, tailPos: [0.18, 2.9, -7.25] };
  heliCache.set(key, res);
  return res;
}

/** Flugzeug als Gruppe (Maßstab s); `userData.prop` ist der drehbare Propeller (falls vorhanden). */
export function planeModel(color: number, jet: boolean, s: number, military = false, variant: PlaneVariant = 'high'): THREE.Group {
  const geo = planeGeometry(color, jet, military, variant), g = new THREE.Group();
  const body = new THREE.Mesh(geo.body, aircraftMat);
  body.castShadow = true;
  g.add(body);
  if (geo.prop) {
    const prop = new THREE.Mesh(geo.prop, aircraftMat);
    prop.position.set(0, geo.propY, geo.propZ);
    g.add(prop);
    g.userData.prop = prop;
  }
  g.scale.setScalar(s);
  return g;
}

/** Hubschrauber als Gruppe mit drehbarem Haupt- und Heckrotor. */
export function heliModel(color: number, accent?: number, belly?: number): { group: THREE.Group; rotor: THREE.Mesh; tail: THREE.Mesh } {
  const geo = heliGeometry(color, accent, belly), g = new THREE.Group();
  const body = new THREE.Mesh(geo.body, aircraftMat);
  body.castShadow = true;
  const rotor = new THREE.Mesh(geo.rotor, aircraftMat);
  rotor.position.y = geo.rotorY;
  const tail = new THREE.Mesh(geo.tail, aircraftMat);
  tail.position.set(...geo.tailPos);
  g.add(body, rotor, tail);
  return { group: g, rotor, tail };
}

let podGeo: Geo | null = null, missileGeo: Geo | null = null;
const pylonCache: Record<string, Geo> = {};
/** Bewaffnung einer Militärmaschine: Raketen unter den Flügeln (je ein Teil namens `store`, verschwindet beim Abschuss) bzw. Stummelflügel mit Werferbehältern. */
export function militaryStores(kind: 'jet' | 'prop' | 'heli'): THREE.Object3D {
  if (kind === 'heli') {
    podGeo ??= merge([-1, 1].flatMap((sx) => [vbox(1.2, 0.12, 0.6, sx * 1.35, 1.35, 0, 0x3a4030), rod(sx * 1.75, 1.05, -0.7, sx * 1.75, 1.05, 0.8, 0.26, 0x2a2f22, 10), rod(sx * 1.75, 1.05, 0.8, sx * 1.75, 1.05, 0.86, 0.2, 0x111111, 10)]));
    return new THREE.Mesh(podGeo, aircraftMat);
  }
  const y = kind === 'jet' ? 0.75 : 1.65, g = new THREE.Group();
  const spots = (kind === 'jet' ? [2.3, 3.7] : [4.6, 6.2]).flatMap((x) => [-1, 1].map((sx) => ({ x: sx * x, z: kind === 'jet' ? -1.7 - (x - 2.3) * 0.9 : 0.2 })));
  missileGeo ??= merge([rod(0, 0, -1, 0, 0, 1.1, 0.14, 0xd7d9dc, 8), cone(0, 0, 1.1, 0, 0, 1.5, 0.14, 0.01, 0xc9302c, 8), vbox(0.55, 0.04, 0.3, 0, 0, -0.85, 0x6a6d70)]);
  pylonCache[kind] ??= merge(spots.map((p) => vbox(0.1, 0.22, 0.7, p.x, y + 0.14, p.z, 0x55584f)));
  g.add(new THREE.Mesh(pylonCache[kind], aircraftMat));
  for (const p of spots) { const m = new THREE.Mesh(missileGeo, aircraftMat); m.name = 'store'; m.position.set(p.x, y, p.z); g.add(m); }
  return g;
}
