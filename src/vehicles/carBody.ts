import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleSpec } from './vehicle';
import { carModel } from './carData';

/**
 * Pkw-Karosserie als gewölbte Haut (`carGeometries`): Seitenwand mit Sicke, ausgestellten Radläufen und eingezogenen Enden,
 * gewölbte Haube, runde Front- und Heckfläche, Kabine mit echten Scheibenöffnungen und Innenraum. Leuchten, Grill, Fugen und
 * Streifen sind Flicken, die derselben Fläche folgen (`frontZ`, `rearZ`, `sideX`, `topY`), deshalb steht nichts ab.
 * Alles hängt nur von den Maßen der Spezifikation ab und wird gecacht (geteilt, nie verändern).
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
/** Radius der Radläufe und Höhe der Radmitte. */
const ARCH = 0.42, HUB = 0.33;

/** Karosserien mit Seitenlinie (Pkw); Busse, LKW, Feuerwehr usw. bleiben kastenförmig wie die echten Vorbilder. */
export const profiledCar = (spec: VehicleSpec) => !spec.kind && spec.glass && !['truck', 'fire', 'camper', 'garbage', 'flatbed'].includes(spec.style ?? '');

export function carShape(spec: VehicleSpec): CarShape {
  const L = spec.length;
  const bottom = 0.33, top = 0.35 + spec.bodyH, roofY = top + spec.cabinH;
  const cz = L * spec.cabinZ, half = (L * spec.cabinLen) / 2;
  // Neigung der Scheiben je Bauart: Sportwagen flach, Kombi/Kleinwagen/Geländewagen mit steilem Heck
  const style = spec.style ?? '';
  const steepRear = style === 'wagon' || style === 'hearse' || spec.name === 'Kleinwagen' || spec.name === 'Geländewagen' || style === 'armored' || /SUV|kombi/.test(spec.name);
  const sporty = style === 'muscle' || spec.name === 'Sportwagen';
  const frontRake = spec.cabinH * (sporty ? 1.9 : 1.35), rearRake = spec.cabinH * (steepRear ? 0.25 : sporty ? 1.5 : 1.0);
  let zWinFoot = cz + half + frontRake * 0.45, zRoofFront = cz + half - frontRake * 0.55;
  let zRearFoot = cz - half - rearRake * 0.45, zRoofRear = cz - half + rearRake * 0.55;
  zWinFoot = Math.min(zWinFoot, L / 2 - 0.6); zRearFoot = Math.max(zRearFoot, -L / 2 + (steepRear ? 0.12 : 0.45));
  if (zRoofFront - zRoofRear < 0.3) { const m = (zRoofFront + zRoofRear) / 2; zRoofFront = m + 0.15; zRoofRear = m - 0.15; }
  const axles = spec.style === 'limo' ? [L * 0.32, -L * 0.08, -L * 0.32] : [L * 0.305, -L * 0.305];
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

/** Material eines Karosserieteils: benannt (Lack, Scheibe, undurchsichtige Scheibe, Leuchten, oranges Licht) oder einfarbig als Farbwert. */
export type PartMat = 'paint' | 'glass' | 'dark' | 'head' | 'tail' | 'amber' | 'sign' | 'red' | 'blue' | 'blauA' | 'blauB' | number;
/** Zustand eines Rades: heil, platt, nur noch Felge, abgerissen (Bremsscheibe bleibt); dazu lose Teile. */
export type WheelLook = 'full' | 'flat' | 'rim' | 'hub' | 'wheel' | 'tire' | 'cap';
export interface CarGeometries {
  parts: { g: THREE.BufferGeometry; mat: PartMat; /** Kennung des Bauteils (`bodyShell.ts`) */ part?: string }[];
  /** Fahrertür aus dem Modell: Scharnier z, Länge, Unter- und Oberkante. */
  door?: { z: number; len: number; y0: number; y1: number };
  /** Bremslicht (beide Seiten) und Blinker [links +x, rechts -x], je vorn und hinten. */
  brake: THREE.BufferGeometry; blink: THREE.BufferGeometry[];
  /** Räder der linken Seite (x, y, z, Größe, Felge; das erste lenkt) und Lage der Blaulichter (y, z), falls das Modell sie mitbringt. */
  raeder?: readonly [number, number, number, number, WheelKind][]; blau?: readonly [number, number];
  /** Kennzeichen: Mitte und Seite. */
  plates: { y: number; z: number; rear: boolean }[];
  /** Fahrersitz: Hüftpunkt und Maßstab der Figur; Beifahrer spiegelbildlich. */
  seat: { x: number; y: number; z: number; s: number };
}

/** Viereck einer Leuchte oder eines Grills: innen/außen als Anteil der halben Breite, Höhen als Anteil der Front (unten innen, unten außen, oben innen, oben außen). */
type Quad = [number, number, number, number, number, number];
interface Face {
  /** Abfall der Haube und Neigung der Front. */
  drop: number; slope: number;
  head: Quad; tail: Quad;
  /** Runde Scheinwerfer statt der Vierecke: Anteile x und Höhe, Radius in Metern. */
  round?: [number, number, number][];
  /** Kühlergrill: halbe Breite, Höhe von/bis, Stäbe (positiv = waagerecht, negativ = senkrecht), Rahmen verchromt. */
  grille: [number, number, number, number, boolean];
  /** Unterer Lufteinlass: halbe Breite, Höhe von/bis. */
  intake: [number, number, number];
}
const FACES: Record<string, Face> = {
  sedan: { drop: 0.1, slope: 0.1, head: [0.48, 0.97, 0.62, 0.7, 0.86, 0.96], tail: [0.42, 0.97, 0.62, 0.6, 0.86, 0.9], grille: [0.4, 0.56, 0.86, 3, true], intake: [0.62, 0.1, 0.26] },
  hatch: { drop: 0.1, slope: 0.1, head: [0.5, 0.98, 0.56, 0.68, 0.8, 0.99], tail: [0.74, 0.97, 0.52, 0.5, 0.95, 0.97], grille: [0.36, 0.66, 0.78, 1, false], intake: [0.7, 0.1, 0.36] },
  wagon: { drop: 0.09, slope: 0.08, head: [0.46, 0.97, 0.66, 0.66, 0.88, 0.9], tail: [0.72, 0.97, 0.5, 0.5, 0.95, 0.95], grille: [0.38, 0.6, 0.88, -7, true], intake: [0.6, 0.1, 0.26] },
  suv: { drop: 0.07, slope: 0.05, head: [0.6, 0.97, 0.7, 0.7, 0.9, 0.9], tail: [0.76, 0.97, 0.5, 0.5, 0.92, 0.92], grille: [0.52, 0.56, 0.92, -8, true], intake: [0.66, 0.14, 0.3] },
  pickup: { drop: 0.06, slope: 0.04, head: [0.68, 0.97, 0.56, 0.56, 0.92, 0.92], tail: [0.8, 0.97, 0.5, 0.5, 0.95, 0.95], grille: [0.6, 0.52, 0.94, 2, true], intake: [0.7, 0.14, 0.32] },
  sport: { drop: 0.2, slope: 0.14, head: [0.46, 0.97, 0.66, 0.78, 0.78, 0.99], tail: [0.1, 0.97, 0.7, 0.66, 0.82, 0.84], grille: [0.2, 0.5, 0.56, 0, false], intake: [0.8, 0.08, 0.42] },
  muscle: { drop: 0.13, slope: 0.02, head: [0.5, 0.94, 0.6, 0.6, 0.9, 0.9], tail: [0.2, 0.95, 0.62, 0.62, 0.88, 0.88], round: [[0.6, 0.74, 0.085], [0.84, 0.74, 0.085]], grille: [0.96, 0.54, 0.94, 4, false], intake: [0.6, 0.1, 0.28] },
  cabrio: { drop: 0.12, slope: 0.1, head: [0.6, 0.92, 0.6, 0.6, 0.9, 0.9], tail: [0.6, 0.94, 0.6, 0.6, 0.86, 0.86], round: [[0.76, 0.76, 0.115]], grille: [0.4, 0.48, 0.64, 2, true], intake: [0.5, 0.1, 0.24] },
  limo: { drop: 0.09, slope: 0.04, head: [0.46, 0.96, 0.62, 0.62, 0.88, 0.9], tail: [0.4, 0.96, 0.64, 0.64, 0.86, 0.86], grille: [0.3, 0.46, 0.96, -6, true], intake: [0.6, 0.1, 0.24] },
};
function faceOf(spec: VehicleSpec): Face {
  const n = spec.name, st = spec.style ?? '';
  return FACES[st === 'hearse' ? 'limo' : st === 'armored' || n === 'Geländewagen' || n.includes('SUV') ? 'suv' : n === 'Kleinwagen' ? 'hatch' : n === 'Sportwagen' ? 'sport' : st] ?? FACES.sedan;
}

export type V3 = [number, number, number];
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Stückweise lineare Kurve durch sortierte Stützpunkte. */
export function curve(pts: readonly (readonly [number, number])[], k: number) {
  if (k <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (k <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (k - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
  return pts[pts.length - 1][1];
}

/** Sammelt Dreiecke; jedes wird zur angegebenen Außenrichtung hin ausgerichtet, entartete fallen weg. */
export class Skin {
  private pos: number[] = [];
  tri(a: V3, b: V3, c: V3, out: V3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-10) return;
    if (nx * out[0] + ny * out[1] + nz * out[2] < 0) this.pos.push(...a, ...c, ...b); else this.pos.push(...a, ...b, ...c);
  }
  quad(a: V3, b: V3, c: V3, d: V3, out: V3) { this.tri(a, b, c, out); this.tri(a, c, d, out); }
  grid(rows: V3[][], out: V3) {
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < rows[j].length; i++) this.quad(rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1], out);
  }
  /** Quader; `inward` zeigt nach innen und lässt den Deckel weg (Wanne des Innenraums). */
  box(w: number, h: number, d: number, x: number, y: number, z: number, inward = false) {
    const p = (a: number, b: number, c: number): V3 => [x + a * w / 2, y + b * h / 2, z + c * d / 2], s = inward ? -1 : 1;
    for (const k of [-1, 1]) {
      this.quad(p(k, -1, -1), p(k, 1, -1), p(k, 1, 1), p(k, -1, 1), [k * s, 0, 0]);
      this.quad(p(-1, -1, k), p(1, -1, k), p(1, 1, k), p(-1, 1, k), [0, 0, k * s]);
      if (!inward || k < 0) this.quad(p(-1, k, -1), p(1, k, -1), p(1, k, 1), p(-1, k, 1), [0, k * s, 0]);
    }
  }
  /** Leiste von a nach b: `w` breit entlang der Wagenlänge bzw. -höhe, `th` dick nach außen (x). */
  strut(a: V3, b: V3, w: number, th: number) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const t = new THREE.Vector3(1, 0, 0), n = new THREE.Vector3().crossVectors(d, t);
    if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
    n.setLength(w / 2); t.crossVectors(n, d).setLength(th / 2);
    if (len < 1e-4) return;
    const c = (e: V3, i: number, j: number): V3 => [e[0] + n.x * i + t.x * j, e[1] + n.y * i + t.y * j, e[2] + n.z * i + t.z * j];
    for (const k of [-1, 1]) {
      this.quad(c(a, k, -1), c(a, k, 1), c(b, k, 1), c(b, k, -1), [n.x * k, n.y * k, n.z * k]);
      this.quad(c(a, -1, k), c(a, 1, k), c(b, 1, k), c(b, -1, k), [t.x * k, t.y * k, t.z * k]);
    }
    this.quad(c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1), [-d.x, -d.y, -d.z]);
    this.quad(c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1), [d.x, d.y, d.z]);
  }
  add(g: THREE.BufferGeometry) {
    const n = g.index ? g.toNonIndexed() : g, a = n.attributes.position.array;
    for (let i = 0; i < a.length; i++) this.pos.push(a[i]);
    if (n !== g) n.dispose();
    g.dispose();
  }
  get empty() { return this.pos.length === 0; }
  geo(crease = 0.62): THREE.BufferGeometry {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    if (crease > 0) { const c = toCreasedNormals(g, crease); if (c !== g) g.dispose(); g = c; }
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2)); // ohne Textur, aber `mergeGeometries` verlangt gleiche Attribute
    return g;
  }
}

