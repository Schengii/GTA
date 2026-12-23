import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BLACK, CHROME, SEAM, SEAT, Skin, TRIM, carShape, curve, lerp, type CarGeometries } from './carBody';
import { carModel } from './carData';
import { busShape } from './heavyBody';
import { Loft, type Face } from './loft';
import type { VehicleSpec } from './vehicle';

/**
 * Karosserien der Nutz- und Einsatzfahrzeuge: Lastwagen und Kastenwagen aus Blender, Bus aus dem Baukasten `Loft`. Scheiben sind
 * Öffnungen mit Blick auf Innenraum und Fahrer. Gecacht je Maße (geteilt, nie verändern).
 */

/** Fertige Karosserie: Teile je Material, dazu Leuchten, Kennzeichen, Fahrersitz und Lage der Fahrertür (Scharnier z, Länge, Unter- und Oberkante). */
export interface ServiceGeometries extends CarGeometries { door: { z: number; len: number; y0: number; y1: number } }
type Parts = CarGeometries['parts'];
const cache = new Map<string, ServiceGeometries>();
function cached(kind: string, spec: VehicleSpec, make: () => ServiceGeometries) {
  const key = [kind, spec.name, spec.style, spec.fireKind, spec.length, spec.width, spec.bodyH, spec.cabinH].join('|');
  let g = cache.get(key);
  if (!g) cache.set(key, g = make());
  return g;
}

const WHITE = 0xe9ecef, GREY = 0x6a6f76;
function seat(L: Loft, x: number, hip: number, z: number, w: number) {
  L.on(SEAT).box(w, 0.14, 0.46, x, hip - 0.08, z + 0.05);
  L.on(SEAT).strut([x, hip - 0.04, z - 0.2], [x, hip + 0.68, z - 0.32], 0.11, w);
}
/** Scheinwerfer als Flicken: schwarzes Gehäuse, Reflektor, zwei Linsen, Blinker außen. */
function headlamp(L: Loft, sx: number, x0: number, x1: number, y0: number, y1: number, blink: Skin) {
  L.onFront(BLACK, sx * (x0 - 0.02), sx * (x1 + 0.02), y0 - 0.02, y1 + 0.02, 0.01, 4);
  L.onFront(CHROME, sx * x0, sx * x1, y0, y1, 0.016, 4);
  const m = lerp(x0, x1, 0.46), e = lerp(x0, x1, 0.86), d = (y1 - y0) * 0.16;
  L.onFront('head', sx * (x0 + 0.02), sx * (m - 0.012), y0 + d, y1 - d, 0.022, 2);
  L.onFront('head', sx * (m + 0.012), sx * e, y0 + d, y1 - d, 0.022, 2);
  L.onFront('amber', sx * (e + 0.015), sx * (x1 - 0.005), y0 + d, y1 - d, 0.022, 1);
  L.onFront(blink, sx * e, sx * x1, y0, y1, 0.032, 1);
}
/** Senkrechte Heckleuchte: Schluss-/Bremslicht oben, darunter Blinker und Rückfahrlicht. */
function tailLamp(L: Loft, sx: number, x0: number, x1: number, y0: number, y1: number, brake: Skin, blink: Skin) {
  const y = (k: number) => lerp(y0, y1, k), a = sx * (x0 + 0.02), b = sx * (x1 - 0.02);
  L.onRear(BLACK, sx * x0, sx * x1, y0, y1, 0.01);
  L.onRear('tail', a, b, y(0.46), y(0.96), 0.016);
  L.onRear('amber', a, b, y(0.25), y(0.42), 0.016);
  L.onRear(WHITE, a, b, y(0.04), y(0.21), 0.016);
  L.onRear(brake, sx * x0, sx * x1, y(0.48), y(0.88), 0.024);
  L.onRear(blink, a, b, y(0.24), y(0.43), 0.024);
}
// ---------------------------------------------------------------- Frontlenker
/** Fahrerhaus der Frontlenker: Maße (z vorn = +z). */
export function cabShape(spec: VehicleSpec) {
  const st = spec.style, cabL = st === 'fire' ? 2.9 : 2.1, top = st === 'garbage' ? 2.85 : 3.0, zF = spec.length / 2 - 0.02;
  return { top, belt: top - 1.28, winTop: top - 0.34, zF, zR: zF - cabL, bot: 0.62, axle: zF - 1.2 };
}

