import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { patchGloss } from '../render/materials';
import { merge, type Geo } from '../render/vcGeo';
import { grid, signalState } from '../traffic/signals';
import { ownRandom } from '../ownRandom';
import { farGeometry } from '../vehicles/farGeo';
import type { Vehicle } from '../vehicles/vehicle';
import type { Collider } from '../world/city';
import { stopName } from '../world/names';
import { tramState, TRAM_JOINT, TRAM_LENGTH, TRAM_SECTIONS, TRAM_SEGS, TRAM_SIGNALS, TRAM_STOPS, TRAM_STOP_SPOTS, TRAM_HALF_W, TRAM_TOTAL, tramPoint } from '../world/tramRoute';
import { DestSign, signPlane } from './destSign';
import { driverGeos, insideMaterial, modelGeos, seatHash, sitterGeos } from './carParts';
import { TramTrack, trackColliders } from './tramTrack';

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
  /** Bahnen in Bonn (`bonn/bahnen.ts`): eigenes Netz, Linie und Ziel, Regionalzug */
  sys?: TramSys; label?: string; regio?: boolean;
}
/** Was die Mitfahrt von einem Netz wissen will. */
export interface TramSys {
  atStop(c: TramCar): boolean; nextStop(c: TramCar): { x: number; z: number; dist: number; name?: string };
  stopSpot(t: Tram, c?: TramCar): { x: number; z: number; heading: number; y?: number }; /** letzter Halt: alle steigen aus */ letzter?(c: TramCar): boolean;
}
/** Umgebung je Bild: Ampelzeit, Hindernisse (Autos, Fußgänger, Spieler), Dunkelheit. */
export interface TramCtx { time: number; blockers: readonly { x: number; z: number }[]; night: number; /** Standort für das Nachladen der Strecke. */ px?: number; pz?: number; /** Kamera (Fernstufe). */ cx?: number; cz?: number }

const wrap = (s: number) => ((s % TRAM_LENGTH) + TRAM_LENGTH) % TRAM_LENGTH;
/** Strecke von a vorwärts bis b (0 … Länge). */
const ahead = (a: number, b: number) => wrap(b - a);

// ------------------------------------------------------------------ Modell (Blender, `scripts/blender/strassenbahn.py` → `tram.bin`)

/** Doppelsitze eines Wagenteils (Seite, z, Blickrichtung) wie `seats` im Blender-Skript; Tür in Fahrtrichtung rechts (-x). */
export function tramSeats(cab: -1 | 0 | 1): [number, number, number][] {
  const out: [number, number, number][] = [], turn = cab < 0 ? -1 : 1, door = -turn;
  const rows = cab ? [[-3.9, 1], [-3.05, 1], [-2.2, 1], [1.45, 1], [2.3, 1]] : [[-2.55, 1], [-1.6, 1], [1.6, -1], [2.55, -1]];
  for (const sx of [-1, 1]) {
    for (const [z, face] of rows) if (!(sx === door && Math.abs(z) < 1.05)) out.push([sx * turn, z * turn, face * turn]);
    if (cab && sx !== door) out.push([sx * turn, -0.2 * turn, turn]);
  }
  return out;
}

/** Sitzende Fahrgäste, je Bahn und Wagenteil anders verteilt, vorn der Fahrer. */
function passengerGeos(cab: -1 | 0 | 1, seed: number): Geo[] {
  const out: Geo[] = cab > 0 ? driverGeos(seed, 0, 1.13, SECTIONS[0] / 2 - 1.38) : [];
  tramSeats(cab).forEach(([sx, z, face], i) => {
    const h = seatHash(seed, i);
    if (h % 5 < 2) out.push(...sitterGeos(h, sx * (W / 2 - 0.5 + (h & 64 ? 0.21 : -0.21)), 1.04, z, face));
  });
  return out;
}

/** Zielanzeigen: an der Front über der (schrägen) Scheibe, seitlich oben im Fensterband. */
function signGeo(len: number, cab: -1 | 0 | 1) {
  const sign: Geo[] = [];
  if (cab !== 0) sign.push(signPlane(0, 0, 0, 1.1, 0.2, 0, 0).rotateX(-0.64).translate(0, 2.5, len / 2 - 0.69).rotateY(cab > 0 ? 0 : Math.PI));
  for (const sx of [-1, 1]) sign.push(signPlane(sx * (W / 2 - 0.01), 2.235, cab === 0 ? 2.2 : -cab * 2.2, 1.2, 0.19, (sx * Math.PI) / 2, 1));
  return mergeGeometries(sign)!;
}

const bodyMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1c1c, shininess: 40 }), 0.03, 'zuglack', 0.08);
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Kasten eines Wagenteils ab dieser Entfernung in grober Fassung (`farGeo.ts`), ohne Türscheiben. */
const FAR = 60;

