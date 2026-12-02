import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { extrudeY, extrudeZ, merge, nosePlan, rod, roofProfile, taperZ, vbox, vcyl, type Geo } from '../render/vcGeo';
import { signalState } from '../traffic/signals';
import type { Vehicle } from '../vehicles/vehicle';
import { TRAM_LENGTH, TRAM_SEGS, TRAM_SIGNALS, TRAM_STOPS, TRAM_HALF_W, TRAM_R, TRACK_HALF, tramPoint, type TramSeg } from '../world/tramRoute';

/**
 * Straßenbahn auf dem Ring (world/tramRoute.ts): dreiteilige Niederflurwagen mit Gelenken, fahren im Kreis, halten an
 * Haltestellen (Türen öffnen), an roten Ampeln und vor Hindernissen im Gleis (Autos, Fußgänger, Spieler), langsamer in
 * den Bögen. Gleise mit Rasengleis, Oberleitung mit Masten und Haltestellenschilder sind je ein zusammengefasstes Mesh.
 * Mitfahren wie im Zug: `TramCar` hat Lage, Richtung, Tempo und Gruppe.
 */
export const TRAM_VMAX = 12, TRAM_VCURVE = 4.5, TRAM_ACCEL = 1.2, TRAM_BRAKE = 1.6, TRAM_EMERGENCY = 4, TRAM_DWELL = 9;
/** Längen der drei Wagenteile, Abstand im Gelenk; Breite der Bahn. */
const SECTIONS = [9.5, 6.5, 9.5], JOINT = 0.7, W = TRAM_HALF_W * 2;
export const TRAM_TOTAL = SECTIONS.reduce((a, b) => a + b, 0) + JOINT * (SECTIONS.length - 1);
const WIRE_Y = 5.6;
/** Abstand des Haltestellenschilds von der Gleismitte (rechter Gehweg, Türseite). */
export const TRAM_STOP_SIDE = 7.6;
/** Lage der Haltestellenschilder (Index wie `TRAM_STOPS`), Blickrichtung der Fahrtrichtung. */
export const TRAM_STOP_SPOTS: readonly { x: number; z: number; heading: number }[] = TRAM_STOPS.map((st) => {
  const p = tramPoint(st.s);
  return { x: p.x - Math.cos(p.heading) * TRAM_STOP_SIDE, z: p.z + Math.sin(p.heading) * TRAM_STOP_SIDE, heading: p.heading };
});

export interface TramCar {
  x: number; z: number; heading: number; speed: number; wrecked: false;
  group: THREE.Group;
  spec: { name: string; length: number; width: number; kind: 'tram' };
  /** Bahn, zu der der Wagenteil gehört. */
  tram: Tram;
}
export interface Tram {
  /** Bogenlänge der Spitze. */
  s: number; speed: number;
  /** Restzeit am Halt; Türstellung 0..1; Index der nächsten Haltestelle. */
  dwell: number; doors: number; nextStop: number;
  cars: TramCar[];
  /** Hupe bereit (Sekunden bis zur nächsten), gerade blockiert. */
  hornCd: number; blocked: boolean;
}
/** Umgebung je Bild: Ampelzeit, Hindernisse (Autos, Fußgänger, Spieler), Dunkelheit. */
export interface TramCtx { time: number; blockers: readonly { x: number; z: number }[]; night: number }

