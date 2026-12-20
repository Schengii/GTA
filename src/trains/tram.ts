import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGloss } from '../render/materials';
import { extrudeY, extrudeZ, merge, nosePlan, rod, roofProfile, taperZ, vbox, vcyl, type Geo } from '../render/vcGeo';
import { grid, signalState } from '../traffic/signals';
import type { Vehicle } from '../vehicles/vehicle';
import type { Collider } from '../world/city';
import { stopName } from '../world/names';
import { tramState, TRAM_JOINT, TRAM_LENGTH, TRAM_SECTIONS, TRAM_SEGS, TRAM_SIGNALS, TRAM_STOPS, TRAM_STOP_SPOTS, TRAM_HALF_W, TRAM_TOTAL, tramPoint } from '../world/tramRoute';
import { DestSign, signPlane } from './destSign';
import { TramTrack, WIRE_Y, trackColliders } from './tramTrack';

/**
 * Straßenbahn auf dem Ring (world/tramRoute.ts): dreiteilige Niederflurwagen mit Gelenken, fahren im Kreis, halten an
 * Haltestellen (Türen öffnen), an roten Ampeln und vor Hindernissen im Gleis (Autos, Fußgänger, Spieler), langsamer in
 * den Bögen. Gleis, Fahrleitung und Fahrsignale zeichnet `trains/tramTrack.ts`, die Wartehallen `world/stopDecor.ts`.
 * Mitfahren wie im Zug: `TramCar` hat Lage, Richtung, Tempo und Gruppe.
 */
/** Liniennummer (Zielanzeige, Haltestellen). */
export const TRAM_LINE = '4';
export const TRAM_VMAX = 12, TRAM_VCURVE = 4.5, TRAM_ACCEL = 1.2, TRAM_BRAKE = 1.6, TRAM_EMERGENCY = 4, TRAM_DWELL = 9;
const SECTIONS = TRAM_SECTIONS, JOINT = TRAM_JOINT, W = TRAM_HALF_W * 2;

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
  /** Türschließsignal am Halt schon gegeben. */
  chimed?: boolean;
  cars: TramCar[];
  /** Hupe bereit (Sekunden bis zur nächsten), gerade blockiert. */
  hornCd: number; blocked: boolean;
}
/** Umgebung je Bild: Ampelzeit, Hindernisse (Autos, Fußgänger, Spieler), Dunkelheit. */
export interface TramCtx { time: number; blockers: readonly { x: number; z: number }[]; night: number; /** Standort für das Nachladen der Strecke. */ px?: number; pz?: number }