/** Lastwagen aus Blender (`scripts/blender/lastwagen.py`): Fahrerhaus, Rahmen und Aufbau; unbekannte Namen bekommen das Grundmodell ihrer Bauart. */
export function cabGeometries(spec: VehicleSpec) {
  const plain = { fire: 'Feuerwehr', garbage: 'Müllwagen', flatbed: 'Abschleppwagen' }[spec.style as string] ?? 'LKW';
  return (carModel(spec.name) ?? carModel(plain)) as ServiceGeometries;
}

// ---------------------------------------------------------------- Kastenwagen
/** Kastenwagen, Rettungswagen und Wohnmobil aus Blender (`scripts/blender/nutzfahrzeuge.py`); unbekannte Namen bekommen das Grundmodell ihrer Bauart. */
export function vanGeometries(spec: VehicleSpec) {
  const plain = spec.style === 'ambulance' ? 'Krankenwagen' : spec.style === 'camper' ? 'Wohnmobil' : 'Lieferwagen';
  return (carModel(spec.name) ?? carModel(plain)) as ServiceGeometries;
}

// ---------------------------------------------------------------- Bus
export const busGeometries = (spec: VehicleSpec) => cached('bus', spec, () => {
  const len = spec.length, W = spec.width, sh = busShape(spec), { bot, top: T, winLo, winHi } = sh, zF = len / 2 - 0.02, zR = -zF, hw = W / 2;
  const lo = winLo - 0.34, first = zF - 0.55, last = zR + 0.5, P = 0.045, n = Math.round((first - last) / 1.35), posts: number[] = [];
  const atDoor = (z: number, m = 0.12) => sh.doors.some((d) => Math.abs(z - d.z) < d.w / 2 + m);
  for (let k = 1; k < n; k++) { const z = lerp(last, first, k / n); if (!atDoor(z)) posts.push(z); }
  const doorEdges = sh.doors.flatMap((d) => [d.z - d.w / 2, d.z + d.w / 2]).sort((a, b) => a - b);
  const L = new Loft({
    W, zF, zR, ys: [bot, 0.62, lo, winLo, winHi, T - 0.1, T - 0.03, T], zFix: first - 0.4,
    front: (y) => curve([[bot, -0.05], [0.62, 0], [lo, -0.02], [winHi, -0.16], [T - 0.1, -0.2], [T - 0.03, -0.26], [T, -0.42]], y),
    rear: (y) => curve([[winLo, 0], [T - 0.1, 0.05], [T - 0.03, 0.09], [T, 0.2]], y),
    inset: (y) => curve([[bot, 0.02], [0.62, 0], [winLo, 0], [winHi, 0.04], [T - 0.1, 0.06], [T - 0.03, 0.12], [T, 0.26]], y),
    cols: [first, last, ...posts.flatMap((z) => [z - P, z + P]), ...doorEdges], rF: 0.26, rR: 0.16, bowF: 0.12, bowR: 0.04,
    axles: sh.axles, archR: sh.archR, hub: sh.wheelY, crown: 0.05, lining: { y: winLo - 0.1, z: zR - 1, color: 0xc9ccd0 },
    cell: (f: Face, sx, a, y) => {
      if (f === 'S' && sx < 0 && y < winHi && atDoor(a, 0)) return y < 0.62 ? TRIM : null; // Türöffnung, die Flügel hängen eigens davor
      if (y < 0.62) return f === 'S' ? 'paint' : TRIM;
      if (f === 'F' && y > lo && y < winHi) return 'glass';
      if (f === 'F' && y > winHi && y < T - 0.1) return BLACK; // Zielanzeige
      if (y > winLo && y < winHi && (f === 'C' || f === 'S')) return f === 'S' && (a < last || posts.some((z) => Math.abs(a - z) < P)) ? BLACK : 'glass';
      return 'paint';
    },
  });
  const blink = [new Skin(), new Skin()], brake = new Skin(), floor = 0.66;
  L.onFront('amber', -W * 0.32, W * 0.32, winHi + 0.03, T - 0.12, 0.012, 4);
  L.onFront(BLACK, -hw * 0.5, hw * 0.5, 0.4, 0.5, 0.012, 4);
  L.onFront(CHROME, -0.12, 0.12, lo - 0.12, lo - 0.05, 0.012, 1);
  for (const sx of [-1, 1]) {
    headlamp(L, sx, hw * 0.52, hw * 0.95, 0.66, 0.82, blink[sx > 0 ? 0 : 1]);
    L.on(BLACK).strut([sx * (hw - 0.14), T - 0.16, zF - 0.3], [sx * (hw + 0.02), T - 0.22, zF + 0.28], 0.06, 0.05); // Spiegelarm
    L.on(BLACK).add(new RoundedBoxGeometry(0.2, 0.42, 0.1, 1, 0.04).translate(sx * (hw + 0.02), T - 0.46, zF + 0.28));
    L.on(BLACK).strut([sx * 0.08, lo + 0.03, zF], [sx * hw * 0.62, lo + 0.3, zF - 0.07], 0.03, 0.02);
    // Zierstreifen, Wartungsklappen, Reflektoren (nicht über den Türen)
    const edges = [last, ...(sx < 0 ? doorEdges.map((z, i) => z + (i % 2 ? 0.07 : -0.07)) : []), first];
    for (let k = 0; k + 1 < edges.length; k += 2) if (edges[k + 1] - edges[k] > 0.2) L.onSide(WHITE, sx, edges[k], edges[k + 1], winLo - 0.2, winLo - 0.1, 0.006);
    for (let z = last + 0.3; z < first - 0.6; z += 1.5) if (!(sx < 0 && atDoor(z)) && !sh.axles.some((az) => Math.abs(z - az) < 0.75)) { L.onSide(SEAM, sx, z - 0.007, z + 0.007, bot + 0.04, winLo - 0.25, 0.006); L.onSide('amber', sx, z + 0.06, z + 0.13, 0.66, 0.71, 0.01); }
    tailLamp(L, sx, hw - 0.36, hw - 0.14, 0.75, winLo + 0.2, brake, blink[sx > 0 ? 0 : 1]);
  }
  L.onRear('dark', -hw * 0.7, hw * 0.7, winLo + 0.25, winHi - 0.04, 0.012, 4);
  L.onRear(BLACK, -hw * 0.55, hw * 0.55, 0.86, 1.4, 0.01, 4); // Motorgitter
  for (let k = 0; k < 5; k++) L.onRear(TRIM, -hw * 0.53, hw * 0.53, 0.89 + k * 0.1, 0.94 + k * 0.1, 0.018, 4);
  // Innenraum: Boden, Sitzreihen, Haltestangen, Fahrerplatz
  const iw = hw - 0.06, cloth = L.on(0x2a4a86), pole = L.on(0xd8a818);
  L.on(0x4a5058).quad([-iw, floor, zR + 0.2], [iw, floor, zR + 0.2], [iw, floor, zF - 0.2], [-iw, floor, zF - 0.2], [0, 1, 0]);
  for (const [sx, z] of busSeats(spec)) { cloth.box(0.85, 0.1, 0.42, sx * (hw - 0.55), winLo - 0.13, z); cloth.box(0.85, 0.62, 0.08, sx * (hw - 0.55), winLo + 0.2, z - 0.24); }
  for (const d of sh.doors) for (const e of [-1, 1]) pole.strut([-hw + 0.45, floor, d.z + e * d.w * 0.55], [-hw + 0.45, T - 0.1, d.z + e * d.w * 0.55], 0.04, 0.04);
  const zs = zF - 1.35, hip = winLo + 0.02;
  L.on(TRIM).box(W - 0.3, 0.3, 0.42, 0, lo + 0.05, zF - 0.42);
  L.on(BLACK).add(new THREE.TorusGeometry(0.24, 0.02, 4, 12).rotateX(-0.9).translate(hw * 0.5, hip + 0.28, zs + 0.5));
  seat(L, hw * 0.5, hip, zs, 0.52);
  // Dach: Klimaanlage mit Lüftern, Luke
  L.on(WHITE).add(new RoundedBoxGeometry(W * 0.62, 0.24, 2.6, 1, 0.07).translate(0, T + 0.15, -len * 0.08));
  for (const z of [-0.7, 0.7]) L.on(BLACK).add(new THREE.CircleGeometry(0.34, 10).rotateX(-Math.PI / 2).translate(0, T + 0.275, -len * 0.08 + z));
  L.on(GREY).add(new RoundedBoxGeometry(W * 0.42, 0.08, 0.8, 1, 0.03).translate(0, T + 0.07, len * 0.25));
  return {
    parts: L.parts(), brake: brake.geo(0), blink: blink.map((s) => s.geo(0)),
    plates: [{ y: 0.56, z: L.zFront(0, 0.56) + 0.03, rear: false }, { y: 0.56, z: zR - 0.04, rear: true }],
    seat: { x: hw * 0.5, y: hip, z: zs, s: 1 }, door: { z: 0, len: 0, y0: 0, y1: 0 },
  };
});
/** Sitzreihen des Busses [Seite, z]; an den Türen bleibt die rechte Seite frei. */
export function busSeats(spec: VehicleSpec): [1 | -1, number][] {
  const out: [1 | -1, number][] = [], { doors } = busShape(spec);
  for (const sx of [-1, 1] as const) for (let z = -spec.length * 0.38; z <= spec.length * 0.3; z += 1.05) if (sx > 0 || !doors.some((d) => Math.abs(z - d.z) < d.w / 2 + 0.3)) out.push([sx, z]);
  return out;
}

