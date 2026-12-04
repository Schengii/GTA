import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleSpec } from './vehicle';

/**
 * Karosserie aus einer Seitenlinie statt aus zwei Quadern: Motorhaube, schräge Front- und Heckscheibe, Dach, Kofferraum
 * und ausgeschnittene Radkästen. Die Linie wird über die Fahrzeugbreite extrudiert (abgerundete Kanten über die Fase).
 * Alle Geometrien hängen nur von den Maßen der Spezifikation ab und werden gecacht (geteilt, nie verändern).
 */
export interface CarShape {
  /** Unterkante der Karosserie, Oberkante (Gürtellinie) und Dachhöhe. */
  bottom: number; top: number; roofY: number;
  /** Kabine: Fuß der Frontscheibe, Dachvorderkante, Dachhinterkante, Fuß der Heckscheibe (z, vorn = +z). */
  zWinFoot: number; zRoofFront: number; zRoofRear: number; zRearFoot: number;
  /** Achsen (z). */
  axles: number[];
}

export const CAR_WHEEL_R = 0.35;
const BEVEL = 0.05;
const ARCH = 0.45;

/** Karosserien mit Seitenlinie (Pkw); Busse, LKW, Feuerwehr usw. bleiben kastenförmig wie die echten Vorbilder. */
export const profiledCar = (spec: VehicleSpec) => !spec.kind && spec.glass && !['truck', 'fire', 'camper', 'garbage'].includes(spec.style ?? '');

export function carShape(spec: VehicleSpec): CarShape {
  const L = spec.length;
  const bottom = 0.33, top = 0.35 + spec.bodyH, roofY = top + spec.cabinH;
  const cz = L * spec.cabinZ, half = (L * spec.cabinLen) / 2;
  // Neigung der Scheiben je Bauart: Sportwagen flach, Kombi/Kleinwagen/Geländewagen mit steilem Heck
  const style = spec.style ?? '';
  const steepRear = style === 'wagon' || style === 'hearse' || spec.name === 'Kleinwagen' || spec.name === 'Geländewagen' || style === 'armored' || spec.name.includes('SUV');
  const sporty = style === 'muscle' || spec.name === 'Sportwagen';
  const frontRake = spec.cabinH * (sporty ? 1.9 : 1.35), rearRake = spec.cabinH * (steepRear ? 0.25 : sporty ? 1.5 : 1.0);
  let zWinFoot = cz + half + frontRake * 0.45, zRoofFront = cz + half - frontRake * 0.55;
  let zRearFoot = cz - half - rearRake * 0.45, zRoofRear = cz - half + rearRake * 0.55;
  zWinFoot = Math.min(zWinFoot, L / 2 - 0.6); zRearFoot = Math.max(zRearFoot, -L / 2 + (steepRear ? 0.12 : 0.45));
  if (zRoofFront - zRoofRear < 0.3) { const m = (zRoofFront + zRoofRear) / 2; zRoofFront = m + 0.15; zRoofRear = m - 0.15; }
  const axles = spec.style === 'limo' ? [L * 0.32, -L * 0.08, -L * 0.32] : [L * 0.32, -L * 0.32];
  return { bottom, top, roofY, zWinFoot, zRoofFront, zRoofRear, zRearFoot, axles };
}

/** Extrudiert eine Seitenlinie (x = Länge, y = Höhe) über die Breite w und richtet sie am Fahrzeug aus (Linie → z, Breite → x). */
export function extrudeSide(s: THREE.Shape, w: number, bevel = BEVEL, segs = 2) {
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.05, w - 2 * bevel), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segs, curveSegments: 4 });
  g.translate(0, 0, -(w - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2); // Linie x → Fahrzeug z, Extrusion z → Fahrzeug x
  g.clearGroups();
  return g;
}

const cache = new Map<string, { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; roof: THREE.BufferGeometry | null }>();

