import type { VehicleSpec } from './vehicle';

/** Maße und Einzelteile der Nutzfahrzeuge; die Karosserien selbst baut `serviceBody.ts`. Geometrien gecacht (geteilt, nie verändern). */

/** Linienbus: Höhen und Achsen (z, vorn = +z). */
export function busShape(spec: VehicleSpec) {
  const L = spec.length, y0 = 0.45;
  if (spec.style === 'stadtbus') return { bot: 0.3, top: y0 + spec.bodyH, y0, winLo: 1.12, winHi: 2.34, doorLo: 0.36, wheelY: 0.45, archR: 0.56, ...(L < 9 ? { axles: [-0.15], doors: [{ z: 2, w: 1.25 }], sitze: [-2.6, 1] } : { axles: [3.28, -2.62], doors: [{ z: 4.92, w: 1.25 }, { z: -1.25, w: 1.25 }], sitze: [spec.name.endsWith('Gelenk') ? -3.45 : -4.56, 3.6] }) }; // Bonn (`scripts/blender/bonn_busse.py`), kurz = Nachläufer des Gelenkbusses
  const top = y0 + spec.bodyH, bot = 0.32;
  return {
    bot, top, y0,
    /** Unter- und Oberkante des Fensterbands. */
    winLo: y0 + spec.bodyH * 0.42, winHi: top - 0.22, /** Unterkante der Türflügel. */ doorLo: 0.64,
    axles: [Math.min(L * 0.27, L / 2 - 2.145), -L * 0.3] /* vorn nie in der Tür des kurzen Busses */,
    wheelY: 0.45, archR: 0.56,
    /** Türen auf der rechten Seite (-x): Mitte und Breite. */
    doors: [{ z: L / 2 - 0.95, w: 1.15 }, { z: -L * 0.06, w: 1.25 }], /** Sitzreihen von … bis (z). */ sitze: [-L * 0.38, L * 0.3],
  };
}

/** Kastenwagen (Lieferwagen, Rettungswagen): Gürtellinie, Dach, Frontscheibe, Ende der Fahrerkabine, Achsen (z, vorn = +z). */
export function vanShape(spec: VehicleSpec) {
  const L = spec.length;
  const top = 0.35 + spec.bodyH, roof = top + spec.cabinH;
  const zWin = L / 2 - 0.62, zRoof = L / 2 - 1.3;
  return { bot: 0.33, top, roof, zWin, zRoof, zCab: zRoof - 0.85, axles: [L / 2 - 0.9, -L / 2 + 1.0], archR: 0.45 };
}