const wrap = (s: number) => ((s % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH;
/** Strecke von a vorwärts bis b (0 … Länge). */
const ahead = (a: number, b: number) => wrap(b - a);

// ------------------------------------------------------------------ Geometrie (Vertexfarben, zusammengefasst)
function colorBox(w: number, h: number, d: number, x: number, y: number, z: number, color: number, rotX = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotX) g.rotateX(rotX);
  g.translate(x, y, z);
  const n = g.toNonIndexed(); g.dispose();
  n.deleteAttribute('uv');
  const c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return n;
}
const RED = 0xc41e2c, WHITE = 0xf3f1ea, ROOF = 0xdcdfe2, DARK = 0x24282e, PILLAR = 0x15181c, METAL = 0x7d838a, GLASS = 0x1c2630;
/** Höhenbänder des Wagenkastens: Schürze, Unterteil, Zierstreifen, Fensterband, Oberteil, Dach (Unterkante, Oberkante, halbe Breite). */
const BAND = { skirt: [0.3, 0.46, 1.1], low: [0.46, 1.32, 1.15], stripe: [1.32, 1.38, 1.155], glass: [1.38, 2.36, 1.13], up: [2.36, 2.6, 1.12], roof: [2.6, 2.88, 1.12] } as const;
/** Tiefe der Front über den Wagenkasten hinaus (in der Länge des Wagenteils enthalten). */
const NOSE = 0.8;
const rect = (hw: number, y0: number, y1: number): [number, number][] => [[-hw, y0], [hw, y0], [hw, y1], [-hw, y1]];

/**
 * Front eines Führerstands, gebaut für die Spitze in +z ab z = 0: Bänder als Grundriss senkrecht extrudiert, Fensterband und
 * Dach verjüngt (schräge Frontscheibe). Liefert Teile für Kasten, Glas und Leuchten.
 */
function noseParts(cab: 1 | -1, e: number) {
  const body: Geo[] = [], glass: Geo[] = [], glow: Geo[] = [];
  const place = (g: Geo) => { if (cab < 0) g.rotateY(Math.PI); g.translate(0, 0, e - cab * NOSE); return g; };
  const band = (b: readonly [number, number, number], depth: number, k1: number, color: number) =>
    taperZ(extrudeY(nosePlan(b[2], 0, depth), b[0], b[1], color), 0, b[0], b[1], k1);
  body.push(place(band(BAND.skirt, NOSE - 0.1, 1, DARK)), place(band(BAND.low, NOSE, 0.96, RED)), place(band(BAND.stripe, NOSE * 0.96, 1, WHITE)));
  glass.push(place(band(BAND.glass, NOSE * 0.95, 0.5, 0xffffff)));
  body.push(place(band(BAND.up, NOSE * 0.47, 0.85, RED)), place(band([BAND.roof[0], BAND.roof[1] - 0.04, BAND.roof[2]], NOSE * 0.4, 0.45, ROOF)));
  // Mittelholm der Frontscheibe, Scheibenwischer, Kupplungsabdeckung
  body.push(place(rod(0, 1.4, NOSE * 0.95 + 0.01, 0, 2.34, NOSE * 0.47 + 0.01, 0.025, PILLAR, 4)));
  body.push(place(rod(-0.15, 1.45, NOSE * 0.94 + 0.02, -0.6, 1.75, NOSE * 0.86 + 0.02, 0.015, PILLAR, 4)));
  body.push(place(vbox(1.3, 0.16, 0.12, 0, 0.42, NOSE - 0.06, DARK)));
  // Scheinwerfer (vorn weiß, hinten rot), Zielanzeige, Spiegel
  for (const sx of [-1, 1]) {
    glow.push(place(vbox(0.34, 0.15, 0.22, sx * 0.62, 0.8, NOSE * 0.7, cab > 0 ? 0xfff2c8 : 0xd01818)));
    glow.push(place(vbox(0.12, 0.08, 0.06, sx * 0.88, 0.92, NOSE * 0.62, 0xffb020))); // Blinker
    body.push(place(rod(sx * 1.08, 2.05, 0.05, sx * 1.36, 2.12, 0.18, 0.025, DARK, 4)));
    body.push(place(vbox(0.1, 0.32, 0.18, sx * 1.4, 2.0, 0.2, DARK)));
  }
  glow.push(place(vbox(1.25, 0.16, 0.05, 0, 2.47, NOSE * 0.42, 0xffa21a)));
  return { body, glass, glow };
}

/** Einholm-Stromabnehmer bis an den Fahrdraht (Grundrahmen, Unter- und Oberarm, Schleifbügel mit Hörnern). */
function pantograph(): Geo[] {
  const out: Geo[] = [], y0 = 2.95, top = WIRE_Y - 0.04, knee = { y: y0 + (top - y0) * 0.5, z: 0.75 };
  out.push(vbox(1.1, 0.08, 1.4, 0, y0 - 0.02, 0, DARK));
  for (const [x, z] of [[-0.45, -0.6], [0.45, -0.6], [-0.45, 0.6], [0.45, 0.6]]) out.push(vcyl(0.05, 0.06, 0.12, x, 2.86, z, 0x6b3b2a, 6)); // Isolatoren
  for (const sx of [-0.22, 0.22]) out.push(rod(sx, y0 + 0.05, -0.55, 0, knee.y, knee.z, 0.035, METAL));
  out.push(rod(0, knee.y, knee.z, 0, top - 0.1, -0.15, 0.03, METAL));
  out.push(rod(0, y0 + 0.08, -0.2, 0, knee.y - 0.35, knee.z - 0.25, 0.02, DARK)); // Dämpfer
  out.push(rod(-0.75, top - 0.06, -0.15, 0.75, top - 0.06, -0.15, 0.035, DARK)); // Schleifleiste
  out.push(rod(-0.35, top - 0.1, -0.15, 0.35, top - 0.1, -0.15, 0.02, METAL));
  for (const sx of [-1, 1]) out.push(rod(sx * 0.75, top - 0.06, -0.15, sx * 0.92, top - 0.28, -0.15, 0.025, DARK)); // Hörner
  return out;
}

/** Wagenteil entlang z (Spitze +z). cab: Führerstand vorn (+1), hinten (-1) oder keiner (0). */
function sectionGeos(len: number, cab: -1 | 0 | 1, panto: boolean) {
  const body: Geo[] = [], glow: Geo[] = [], glass: Geo[] = [];
  const hl = len / 2, z0 = cab < 0 ? -hl + NOSE : -hl, z1 = cab > 0 ? hl - NOSE : hl;
  const B = BAND;
  body.push(extrudeZ(rect(B.skirt[2], B.skirt[0], B.skirt[1]), z0 + 0.15, z1 - 0.15, DARK));
  body.push(extrudeZ(rect(B.low[2], B.low[0], B.low[1]), z0, z1, RED));
  body.push(extrudeZ(rect(B.stripe[2], B.stripe[0], B.stripe[1]), z0, z1, WHITE));
  glass.push(extrudeZ(rect(B.glass[2], B.glass[0], B.glass[1]), z0, z1, 0xffffff)); // Fensterband (Farbe aus dem Material: nachts hell)
  body.push(extrudeZ(rect(B.up[2], B.up[0], B.up[1]), z0, z1, RED));
  body.push(extrudeZ(roofProfile(B.roof[2], B.roof[0], B.roof[1], 0.26), z0, z1, ROOF));
  for (const sx of [-1, 1]) { // Fensterholme, schwarze Rahmen oben und unten
    for (let z = z0 + 0.9; z <= z1 - 0.6; z += 1.5) if (sx > 0 || Math.abs(z) > 0.8) body.push(vbox(0.03, 0.98, 0.1, sx * (B.glass[2] + 0.005), 1.87, z, PILLAR));
    body.push(vbox(0.02, 0.05, z1 - z0, sx * (B.glass[2] + 0.006), 2.33, (z0 + z1) / 2, PILLAR));
  }
  // Türöffnung (dunkel, sichtbar bei offenen Flügeln) und Trittkante
  body.push(vbox(0.02, 2.0, 1.34, -(B.low[2] + 0.012), 1.32, 0, 0x101214));
  body.push(vbox(0.12, 0.05, 1.3, -(B.low[2] + 0.04), 0.44, 0, 0xc9a227));
  if (cab !== 0) { const n = noseParts(cab, cab * hl); body.push(...n.body); glass.push(...n.glass); glow.push(...n.glow); }
  // Drehgestelle: Rahmen und Räder unter der Schürze
  for (const t of [-1, 1]) {
    const bz = t * (hl - 1.8);
    for (const sx of [-1, 1]) {
      body.push(vbox(0.12, 0.26, 2.3, sx * 0.92, 0.36, bz, 0x30343a));
      for (const az of [-0.85, 0.85]) body.push(rod(sx * 0.66, 0.34, bz + az, sx * 0.8, 0.34, bz + az, 0.33, 0x1a1c1f, 12));
    }
  }
  // Dachaufbauten: Klimageräte (abgerundet), Widerstandskasten
  const ac = (z: number) => body.push(extrudeZ(roofProfile(0.62, B.roof[1] - 0.02, B.roof[1] + 0.3, 0.12), z - 0.9, z + 0.9, 0xc9cdd1));
  if (cab !== 0) ac(-cab * 1.6); else if (!panto) ac(0);
  if (cab !== 0) body.push(vbox(0.9, 0.18, 1.0, 0, B.roof[1] + 0.07, cab * 1.2, 0x8f959b));
  if (panto) body.push(...pantograph());
  return { body: merge(body), glow: merge(glow), glass: merge(glass) };
}
/** Türflügel (rechte Fahrzeugseite, -x), je Wagenteil eine Tür mit zwei Flügeln: Rahmen, große Scheibe, gelber Griff. */
const doorLeaf = merge([
  vbox(0.05, 1.98, 0.62, 0, 1.31, 0, RED),
  vbox(0.06, 1.3, 0.46, 0, 1.55, 0, GLASS),
  vbox(0.065, 0.04, 0.5, 0, 0.9, 0, PILLAR),
  vbox(0.07, 0.5, 0.03, 0, 1.25, 0.27, 0xe0b62a),
]);

const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Gelenk: Faltenbalg aus abwechselnd hellen und dunklen Rippen, Drehteller darunter. */
const bellowsGeo = (() => {
  const parts: Geo[] = [], n = 7, d = (JOINT + 0.2) / n;
  for (let k = 0; k < n; k++) parts.push(extrudeZ(roofProfile(W / 2 - (k % 2 ? 0.2 : 0.14), 0.45, 2.78, 0.2), -(JOINT + 0.2) / 2 + k * d, -(JOINT + 0.2) / 2 + (k + 1) * d, k % 2 ? 0x24272b : 0x3a3e44));
  parts.push(vbox(1.6, 0.15, JOINT + 0.3, 0, 0.42, 0, DARK));
  return merge(parts);
})();

function buildSection(len: number, cab: -1 | 0 | 1, panto: boolean, glassMat: THREE.Material) {
  const g = new THREE.Group();
  const geos = sectionGeos(len, cab, panto);
  const body = new THREE.Mesh(geos.body, bodyMat); body.castShadow = true;
  g.add(body, new THREE.Mesh(geos.glow, glowMat), new THREE.Mesh(geos.glass, glassMat));
  const leaves: THREE.Mesh[] = [];
  for (const t of [-1, 1]) { const m = new THREE.Mesh(doorLeaf, bodyMat); m.position.set(-(W / 2 + 0.03), 0, t * 0.31); g.add(m); leaves.push(m); }
  g.userData.leaves = leaves;
  return g;
}

// ------------------------------------------------------------------ Gleise, Rasengleis, Oberleitung
/** Punkte entlang eines Abschnitts (Geraden 2 Punkte, Bögen fein). */
function segPoints(g: TramSeg): { x: number; z: number; h: number }[] {
  const n = g.kind === 'line' ? 1 : 10, out = [];
  for (let k = 0; k <= n; k++) { const p = tramPoint(g.s0 + (g.len * k) / n - (k === n ? 1e-6 : 0)); out.push({ x: p.x, z: p.z, h: p.heading }); }
  return out;
}
/** Streifen quer versetzt um `off` mit Breite w, Höhe h auf y (entlang der Strecke). */
function strip(pts: { x: number; z: number; h: number }[], off: number, w: number, y: number, h: number, color: number, from = 0, to = Infinity): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    const ox = Math.cos(a.h) * off, oz = -Math.sin(a.h) * off, ox2 = Math.cos(b.h) * off, oz2 = -Math.sin(b.h) * off;
    const ax = a.x + ox, az = a.z + oz, bx = b.x + ox2, bz = b.z + oz2;
    let L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    let t0 = 0, t1 = L;
    if (pts.length === 2) { t0 = Math.max(0, from); t1 = Math.min(L, to); if (t1 - t0 < 0.5) continue; }
    const dx = (bx - ax) / L, dz = (bz - az) / L;
    L = t1 - t0;
    const g = colorBox(w, h, L + (pts.length > 2 ? 0.08 : 0), 0, 0, 0, color);
    g.rotateY(Math.atan2(dx, dz));
    g.translate(ax + dx * (t0 + L / 2), y, az + dz * (t0 + L / 2));
    out.push(g);
  }
  return out;
}