export const BLACK = 0x0c0d0f, TRIM = 0x23262b, CHROME = 0xb9bec4, SEAM = 0x08090a, LINING = 0x3a3c42, SEAT = 0x2b2d33;
const cache = new Map<string, CarGeometries>();

/** Modell aus Blender; Name, Bauart und Dachschild müssen passen (abgeleitete Fahrzeuge wie der Geldtransporter bleiben außen vor). */
export function blenderCar(spec: VehicleSpec) {
  const m = carModel(spec.name);
  return m && m.style === (spec.style ?? '') && m.sign === !!spec.roofSign ? m : undefined;
}

export function carGeometries(spec: VehicleSpec): CarGeometries {
  const key = [spec.name, spec.style, spec.length, spec.width, spec.bodyH, spec.cabinLen, spec.cabinH, spec.cabinZ, spec.roofSign].join('|');
  let c = cache.get(key);
  if (!c) cache.set(key, c = blenderCar(spec) ?? buildCar(spec));
  return c;
}

function buildCar(spec: VehicleSpec): CarGeometries {
  const L = spec.length, W = spec.width, sh = carShape(spec), F = faceOf(spec), st = spec.style ?? '';
  const { bottom: b, top: t, axles } = sh, sport = F === FACES.sport, cabrio = st === 'cabrio';
  const fz = L / 2 - 0.02, noseY = t - F.drop, tailY = t - (sport ? 0.03 : 0.02);
  const zOpen = cabrio ? -L * 0.2 : sh.zRearFoot; // Hinterkante der Kabinenöffnung
  const aF = axles[0], aR = axles[axles.length - 1];
  const z0F = aF + ARCH + 0.06, z0R = aR - ARCH - 0.06, over = Math.min(fz - z0F, z0R + fz);
  const bow = Math.min(0.2, over * 0.55), slope = Math.min(F.slope, over * 0.3);

  // --- Flächenfunktionen: alles, was auf der Karosserie sitzt, fragt hier nach ---
  const halfW = (z: number) => W / 2 - 0.15 * clamp01((Math.abs(z) - (L / 2 - 0.75)) / 0.75) ** 2.4;
  const hwE = halfW(fz);
  const hipLine = (z: number) => Math.max(...axles.map((az) => HUB + ARCH + 0.06 - 0.8 * (z - az) ** 2)); // Kotflügel über den Rädern
  const midY = (z: number) => z > sh.zWinFoot ? t + 0.02 - (F.drop + 0.02) * clamp01((z - sh.zWinFoot) / (fz - sh.zWinFoot)) ** 1.6
    : z < zOpen ? t + 0.02 - (t + 0.02 - tailY) * clamp01((zOpen - z) / (zOpen + fz || 1)) ** 2 : t;
  const beltY = (z: number) => Math.max(midY(z) - 0.01, Math.min(hipLine(z), t));
  const lowY = (z: number) => Math.max(b, ...axles.map((az) => HUB + Math.sqrt(Math.max(0, ARCH * ARCH - (z - az) ** 2))));
  const sideX = (y: number, z: number) => {
    const f = clamp01((y - b) / (beltY(z) - b));
    const flare = Math.max(0, ...axles.map((az) => 0.03 * clamp01(1 - (Math.hypot(z - az, y - HUB) - ARCH) / 0.14)));
    return halfW(z) - curve([[0, 0.06], [0.14, 0.012], [0.4, 0.004], [0.68, 0.016], [0.72, 0.004], [0.86, 0.022], [1, 0.06]], f) - 0.018 + flare;
  };
  const inner = (z: number) => halfW(z) - 0.135;
  const edgeY = (z: number) => beltY(z) + 0.018;
  const topY = (x: number, z: number) => { // Haube und Heckdeckel: gewölbt, mit leichtem Buckel in der Mitte
    const u = Math.min(1, Math.abs(x) / inner(z)), e = edgeY(z);
    return e + (midY(z) + 0.035 - e) * (1 - u ** 2.6) + (u < 0.62 && z > sh.zWinFoot ? 0.012 : 0);
  };
  const faceK = (y: number, top: number) => (y - b) / (top - b);
  const bowAt = (x: number) => { const u = Math.min(1, Math.abs(x) / hwE); return bow * (0.5 * u * u + 0.5 * u ** 6); };
  const frontZ = (x: number, y: number) => fz + curve([[0, -0.07], [0.12, 0], [0.4, 0.035], [0.47, 0.005], [0.8, -0.35 * slope], [1, -slope - 0.02]], faceK(y, noseY)) - bowAt(x);
  const rearZ = (x: number, y: number) => -fz - curve([[0, -0.06], [0.12, 0], [0.38, 0.035], [0.45, 0.005], [0.85, 0], [1, -0.04]], faceK(y, tailY)) + bowAt(x) * 0.8;

  // --- Karosseriehaut ---
  const skin = new Skin();
  const FR = [0, 0.14, 0.4, 0.68, 0.72, 0.86, 1];
  type Col = { z: number; end: 0 | 1 | -1; s: number };
  const zs = new Set<number>();
  for (const az of axles) { for (let k = 0; k <= 8; k++) zs.add(az + ARCH * Math.cos((k / 8) * Math.PI)); zs.add(az + ARCH + 0.06); zs.add(az - ARCH - 0.06); }
  for (const z of [sh.zWinFoot, zOpen, (aF + aR) / 2]) if (z < z0F - 0.04 && z > z0R + 0.04 && ![...zs].some((q) => Math.abs(q - z) < 0.03)) zs.add(z);
  const cols: Col[] = [...zs].sort((p, q) => p - q).map((z) => ({ z, end: 0, s: 0 }));
  for (const s of [0.4, 0.75, 1]) { cols.unshift({ z: lerp(z0R, -fz, s), end: -1, s }); cols.push({ z: lerp(z0F, fz, s), end: 1, s }); }
  /** Punkt einer Säule: an den Enden auf die gewölbte Front- bzw. Heckfläche gezogen. */
  const at = (q: Col, x: number, y: number, yFace = y): V3 => [x, y, q.end === 0 ? q.z : q.end > 0 ? lerp(z0F, frontZ(x, yFace), q.s) : lerp(z0R, rearZ(x, yFace), q.s)];
  for (const sx of [-1, 1]) {
    const rows: V3[][] = FR.map((f, i) => cols.map((q) => {
      const y = Math.max(lerp(b, beltY(q.z), f), lowY(q.z) + 0.004 * i);
      return at(q, sx * sideX(y, q.z), y);
    }));
    rows.push(cols.map((q) => at(q, sx * inner(q.z), edgeY(q.z), q.end > 0 ? noseY : q.end < 0 ? tailY : 0)));
    skin.grid(rows, [sx, 0.35, 0]);
  }
  const US = [-1, -0.82, -0.6, -0.2, 0.2, 0.6, 0.82, 1];
  const lidRow = (q: Col) => US.map((u) => at(q, u * inner(q.z), topY(u * inner(q.z), q.z), q.end > 0 ? noseY : tailY));
  const iF = cols.findIndex((q) => q.z >= sh.zWinFoot - 0.02), iR = cols.length - 1 - [...cols].reverse().findIndex((q) => q.z <= zOpen + 0.02);
  if (iF > 0) skin.grid(cols.slice(Math.max(0, iF - (cols[iF].z > sh.zWinFoot + 0.02 ? 1 : 0))).map(lidRow), [0, 1, 0]);
  skin.grid(cols.slice(0, Math.min(cols.length, iR + (cols[iR].z < zOpen - 0.02 ? 2 : 1))).map(lidRow), [0, 1, 0]);
  for (const e of [1, -1] as const) { // Front- und Heckfläche
    const q = cols[e > 0 ? cols.length - 1 : 0];
    const rows = FR.map((f) => { const y = lerp(b, beltY(q.z), f), x = sideX(y, q.z); return US.map((u): V3 => at(q, u * x, y)); });
    rows.push(lidRow(q));
    skin.grid(rows, [0, 0.3, e]);
  }
  const liner = new Skin(); // Innenschale der Radkästen: vom Radlauf bis unter die Kabine, dazu die Rückwand
  for (const az of axles) for (const sx of [-1, 1]) {
    const rim = (x: number): V3[] => Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI, z = az + ARCH * Math.cos(a), y = HUB + ARCH * Math.sin(a) + 0.004; return [sx * (x || sideX(y, z) - 0.002), y, z] as V3; });
    const outer = rim(0), back = rim(W * 0.27);
    for (let k = 1; k < 9; k++) { const m = ((k - 0.5) / 8) * Math.PI; liner.quad(outer[k - 1], outer[k], back[k], back[k - 1], [0, -Math.sin(m), -Math.cos(m)]); liner.tri(back[k - 1], back[k], [sx * W * 0.27, HUB, az], [sx, 0, 0]); }
  }
  skin.quad([-W * 0.42, b, -L * 0.44], [W * 0.42, b, -L * 0.44], [W * 0.42, b, L * 0.44], [-W * 0.42, b, L * 0.44], [0, -1, 0]); // Unterseite: schließt den Schatten

  // --- Flicken auf den Flächen ---
  const flat = new Map<PartMat, Skin>();
  flat.set(SEAM, liner);
  const on = (m: PartMat) => { let s = flat.get(m); if (!s) flat.set(m, s = new Skin()); return s; };
  const bil = (p: Quad, sx: number, i: number, j: number) => ({ u: sx * lerp(p[0], p[1], i), k: lerp(lerp(p[2], p[3], i), lerp(p[4], p[5], i), j) });
  const faceQuad = (m: PartMat | Skin, p: Quad, sx: number, e: 1 | -1, off: number, nx = 4, ny = 2) => {
    const top = e > 0 ? noseY : tailY, f = e > 0 ? frontZ : rearZ, rows: V3[][] = [];
    for (let j = 0; j <= ny; j++) rows.push(Array.from({ length: nx + 1 }, (_, i) => { const { u, k } = bil(p, sx, i / nx, j / ny), x = u * (hwE - 0.02), y = lerp(b, top, k); return [x, y, f(x, y) + e * off] as V3; }));
    (m instanceof Skin ? m : on(m)).grid(rows, [0, 0, e]);
  };
  const full = (hw: number, k0: number, k1: number): Quad => [-hw, hw, k0, k0, k1, k1];
  const grow = (p: Quad, d: number): Quad => [p[0] - d, Math.min(0.99, p[1] + d), p[2] - d * 1.6, p[3] - d * 1.6, p[4] + d * 1.6, p[5] + d * 1.6];
  const disc = (m: PartMat, u: number, k: number, r: number, sx: number, off: number) => {
    const cx = sx * u * hwE, cy = lerp(b, noseY, k), s = on(m), n = 10;
    const p = (a: number): V3 => { const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; return [x, y, frontZ(cx, cy) + off - Math.max(0, frontZ(cx, cy) - frontZ(x, y)) * 0.5]; };
    for (let i = 0; i < n; i++) s.tri([cx, cy, frontZ(cx, cy) + off + r * 0.18], p((i / n) * Math.PI * 2), p(((i + 1) / n) * Math.PI * 2), [0, 0, 1]);
  };
  const strip = (m: PartMat, sx: number, z0: number, z1: number, f0: number, f1: number, off: number, nz = 1) => { // Streifen auf der Seitenwand, Höhen als Anteil
    const fs = [f0, ...FR.filter((f) => f > f0 + 0.02 && f < f1 - 0.02), f1];
    on(m).grid(fs.map((f) => Array.from({ length: nz + 1 }, (_, i): V3 => { const z = lerp(z0, z1, i / nz), y = lerp(b, beltY(z), f); return [sx * (sideX(y, z) + off), y, z]; })), [sx, 0, 0]);
  };
  const lid = (m: PartMat, x0: number, x1: number, z0: number, z1: number, off: number, nz = 5) =>
    on(m).grid(Array.from({ length: nz + 1 }, (_, i) => { const z = lerp(z0, z1, i / nz); return [x0, (x0 + x1) / 2, x1].map((x): V3 => [x, topY(x, z) + off, z]); }), [0, 1, 0]);

  const brake = new Skin(), blink = [new Skin(), new Skin()];
  const [gw, g0, g1, bars, chromeFrame] = F.grille;
  if (chromeFrame) faceQuad(CHROME, full(gw + 0.03, g0 - 0.04, g1 + 0.04), 1, 1, 0.01, 6);
  faceQuad(BLACK, full(gw, g0, g1), 1, 1, 0.016, 6);
  for (let i = 0; i < Math.abs(bars); i++) {
    const k = (i + 0.5) / Math.abs(bars);
    if (bars > 0) faceQuad(CHROME, full(gw * 0.98, lerp(g0, g1, k) - 0.015, lerp(g0, g1, k) + 0.015), 1, 1, 0.024, 6, 1);
    else { const x = lerp(-gw, gw, k); faceQuad(CHROME, [x - 0.012, x + 0.012, g0, g0, g1, g1], 1, 1, 0.024, 1, 1); }
  }
  faceQuad(BLACK, full(F.intake[0], F.intake[1], F.intake[2]), 1, 1, 0.012, 6);
  faceQuad(TRIM, full(0.97, 0, 0.07), 1, 1, 0.01, 6, 1);
  faceQuad(TRIM, full(0.95, 0, 0.2), 1, -1, 0.01, 6);
  for (const sx of [-1, 1]) {
    if (F.round) for (const [u, k, r] of F.round) { disc(CHROME, u, k, r + 0.018, sx, 0.026); disc('head', u, k, r, sx, 0.034); }
    else { faceQuad(BLACK, grow(F.head, 0.012), sx, 1, 0.01); faceQuad(CHROME, F.head, sx, 1, 0.016); faceQuad('head', [lerp(F.head[0], F.head[1], 0.1), lerp(F.head[0], F.head[1], 0.8), ...insetK(F.head)], sx, 1, 0.022); }
    faceQuad(BLACK, grow(F.tail, 0.012), sx, -1, 0.01);
    faceQuad('tail', F.tail, sx, -1, 0.016);
    faceQuad(brake, F.tail, sx, -1, 0.024);
    const side = blink[sx > 0 ? 0 : 1], h = F.head, tl = F.tail, fk = F.round ? ([0.72, 0.96, 0.36, 0.36, 0.45, 0.45] as Quad) : ([lerp(h[0], h[1], 0.6), h[1], h[3] - 0.08, h[3] - 0.04, h[3] + 0.06, h[3] + 0.1] as Quad);
    faceQuad(side, fk, sx, 1, 0.032);
    faceQuad(side, [lerp(tl[0], tl[1], 0.6), tl[1], tl[3], tl[3], lerp(tl[3], tl[5], 0.55), lerp(tl[3], tl[5], 0.55)], sx, -1, 0.032);
    for (const e of [1, -1]) strip(0xc9781e, sx, e * (L / 2 - 0.42), e * (L / 2 - 0.34), 0.6, 0.67, 0.006); // Seitenblinker und Reflektor
    // Schweller, Türfugen, Griffe, Zierleiste am Fensterfuß
    strip(TRIM, sx, aF - ARCH - 0.04, aR + ARCH + 0.04, 0, 0.13, 0.008);
    const dz = sh.zWinFoot - 0.1, dm = Math.max(0.8, Math.min(1.2, dz - (sh.zRoofFront + sh.zRoofRear) / 2 + 0.25)), d2 = Math.max(aR + ARCH * 0.75, dz - dm - 0.85);
    const doors = cabrio || sport || st === 'muscle' || (st === 'pickup' && dz - dm - 0.5 < zOpen) ? [dz, dz - dm] : [dz, dz - dm, d2];
    for (const z of doors) if (z > aR + 0.1) strip(SEAM, sx, z - 0.007, z + 0.007, 0.13, 1, 0.006);
    for (const z of doors.slice(1)) { const hz = z + 0.16, y = lerp(b, beltY(hz), 0.8); on(CHROME).box(0.03, 0.028, 0.17, sx * (sideX(y, hz) + 0.016), y, hz); }
    const mz = sh.zWinFoot - 0.24;
    on('paint').add(new THREE.SphereGeometry(1, 7, 5).scale(0.105, 0.075, 0.07).translate(sx * (W / 2 + 0.03), t + 0.11, mz));
    on(BLACK).box(0.15, 0.095, 0.012, sx * (W / 2 + 0.035), t + 0.11, mz - 0.062);
    on(BLACK).box(0.1, 0.03, 0.05, sx * (W / 2 - 0.07), t + 0.06, mz);
  }
  faceQuad(SEAM, full(0.94, 0.465, 0.485), 1, -1, 0.008, 6, 1); // Fuge der Heckklappe
  { // Auspuff, Antenne, Wischer
    const pipes = sport || st === 'muscle' ? [-0.3, 0.3] : [-0.3];
    for (const u of pipes) on(CHROME).add(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8).rotateX(Math.PI / 2).translate(u * W, b + 0.03, -fz - 0.02));
    for (const sx of [-1, 1]) on(BLACK).strut([sx * W * 0.06, t + 0.045, sh.zWinFoot + 0.07], [sx * W * 0.3, t + 0.05, sh.zWinFoot + 0.015], 0.02, 0.012);
  }

  // --- Kabine: Säulen, Dach, Scheiben ---
  const y1 = sh.roofY - 0.03, xB = W / 2 - 0.15, xR = xB - 0.2 * spec.cabinH, g0y = t - 0.02, glass = on('glass'), paint = on('paint');
  const wBow = (u: number, k: number) => k * (1 - u * u);
  const screen = (zb: number, zt: number, k: number, e: number) => glass.grid([0, 0.5, 1].map((h) => [-1, -0.5, 0, 0.5, 1].map((u): V3 =>
    [u * lerp(xB, xR, h), lerp(g0y, y1 + 0.01, h), lerp(zb, zt, h) + e * (wBow(u, k) + 0.03 * Math.sin(h * Math.PI))])), [0, 0.2, e]);
  screen(sh.zWinFoot, sh.zRoofFront, 0.1, 1);
  const P = (sx: number, h: number, z: number): V3 => [sx * (lerp(xB, xR, h) + 0.008), lerp(g0y, y1, h), z];
  /** Säule zwischen Gürtellinie und Dach, oben und unten waagerecht abgeschnitten; z-Grenzen unten (vorn, hinten) und oben. */
  const pillar = (m: PartMat, sx: number, b0: number, b1: number, t0: number, t1: number) => {
    const p = (h: number, z: number, d: number): V3 => { const v = P(sx, h, z); return [v[0] + sx * d, v[1], v[2]]; }, s = on(m);
    s.quad(p(0, b0, 0.016), p(0, b1, 0.016), p(1, t1, 0.016), p(1, t0, 0.016), [sx, 0, 0]);
    s.quad(p(0, b0, -0.03), p(0, b1, -0.03), p(1, t1, -0.03), p(1, t0, -0.03), [-sx, 0, 0]);
    s.quad(p(0, b0, 0.016), p(0, b0, -0.03), p(1, t0, -0.03), p(1, t0, 0.016), [0, 0, 1]);
    s.quad(p(0, b1, 0.016), p(0, b1, -0.03), p(1, t1, -0.03), p(1, t1, 0.016), [0, 0, -1]);
  };
  const zBp = (sh.zRoofFront + sh.zRoofRear) / 2 + (sh.zRoofFront - sh.zRoofRear) * 0.08;
  if (!cabrio) {
    screen(sh.zRearFoot, sh.zRoofRear, 0.05, -1);
    for (const sx of [-1, 1]) {
      glass.grid([0, 1].map((h) => [0, 0.5, 1].map((k): V3 => [sx * lerp(xB, xR, h), lerp(g0y, y1, h), lerp(lerp(sh.zRearFoot, sh.zWinFoot, k), lerp(sh.zRoofRear, sh.zRoofFront, k), h)])), [sx, 0.2, 0]);
      pillar('paint', sx, sh.zWinFoot + 0.02, sh.zWinFoot - 0.11, sh.zRoofFront + 0.02, sh.zRoofFront - 0.07);
      const steep = sh.zRoofRear - sh.zRearFoot < 0.25;
      pillar('paint', sx, sh.zRearFoot + (steep ? 0.14 : 0.42), sh.zRearFoot - 0.02, sh.zRoofRear + (steep ? 0.1 : 0.13), sh.zRoofRear - 0.02);
      pillar(BLACK, sx, zBp + 0.05, zBp - 0.05, zBp + 0.035, zBp - 0.035);
      if (sh.zRoofFront - sh.zRoofRear > 1.5 && st !== 'limo') pillar('paint', sx, sh.zRoofRear + 0.68, sh.zRoofRear + 0.56, sh.zRoofRear + 0.66, sh.zRoofRear + 0.58);
      if (st === 'limo') for (const k of [0.25, 0.5, 0.75]) { const z = lerp(sh.zRoofRear, zBp, k); pillar(BLACK, sx, z + 0.04, z - 0.04, z + 0.04, z - 0.04); }
      on(F.grille[4] ? CHROME : BLACK).strut([sx * (xB + 0.012), t + 0.012, sh.zRearFoot + 0.05], [sx * (xB + 0.012), t + 0.012, sh.zWinFoot], 0.022, 0.02);
    }
    const ru = [-1, -0.86, -0.45, 0, 0.45, 0.86, 1], rx = xR + 0.03, rt = (u: number) => y1 + (Math.abs(u) > 0.99 ? -0.012 : 0.03 + 0.03 * (1 - u * u));
    const roofRow = (z: number, dy: number, bowK: number, e: number) => ru.map((u): V3 => [u * rx, rt(u) + dy, z + e * wBow(u, bowK)]);
    const zf = sh.zRoofFront, zr = sh.zRoofRear;
    paint.grid([roofRow(zr - 0.05, -0.035, 0.05, -1), roofRow(zr + 0.08, -0.004, 0.04, -1), roofRow((zf + zr) / 2, 0.008, 0, 1), roofRow(zf - 0.1, -0.004, 0.08, 1), roofRow(zf + 0.03, -0.035, 0.1, 1)], [0, 1, 0]);
    on(LINING).quad([-rx, y1 - 0.012, zr], [rx, y1 - 0.012, zr], [rx, y1 - 0.012, zf], [-rx, y1 - 0.012, zf], [0, -1, 0]);
    if (!spec.roofSign && st !== 'police') on(BLACK).box(0.035, 0.06, 0.13, 0, y1 + 0.075, zr + 0.16); // Haifischflosse
  } else {
    for (const sx of [-1, 1]) pillar(BLACK, sx, sh.zWinFoot + 0.02, sh.zWinFoot - 0.07, sh.zRoofFront + 0.02, sh.zRoofFront - 0.05);
    for (let i = 0; i < 4; i++) { const u = -1 + i / 2, v = u + 0.5; on(BLACK).strut([u * xR, y1 + 0.01, sh.zRoofFront + wBow(u, 0.1)], [v * xR, y1 + 0.01, sh.zRoofFront + wBow(v, 0.1)], 0.05, 0.04); }
  }

  // --- Innenraum: Wanne, Armaturenbrett, Lenkrad, Sitze, Hutablage ---
  const low = sh.roofY < 1.3, hip = low || cabrio ? 0.5 : 0.56, zSeat = Math.min(sh.zWinFoot - (low ? 0.98 : 1.08), sh.zRoofFront - 0.18);
  const seatCol = cabrio ? 0x7a4a2c : st === 'limo' ? 0x4a2f22 : SEAT, sx0 = W * 0.21, tubW = 2 * xB - 0.06;
  on(LINING).box(tubW, t - 0.4, sh.zWinFoot - zOpen, 0, (t + 0.4) / 2, (sh.zWinFoot + zOpen) / 2, true);
  on(TRIM).box(tubW, 0.2, 0.42, 0, t - 0.09, sh.zWinFoot - 0.22);
  on(BLACK).add(new THREE.TorusGeometry(0.17, 0.018, 4, 10).rotateX(-0.45).translate(sx0, t + 0.0, sh.zWinFoot - 0.52));
  const seat = (x: number, z: number, w: number, head: boolean) => {
    on(seatCol).box(w, 0.14, 0.46, x, hip - 0.1, z + 0.05);
    on(seatCol).strut([x, hip - 0.06, z - 0.2], [x, t + (low ? 0.06 : 0.12), z - 0.34], 0.12, w);
    if (head) on(seatCol).box(0.24, 0.13, 0.09, x, t + (low ? 0.15 : 0.22), z - 0.36);
  };
  for (const sx of [-1, 1]) seat(sx * sx0, zSeat, 0.48, true);
  for (let z = zSeat - 0.92; z > zOpen + (st === 'wagon' || st === 'hearse' ? 0.9 : 0.46); z -= 1.3) seat(0, z, tubW * 0.9, false);
  if (!cabrio && zOpen < sh.zRoofRear - 0.25) on(TRIM).box(tubW, 0.05, 0.45, 0, t - 0.05, zOpen + 0.24); // Hutablage

  // --- Bauart: Streifen, Türfelder, Schachbrett ---
  if (st === 'police') {
    for (const sx of [-1, 1]) { strip(0xe9ecef, sx, -0.75, sh.zWinFoot - 0.1, 0.13, 0.99, 0.003, 2); strip(0x2a6bff, sx, aR + ARCH + 0.02, aF - ARCH - 0.02, 0.45, 0.62, 0.005, 2); }
    lid(0xe9ecef, -W * 0.22, W * 0.22, sh.zWinFoot + 0.1, fz - 0.45, 0.006);
  }
  if (st === 'muscle') for (const x of [-0.22, 0.22]) { lid(BLACK, x - 0.1, x + 0.1, sh.zWinFoot + 0.02, fz - 0.2, 0.006); lid(BLACK, x - 0.1, x + 0.1, -fz + 0.16, zOpen - 0.02, 0.006); on(BLACK).box(0.2, 0.012, sh.zRoofFront - sh.zRoofRear, x, y1 + 0.068, (sh.zRoofFront + sh.zRoofRear) / 2); }
  if (spec.roofSign) for (let k = 0; k < 14; k++) for (const sx of [-1, 1]) for (const r of [0, 1]) {
    const z0 = lerp(aR + ARCH + 0.02, aF - ARCH - 0.02, k / 14), z1 = lerp(aR + ARCH + 0.02, aF - ARCH - 0.02, (k + 1) / 14);
    strip((k + r) % 2 ? 0xf1f1ea : BLACK, sx, z0, z1, 0.5 + r * 0.08, 0.58 + r * 0.08, 0.005);
  }

  const parts: CarGeometries['parts'] = [{ g: skin.geo(), mat: 'paint' }];
  for (const [mat, s] of flat) if (!s.empty) parts.push({ g: s.geo(mat === 'paint' || mat === 'glass' ? 0.7 : 0.35), mat });
  const py = lerp(b, noseY, 0.3), ry = lerp(b, tailY, 0.31);
  const size = Math.min(1, (sh.roofY - 0.06 - hip) / 0.86);
  return {
    parts, brake: brake.geo(0), blink: blink.map((s) => s.geo(0)),
    plates: [{ y: py, z: frontZ(0, py) + 0.03, rear: false }, { y: ry, z: rearZ(0, ry) - 0.03, rear: true }],
    seat: { x: sx0, y: hip - 0.02, z: zSeat, s: cabrio ? 0.95 : size },
  };
}
/** Höhen eines Vierecks (Anteile) ringsum etwas nach innen gezogen: Reflektor im Scheinwerfergehäuse. */
const insetK = (p: Quad): [number, number, number, number] => [lerp(p[2], p[4], 0.22), lerp(p[3], p[5], 0.22), lerp(p[2], p[4], 0.8), lerp(p[3], p[5], 0.8)];

