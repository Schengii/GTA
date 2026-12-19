import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BLACK, CHROME, SEAM, SEAT, Skin, TRIM, carShape, curve, lerp, type CarGeometries, type PartMat, type V3 } from './carBody';
import { busShape, vanShape } from './heavyBody';
import { LINING, Loft, type Face } from './loft';
import type { VehicleSpec } from './vehicle';

/**
 * Karosserien der Nutz- und Einsatzfahrzeuge aus dem Baukasten `Loft`: Fahrerhaus der Frontlenker (LKW, Feuerwehr, Müllwagen,
 * Abschleppwagen), Kastenwagen (Lieferwagen, Rettungswagen), Bus, Wohnmobil und Geräteaufbau der Feuerwehr. Scheiben sind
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

const WHITE = 0xe9ecef, YELLOW = 0xf2c200, NEON = 0xe8e23a, RED = 0xc01818, ALU = 0xaab0b6, GREY = 0x6a6f76, BLUE = 0x1f5bff;
type Box = [number, number, number, number, number, number];
const boxes = (list: Box[]) => { const s = new Skin(); for (const b of list) s.box(...b); return s.geo(0); };

/** Außenspiegel: zwei Arme und Gehäuse mit Spiegelfläche nach hinten. */
function mirror(L: Loft, sx: number, x: number, y: number, z: number, h: number) {
  const s = L.on(BLACK);
  for (const k of [-0.3, 0.3]) s.strut([sx * (x - 0.16), y + h * k, z - 0.02], [sx * (x + 0.06), y + h * k, z], 0.035, 0.035);
  s.add(new RoundedBoxGeometry(0.2, h, 0.1, 1, 0.04).translate(sx * (x + 0.12), y, z));
  const a = sx * (x + 0.05), b = sx * (x + 0.19), d = h * 0.42, zz = z - 0.053;
  L.on(0x9fb0bd).quad([a, y - d, zz], [b, y - d, zz], [b, y + d, zz], [a, y + d, zz], [0, 0, -1]);
}