const wrap = (s: number) => ((s % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH;
/** Strecke von a vorwärts bis b (0 … Länge). */
const ahead = (a: number, b: number) => wrap(b - a);

// ------------------------------------------------------------------ Geometrie (Vertexfarben, zusammengefasst)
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
  body.push(place(band(BAND.glass, NOSE * 0.95, 0.5, 0x1a232c))); // Frontscheibe: der Führerstand bleibt nachts dunkel
  body.push(place(band(BAND.up, NOSE * 0.47, 0.85, RED)), place(band([BAND.roof[0], BAND.roof[1] - 0.04, BAND.roof[2]], NOSE * 0.4, 0.45, ROOF)));
  // Mittelholm der Frontscheibe, Scheibenwischer, Kupplungsabdeckung
  body.push(place(rod(0, 1.4, NOSE * 0.95 + 0.01, 0, 2.34, NOSE * 0.47 + 0.01, 0.025, PILLAR, 4)));
  body.push(place(rod(-0.15, 1.45, NOSE * 0.94 + 0.02, -0.6, 1.75, NOSE * 0.86 + 0.02, 0.015, PILLAR, 4)));
  body.push(place(vbox(1.3, 0.16, 0.12, 0, 0.42, NOSE - 0.06, DARK)));
  // Scheinwerfer (vorn weiß, hinten rot), Zielanzeige, Spiegel
  for (const sx of [-1, 1]) {
    body.push(place(vbox(0.46, 0.24, 0.2, sx * 0.66, 0.82, NOSE * 0.685, PILLAR)));
    glow.push(place(vbox(0.32, 0.12, 0.22, sx * 0.64, 0.85, NOSE * 0.7, cab > 0 ? 0xfff2c8 : 0xd01818)), place(vbox(0.4, 0.025, 0.22, sx * 0.66, 0.745, NOSE * 0.7, cab > 0 ? 0xffffff : 0xff3020))); // Scheinwerfer und Tagfahrlicht
    glow.push(place(vbox(0.12, 0.08, 0.06, sx * 0.88, 0.92, NOSE * 0.62, 0xffb020))); // Blinker
    body.push(place(rod(sx * 1.08, 2.05, 0.05, sx * 1.36, 2.12, 0.18, 0.025, DARK, 4)));
    body.push(place(vbox(0.1, 0.32, 0.18, sx * 1.4, 2.0, 0.2, DARK)));
  }
  body.push(place(vbox(1.42, 0.26, 0.04, 0, 2.48, NOSE * 0.44, PILLAR))); // Rahmen der Zielanzeige
  glow.push(place(vbox(0.2, 0.07, 0.05, 0, 2.68, NOSE * 0.36, cab > 0 ? 0xfff2c8 : 0xd01818))); // drittes Spitzenlicht
  body.push(place(vbox(1.5, 0.05, 0.1, 0, 1.36, NOSE * 0.9, PILLAR))); // Scheibenfuß
  return { body, glass, glow };
}

/** Einholm-Stromabnehmer bis an den Fahrdraht (Grundrahmen, Unter- und Oberarm, Schleifbügel mit Hörnern). */
function pantograph(): Geo[] {
  const out: Geo[] = [], y0 = 2.95, top = WIRE_Y + 0.03, knee = { y: y0 + (top - y0) * 0.5, z: 0.75 };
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
  const body: Geo[] = [], glow: Geo[] = [], glass: Geo[] = [], pax: Geo[] = [];
  const hl = len / 2, z0 = cab < 0 ? -hl + NOSE : -hl, z1 = cab > 0 ? hl - NOSE : hl;
  const B = BAND;
  body.push(extrudeZ(rect(B.skirt[2], B.skirt[0], B.skirt[1]), z0 + 0.15, z1 - 0.15, DARK));
  body.push(extrudeZ(rect(B.low[2], B.low[0], B.low[1]), z0, z1, RED));
  body.push(extrudeZ(rect(B.stripe[2], B.stripe[0], B.stripe[1]), z0, z1, WHITE));
  glass.push(extrudeZ(rect(B.glass[2], B.glass[0], B.glass[1]), z0, z1, 0xffffff)); // Fensterband (Farbe aus dem Material: nachts hell)
  body.push(extrudeZ(rect(B.up[2], B.up[0], B.up[1]), z0, z1, RED));
  body.push(extrudeZ(roofProfile(B.roof[2], B.roof[0], B.roof[1], 0.26), z0, z1, ROOF));
  for (const sx of [-1, 1]) { // Fensterholme, Klappfenster, schwarze Rahmen oben und unten, Schürzenfugen, Dachblende
    const gx = sx * (B.glass[2] + 0.005), door = (z: number) => sx < 0 && Math.abs(z) < 0.85;
    for (let z = z0 + 0.75; z <= z1 - 0.5; z += 1.5) {
      if (!door(z)) body.push(vbox(0.03, 0.98, 0.08, gx, 1.87, z, PILLAR));
      if (z + 1.5 < z1 && !door(z + 0.75)) {
        body.push(vbox(0.025, 0.03, 1.42, gx, 2.1, z + 0.75, PILLAR));
        const k = Math.abs(Math.round(z * 5 + len)); // Fahrgäste und Sitzlehnen hinter der Scheibe
        body.push(vbox(0.012, 0.34, 0.4, gx, 1.56, z + 0.45, 0x2c4f86), vbox(0.012, 0.34, 0.4, gx, 1.56, z + 1.1, 0x2c4f86));
        if (k % 3) pax.push(vbox(0.014, 0.24, 0.2, gx, 1.97, z + 0.45, SKIN[k % 3]), vbox(0.016, 0.36, 0.38, gx, 1.6, z + 0.45, CLOTH[k % CLOTH.length]));
      }
      body.push(vbox(0.015, 0.15, 0.02, sx * (B.skirt[2] + 0.002), 0.38, z, 0x0d0f11));
    }
    const mid = (z0 + z1) / 2, L = z1 - z0;
    body.push(vbox(0.02, 0.05, L, gx, 2.33, mid, PILLAR), vbox(0.02, 0.04, L, sx * (B.low[2] + 0.003), 0.5, mid, 0x8e1420), vbox(0.03, 0.03, L, sx * (B.up[2] + 0.02), 2.6, mid, 0x9aa0a6));
    body.push(vbox(0.05, 0.36, L - 0.5, sx * 0.94, B.roof[1] + 0.06, mid, 0xe9e7e0), vbox(0.055, 0.06, L - 0.5, sx * 0.94, B.roof[1] + 0.16, mid, RED)); // Dachblende vor den Geräten
  }
  // Türöffnung mit Innenraum (sichtbar bei offenen Flügeln): Rückwand hell, Haltestange, Trittkante, Türtaster, Rollstuhlzeichen
  const dx = -(B.low[2] + 0.012);
  body.push(vbox(0.02, 2.0, 1.34, dx, 1.32, 0, 0x3b4048), vbox(0.012, 0.5, 1.3, dx - 0.012, 0.62, 0, 0x23262a), vbox(0.02, 1.95, 0.035, dx - 0.015, 1.34, 0, 0xe0b62a));
  for (const t of [-1, 1]) body.push(vbox(0.05, 2.06, 0.05, dx - 0.01, 1.33, t * 0.69, PILLAR));
  body.push(vbox(0.12, 0.05, 1.3, -(B.low[2] + 0.04), 0.44, 0, 0xc9a227), vbox(0.05, 0.06, 1.44, dx - 0.01, 2.36, 0, PILLAR));
  body.push(vbox(0.03, 0.14, 0.14, dx, 1.16, 0.95, PILLAR), vbox(0.03, 0.26, 0.26, dx + 0.004, 1.02, -1.0, 0x1f5fbf));
  glow.push(vbox(0.035, 0.07, 0.07, dx - 0.004, 1.16, 0.95, 0x38c060), vbox(0.02, 0.05, 1.2, dx - 0.016, 2.28, 0, 0xfff0cc)); // Taster, Türbeleuchtung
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
  // Zielanzeigen: an der Front über der Scheibe, seitlich neben der Tür im Fensterband
  const sign: THREE.BufferGeometry[] = [];
  if (cab !== 0) sign.push(signPlane(0, 2.48, cab * (hl - NOSE + NOSE * 0.44 + 0.03), 1.3, 0.21, cab > 0 ? 0 : Math.PI, 0));
  for (const sx of [-1, 1]) sign.push(signPlane(sx * (B.glass[2] + 0.02), 2.22, cab === 0 ? 1.75 : -cab * 2.0, 1.3, 0.2, (sx * Math.PI) / 2, 1));
  return { body: merge([...body, ...pax]), glow: merge(glow), glass: merge(glass), sign: mergeGeometries(sign)! };
}
const SKIN = [0xd8a988, 0xa87450, 0xe6bf9e], CLOTH = [0x3a6a52, 0x7a3a3a, 0x8a8d92, 0x2f4470, 0xb08a3a];
/** Türflügel (rechte Fahrzeugseite, -x), je Wagenteil eine Tür mit zwei Flügeln: Rahmen, große Scheibe, gelber Griff. */
const doorLeaf = merge([
  vbox(0.05, 1.98, 0.62, 0, 1.31, 0, RED),
  vbox(0.06, 1.3, 0.46, 0, 1.55, 0, GLASS),
  vbox(0.065, 0.04, 0.5, 0, 0.9, 0, PILLAR),
  vbox(0.07, 0.5, 0.03, 0, 1.25, 0.27, 0xe0b62a),
]);

const bodyMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack', 0.08);
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Gelenk: Faltenbalg aus abwechselnd hellen und dunklen Rippen, Drehteller darunter. */
const bellowsGeo = (() => {
  const parts: Geo[] = [], n = 7, d = (JOINT + 0.2) / n;
  for (let k = 0; k < n; k++) parts.push(extrudeZ(roofProfile(W / 2 - (k % 2 ? 0.2 : 0.14), 0.45, 2.78, 0.2), -(JOINT + 0.2) / 2 + k * d, -(JOINT + 0.2) / 2 + (k + 1) * d, k % 2 ? 0x24272b : 0x3a3e44));
  parts.push(vbox(1.6, 0.15, JOINT + 0.3, 0, 0.42, 0, DARK));
  return merge(parts);
})();

function buildSection(len: number, cab: -1 | 0 | 1, panto: boolean, glassMat: THREE.Material, sign: DestSign) {
  const g = new THREE.Group();
  const geos = sectionGeos(len, cab, panto);
  const body = new THREE.Mesh(geos.body, bodyMat); body.castShadow = true;
  g.add(body, new THREE.Mesh(geos.glow, glowMat), new THREE.Mesh(geos.glass, glassMat), new THREE.Mesh(geos.sign, sign.material));
  const leaves: THREE.Mesh[] = [];
  for (const t of [-1, 1]) { const m = new THREE.Mesh(doorLeaf, bodyMat); m.position.set(-(W / 2 + 0.03), 0, t * 0.31); g.add(m); leaves.push(m); }
  g.userData.leaves = leaves;
  return g;
}

// ------------------------------------------------------------------ Betrieb
export class TramSystem {
  readonly trams: Tram[] = [];
  readonly cars: TramCar[] = [];
  readonly group = new THREE.Group();
  private glassMat = patchGloss(new THREE.MeshPhongMaterial({ color: GLASS, specular: 0x222222, shininess: 60 }), 0.1, 'zugglas', 0.4);
  private track = new TramTrack();
  private signs: DestSign[] = [];
  /** Hupe (für Ton), Ansage beim Halt (Haltestellenname bestimmt main.ts). */
  onHorn: ((x: number, z: number) => void) | null = null;
  /** Türsignal am Halt (`open` bei Ankunft, sonst kurz vor der Abfahrt), für den Ton. */
  onDoors: ((open: boolean, x: number, z: number) => void) | null = null;

  constructor(scene: THREE.Scene, count = 2, extra: Collider[] = []) {
    this.group.name = 'trams';
    this.group.add(this.track.group); extra.push(...trackColliders(this.track));
    for (let k = 0; k < count; k++) {
      const tram: Tram = { s: wrap(TRAM_STOPS[0].s + TRAM_TOTAL / 2 + (k * TRAM_LENGTH) / count), speed: 0, dwell: 0, doors: 0, nextStop: 0, cars: [], hornCd: 0, blocked: false };
      tram.nextStop = this.stopAfter(tram.s);
      const sign = new DestSign(); this.signs.push(sign);
      SECTIONS.forEach((len, i) => {
        const g = buildSection(len, i === 0 ? 1 : i === SECTIONS.length - 1 ? -1 : 0, i === 1, this.glassMat, sign);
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
      if (grid.out || signalState(ctx.time, sg.axis) === 'green') continue;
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
    this.glassMat.emissive.setHex(0xffdca0).multiplyScalar(Math.min(1, ctx.night * 1.1) * 0.7);
    if (ctx.px !== undefined && ctx.pz !== undefined) this.track.update(ctx.px, ctx.pz, ctx.time);
    for (const [k, t] of this.trams.entries()) {
      this.signs[k].set(TRAM_LINE, 'Innenstadtring', this.stopTitle(t.nextStop));
      t.hornCd = Math.max(0, t.hornCd - dt);
      if (t.dwell > 0) { // am Halt: Türen auf, warten, Türen zu
        t.dwell -= dt;
        if (t.dwell < 2.5 && !t.chimed) { t.chimed = true; const p = tramPoint(t.s); this.onDoors?.(false, p.x, p.z); }
        t.doors = Math.min(1, t.doors + dt * 1.2);
        if (t.dwell <= 1) t.doors = Math.max(0, Math.min(t.doors, t.dwell));
        if (t.dwell <= 0) { t.doors = 0; t.nextStop = (t.nextStop + 1) % TRAM_STOPS.length; const p = tramPoint(t.s); this.onHorn?.(p.x, p.z); } // Abfahrt: Klingel
        this.place(t);
        continue;
      }
      const v = this.limit(t, ctx);
      const dv = v - t.speed;
      t.speed = Math.max(0, t.speed + Math.max(-TRAM_EMERGENCY * dt, Math.min(TRAM_ACCEL * dt, dv)));
      if (t.blocked && t.speed < 3 && t.hornCd <= 0) { t.hornCd = 5; const p = tramPoint(t.s); this.onHorn?.(p.x, p.z); }
      t.s = wrap(t.s + t.speed * dt);
      const ds = ahead(t.s, TRAM_STOPS[t.nextStop].s + TRAM_TOTAL / 2);
      if ((ds < 0.4 || ds > TRAM_LENGTH - 2) && t.speed < 0.6) { t.speed = 0; t.dwell = TRAM_DWELL; t.chimed = false; const p = tramPoint(t.s); this.onDoors?.(true, p.x, p.z); }
      this.place(t);
    }
    tramState.list = this.trams.map((t) => ({ s: t.s, speed: t.speed }));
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
  /** Kurzname der Haltestelle (Querstraße). */
  stopTitle(i: number) { const p = tramPoint(TRAM_STOPS[i].s); return stopName(p.x, p.z).split(' / ').pop()!; }
  /** Ankünfte an Haltestelle i in Sekunden, nächste zuerst (0 = Bahn steht am Halt), für die Anzeigetafeln. */
  arrivals(i: number): number[] {
    const stop = wrap(TRAM_STOPS[i].s + TRAM_TOTAL / 2);
    return this.trams.map((t) => {
      if (t.nextStop === i && t.dwell > 0) return 0;
      const halts = (i - t.nextStop + TRAM_STOPS.length) % TRAM_STOPS.length;
      return ahead(t.s, stop) / 8.5 + halts * (TRAM_DWELL + 8) + t.dwell;
    }).sort((a, b) => a - b);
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
