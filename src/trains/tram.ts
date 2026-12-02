import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
const RED = 0xc8202e, CREAM = 0xf1ece0, GREY = 0x5c6168, DARK = 0x24282e, GLASS = 0x1c2630;

/** Wagenteil entlang z (Spitze +z). cab: Führerstand vorn (+1), hinten (-1) oder keiner (0). */
function sectionGeos(len: number, cab: -1 | 0 | 1, panto: boolean) {
  const body: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  const hl = len / 2;
  body.push(colorBox(W, 1.0, len, 0, 0.82, 0, RED)); // Unterteil (Niederflur, Schürze bis 0,32 m)
  body.push(colorBox(W - 0.1, 0.12, len - 0.3, 0, 0.27, 0, DARK)); // Schürze unten
  body.push(colorBox(W, 0.36, len, 0, 2.53, 0, CREAM)); // Band über den Fenstern
  body.push(colorBox(W - 0.24, 0.16, len - 0.2, 0, 2.79, 0, GREY)); // Dach
  glass.push(colorBox(W - 0.04, 1.03, len - 0.1, 0, 1.84, 0, 0xffffff)); // Fensterband (Farbe aus dem Material: nachts hell)
  for (const sx of [-1, 1]) { // Fensterholme
    for (let z = -hl + 0.8; z <= hl - 0.7; z += 1.55) body.push(colorBox(0.03, 1.03, 0.12, sx * (W / 2), 1.84, z, CREAM));
    body.push(colorBox(0.02, 0.06, len, sx * (W / 2 + 0.005), 1.33, 0, CREAM)); // Zierlinie
  }
  if (cab !== 0) { // Führerstand: schräge Front, Scheinwerfer, Zielanzeige
    const e = cab * hl;
    body.push(colorBox(W - 0.1, 0.9, 0.5, 0, 0.85, e + cab * 0.2, RED));
    glass.push(colorBox(W - 0.2, 1.05, 0.08, 0, 1.9, e + cab * 0.26, 0xffffff, cab * 0.22));
    glow.push(colorBox(1.3, 0.2, 0.06, 0, 2.52, e + cab * 0.04, 0xffa21a)); // Zielanzeige
    for (const sx of [-1, 1]) glow.push(colorBox(0.28, 0.14, 0.06, sx * 0.78, 0.95, e + cab * 0.46, cab > 0 ? 0xfff2c8 : 0xd01818));
  } else for (const t of [-1, 1]) body.push(colorBox(W - 0.4, 2.3, 0.1, 0, 1.5, t * hl, DARK)); // Gelenkseite
  // Drehgestelle (unter der Schürze), Klimagerät
  for (const t of [-1, 1]) body.push(colorBox(1.9, 0.35, 2.2, 0, 0.32, t * (hl - 1.7), DARK));
  body.push(colorBox(1.3, 0.3, 1.6, 0, 3.0, cab ? -cab * 1.5 : 0, GREY));
  if (panto) { // Stromabnehmer bis an den Fahrdraht
    body.push(colorBox(0.9, 0.12, 1.0, 0, 2.94, 0, DARK));
    const armH = WIRE_Y - 3.05, armL = Math.hypot(armH / 2, 0.8);
    body.push(colorBox(0.06, armL, 0.06, 0, 3.0 + armH / 4, 0.2, GREY, Math.atan2(0.8, armH / 2)));
    body.push(colorBox(0.06, armL, 0.06, 0, 3.0 + armH * 0.75, 0.2, GREY, -Math.atan2(0.8, armH / 2)));
    body.push(colorBox(1.4, 0.05, 0.12, 0, WIRE_Y - 0.03, 0.2, DARK));
  }
  return { body: mergeGeometries(body), glow: mergeGeometries(glow.length ? glow : [colorBox(0.01, 0.01, 0.01, 0, -5, 0, 0)]), glass: mergeGeometries(glass) };
}
/** Türflügel (rechte Fahrzeugseite, -x), je Wagenteil eine Tür mit zwei Flügeln. */
const doorGeo = colorBox(0.05, 2.0, 0.62, 0, 1.3, 0, 0x9e1a24);
const doorGlass = colorBox(0.06, 1.0, 0.44, 0, 1.75, 0, GLASS);
const doorLeaf = mergeGeometries([doorGeo, doorGlass]);