function seat(L: Loft, x: number, hip: number, z: number, w: number) {
  L.on(SEAT).box(w, 0.14, 0.46, x, hip - 0.08, z + 0.05);
  L.on(SEAT).strut([x, hip - 0.04, z - 0.2], [x, hip + 0.68, z - 0.32], 0.11, w);
}
/** Armaturenbrett, Lenkrad, Boden und zwei Sitze; `hip` Sitzhöhe, `zs` Hüfte des Fahrers. */
function cockpit(L: Loft, W: number, floor: number, hip: number, zs: number, dashY: number, dashF: number) {
  L.on(TRIM).box(W - 0.22, 0.26, dashF - zs - 0.72, 0, dashY - 0.15, (dashF + zs + 0.72) / 2);
  L.on(BLACK).add(new THREE.TorusGeometry(0.2, 0.02, 4, 10).rotateX(-0.75).translate(W * 0.23, hip + 0.3, zs + 0.5));
  const x = W / 2 - 0.06;
  L.on(LINING).quad([-x, floor, zs - 0.6], [x, floor, zs - 0.6], [x, floor, dashF], [-x, floor, dashF], [0, 1, 0]);
  for (const k of [1, -1]) seat(L, k * W * 0.23, hip, zs, 0.5);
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
/** Kühlergrill mit Rahmen und waagerechten Lamellen. */
function grille(L: Loft, w: number, y0: number, y1: number, bars: number, bar: PartMat, frame: PartMat = CHROME) {
  L.onFront(frame, -w - 0.03, w + 0.03, y0 - 0.03, y1 + 0.03, 0.008, 4);
  L.onFront(BLACK, -w, w, y0, y1, 0.014, 4);
  for (let k = 0; k < bars; k++) { const y = lerp(y0, y1, (k + 0.5) / bars); L.onFront(bar, -w + 0.02, w - 0.02, y - 0.018, y + 0.018, 0.022, 4); }
}
/** Türfugen und Griff; z0 = hintere Kante. `arch`: Radlauf in der vorderen unteren Ecke (Ende der Unterkante, Beginn der Vorderkante). */
function doorSeams(L: Loft, sx: number, z0: number, z1: number, y0: number, y1: number, handle: number, arch = { z: z1, y: y0 }) {
  L.onSide(SEAM, sx, z0 - 0.008, z0 + 0.008, y0, y1, 0.007);
  L.onSide(SEAM, sx, z1 - 0.008, z1 + 0.008, arch.y, y1, 0.007);
  L.onSide(SEAM, sx, z0, arch.z, y0, y0 + 0.016, 0.007);
  L.on(CHROME).box(0.035, 0.035, 0.18, sx * (L.half(handle) + 0.02), handle, z0 + 0.2);
}
/** Schräge Warnstreifen am Heck, zur Mitte hin ansteigend; am Rand des Felds abgeschnitten. */
function chevrons(L: Loft, x0: number, x1: number, y0: number, y1: number, a: PartMat, b: PartMat, n: number) {
  const w = (x1 - x0) / n, tiers = Math.max(1, Math.round((y1 - y0) / (w * 1.1))), h = (y1 - y0) / tiers, cl = (x: number) => Math.max(x0, Math.min(x1, x));
  for (const sx of [-1, 1]) {
    L.onRear(a, sx * x0, sx * x1, y0, y1, 0.01);
    for (let j = 0; j < tiers; j++) for (let k = 0; k <= n; k++) { // oben um eine Streifenbreite versetzt: schließt an die nächste Reihe an
      const p = x0 + w * k, y = y0 + h * j;
      L.rearQuad(b, [[sx * cl(p), y], [sx * cl(p + w / 2), y], [sx * cl(p - w / 2), y + h], [sx * cl(p - w), y + h]], 0.015);
    }
  }
}

// ---------------------------------------------------------------- Frontlenker
/** Fahrerhaus der Frontlenker: Maße (z vorn = +z). */
export function cabShape(spec: VehicleSpec) {
  const st = spec.style, cabL = st === 'fire' ? 2.9 : 2.1, top = st === 'garbage' ? 2.85 : 3.0, zF = spec.length / 2 - 0.02;
  return { top, belt: top - 1.28, winTop: top - 0.34, zF, zR: zF - cabL, bot: 0.62, axle: zF - 1.2 };
}

export const cabGeometries = (spec: VehicleSpec) => cached('cab', spec, () => {
  const W = spec.width, len = spec.length, st = spec.style, fire = st === 'fire', army = spec.name.includes('Militär');
  const { top: T, belt, winTop, zF, zR, bot, axle } = cabShape(spec);
  const d0 = zF - 0.42, d1 = zF - 1.4, r0 = zR + 1.06, r1 = zR + 0.28; // Fenster der Fahrertür und der Mannschaftskabine
  const L = new Loft({
    W, zF, zR, ys: [bot, 0.8, 1.06, belt, winTop, T - 0.16, T - 0.06, T], zFix: zR + 0.1,
    front: (y) => curve([[bot, -0.04], [0.8, 0], [belt, 0], [winTop, -0.2], [T - 0.16, -0.27], [T - 0.06, -0.34], [T, -0.5]], y),
    rear: (y) => curve([[T - 0.16, 0], [T - 0.06, 0.04], [T, 0.14]], y),
    inset: (y) => curve([[belt, 0], [winTop, 0.04], [T - 0.16, 0.06], [T - 0.06, 0.1], [T, 0.22]], y),
    cols: fire ? [d0, d1, r0, r1] : [d0, d1], rF: 0.24, rR: 0.08, bowF: 0.09, axles: [axle], archR: 0.58, hub: 0.46, crown: 0.05,
    lining: { y: 1.15, z: zR - 0.1 },
    cell: (f: Face, _s, a, y) => {
      if (y < 1.06 && (f === 'F' || f === 'C')) return fire ? WHITE : army ? 'paint' : TRIM; // Stoßfänger
      if (y < 0.8 && f === 'S') return TRIM;
      if (y > belt && y < winTop && (f === 'F' || (f === 'S' && ((a < d0 && a > d1) || (fire && a < r0 && a > r1))))) return 'glass';
      return 'paint';
    },
  });
  const blink = [new Skin(), new Skin()], hw = W / 2, hip = belt - 0.04, zs = zF - 1.32;
  grille(L, hw * 0.6, 1.16, belt - 0.16, army ? 6 : 4, army ? 'paint' : fire ? ALU : CHROME, fire ? WHITE : army ? BLACK : CHROME);
  if (!army) L.onFront(CHROME, -0.09, 0.09, belt - 0.12, belt - 0.03, 0.012, 1); // Emblem
  L.onFront(BLACK, -hw * 0.45, hw * 0.45, 0.68, 0.82, 0.01, 4); // unterer Lufteinlass
  for (const sx of [-1, 1]) {
    headlamp(L, sx, hw * 0.54, hw * 0.96, 0.85, 1.02, blink[sx > 0 ? 0 : 1]);
    L.onFront('head', sx * hw * 0.62, sx * hw * 0.76, 0.7, 0.77, 0.014, 1); // Nebelscheinwerfer
    mirror(L, sx, hw, belt + 0.42, zF - 0.2, 0.5);
    doorSeams(L, sx, d1 - 0.05, d0 + 0.04, 1.08, winTop + 0.03, belt - 0.14);
    if (fire) { doorSeams(L, sx, r1 - 0.06, r0 + 0.05, 0.84, winTop + 0.03, belt - 0.14); L.onSide(WHITE, sx, zR + 0.1, d0 + 0.02, 1.16, 1.32, 0.005); }
    L.onSide('amber', sx, zF - 0.42, zF - 0.34, 1.36, 1.42, 0.014); // Seitenblinker
    L.on(CHROME).strut([sx * (hw + 0.04), belt - 0.02, d1 - 0.12], [sx * (hw + 0.02), belt + 0.6, d1 - 0.1], 0.03, 0.03); // Haltestange
    L.on(BLACK).strut([sx * 0.06, belt + 0.015, zF], [sx * hw * 0.6, belt + 0.07, zF - 0.06], 0.03, 0.02); // Wischer
    L.on(BLACK).box(0.34, 0.5, 0.03, sx * (hw - 0.2), 0.46, -len * 0.36 - 0.62); // Schmutzfänger hinten
  }
  if (st === 'truck' && !army) L.on(TRIM).add(new RoundedBoxGeometry(W * 0.84, 0.07, 0.34, 1, 0.03).rotateX(0.3).translate(0, winTop + 0.05, zF - 0.17)); // Sonnenblende
  if (!fire) for (let k = -2; k <= 2; k++) L.on('amber').add(new THREE.SphereGeometry(0.05, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 1, 1).translate(k * 0.3, T + 0.03, zF - 0.62)); // Positionsleuchten
  cockpit(L, W, 1.16, hip, zs, belt, zF - 0.14);
  if (fire) { L.on(SEAT).box(W - 0.5, 0.14, 0.45, 0, hip - 0.08, zR + 0.4); L.on(SEAT).box(W - 0.5, 0.7, 0.12, 0, hip + 0.3, zR + 0.16); } // Bank der Mannschaftskabine
  // Heck des Fahrgestells: Leuchten im Gehäuse, Unterfahrschutz mit Warnstreifen
  const rz = -len / 2 - 0.03, ry = st === 'truck' ? 0.85 : 0.94, brake: Box[] = [];
  for (const sx of [-1, 1]) {
    const x = sx * W * 0.37;
    L.on(BLACK).box(0.5, 0.2, 0.06, x, ry, rz);
    for (const [dx, m] of [[0.15, 'amber'], [0, 'tail'], [-0.15, WHITE]] as const) L.on(m).box(0.13, 0.14, 0.03, x + sx * dx, ry, rz - 0.035);
    brake.push([0.18, 0.18, 0.03, x, ry, rz - 0.05]);
    blink[sx > 0 ? 0 : 1].box(0.14, 0.16, 0.03, x + sx * 0.15, ry, rz - 0.05);
  }
  L.on(TRIM).box(W * 0.9, 0.12, 0.1, 0, 0.55, -len / 2 - 0.08);
  for (let k = 0; k < 8; k++) L.on(k % 2 ? WHITE : RED).box(W * 0.9 / 8, 0.1, 0.02, -W * 0.45 + (k + 0.5) * W * 0.9 / 8, 0.55, -len / 2 - 0.14);
  return {
    parts: L.parts(), brake: boxes(brake), blink: blink.map((s) => s.geo(0)),
    plates: [{ y: 0.94, z: L.zFront(0, 0.94) + 0.03, rear: false }, { y: ry - 0.02, z: rz - 0.02, rear: true }],
    seat: { x: W * 0.23, y: hip, z: zs, s: 1.02 }, door: { z: d0 + 0.04, len: d0 - d1 + 0.08, y0: 1.08, y1: belt },
  };
});

// ---------------------------------------------------------------- Kastenwagen
/** Karosserie mit kurzer Haube und schräger Frontscheibe (Lieferwagen, Rettungswagen, Bug des Wohnmobils). */
function vanLoft(W: number, zF: number, zR: number, b: number, t: number, R: number, axles: number[], zCab: number) {
  const belt = t + 0.1, wT = R - 0.22, cF = zF - 0.36, cR = zCab + 0.1;
  const L = new Loft({
    W, zF, zR, ys: [b, 0.5, t - 0.28, t - 0.1, t, belt, wT, R - 0.1, R - 0.03, R], zFix: zCab,
    front: (y) => curve([[b, -0.05], [0.5, 0], [t - 0.28, 0], [t - 0.1, -0.06], [t, -0.2], [belt, -0.62], [wT, -1.2], [R - 0.1, -1.36], [R - 0.03, -1.46], [R, -1.62]], y),
    rear: (y) => curve([[R - 0.1, 0], [R - 0.03, 0.03], [R, 0.1]], y),
    inset: (y) => curve([[b, 0.03], [0.5, 0], [belt, 0], [wT, 0.07], [R - 0.1, 0.1], [R - 0.03, 0.14], [R, 0.24]], y),
    cols: [cF, cR, zCab - 0.1], rF: 0.2, rR: 0.07, bowF: 0.12, axles, archR: 0.44, hub: 0.34, crown: 0.04,
    lining: { y: 0.6, z: zCab - 0.1 },
    cell: (f: Face, _s, a, y) => {
      if (y < 0.5 || (y < t - 0.28 && (f === 'F' || f === 'C'))) return TRIM;
      if (y > belt && y < wT && (f === 'F' || (f === 'S' && a < cF && a > cR))) return 'glass';
      return 'paint';
    },
  });
  return { L, belt, cR };
}

/** Front und Innenraum der Kastenwagen-Kabine; liefert den Fahrersitz. */
function vanFace(v: ReturnType<typeof vanLoft>, W: number, zF: number, t: number, R: number, zCab: number, blink: Skin[]) {
  const { L, belt, cR } = v, hw = W / 2, zs = zF - 1.62, hip = t - 0.12;
  grille(L, hw * 0.46, t - 0.25, t - 0.1, 2, CHROME);
  L.onFront(BLACK, -hw * 0.6, hw * 0.6, 0.4, 0.5, 0.012, 4);
  for (const sx of [-1, 1]) {
    headlamp(L, sx, hw * 0.54, hw * 0.95, t - 0.26, t - 0.09, blink[sx > 0 ? 0 : 1]);
    mirror(L, sx, hw, belt + 0.2, zF - 0.86, 0.34);
    doorSeams(L, sx, cR - 0.04, zF - 0.98, 0.54, belt, t - 0.12, { z: zF - 1.36, y: 0.8 });
    L.onSide('amber', sx, zF - 0.42, zF - 0.35, t - 0.18, t - 0.13, 0.012);
    L.on(BLACK).strut([sx * 0.05, belt + 0.02, zF - 0.6], [sx * hw * 0.6, belt + 0.06, zF - 0.68], 0.025, 0.018);
  }
  cockpit(L, W, 0.5, hip, zs, belt, zF - 0.7);
  const x = hw - 0.05, z = zCab - 0.06, y1 = R - 0.05;
  L.on(LINING).quad([-x, 0.5, z], [x, 0.5, z], [x - 0.22, y1, z], [0.22 - x, y1, z], [0, 0, 1]); // Trennwand
  return { x: W * 0.23, y: hip, z: zs, s: Math.min(1, (R - 0.12 - hip) / 0.84) };
}

export const vanGeometries = (spec: VehicleSpec) => cached('van', spec, () => {
  const W = spec.width, sh = vanShape(spec), { top: t, roof: R } = sh, zF = spec.length / 2 - 0.02, zR = -zF, hw = W / 2;
  const v = vanLoft(W, zF, zR, sh.bot, t, R, sh.axles, sh.zCab), { L } = v, blink = [new Skin(), new Skin()], brake = new Skin();
  const seatAt = vanFace(v, W, zF, t, R, sh.zCab, blink), z0 = zR + 0.12, z1 = sh.zCab - 0.06;
  // Schiebetür rechts (-x) mit Laufschiene, Hecktüren mit Scharnieren und Fenstern
  doorSeams(L, -1, z1 - 1.32, z1 - 0.04, 0.54, R - 0.16, t - 0.1);
  L.onSide(SEAM, -1, z1 - 2.2, z1 - 1.3, t + 0.3, t + 0.335, 0.009);
  for (const sx of [-1, 1]) {
    L.onSide(TRIM, sx, sh.axles[1] + 0.48, sh.axles[0] - 0.48, 0.5, 0.62, 0.014); // Scheuerleiste
    L.onRear('dark', sx * 0.1, sx * (hw - 0.3), t + 0.3, R - 0.24, 0.012);
    for (const y of [0.62, R - 0.24]) L.on(TRIM).box(0.05, 0.1, 0.04, sx * (hw - 0.16), y, zR - 0.005);
    tailLamp(L, sx, hw - 0.22, hw - 0.05, t - 0.28, t + 0.28, brake, blink[sx > 0 ? 0 : 1]);
  }
  L.onRear(SEAM, -0.008, 0.008, 0.5, R - 0.12, 0.018);
  L.on(CHROME).box(0.04, 0.16, 0.04, -0.07, t - 0.02, zR - 0.02);
  L.on(TRIM).box(W * 0.98, 0.2, 0.14, 0, 0.45, zR - 0.03);
  if (spec.style === 'ambulance') ambulanceMarks(L, sh, hw, zR, z0, z1);
  if (/transporter$/.test(spec.name)) { // Geld- und Schmucktransporter: Sehschlitze, Verstärkungen, Streifen, Dachlüfter
    for (const sx of [-1, 1]) {
      L.onSide(BLACK, sx, z1 - 0.75, z1 - 0.25, t + 0.42, t + 0.6, 0.012); L.onSide('dark', sx, z1 - 0.72, z1 - 0.28, t + 0.45, t + 0.57, 0.016);
      for (const z of [z0 + 0.15, z0 + 1.05, z1 - 0.1]) L.onSide(TRIM, sx, z - 0.04, z + 0.04, 0.66, R - 0.12, 0.016);
      L.onSide(YELLOW, sx, z0, z1, t - 0.02, t + 0.12, 0.008);
    }
    L.on(GREY).box(0.6, 0.14, 0.6, 0, R + 0.09, -0.6);
  }
  if (spec.name === 'Baustellenwagen') { // rot-weiße Streifen, Dachträger mit Leiter
    const w = (z1 - z0) / 8;
    for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) L.onSide(k % 2 ? WHITE : RED, sx, z0 + k * w, z0 + (k + 1) * w, t - 0.02, t + 0.14, 0.008);
    chevrons(L, 0.03, hw - 0.26, 0.6, t - 0.05, WHITE, RED, 3);
    for (const z of [0.6, -0.6, -1.8]) L.on(TRIM).box(W * 0.78, 0.04, 0.05, 0, R + 0.1, z);
    for (const x of [0.1, 0.5]) L.on(ALU).box(0.05, 0.07, 3.1, x, R + 0.16, -0.6);
    for (let k = 0; k < 8; k++) L.on(ALU).box(0.4, 0.03, 0.04, 0.3, R + 0.16, -2 + k * 0.4);
  }
  return {
    parts: L.parts(), brake: brake.geo(0), blink: blink.map((s) => s.geo(0)),
    plates: [{ y: 0.58, z: L.zFront(0, 0.58) + 0.03, rear: false }, { y: 0.45, z: zR - 0.115, rear: true }],
    seat: seatAt, door: { z: zF - 0.98, len: zF - 0.94 - v.cR, y0: 0.54, y1: v.belt },
  };
});

