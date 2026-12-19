import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { extrudeSide } from './carBody';
import type { VehicleSpec } from './vehicle';

/** Maße und Einzelteile der Nutzfahrzeuge; die Karosserien selbst baut `serviceBody.ts`. Geometrien gecacht (geteilt, nie verändern). */

/** Linienbus: Höhen und Achsen (z, vorn = +z). */
export function busShape(spec: VehicleSpec) {
  const L = spec.length, y0 = 0.45;
  const top = y0 + spec.bodyH, bot = 0.32;
  return {
    bot, top, y0,
    /** Unter- und Oberkante des Fensterbands. */
    winLo: y0 + spec.bodyH * 0.42, winHi: top - 0.22,
    axles: [L * 0.27, -L * 0.3],
    wheelY: 0.45, archR: 0.56,
    /** Türen auf der rechten Seite (-x): Mitte und Breite. */
    doors: [{ z: L / 2 - 0.95, w: 1.15 }, { z: -L * 0.06, w: 1.25 }],
  };
}

/** LKW (Frontlenker): Windleitblech auf dem Fahrerhaus als Keil in Seitenansicht. */
const deflectorCache = new Map<string, THREE.BufferGeometry>();
export function truckDeflector(zFront: number, zRear: number, y: number, h: number, w: number) {
  const key = `${zFront}|${zRear}|${y}|${h}|${w}`;
  let g = deflectorCache.get(key);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(zFront, y); s.lineTo(zRear, y); s.lineTo(zRear, y + h); s.quadraticCurveTo(zRear + (zFront - zRear) * 0.35, y + h, zFront, y);
    g = extrudeSide(s, w, 0.04, 1);
    deflectorCache.set(key, g);
  }
  return g;
}

/** Dieseltank (liegender Zylinder entlang z, Ursprung in der Mitte). */
export const tankGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.1, 10).rotateX(Math.PI / 2);

/** Quader mit gerundeten Kanten (Fahrerhaus, Pressaufbau), Ursprung in der Mitte. */
const roundCache = new Map<string, THREE.BufferGeometry>();
export function roundedBoxGeo(w: number, h: number, d: number, r = 0.16) {
  const key = `${w}|${h}|${d}|${r}`;
  let g = roundCache.get(key);
  if (!g) { g = new RoundedBoxGeometry(w, h, d, 2, r); roundCache.set(key, g); }
  return g;
}

/** Kastenwagen (Lieferwagen, Rettungswagen): Gürtellinie, Dach, Frontscheibe, Ende der Fahrerkabine, Achsen (z, vorn = +z). */
export function vanShape(spec: VehicleSpec) {
  const L = spec.length;
  const top = 0.35 + spec.bodyH, roof = top + spec.cabinH;
  const zWin = L / 2 - 0.62, zRoof = L / 2 - 1.3;
  return { bot: 0.33, top, roof, zWin, zRoof, zCab: zRoof - 0.85, axles: [L / 2 - 0.9, -L / 2 + 1.0], archR: 0.45 };
}