// ---------------------------------------------------------------- Aufbauten
const bodies = new Map<string, Parts>();
const once = (key: string, make: () => Parts) => { let p = bodies.get(key); if (!p) bodies.set(key, p = make()); return p; };

/** Anbauten des gepanzerten Geländewagens: Rammbügel, Seitenplatten zwischen den Rädern, Fenstergitter, Dachluke. */
export const armorParts = (spec: VehicleSpec) => once(['armor', spec.length, spec.width, spec.bodyH, spec.cabinH].join('|'), () => {
  const { length: len, width: W } = spec, sh = carShape(spec), s = new Skin(), st = new Skin(), hw = W / 2, zf = len / 2, t = sh.top, xb = hw - 0.15, xr = xb - 0.2 * spec.cabinH;
  for (const x of [-0.55, 0.55]) s.strut([x, 0.42, zf + 0.12], [x, 1.02, zf + 0.06], 0.08, 0.1);
  for (const y of [0.5, 0.74, 0.98]) s.box(W * (y > 0.9 ? 0.62 : 0.9), 0.075, 0.075, 0, y, zf + 0.15);
  s.box(0.7, 0.1, 0.16, 0, 0.42, zf + 0.06);
  const z0 = sh.axles[1] + 0.52, z1 = sh.axles[0] - 0.52, n = 3, w = (z1 - z0) / n;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) s.box(0.05, 0.46, w - 0.04, sx * (hw + 0.015), 0.68, z0 + w * (k + 0.5));
    for (let k = 0; k < n * 2; k++) for (const y of [0.5, 0.86]) st.box(0.02, 0.04, 0.04, sx * (hw + 0.045), y, z0 + w * (k / 2 + 0.25));
    s.box(0.2, 0.05, z1 - z0, sx * (hw + 0.06), 0.36, (z0 + z1) / 2);
    for (const h of [0.3, 0.5, 0.7]) { const x = sx * (lerp(xb, xr, h) + 0.035), y = t + spec.cabinH * h; s.strut([x, y, lerp(sh.zRearFoot, sh.zRoofRear, h) + 0.12], [x, y, lerp(sh.zWinFoot, sh.zRoofFront, h) - 0.12], 0.035, 0.025); }
  }
  s.add(new THREE.CylinderGeometry(0.4, 0.46, 0.14, 10).translate(0, sh.roofY + 0.1, -len * 0.18));
  st.add(new THREE.CylinderGeometry(0.28, 0.3, 0.05, 10).translate(0, sh.roofY + 0.19, -len * 0.18));
  return [{ g: s.geo(0), mat: 0x2a2d31 }, { g: st.geo(0), mat: 0x565b62 }];
});