/** Rettungswagen: Warnmuster rundum, Stern des Lebens, Milchglasfenster, Heckblaulicht. */
function ambulanceMarks(L: Loft, sh: ReturnType<typeof vanShape>, hw: number, zR: number, z0: number, z1: number) {
  const { top: t, roof: R } = sh, n = 8, w = (z1 - z0) / n;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) for (const r of [0, 1]) L.onSide((k + r) % 2 ? RED : NEON, sx, z0 + k * w, z0 + (k + 1) * w, t - 0.14 + r * 0.14, t + r * 0.14, 0.012);
    L.onSide(RED, sx, z1 + 0.04, sh.zCab + 1.25, t - 0.1, t + 0.02, 0.006);
    L.onSide(0xc4d2da, sx, z1 - 1.1, z1 - 0.3, t + 0.36, R - 0.26, 0.012); // Milchglas
    const cz = z0 + 0.75, cy = (t + R) / 2 + 0.1, x = sx * (L.half(cy) + 0.02), d = 0.25;
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; L.on(0x1b4fa8).strut([x, cy - Math.cos(a) * d, cz - Math.sin(a) * d], [x, cy + Math.cos(a) * d, cz + Math.sin(a) * d], 0.13, 0.012); }
    L.on(BLUE).add(new RoundedBoxGeometry(0.3, 0.12, 0.14, 1, 0.04).translate(sx * (hw - 0.34), R + 0.03, zR + 0.16));
  }
  chevrons(L, 0.03, hw - 0.26, 0.6, t + 0.12, NEON, RED, 3);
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