export function buildTrack(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const g of TRAM_SEGS) {
    const pts = segPoints(g);
    if (g.kind === 'line') {
      // Rasengleis zwischen den Kreuzungen (Kreuzungsbereich ±10 m bleibt Asphalt mit Rillenschienen)
      const cells = Math.round((g.len + 2 * TRAM_R) / 62);
      for (let c = 0; c < cells; c++) {
        const from = c * 62 - TRAM_R + 10, to = (c + 1) * 62 - TRAM_R - 10;
        parts.push(...strip(pts, 0, TRACK_HALF * 2 - 0.3, 0.04, 0.08, 0x4f8a3a, from, to));
        for (const sx of [-1, 1]) {
          parts.push(...strip(pts, sx * 0.72, 0.5, 0.085, 0.01, 0x5d7a3e, from, to)); // abgefahrener Rasen neben den Schienen
          parts.push(...strip(pts, sx * (TRACK_HALF - 0.08), 0.18, 0.07, 0.14, 0xb9b4aa, from, to)); // Randsteine
          parts.push(...strip(pts, sx * (TRACK_HALF - 0.08), 0.2, 0.145, 0.01, 0xd2cdc2, from, to)); // Kante oben
        }
      }
    }
    for (const sx of [-1, 1]) {
      parts.push(...strip(pts, sx * 0.72, 0.14, 0.085, 0.03, 0x5b5f64)); // Schienenfuß
      parts.push(...strip(pts, sx * 0.72, 0.05, 0.11, 0.05, 0x6e7378)); // Steg
      parts.push(...strip(pts, sx * 0.72, 0.075, 0.14, 0.02, 0xc3c7cc)); // blanker Schienenkopf
      parts.push(...strip(pts, sx * 0.72 - 0.05 * sx, 0.04, 0.02, 0.03, 0x2a2c2f)); // Rille im Asphalt (innen)
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true; mesh.name = 'tram-track';
  mesh.frustumCulled = false;
  return mesh;
}

const POLE = 0x3f4a47, WIRE = 0x1a1a1a, INSUL = 0x6b3b2a;
/** Mast am Gehwegrand: runder, sich verjüngender Mast mit Sockel und Kappe (Fuß bei (x, z)). */
function poleParts(out: THREE.BufferGeometry[], x: number, z: number, h = WIRE_Y + 1.3) {
  out.push(vcyl(0.24, 0.27, 0.45, x, 0, z, 0x8a8d8f, 8), vcyl(0.1, 0.15, h, x, 0.45, z, POLE, 8), vcyl(0.14, 0.12, 0.12, x, h + 0.45, z, POLE, 8));
}

/**
 * Oberleitung: Fahrdraht über der Gleismitte, Tragseil mit Hängern zwischen den Masten (Kettenwerk), Masten am rechten Gehweg
 * mit Rohrausleger, Strebe und Isolator, in den Bögen Querspanndrähte von einem Eckmast; Haltestellen mit Wartehäuschen.
 */
export function buildCatenary(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const P = (s: number) => tramPoint(s);
  for (const g of TRAM_SEGS) { // Fahrdraht
    const pts = segPoints(g);
    for (let k = 0; k + 1 < pts.length; k++) parts.push(rod(pts[k].x, WIRE_Y + 0.07, pts[k].z, pts[k + 1].x, WIRE_Y + 0.07, pts[k + 1].z, 0.025, WIRE, 3));
  }
  const off = 7.7, top = WIRE_Y + 0.95;
  const mast = (s: number) => {
    const p = P(s), ox = -Math.cos(p.heading), oz = Math.sin(p.heading); // rechts der Fahrtrichtung
    const mx = p.x + ox * off, mz = p.z + oz * off;
    poleParts(parts, mx, mz);
    const ex = p.x - ox * 0.35, ez = p.z - oz * 0.35; // Ausleger reicht knapp über die Gleismitte
    parts.push(rod(mx, top, mz, ex, top, ez, 0.045, POLE, 6)); // Rohrausleger
    parts.push(rod(mx, top - 1.0, mz, mx - ox * off * 0.55, top, mz - oz * off * 0.55, 0.035, POLE, 6)); // Strebe
    parts.push(rod(mx - ox * 0.5, top, mz - oz * 0.5, mx - ox * 0.85, top, mz - oz * 0.85, 0.075, INSUL, 6)); // Isolator am Mast
    parts.push(rod(p.x, top, p.z, p.x, WIRE_Y + 0.07, p.z, 0.018, WIRE, 3)); // Hänger zum Fahrdraht
    parts.push(rod(p.x - ox * 0.2, WIRE_Y + 0.35, p.z - oz * 0.2, p.x + ox * 0.6, WIRE_Y + 0.1, p.z + oz * 0.6, 0.02, WIRE, 3)); // Seitenhalter
  };
  for (const g of TRAM_SEGS) {
    if (g.kind !== 'line') continue;
    const ts: number[] = [];
    for (let t = 14; t < g.len - 10; t += 41) {
      const local = (t + TRAM_R) % 62;
      if (local < 12 || local > 50) continue; // nicht in der Kreuzung
      mast(g.s0 + t); ts.push(t);
    }
    // Tragseil zwischen benachbarten Masten: durchhängend, mit Hängern alle 4 m
    for (let k = 0; k + 1 < ts.length; k++) {
      const a = ts[k], b = ts[k + 1];
      if (b - a > 90) continue;
      const sag = (t: number) => top - 0.55 * (1 - Math.pow((2 * (t - a)) / (b - a) - 1, 2));
      let prev = P(g.s0 + a), py = top;
      for (let q = 1; q <= 6; q++) { const t = a + ((b - a) * q) / 6, p = P(g.s0 + t), y = sag(t); parts.push(rod(prev.x, py, prev.z, p.x, y, p.z, 0.015, WIRE, 3)); prev = p; py = y; }
      for (let t = a + 4; t < b - 2; t += 4) { const p = P(g.s0 + t); parts.push(rod(p.x, sag(t), p.z, p.x, WIRE_Y + 0.07, p.z, 0.008, WIRE, 3)); }
    }
  }
  for (const g of TRAM_SEGS) { // Bögen: Eckmast an der Außenecke der Kreuzung, Querspanndrähte zum Fahrdraht
    if (g.kind !== 'arc') continue;
    const m = P(g.s0 + g.len / 2), dx = m.x - g.cx, dz = m.z - g.cz, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
    const px = g.cx + ux * 21, pz = g.cz + uz * 21;
    poleParts(parts, px, pz, WIRE_Y + 1.6);
    for (const f of [0.2, 0.5, 0.8]) { const w = P(g.s0 + g.len * f); parts.push(rod(px, WIRE_Y + 1.5, pz, w.x, WIRE_Y + 0.1, w.z, 0.015, WIRE, 3)); }
  }
  for (const st of TRAM_STOPS) { // Haltestelle am rechten Gehweg: H-Schild, Wartehäuschen mit Glas, Bank und Anzeige
    const p = P(st.s), ox = -Math.cos(p.heading), oz = Math.sin(p.heading), fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const x = p.x + ox * TRAM_STOP_SIDE, z = p.z + oz * TRAM_STOP_SIDE, H = 0.25;
    parts.push(vcyl(0.045, 0.05, 2.6, x, H, z, 0x6a6f75, 6));
    const sign = vbox(0.5, 0.5, 0.04, 0, 0, 0, 0xf2c200); sign.rotateY(p.heading); sign.translate(x, H + 2.35, z); parts.push(sign);
    const h = vbox(0.3, 0.32, 0.05, 0, 0, 0, 0x1f7a3a); h.rotateY(p.heading); h.translate(x, H + 2.35, z); parts.push(h);
    const at = (along: number, out: number) => ({ x: x + fx * along + ox * out, z: z + fz * along + oz * out });
    const lbox = (w: number, hh: number, d: number, along: number, out: number, y: number, color: number) => { const q = at(along, out), b = vbox(w, hh, d, 0, 0, 0, color); b.rotateY(p.heading + Math.PI / 2); b.translate(q.x, y, q.z); parts.push(b); };
    for (const [a, o] of [[-1.6, 0.35], [1.6, 0.35], [-1.6, -0.35], [1.6, -0.35]]) { const q = at(-2.6 + a, 1.2 + o); parts.push(vcyl(0.04, 0.04, 2.35, q.x, H, q.z, 0x3c4146, 6)); }
    lbox(3.6, 0.1, 1.6, -2.6, 1.15, H + 2.4, 0x3c4146); // Dach
    lbox(3.7, 0.06, 1.7, -2.6, 1.15, H + 2.47, 0xd9dcdf);
    lbox(3.2, 1.9, 0.04, -2.6, 1.55, H + 1.25, 0x9fc4d6); // Rückwand aus Glas
    for (const sa of [-1, 1]) { const q = at(-2.6 + sa * 1.62, 1.2), b = vbox(0.04, 1.9, 0.9, 0, 0, 0, 0x9fc4d6); b.rotateY(p.heading + Math.PI / 2); b.translate(q.x, H + 1.25, q.z); parts.push(b); }
    lbox(2.4, 0.06, 0.42, -2.6, 1.3, H + 0.45, 0x7a5a3a); lbox(2.4, 0.4, 0.05, -2.6, 1.5, H + 0.7, 0x7a5a3a); // Bank
    lbox(0.9, 0.3, 0.08, -2.6 + 1.0, 0.85, H + 2.15, 0x101418); lbox(0.75, 0.1, 0.09, -2.6 + 1.0, 0.85, H + 2.17, 0xffa21a); // Fahrgastanzeige
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'tram-catenary'; mesh.castShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// ------------------------------------------------------------------ Betrieb
export class TramSystem {
  readonly trams: Tram[] = [];
  readonly cars: TramCar[] = [];
  readonly group = new THREE.Group();
  private glassMat = new THREE.MeshBasicMaterial({ color: GLASS });
  /** Hupe (für Ton), Ansage beim Halt (Haltestellenname bestimmt main.ts). */
  onHorn: ((x: number, z: number) => void) | null = null;

  constructor(scene: THREE.Scene, count = 2) {
    this.group.name = 'trams';
    this.group.add(buildTrack(), buildCatenary());
    for (let k = 0; k < count; k++) {
      const tram: Tram = { s: wrap(TRAM_STOPS[0].s + TRAM_TOTAL / 2 + (k * TRAM_LENGTH) / count), speed: 0, dwell: 0, doors: 0, nextStop: 0, cars: [], hornCd: 0, blocked: false };
      tram.nextStop = this.stopAfter(tram.s);
      SECTIONS.forEach((len, i) => {
        const g = buildSection(len, i === 0 ? 1 : i === SECTIONS.length - 1 ? -1 : 0, i === 1, this.glassMat);
        if (i > 0) { const b = new THREE.Mesh(bellowsGeo, bodyMat); b.position.z = len / 2 + JOINT / 2; g.add(b); }
        this.group.add(g);
        const car: TramCar = { x: 0, z: 0, heading: 0, speed: 0, wrecked: false, group: g, spec: { name: 'Straßenbahn', length: len, width: W, kind: 'tram' }, tram };
        tram.cars.push(car); this.cars.push(car);
      });
      this.trams.push(tram);
      this.place(tram);
    }
    scene.add(this.group);
  }

  /** Index der ersten Haltestelle, deren Haltepunkt (Mitte der Bahn) vor der Spitze s liegt. */
  private stopAfter(s: number) {
    let best = 0, bestD = Infinity;
    TRAM_STOPS.forEach((st, i) => { const d = ahead(s, st.s + TRAM_TOTAL / 2); if (d > 0.5 && d < bestD) { bestD = d; best = i; } });
    return best;
  }

  /** Wagenteile an die Strecke legen: jeder Teil zwischen seinen zwei Drehgestellen. */
  private place(t: Tram) {
    let s = t.s;
    t.cars.forEach((c, i) => {
      const len = SECTIONS[i], f = tramPoint(s - 1.6), r = tramPoint(s - len + 1.6), m = tramPoint(s - len / 2);
      c.heading = Math.atan2(f.x - r.x, f.z - r.z);
      c.x = (f.x + r.x) / 2 * 0.5 + m.x * 0.5; c.z = (f.z + r.z) / 2 * 0.5 + m.z * 0.5;
      c.speed = t.speed;
      c.group.position.set(c.x, 0, c.z);
      c.group.rotation.y = c.heading;
      const leaves = c.group.userData.leaves as THREE.Mesh[];
      leaves.forEach((l, k) => { l.position.z = (k ? 1 : -1) * (0.31 + 0.6 * t.doors); l.position.x = -(W / 2 + 0.03 + 0.08 * Math.min(1, t.doors * 3)); });
      s -= len + JOINT;
    });
  }

  /** Erlaubtes Tempo an der Spitze s bei Hindernissen, Ampeln, Haltestellen und Bögen. */
  private limit(t: Tram, ctx: TramCtx): number {
    let v = TRAM_VMAX;
    const brake = (d: number) => Math.sqrt(Math.max(0, 2 * TRAM_BRAKE * Math.max(0, d)));
    // Bögen: vor dem Einfahren auf Kurventempo, solange ein Wagenteil im Bogen ist
    for (const g of TRAM_SEGS) {
      if (g.kind !== 'arc') continue;
      const d = ahead(t.s, g.s0);
      const inside = ahead(g.s0, t.s) < g.len + TRAM_TOTAL;
      if (inside) v = Math.min(v, TRAM_VCURVE);
      else if (d < 80) v = Math.min(v, Math.sqrt(TRAM_VCURVE ** 2 + 2 * TRAM_BRAKE * Math.max(0, d - 1)));
    }
    // Haltestelle
    const stop = TRAM_STOPS[t.nextStop], ds = ahead(t.s, stop.s + TRAM_TOTAL / 2);
    if (ds < 120) v = Math.min(v, brake(ds) + (ds > 0.3 ? 0.3 : 0));
    // Ampeln: bei Rot/Gelb vor der Haltelinie halten, wenn noch möglich
    for (const sg of TRAM_SIGNALS) {
      const d = ahead(t.s, sg.s);
      if (d > 60 || d < 0.5) continue;
      if (signalState(ctx.time, sg.axis) === 'green') continue;
      if (d < (t.speed * t.speed) / (2 * TRAM_EMERGENCY) - 0.5) continue; // zu nah zum Anhalten: durchfahren
      v = Math.min(v, brake(d - 0.5));
    }
    // Hindernisse im Gleis voraus
    t.blocked = false;
    const look = 8 + (t.speed * t.speed) / (2 * TRAM_BRAKE);
    const fp = tramPoint(t.s);
    for (const b of ctx.blockers) {
      if (Math.abs(b.x - fp.x) > look + 4 || Math.abs(b.z - fp.z) > look + 4) continue;
      for (let d = 0.5; d < look; d += 1.5) {
        const p = tramPoint(t.s + d);
        if (Math.hypot(b.x - p.x, b.z - p.z) < TRAM_HALF_W + 0.9) { v = Math.min(v, brake(d - 3)); if (d < 14) t.blocked = true; break; }
      }
    }
    return v;
  }

  update(dt: number, ctx: TramCtx) {
    // Fenster nachts warm beleuchtet
    this.glassMat.color.setHex(GLASS).lerp(new THREE.Color(0xffe2a0), Math.min(1, ctx.night * 1.1));
    for (const t of this.trams) {
      t.hornCd = Math.max(0, t.hornCd - dt);
      if (t.dwell > 0) { // am Halt: Türen auf, warten, Türen zu
        t.dwell -= dt;
        t.doors = Math.min(1, t.doors + dt * 1.2);
        if (t.dwell <= 1) t.doors = Math.max(0, Math.min(t.doors, t.dwell));
        if (t.dwell <= 0) { t.doors = 0; t.nextStop = (t.nextStop + 1) % TRAM_STOPS.length; }
        this.place(t);
        continue;
      }
      const v = this.limit(t, ctx);
      const dv = v - t.speed;
      t.speed = Math.max(0, t.speed + Math.max(-TRAM_EMERGENCY * dt, Math.min(TRAM_ACCEL * dt, dv)));
      if (t.blocked && t.speed < 3 && t.hornCd <= 0) { t.hornCd = 5; const p = tramPoint(t.s); this.onHorn?.(p.x, p.z); }
      t.s = wrap(t.s + t.speed * dt);
      const ds = ahead(t.s, TRAM_STOPS[t.nextStop].s + TRAM_TOTAL / 2);
      if ((ds < 0.4 || ds > TRAM_LENGTH - 2) && t.speed < 0.6) { t.speed = 0; t.dwell = TRAM_DWELL; }
      this.place(t);
    }
  }

  /** Steht die Bahn des Wagenteils gerade am Halt (Türen offen)? */
  atStop(c: TramCar) { return c.tram.dwell > 0.5; }
  /** Nächste Haltestelle der Bahn: Lage und Entfernung. */
  nextStop(c: TramCar) { const st = TRAM_STOPS[c.tram.nextStop]; const p = tramPoint(st.s); return { x: p.x, z: p.z, dist: ahead(c.tram.s, st.s + TRAM_TOTAL / 2) }; }
  /** Wagenteil einer haltenden Bahn in Reichweite (zum Einsteigen). */
  carNear(x: number, z: number, r: number): TramCar | null {
    for (const c of this.cars) if (c.tram.dwell > 1 && Math.hypot(c.x - x, c.z - z) < c.spec.length / 2 + r) return c;
    return null;
  }
  /** Haltestelle (Schild am rechten Gehweg, 7,6 m neben dem Gleis) der gerade haltenden Bahn. */
  stopSpot(t: Tram) { return TRAM_STOP_SPOTS[t.nextStop]; }
  /** Einsteigen: haltende Bahn, Spieler an deren Haltestelle (bis 7 m vom Schild) oder direkt an einem Wagenteil. */
  boardable(x: number, z: number): TramCar | null {
    for (const t of this.trams) {
      if (t.dwell <= 1) continue;
      const sp = this.stopSpot(t);
      if (Math.hypot(sp.x - x, sp.z - z) < 7) return t.cars[1] ?? t.cars[0];
      for (const c of t.cars) if (Math.hypot(c.x - x, c.z - z) < c.spec.length / 2 + 2.5) return c;
    }
    return null;
  }
  /** Punkte entlang der Wagen (für die KI-Autos: davor bremsen). */
  obstaclePoints(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const c of this.cars) {
      const sx = Math.sin(c.heading), cz = Math.cos(c.heading);
      for (const f of [-0.4, 0, 0.4]) out.push({ x: c.x + sx * c.spec.length * f, z: c.z + cz * c.spec.length * f });
    }
    return out;
  }

  /** Fahrzeuge und den Spieler zu Fuß aus den Wagenkästen schieben; Treffer bei Fahrt. */
  collide(vehicles: readonly Vehicle[], foot: { x: number; z: number } | null, onPlayer: (hit: boolean) => void) {
    const push = (px: number, pz: number, c: TramCar, hw: number) => {
      const s = Math.sin(c.heading), co = Math.cos(c.heading), dx = px - c.x, dz = pz - c.z;
      const along = dx * s + dz * co, across = dx * co - dz * s;
      if (Math.abs(along) > c.spec.length / 2 || Math.abs(across) >= hw) return null;
      const side = across >= 0 ? 1 : -1, need = side * hw - across;
      return { x: px + co * need, z: pz - s * need, side, along };
    };
    for (const v of vehicles) {
      for (const c of this.cars) {
        if (Math.abs(v.x - c.x) > 18 || Math.abs(v.z - c.z) > 18) continue;
        const r = push(v.x, v.z, c, W / 2 + v.spec.width * 0.45);
        if (!r) continue;
        v.x = r.x; v.z = r.z;
        const tv = { x: Math.sin(c.heading) * c.speed, z: Math.cos(c.heading) * c.speed }, rel = Math.hypot(v.vx - tv.x, v.vz - tv.z);
        if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (c.speed > 2 ? 6 : 0));
        v.vx += (tv.x - v.vx) * 0.4; v.vz += (tv.z - v.vz) * 0.4;
        break;
      }
    }
    if (foot) for (const c of this.cars) {
      const r = push(foot.x, foot.z, c, W / 2 + 0.35);
      if (r) { foot.x = r.x; foot.z = r.z; onPlayer(c.speed > 2 && c === c.tram.cars[0] && r.along > c.spec.length / 2 - 2); break; } // nur die Front erfasst, seitlich nur wegschieben
    }
  }
}