export function carGeometries(spec: VehicleSpec) {
  const key = JSON.stringify({ ...spec, color: 0, maxSpeed: 0, accel: 0, brake: 0, grip: 0, steerMax: 0 });
  let c = cache.get(key);
  if (c) return c;
  const L = spec.length, W = spec.width, sh = carShape(spec);
  const { bottom: b, top: t } = sh;
  const fz = L / 2 - BEVEL, rz = -L / 2 + BEVEL; // Bug und Heck (Fase kommt außen dazu)
  const sporty = spec.style === 'muscle' || spec.name === 'Sportwagen';
  const hoodDrop = sporty ? 0.16 : 0.09; // Motorhaube fällt nach vorn ab
  const bodyS = new THREE.Shape();
  bodyS.moveTo(fz - 0.12, b);
  // Unterkante von vorn nach hinten mit Radkästen (Bögen über den Achsen)
  for (const az of sh.axles) {
    bodyS.lineTo(az + ARCH, b);
    bodyS.absarc(az, CAR_WHEEL_R - 0.02, ARCH, Math.atan2(b - (CAR_WHEEL_R - 0.02), ARCH), Math.PI - Math.atan2(b - (CAR_WHEEL_R - 0.02), ARCH), false);
  }
  bodyS.lineTo(rz + 0.1, b);
  // Heck: Stoßfänger, Heckklappe, Kofferraumdeckel
  bodyS.quadraticCurveTo(rz, b, rz, b + 0.12);
  bodyS.lineTo(rz - 0.02, t - 0.16);
  bodyS.quadraticCurveTo(rz, t - 0.02, rz + 0.22, t);
  // Gürtellinie bis zur Frontscheibe, Motorhaube fällt leicht ab, runde Nase
  bodyS.lineTo(sh.zWinFoot, t + 0.02);
  bodyS.quadraticCurveTo((sh.zWinFoot + fz) / 2, t, fz - 0.25, t - hoodDrop);
  bodyS.quadraticCurveTo(fz, t - hoodDrop - 0.02, fz, t - hoodDrop - 0.2);
  bodyS.lineTo(fz + 0.02, b + 0.14);
  bodyS.quadraticCurveTo(fz, b, fz - 0.12, b);
  const body = extrudeSide(bodyS, W, BEVEL, 1);

  // Kabine (Glas): Trapez von der Gürtellinie bis unter das Dach, etwas schmaler als die Karosserie
  const glassS = new THREE.Shape();
  const gy0 = t - 0.03, gy1 = sh.roofY - 0.04;
  if (spec.style === 'cabrio') { // nur Frontscheibe
    glassS.moveTo(sh.zWinFoot, gy0); glassS.lineTo(sh.zRoofFront, gy1); glassS.lineTo(sh.zRoofFront - 0.08, gy1); glassS.lineTo(sh.zWinFoot - 0.12, gy0);
  } else {
    glassS.moveTo(sh.zWinFoot, gy0);
    glassS.quadraticCurveTo((sh.zWinFoot + sh.zRoofFront) / 2 + 0.04, (gy0 + gy1) / 2 + 0.06, sh.zRoofFront, gy1);
    glassS.lineTo(sh.zRoofRear, gy1);
    glassS.quadraticCurveTo((sh.zRoofRear + sh.zRearFoot) / 2 - 0.03, (gy0 + gy1) / 2 + 0.04, sh.zRearFoot, gy0);
  }
  glassS.closePath();
  const glass = extrudeSide(glassS, W * 0.86, 0.04, 1);

  // Dachblech (Lackfarbe) über dem Glas, mit Säulen-Andeutung durch die Fase
  let roof: THREE.BufferGeometry | null = null;
  if (spec.style !== 'cabrio') {
    const roofS = new THREE.Shape();
    const rf = sh.zRoofFront + 0.04, rr = sh.zRoofRear - 0.04;
    roofS.moveTo(rf, sh.roofY - 0.06); roofS.quadraticCurveTo(rf + 0.05, sh.roofY + 0.02, rf - 0.12, sh.roofY + 0.03);
    roofS.lineTo(rr + 0.12, sh.roofY + 0.03); roofS.quadraticCurveTo(rr - 0.05, sh.roofY + 0.02, rr, sh.roofY - 0.06);
    roofS.closePath();
    const plate = extrudeSide(roofS, W * 0.88, 0.04, 1);
    // A-, B- und C-Säulen als dünne Streben in Lackfarbe an beiden Seiten
    const parts: THREE.BufferGeometry[] = [plate];
    const pillar = (z0: number, y0: number, z1: number, y1: number, th: number) => {
      const len = Math.hypot(z1 - z0, y1 - y0);
      for (const sx of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.06, len, th);
        g.rotateX(Math.atan2(z1 - z0, y1 - y0));
        g.translate(sx * (W * 0.43 + 0.02), (y0 + y1) / 2, (z0 + z1) / 2);
        parts.push(g.toNonIndexed());
        g.dispose();
      }
    };
    pillar(sh.zWinFoot, gy0, sh.zRoofFront, gy1, 0.09);
    pillar(sh.zRearFoot, gy0, sh.zRoofRear, gy1, 0.16);
    const bz = (sh.zRoofFront + sh.zRoofRear) / 2 + (sh.zRoofFront - sh.zRoofRear) * 0.08;
    pillar(bz, gy0, bz, gy1, 0.1);
    roof = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
    parts.forEach((p) => p.dispose());
  }
  c = { body, glass, roof };
  cache.set(key, c);
  return c;
}