// ---------------------------------------------------------------- Wohnmobil
export const camperGeometries = (spec: VehicleSpec) => cached('camper', spec, () => {
  const W = spec.width, zF = spec.length / 2 - 0.02, zR = -zF, t = 1.0, R = 2.02, zCab = zF - 2.13, T = 2.85, cw = W - 0.16, hw = W / 2;
  const v = vanLoft(cw, zF, zCab - 0.45, 0.33, t, R, [zF - 0.9], zCab), blink = [new Skin(), new Skin()], brake = new Skin();
  const seatAt = vanFace(v, cw, zF, t, R, zCab, blink), bF = zCab - 0.02, BAND = 0x2f5f9a;
  const round = (y: number) => curve([[T - 0.14, 0], [T - 0.04, 0.04], [T, 0.14]], y);
  const B = new Loft({ // Wohnaufbau
    W, zF: bF, zR, ys: [0.42, 0.6, T - 0.14, T - 0.04, T], cols: [], rF: 0.06, rR: 0.16, axles: [zR + 1.25], archR: 0.44, hub: 0.34, crown: 0.03,
    inset: round, rear: round, cell: (_f, _s, _a, y) => y < 0.6 ? TRIM : 'paint',
  });
  // Alkoven über der Fahrerkabine
  const aF = zF - 0.75, aR = bF - 0.3;
  B.on('paint').add(new RoundedBoxGeometry(W * 0.98, T - R + 0.02, aF - aR, 2, 0.2).translate(0, (T + R) / 2 - 0.01, (aF + aR) / 2));
  B.on('dark').box(W * 0.5, 0.26, 0.02, 0, (T + R) / 2, aF);
  const window = (sx: number, z: number, w: number) => { B.onSide(SEAM, sx, z - w / 2 - 0.04, z + w / 2 + 0.04, 1.56, 2.2, 0.01); B.onSide('dark', sx, z - w / 2, z + w / 2, 1.6, 2.16, 0.016); };
  window(1, bF - 0.95, 0.95); window(-1, bF - 0.95, 0.95); window(1, zR + 0.95, 0.8);
  for (const sx of [-1, 1]) {
    B.onSide(BAND, sx, zR + 0.2, bF - 0.08, 1.2, 1.38, 0.008); B.onSide(0xb9ab8c, sx, zR + 0.2, bF - 0.08, 1.1, 1.16, 0.008);
    for (const z of [bF - 1.5, bF - 0.7]) for (const [a, b, c, d] of [[-0.3, 0.3, 0.66, 0.675], [-0.3, 0.3, 1.02, 1.035], [-0.3, -0.285, 0.66, 1.03], [0.285, 0.3, 0.66, 1.03]]) B.onSide(SEAM, sx, z + a, z + b, c, d, 0.008); // Staufachklappen
    tailLamp(B, sx, hw - 0.34, hw - 0.14, 0.72, 1.28, brake, blink[sx > 0 ? 0 : 1]);
  }
  // Eingangstür rechts (-x) mit Fenster, Trittstufe und eingerollter Markise
  const dz = zR + 0.95;
  doorSeams(B, -1, dz - 0.34, dz + 0.34, 0.64, 2.4, 1.45); B.onSide(SEAM, -1, dz - 0.34, dz + 0.34, 2.385, 2.4, 0.007); B.onSide('dark', -1, dz - 0.2, dz + 0.2, 1.75, 2.2, 0.012);
  B.on(TRIM).box(0.3, 0.05, 0.6, -hw + 0.05, 0.4, dz);
  B.on(WHITE).add(new THREE.CylinderGeometry(0.07, 0.07, 2.4, 8).rotateX(Math.PI / 2).translate(-hw - 0.05, 2.6, -0.3));
  // Heck: Fenster, Leiter, Ersatzrad; Dach: Klimagerät, Solarfeld
  B.onRear('dark', -hw * 0.7, hw * 0.1, 1.65, 2.2, 0.012, 2);
  for (const x of [hw * 0.45, hw * 0.72]) B.on(CHROME).strut([x, 0.9, zR - 0.08], [x, T + 0.05, zR - 0.08], 0.035, 0.035);
  for (let k = 0; k < 7; k++) B.on(CHROME).box(hw * 0.27, 0.03, 0.03, hw * 0.585, 1.0 + k * 0.28, zR - 0.08);
  B.on(0x1f2022).add(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 14).rotateX(Math.PI / 2).translate(-hw * 0.2, 1.2, zR - 0.08));
  B.on(CHROME).add(new THREE.CircleGeometry(0.2, 10).rotateY(Math.PI).translate(-hw * 0.2, 1.2, zR - 0.185));
  B.on(TRIM).box(W * 0.98, 0.18, 0.12, 0, 0.5, zR - 0.03);
  B.on(WHITE).add(new RoundedBoxGeometry(0.9, 0.22, 1.0, 1, 0.07).translate(0, T + 0.13, -0.1));
  B.on(0x16233c).box(1.0, 0.04, 1.5, 0, T + 0.07, -1.7);
  return {
    parts: [...v.L.parts(), ...B.parts()], brake: brake.geo(0), blink: blink.map((s) => s.geo(0)),
    plates: [{ y: 0.58, z: v.L.zFront(0, 0.58) + 0.03, rear: false }, { y: 0.5, z: zR - 0.11, rear: true }],
    seat: seatAt, door: { z: zF - 0.98, len: zF - 0.94 - v.cR, y0: 0.54, y1: v.belt },
  };
});