/** An der Mittelebene gespiegelte Kopie (nicht indiziert): x umdrehen und den Umlaufsinn jedes Dreiecks tauschen. */
function mirrorX(src: THREE.BufferGeometry) {
  const g = src.clone().scale(-1, 1, 1);
  for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
    const t = a.getComponent(i + 1, k);
    a.setComponent(i + 1, k, a.getComponent(i + 2, k));
    a.setComponent(i + 2, k, t);
  }
  return g;
}

/** Radbauart: Pkw (Speichenfelge), Kastenwagen und LKW (Lochfelge aus Stahl, beim LKW mit vorstehender Nabe), Militär (Stollenprofil). */
export type WheelKind = 'car' | 'sport' | 'steel' | 'offroad' | 'van' | 'truck' | 'mil' | 'bike';
/** Pkw-Räder aus Blender (`scripts/blender/autoteile.py`): zerlegbar in Reifen, Felge, Radkappe und Nabe. */
const WHEEL_MODELS: Partial<Record<WheelKind, string>> = { car: 'Rad', sport: 'Rad-Sport', steel: 'Rad-Stahl', offroad: 'Rad-Gelände', bike: 'Zweiradrad' };
const LOOKS: Record<WheelLook, (part: string) => boolean> = {
  full: (p) => p !== 'tire!', flat: (p) => p !== 'tire' && p !== 'tire+', rim: (p) => !/^(tire|cap)/.test(p), hub: (p) => p === '',
  wheel: (p) => p !== '' && p !== 'tire!', tire: (p) => p === 'tire' || p === 'tire+', cap: (p) => p === 'cap',
};
/** Radkappe, die abspringen kann, gibt es nur auf Stahlfelgen. */
export const hasCap = (kind: WheelKind) => kind === 'steel';
/**
 * Rad mit Reifen (Flanke abgerundet), Felge mit fünf Speichen (Nutzfahrzeuge: Lochfelge) und Nabendeckel; Farben als Vertexfarben, damit das ganze Rad
 * ein Mesh bleibt. Achse entlang x; side = Seite des Fahrzeugs (Felge zeigt nach außen).
 */
