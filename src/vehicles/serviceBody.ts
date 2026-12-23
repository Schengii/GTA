import * as THREE from 'three';
import { Skin, carShape, lerp, type CarGeometries } from './carBody';
import { carModel } from './carData';
import { busShape } from './heavyBody';
import type { VehicleSpec } from './vehicle';

/**
 * Karosserien der Nutz- und Einsatzfahrzeuge: Lastwagen, Kastenwagen und Busse aus Blender (`service.bin`, geteilt, nie verändern),
 * dazu Maße, Sitzplätze der Busse und die Anbauten des gepanzerten Geländewagens.
 */

/** Fertige Karosserie: Teile je Material, dazu Leuchten, Kennzeichen, Fahrersitz und Lage der Fahrertür (Scharnier z, Länge, Unter- und Oberkante). */
export interface ServiceGeometries extends CarGeometries { door: { z: number; len: number; y0: number; y1: number } }
type Parts = CarGeometries['parts'];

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
/** Linien-, Reise- und Shuttlebus aus Blender (`scripts/blender/busse.py`). */
export const busGeometries = (spec: VehicleSpec) => (carModel(spec.name) ?? carModel('Linienbus')) as ServiceGeometries;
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