// ---------------------------------------------------------------- Aufbauten
const bodies = new Map<string, Parts>();
const once = (key: string, make: () => Parts) => { let p = bodies.get(key); if (!p) bodies.set(key, p = make()); return p; };

/** Geräteaufbau der Feuerwehr mit Rollläden, Radläufen und Warnmuster zwischen `zF` und `zR`, Dach auf Höhe `T`. */
export const fireBodyParts = (W: number, zF: number, zR: number, T: number, axles: number[]) => once(['fire', W, zF, zR, T, ...axles].join('|'), () => {
  const L = new Loft({
    W: W * 0.99, zF, zR, ys: [0.62, 0.8, T - 0.08, T], cols: [], rF: 0.06, rR: 0.09, axles, archR: 0.54, hub: 0.46, crown: 0.01,
    inset: (y) => curve([[T - 0.08, 0], [T, 0.06]], y), cell: (_f, _s, _a, y) => y < 0.8 ? TRIM : 'paint',
  });
  const hw = W / 2, n = 3, fl = (zF - zR - 0.34) / n, y0 = 1.28, y1 = T - 0.26;
  for (const sx of [-1, 1]) {
    for (let k = 0; k < n; k++) { // Rollläden mit Lamellen und Griffstange
      const a = zR + 0.23 + fl * k, b = a + fl - 0.12;
      L.onSide(BLACK, sx, a - 0.03, b + 0.03, y0 - 0.03, y1 + 0.03, 0.006);
      L.onSide(ALU, sx, a, b, y0, y1, 0.012);
      for (let j = 1; j < 9; j++) { const y = lerp(y0, y1, j / 9); L.onSide(GREY, sx, a, b, y - 0.007, y + 0.007, 0.016); }
      L.on(CHROME).box(0.03, 0.04, (b - a) * 0.7, sx * (hw + 0.02), y0 + 0.08, (a + b) / 2);
    }
    L.onSide(WHITE, sx, zR + 0.12, zF - 0.1, 1.06, 1.22, 0.008);
    L.onSide(NEON, sx, zR + 0.12, zF - 0.1, T - 0.2, T - 0.13, 0.008);
    L.on(BLUE).add(new RoundedBoxGeometry(0.3, 0.14, 0.16, 1, 0.05).translate(sx * (hw - 0.26), T + 0.06, zR + 0.16)); // Heckblaulicht
    L.on(WHITE).box(0.4, 0.07, 0.03, sx * 0.5, T - 0.11, zR - 0.02); // Arbeitsleuchten
  }
  chevrons(L, 0.48, hw - 0.1, 1.1, T - 0.2, NEON, RED, 2);
  L.onRear(BLACK, -0.45, 0.45, 1.1, T - 0.2, 0.008); L.onRear(ALU, -0.42, 0.42, 1.14, T - 0.24, 0.014);
  for (let j = 1; j < 9; j++) { const y = lerp(1.14, T - 0.24, j / 9); L.onRear(GREY, -0.42, 0.42, y - 0.007, y + 0.007, 0.018); }
  return L.parts();
});