const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const bellowsGeo = colorBox(W - 0.3, 2.3, JOINT + 0.2, 0, 1.55, 0, 0x2a2d31);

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
        for (const sx of [-1, 1]) parts.push(...strip(pts, sx * (TRACK_HALF - 0.08), 0.16, 0.06, 0.12, 0xb9b4aa, from, to)); // Randsteine
      }
    }
    for (const sx of [-1, 1]) parts.push(...strip(pts, sx * 0.72, 0.1, 0.1, 0.06, 0x8d9096)); // Schienen
    for (const sx of [-1, 1]) parts.push(...strip(pts, sx * 0.72, 0.26, 0.02, 0.03, 0x34373b)); // Rille im Asphalt
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true; mesh.name = 'tram-track';
  mesh.frustumCulled = false;
  return mesh;
}

/** Oberleitung: Fahrdraht über der Gleismitte, Masten am rechten Gehwegrand mit Ausleger alle ~40 m, Haltestellenschilder. */
export function buildCatenary(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const g of TRAM_SEGS) parts.push(...strip(segPoints(g), 0, 0.035, WIRE_Y + 0.05, 0.035, 0x1a1a1a));
  const mast = (s: number, side: number) => {
    const p = tramPoint(s), ox = Math.cos(p.heading) * side, oz = -Math.sin(p.heading) * side, off = 7.7;
    const mx = p.x + ox * off, mz = p.z + oz * off;
    parts.push(colorBox(0.22, 7.0, 0.22, mx, 3.5, mz, 0x5a6066));
    const arm = colorBox(0.08, 0.08, off, 0, 0, 0, 0x5a6066);
    arm.rotateY(Math.atan2(ox, oz)); arm.translate(p.x + ox * off / 2, WIRE_Y + 0.55, p.z + oz * off / 2);
    parts.push(arm);
    const hanger = colorBox(0.03, 0.5, 0.03, p.x, WIRE_Y + 0.3, p.z, 0x1a1a1a);
    parts.push(hanger);
  };
  for (const g of TRAM_SEGS) {
    if (g.kind !== 'line') continue;
    for (let t = 14; t < g.len - 10; t += 41) {
      const local = (t + TRAM_R) % 62;
      if (local < 12 || local > 50) continue; // nicht in der Kreuzung
      mast(g.s0 + t, -1); // rechts der Fahrtrichtung
    }
  }
  for (const st of TRAM_STOPS) { // Haltestelle: Mast mit grün-gelbem H-Schild am rechten Gehweg
    const p = tramPoint(st.s), side = -1, ox = Math.cos(p.heading) * side, oz = -Math.sin(p.heading) * side;
    const x = p.x + ox * TRAM_STOP_SIDE, z = p.z + oz * TRAM_STOP_SIDE;
    parts.push(colorBox(0.08, 2.6, 0.08, x, 1.3, z, 0x6a6f75));
    const sign = colorBox(0.5, 0.5, 0.04, 0, 0, 0, 0xf2c200); sign.rotateY(p.heading); sign.translate(x, 2.55, z); parts.push(sign);
    const h = colorBox(0.3, 0.32, 0.05, 0, 0, 0, 0x1f7a3a); h.rotateY(p.heading); h.translate(x, 2.55, z); parts.push(h);
    // Wartehäuschen: Dach und Rückwand aus Glas
    const roof = colorBox(3.2, 0.08, 1.4, 0, 0, 0, 0x4a5058); roof.rotateY(p.heading + Math.PI / 2); roof.translate(x + ox * 1.1, 2.4, z + oz * 1.1); parts.push(roof);
    const back = colorBox(3.2, 2.0, 0.05, 0, 0, 0, 0x9fc4d6); back.rotateY(p.heading + Math.PI / 2); back.translate(x + ox * 1.75, 1.3, z + oz * 1.75); parts.push(back);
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
      if (Math.abs(along) > c.spec.length / 2 || Math.abs(across) > hw) return null;
      const side = across >= 0 ? 1 : -1, need = side * hw - across;
      return { x: px + co * need, z: pz - s * need, side };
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
      if (r) { foot.x = r.x; foot.z = r.z; onPlayer(c.speed > 2); break; }
    }
  }
}