export function wheelGeometry(side: number, rim: boolean, paint: (g: THREE.BufferGeometry, color: number, dx?: number) => THREE.BufferGeometry, kind: WheelKind = 'car', look: WheelLook = 'full', capless = false): THREE.BufferGeometry {
  const name = WHEEL_MODELS[kind], model = name && (rim || kind === 'bike') ? carModel(name) : undefined, want = LOOKS[look];
  if (model) { // Räder aus Blender (für +x modelliert, links gespiegelt)
    const painted = model.parts.filter((p) => kind === 'bike' || (want(p.part ?? '') && !(capless && p.part === 'cap'))).map((p) => paint(side < 0 ? mirrorX(p.g) : p.g.clone(), p.mat as number));
    const merged = mergeGeometries(painted)!;
    painted.forEach((p) => p.dispose());
    return merged;
  }
  const R = CAR_WHEEL_R, w = 0.26;
  const tirePts = [
    new THREE.Vector2(R * 0.62, -w / 2), new THREE.Vector2(R * 0.92, -w / 2), new THREE.Vector2(R, -w * 0.3),
    new THREE.Vector2(R, w * 0.3), new THREE.Vector2(R * 0.92, w / 2), new THREE.Vector2(R * 0.62, w / 2),
  ];
  const tire = new THREE.LatheGeometry(tirePts, 12).rotateZ(Math.PI / 2); // Lathe dreht um y → Achse nach x legen
  const flat = look === 'flat';
  if (flat) { // platt: Flanken zusammengesunken und ausgewalkt
    const p = tire.attributes.position;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getY(i), p.getZ(i)), k = (R * 0.62 + Math.max(0, r - R * 0.62) * 0.26) / r; p.setXYZ(i, p.getX(i) * 1.22, p.getY(i) * k, p.getZ(i) * k); }
    tire.computeVertexNormals();
  }
  if (look === 'hub') { tire.dispose(); return paint(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 16).rotateZ(Math.PI / 2).translate(side * 0.03, 0, 0).toNonIndexed(), 0x858b92); }
  const parts = look === 'rim' ? [] : [paint(tire.toNonIndexed(), 0x1f2022)];
  tire.dispose();
  const ox = side * w * 0.38;
  const add = (g: THREE.BufferGeometry, color: number, dx = 0) => { const n = g.index ? g.toNonIndexed() : g; parts.push(paint(n, color, dx)); if (n !== g) n.dispose(); g.dispose(); };
  if (look === 'rim') add(new THREE.CylinderGeometry(R * 0.6, R * 0.6, w * 0.8, 14).rotateZ(Math.PI / 2), 0x5a5f65); // Felgenbett
  if (kind === 'mil' && !flat && look !== 'rim') for (let k = 0; k < 11; k++) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(w * 0.5, 0.035, 0.085).rotateY(sx * 0.45).translate(sx * w * 0.26, R, 0).rotateX(((k + (sx > 0 ? 0.5 : 0)) / 11) * Math.PI * 2), 0x1a1b1c); // Stollen
  if (rim && look !== 'tire' && kind !== 'car') {
    const face = kind === 'mil' ? 0x4a5238 : kind === 'van' ? 0x9aa0a6 : 0xc2c6ca, r = R * 0.6, out = side * Math.PI / 2, up = (x: number) => ox + side * x;
    add(new THREE.CylinderGeometry(r, r, 0.06, 12, 1, true).rotateZ(Math.PI / 2), 0x55595f, up(-0.01));
    add(new THREE.CylinderGeometry(side > 0 ? r : r * 0.55, side > 0 ? r * 0.55 : r, 0.045, 12, 1, true).rotateZ(Math.PI / 2), face, up(-0.02)); // Schüssel
    add(new THREE.CircleGeometry(r * 0.56, 12).rotateY(out), face, up(0.002));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(new THREE.CircleGeometry(0.02, 5).rotateY(out).translate(0, Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78), 0x101113, up(-0.006)); } // Lüftungslöcher
    add(new THREE.CylinderGeometry(0.055, 0.065, kind === 'van' ? 0.03 : 0.08, 8).rotateZ(Math.PI / 2), kind === 'mil' ? 0x3a4230 : 0x7c8288, up(0.02));
  } else if (rim && look !== 'tire') {
    const dish = new THREE.CylinderGeometry(R * 0.64, R * 0.64, 0.05, 10, 1, true).rotateZ(Math.PI / 2);
    parts.push(paint(dish.toNonIndexed(), 0x44484e, ox - side * 0.03));
    const disc = new THREE.CircleGeometry(R * 0.64, 10).rotateY(side * Math.PI / 2);
    parts.push(paint(disc.toNonIndexed(), 0x44484e, ox - side * 0.05)); disc.dispose();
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