/** Leiter: zwei Holme mit Geländer und Sprossen von z0 bis z1 (Ursprung in der Höhe 0). */
export const ladderParts = (z0: number, z1: number, w = 0.84) => once(`ladder|${z0}|${z1}|${w}`, () => {
  const s = new Skin(), r = new Skin();
  for (const sx of [-1, 1]) {
    const x = sx * w / 2;
    s.box(0.07, 0.14, z1 - z0, x, 0, (z0 + z1) / 2); s.box(0.04, 0.05, z1 - z0, x, 0.28, (z0 + z1) / 2);
    for (let z = z0 + 0.1, k = 0; z < z1 - 0.6; z += 0.6, k++) s.strut([x, k % 2 ? 0.27 : 0.05, z], [x, k % 2 ? 0.05 : 0.27, z + 0.6], 0.03, 0.03);
  }
  for (let z = z0 + 0.2; z < z1 - 0.1; z += 0.36) r.box(w, 0.04, 0.04, 0, 0, z);
  return [{ g: s.geo(0), mat: WHITE }, { g: r.geo(0), mat: CHROME }];
});

/** Rettungskorb der Drehleiter (Ursprung am Boden der Plattform). */
export const basketParts = () => once('basket', () => {
  const s = new Skin(), f = new Skin();
  f.box(0.95, 0.06, 0.95, 0, 0, 0); f.box(0.5, 0.35, 0.03, 0, 0.45, 0.49);
  for (const y of [0.35, 0.7]) for (const k of [-1, 1]) { s.box(0.95, 0.045, 0.045, 0, y, k * 0.46); s.box(0.045, 0.045, 0.95, k * 0.46, y, 0); }
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) s.box(0.04, 0.7, 0.04, x * 0.46, 0.35, z * 0.46);
  return [{ g: s.geo(0), mat: WHITE }, { g: f.geo(0), mat: RED }];
});
/** Drehkranz mit Lagerböcken und Bedienstand (Ursprung auf dem Dach, Leiterlager bei y 0,55). */
export const turntableParts = () => once('turntable', () => {
  const s = new Skin(), f = new Skin();
  f.add(new THREE.CylinderGeometry(0.72, 0.78, 0.2, 16).translate(0, 0.1, 0)); f.box(0.4, 0.5, 0.35, -0.75, 0.4, -0.1);
  for (const sx of [-1, 1]) { s.strut([sx * 0.54, 0.2, -0.35], [sx * 0.54, 0.62, 0.05], 0.22, 0.08); s.strut([sx * 0.54, 0.2, 0.45], [sx * 0.54, 0.6, 0.05], 0.16, 0.08); }
  return [{ g: f.geo(0.6), mat: 0x3a3f45 }, { g: s.geo(0), mat: RED }];
});