/**
 * Rad mit Reifen (Flanke abgerundet), Felge mit fünf Speichen und Nabendeckel; Farben als Vertexfarben, damit das ganze Rad
 * ein Mesh bleibt. Achse entlang x; side = Seite des Fahrzeugs (Felge zeigt nach außen).
 */
export function wheelGeometry(side: number, rim: boolean, paint: (g: THREE.BufferGeometry, color: number, dx?: number) => THREE.BufferGeometry) {
  const R = CAR_WHEEL_R, w = 0.26;
  const tirePts = [
    new THREE.Vector2(R * 0.62, -w / 2), new THREE.Vector2(R * 0.92, -w / 2), new THREE.Vector2(R, -w * 0.3),
    new THREE.Vector2(R, w * 0.3), new THREE.Vector2(R * 0.92, w / 2), new THREE.Vector2(R * 0.62, w / 2),
  ];
  const tire = new THREE.LatheGeometry(tirePts, 12).rotateZ(Math.PI / 2); // Lathe dreht um y → Achse nach x legen
  const parts = [paint(tire.toNonIndexed(), 0x141414)];
  tire.dispose();
  const ox = side * w * 0.38;
  if (rim) {
    const dish = new THREE.CylinderGeometry(R * 0.64, R * 0.64, 0.05, 10, 1, true).rotateZ(Math.PI / 2);
    parts.push(paint(dish.toNonIndexed(), 0x2a2d31, ox - side * 0.03));
    const disc = new THREE.CircleGeometry(R * 0.64, 10).rotateY(side * Math.PI / 2);
    parts.push(paint(disc.toNonIndexed(), 0x2a2d31, ox - side * 0.05)); disc.dispose();
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.BoxGeometry(0.04, R * 0.58, 0.07).translate(0, R * 0.29, 0).rotateX((k / 5) * Math.PI * 2);
      parts.push(paint(sp.toNonIndexed(), 0xc4c9cf, ox));
      sp.dispose();
    }
    const ring = new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.035, 12, 1, true).rotateZ(Math.PI / 2);
    parts.push(paint(ring.toNonIndexed(), 0xb9bec4, ox));
    const cap = new THREE.CylinderGeometry(0.06, 0.07, 0.07, 6).rotateZ(Math.PI / 2);
    parts.push(paint(cap.toNonIndexed(), 0xd8dce0, ox + side * 0.01));
    dish.dispose(); ring.dispose(); cap.dispose();
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}