function buildSection(len: number, cab: -1 | 0 | 1, seed: number, glassMat: THREE.Material, insideMat: THREE.Material, sign: DestSign) {
  const g = new THREE.Group(), m = modelGeos(cab > 0 ? 'Tram-kopf' : cab < 0 ? 'Tram-heck' : 'Tram-mitte', cab < 0);
  const body = new THREE.Mesh(m.body, bodyMat); body.castShadow = true;
  g.add(body, new THREE.Mesh(merge([...m.inside, ...passengerGeos(cab, seed)]), insideMat));
  if (cab <= 0) { // Faltenbalg zum Wagenteil davor
    const b = modelGeos('Tram-balg');
    for (const mesh of [new THREE.Mesh(b.body, bodyMat), new THREE.Mesh(merge(b.inside), insideMat)]) { mesh.position.z = len / 2 + JOINT / 2; g.add(mesh); }
  }
  g.add(new THREE.Mesh(m.glow!, glowMat), new THREE.Mesh(m.glass!, glassMat), new THREE.Mesh(signGeo(len, cab), sign.material));
  const door = modelGeos('Tram-tuer'), leaves: THREE.Group[] = [], panes: THREE.Mesh[] = [];
  const frame = merge([door.body, ...door.inside]);
  for (const t of [-1, 1]) {
    const leaf = new THREE.Group(), pane = new THREE.Mesh(door.glass!, glassMat);
    leaf.add(new THREE.Mesh(frame, bodyMat), pane); leaf.position.set(-W / 2, 0, t * 0.31);
    g.add(leaf); leaves.push(leaf); panes.push(pane);
  }
  const near = g.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== sign.material).map((o) => [o, o.geometry] as const);
  let far = false;
  g.userData.leaves = leaves;
  g.userData.setFar = (on: boolean) => {
    if (on === far) return;
    far = on;
    for (const [o, geo] of near) o.geometry = on ? ownRandom(() => farGeometry(geo, o.material === glowMat ? 0.02 : 0)) : geo;
    for (const p of panes) p.visible = !on;
  };
  return g;
}

// ------------------------------------------------------------------ Betrieb
export class TramSystem {
  readonly trams: Tram[] = [];
  readonly cars: TramCar[] = [];
  readonly group = new THREE.Group();
  private glassMat = patchGloss(new THREE.MeshPhongMaterial({ color: 0x16242e, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.38, depthWrite: false }), 0.07, 'cabin');
  /** Innenraum: nachts leuchtet er in den eigenen Farben (Raumlicht). */
  private insideMat = insideMaterial();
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
        const g = ownRandom(() => buildSection(len, i === 0 ? 1 : i === SECTIONS.length - 1 ? -1 : 0, k * 3 + i, this.glassMat, this.insideMat, sign));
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
      const leaves = c.group.userData.leaves as THREE.Group[];
      leaves.forEach((l, k) => { l.position.z = (k ? 1 : -1) * (0.31 + 0.6 * t.doors); l.position.x = -(W / 2 + 0.075 * Math.min(1, t.doors * 3)); });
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
    this.insideMat.emissive.setHex(0xffe6bc).multiplyScalar(0.12 + Math.min(1, ctx.night * 1.1) * 0.75);
    if (ctx.px !== undefined && ctx.pz !== undefined) {
      this.track.update(ctx.px, ctx.pz, ctx.time);
      for (const c of this.cars) (c.group.userData.setFar as (far: boolean) => void)(Math.hypot(c.x - (ctx.cx ?? ctx.px), c.z - (ctx.cz ?? ctx.pz)) > FAR);
    }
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
  collide(vehicles: readonly Vehicle[], foot: { x: number; z: number } | null, onPlayer: (hit: boolean) => void) { stosse(this.cars, vehicles, foot, onPlayer); }
}
/** Schiebt Fahrzeuge und den Spieler zu Fuß aus den Wagenkästen (auch für Bonn); was auf einer anderen Höhe ist (Brücke), bleibt, wo es ist. */
export function stosse(cars: readonly TramCar[], vehicles: readonly Vehicle[], foot: { x: number; z: number; y?: number } | null, onPlayer: (hit: boolean) => void) {
  const push = (px: number, pz: number, c: TramCar, hw: number) => {
    const s = Math.sin(c.heading), co = Math.cos(c.heading), dx = px - c.x, dz = pz - c.z;
    const along = dx * s + dz * co, across = dx * co - dz * s;
    if (Math.abs(along) > c.spec.length / 2 || Math.abs(across) >= hw) return null;
    const side = across >= 0 ? 1 : -1, need = side * hw - across;
    return { x: px + co * need, z: pz - s * need, side, along };
  };
  for (const v of vehicles) {
    for (const c of cars) {
      if (Math.abs(v.x - c.x) > 18 || Math.abs(v.z - c.z) > 18 || Math.abs(v.group.position.y - c.group.position.y) > 3) continue;
      const r = push(v.x, v.z, c, c.spec.width / 2 + v.spec.width * 0.45);
      if (!r) continue;
      v.x = r.x; v.z = r.z;
      const tv = { x: Math.sin(c.heading) * c.speed, z: Math.cos(c.heading) * c.speed }, rel = Math.hypot(v.vx - tv.x, v.vz - tv.z);
      if (rel > 1.5) v.lastImpact = Math.max(v.lastImpact, rel * 1.1 + (c.speed > 2 ? 6 : 0));
      v.vx += (tv.x - v.vx) * 0.4; v.vz += (tv.z - v.vz) * 0.4;
      break;
    }
  }
  if (foot) for (const c of cars) {
    if (foot.y !== undefined && Math.abs(foot.y - c.group.position.y) > 3) continue;
    const r = push(foot.x, foot.z, c, c.spec.width / 2 + 0.35);
    if (r) { foot.x = r.x; foot.z = r.z; onPlayer(c.speed > 2 && c === c.tram.cars[0] && r.along > c.spec.length / 2 - 2); break; } // nur die Front erfasst, seitlich nur wegschieben
  }
}