/** Wassertank mit Einfülldeckeln und Dachmonitor (Ursprung auf dem Dach, Mitte der Länge `len`). */
export const tankParts = (len: number) => once(`tank|${len}`, () => {
  const p = new Skin(), s = new Skin(), d = new Skin();
  p.add(new THREE.CylinderGeometry(0.7, 0.7, len, 20).rotateX(Math.PI / 2).scale(1.45, 1, 1).translate(0, 0.08, 0));
  for (const k of [-0.3, 0, 0.3]) s.add(new THREE.CylinderGeometry(0.715, 0.715, 0.1, 20, 1, true).rotateX(Math.PI / 2).scale(1.45, 1, 1).translate(0, 0.08, k * len));
  for (const k of [-0.15, 0.15]) d.add(new THREE.CylinderGeometry(0.26, 0.28, 0.08, 12).translate(0, 0.81, k * len));
  d.add(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 10).translate(0, 0.9, len * 0.4)); s.strut([0, 1.05, len * 0.4 - 0.15], [0, 1.2, len * 0.4 + 0.6], 0.11, 0.11);
  return [{ g: p.geo(), mat: 'paint' }, { g: s.geo(0.5), mat: ALU }, { g: d.geo(0.5), mat: 0x3a3f45 }];
});
/** Rüstwagen: Ladekran hinten und Gerätekisten auf dem Dach (Ursprung auf dem Dach am Heck). */
export const craneParts = (len: number) => once(`crane|${len}`, () => {
  const r = new Skin(), a = new Skin(), d = new Skin();
  d.add(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 12).translate(0, 0.11, 0.5));
  r.box(0.28, 0.7, 0.28, 0, 0.5, 0.5); r.strut([0, 0.82, 0.45], [0, 0.95, 2.3], 0.22, 0.2); r.strut([0, 1.0, 2.35], [0, 0.82, 0.9], 0.13, 0.13);
  a.strut([0, 0.35, 0.68], [0, 0.8, 1.2], 0.08, 0.08); d.box(0.1, 0.22, 0.1, 0, 0.72, 1.0);
  a.box(1.9, 0.05, len * 0.42, 0, 0.1, len * 0.72);
  for (const x of [-0.45, 0.45]) { a.add(new RoundedBoxGeometry(0.8, 0.42, len * 0.36, 1, 0.04).translate(x, 0.34, len * 0.72)); for (const k of [-0.1, 0.1]) d.box(0.83, 0.44, 0.04, x, 0.34, len * (0.72 + k)); }
  return [{ g: r.geo(0), mat: RED }, { g: a.geo(0), mat: ALU }, { g: d.geo(0.5), mat: 0x3a3f45 }];
});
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

