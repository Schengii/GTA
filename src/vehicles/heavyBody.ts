import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { extrudeSide } from './carBody';
import type { VehicleSpec } from './vehicle';

/**
 * Karosserien für Nutzfahrzeuge (Bus, LKW): Seitenlinie über die Breite extrudiert wie bei den Pkw, aber kastig mit
 * großen Rundungen an den Dachkanten. Gecacht je Maße (geteilt, nie verändern).
 */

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

const B = 0.06;
const busCache = new Map<string, { body: THREE.BufferGeometry; glass: THREE.BufferGeometry }>();

export function busGeometries(spec: VehicleSpec) {
  const key = `${spec.length}|${spec.width}|${spec.bodyH}`;
  let c = busCache.get(key);
  if (c) return c;
  const L = spec.length, W = spec.width, sh = busShape(spec), { bot, top } = sh;
  const fz = L / 2 - B, rz = -L / 2 + B;
  const s = new THREE.Shape();
  s.moveTo(fz - 0.15, bot);
  for (const az of sh.axles) {
    const a = Math.atan2(bot - sh.wheelY, sh.archR);
    s.lineTo(az + sh.archR, bot);
    s.absarc(az, sh.wheelY, sh.archR, a, Math.PI - a, false);
  }
  s.lineTo(rz + 0.15, bot);
  s.quadraticCurveTo(rz, bot, rz, bot + 0.15);
  s.lineTo(rz, top - 0.3);
  s.quadraticCurveTo(rz, top, rz + 0.3, top);
  s.lineTo(fz - 0.4, top);
  s.quadraticCurveTo(fz, top, fz, top - 0.4);
  s.lineTo(fz + 0.03, bot + 0.25);
  s.quadraticCurveTo(fz + 0.03, bot, fz - 0.15, bot);
  const body = extrudeSide(s, W, B, 2);
  // Fensterband an beiden Seiten, vorn um die Ecke in die tief heruntergezogene Frontscheibe
  const gf = L / 2 + 0.012, g = new THREE.Shape();
  g.moveTo(rz + 0.35, sh.winLo);
  g.lineTo(gf - 0.3, sh.winLo);
  g.lineTo(gf, sh.winLo - 0.32);
  g.lineTo(gf, top - 0.45);
  g.lineTo(gf - 0.32, sh.winHi);
  g.lineTo(rz + 0.35, sh.winHi);
  g.closePath();
  const glass = extrudeSide(g, W + 0.03, 0);
  c = { body, glass };
  busCache.set(key, c);
  return c;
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

const vanCache = new Map<string, { body: THREE.BufferGeometry; glass: THREE.BufferGeometry }>();
export function vanGeometries(spec: VehicleSpec) {
  const key = `${spec.length}|${spec.width}|${spec.bodyH}|${spec.cabinH}`;
  let c = vanCache.get(key);
  if (c) return c;
  const L = spec.length, W = spec.width, sh = vanShape(spec), { bot: b, top: t, roof: R } = sh;
  const fz = L / 2 - B, rz = -L / 2 + B, cy = 0.33;
  const s = new THREE.Shape();
  s.moveTo(fz - 0.12, b);
  for (const az of sh.axles) {
    const a = Math.atan2(b - cy, sh.archR);
    s.lineTo(az + sh.archR, b);
    s.absarc(az, cy, sh.archR, a, Math.PI - a, false);
  }
  s.lineTo(rz + 0.1, b);
  s.quadraticCurveTo(rz, b, rz, b + 0.12);
  s.lineTo(rz, R - 0.14);
  s.quadraticCurveTo(rz, R, rz + 0.16, R);
  s.lineTo(sh.zRoof - 0.1, R);
  s.quadraticCurveTo(sh.zRoof + 0.12, R, sh.zRoof + 0.2, R - 0.12);
  s.quadraticCurveTo((sh.zRoof + sh.zWin) / 2 + 0.05, (R + t) / 2, sh.zWin, t + 0.1);
  s.quadraticCurveTo(fz - 0.2, t, fz - 0.05, t - 0.14);
  s.quadraticCurveTo(fz, t - 0.18, fz, t - 0.36);
  s.lineTo(fz + 0.02, b + 0.14);
  s.quadraticCurveTo(fz, b, fz - 0.12, b);
  const body = extrudeSide(s, W, B, 2);
  // Frontscheibe und Seitenfenster der Fahrerkabine: liegen knapp vor der Karosserie (Scheibe außen um die Fase versetzt)
  const g = new THREE.Shape(), o = B + 0.03;
  g.moveTo(sh.zWin + o * 0.6, t + 0.1 + 0.02);
  g.quadraticCurveTo((sh.zRoof + sh.zWin) / 2 + 0.05 + o * 0.7, (R + t) / 2 + o * 0.5, sh.zRoof + 0.2 + o * 0.6, R - 0.12 + o * 0.3);
  g.lineTo(sh.zRoof + 0.05, R - 0.08);
  g.lineTo(sh.zCab, R - 0.08);
  g.lineTo(sh.zCab, t + 0.08);
  g.closePath();
  const glass = extrudeSide(g, W + 0.03, 0);
  c = { body, glass };
  vanCache.set(key, c);
  return c;
}