/** Militär-LKW: gewölbte Plane auf Spriegeln über einer Bordwand. */
export const tarpParts = (W: number, zF: number, zR: number) => once(`tarp|${W}|${zF}|${zR}`, () => {
  const cloth = new Skin(), dark = new Skin(), wall = new Skin(), hw = W / 2, n = 10;
  const prof: [number, number][] = [[hw, 1.6], [hw, 2.75], [hw * 0.93, 3.02], [hw * 0.7, 3.22], [0, 3.32], [-hw * 0.7, 3.22], [-hw * 0.93, 3.02], [-hw, 2.75], [-hw, 1.6]];
  const rows = Array.from({ length: n + 1 }, (_, k) => prof.map(([x, y], i): V3 => [x * (k % 2 && i % 8 ? 0.97 : 1), k % 2 && i % 8 ? 2.2 + (y - 2.2) * 0.96 : y, lerp(zR, zF, k / n)])); // zwischen den Spriegeln hängt die Plane durch
  for (let j = 1; j <= n; j++) for (let i = 1; i < prof.length; i++) cloth.quad(rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1], [prof[i][0] + prof[i - 1][0], 0.8, 0]);
  for (const z of [zR, zF]) for (let i = 1; i < prof.length; i++) (z === zR ? dark : cloth).tri([...prof[i - 1], z], [...prof[i], z], [0, 1.6, z], [0, 0, z === zR ? -1 : 1]);
  wall.box(W, 0.62, zF - zR, 0, 1.36, (zF + zR) / 2);
  for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) wall.box(0.05, 0.6, 0.08, sx * (hw + 0.02), 1.36, lerp(zR + 0.1, zF - 0.1, k / 5));
  return [{ g: cloth.geo(0.5), mat: 0x5c5f45 }, { g: dark.geo(0), mat: 0x24261c }, { g: wall.geo(0), mat: 'paint' }];
});
