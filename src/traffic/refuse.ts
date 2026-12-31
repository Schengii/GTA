/**
 * Müllabfuhr (nachgeladen): zwei Müllwerker auf den Trittbrettern eines Müllwagens. An einer Tonnenreihe steigen sie ab, schieben die Tonnen
 * ans Heck, der Lifter hebt und kippt sie (Deckel klappt auf, Abfall fällt), leer kommen sie zurück an ihren Platz.
 * Alles hängt nur am Fortschritt 0..1, dadurch läuft dieselbe Animation im Einsatz des Spielers (`dutyWiring.ts`) und bei KI-Wagen (`RefuseRounds`).
 */
import * as THREE from 'three';
import { createHuman, FIGURE_FAR, type Human } from '../npc/human';
import { LOOKS } from '../npc/driverLook';
import { uniformTraits } from '../npc/human';
import { ownRandom } from '../ownRandom';
import { angleDelta } from '../util/angle';
import type { Vehicle } from '../vehicles/vehicle';
import { streetGeometry } from '../world/propShapes';
import { LID_COLORS } from '../world/walkways';

/** Platz einer Tonne: Lage, Vorderseite (zur Fahrbahn) und Deckelfarbe. */
export interface BinSpot { x: number; z: number; ry: number; lid: number }

/** Tempo zu Fuß und mit Tonne (m/s, Mittel), Hub samt Kippen (s). */
const WALK_V = 2.4, BIN_V = 1.9, HOIST = 2;
/** Zweiter Arbeiter beginnt später; Zeit zum Ab- und Aufsteigen. */
const LAG = 1.1, STEP = 0.6;
/** Heck im Bauraum des Wagens (7,2 m lang; `RefuseCrew.lang` rückt es bei längeren Wagen nach hinten): Lifterkamm, Trittbretter. */
const DOCK_Z = -4.02, STEP_Z = -3.74, STEP_X = 0.92, STEP_Y = 0.52, HANDLE = 0.62, LIFT_Y = 1.0, TIP = 2.35;
type At = { x: number; z: number };
/** Weg eines Müllwerkers, bei Bedarf über die Ecke `c` am Heck. */
interface Way { a: At; b: At; c: At | null; la: number; len: number }
const apart = (w: Way, v: number, min: number) => Math.max(min, w.len / v);
/** Zeitpunkte einer Tonne ab `t0`: hingehen, greifen, schieben, abstellen, heben und kippen, greifen, zurückziehen, loslassen. */
interface Turn { b: Bin; go: Way; haul: Way; t0: number; WALK: number; TAKE: number; PUSH: number; SET: number; LIFT: number; GRAB: number; BACK: number; CYCLE: number }
/** Weg eines Müllwerkers: Beginn, seine Tonnen, Ende der letzten und Ankunft am Trittbrett. */
interface Shift { start: number; turns: Turn[]; end: number; home: number; back: Way | null }

const ramp = (t: number, a: number, b: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Stelle und Richtung auf dem Weg, `k` = Anteil 0..1. */
function along(w: Way, k: number) {
  if (!w.c) return { x: lerp(w.a.x, w.b.x, k), z: lerp(w.a.z, w.b.z, k), ry: Math.atan2(w.b.x - w.a.x, w.b.z - w.a.z) };
  const s = k * w.len, [p, q, u] = s < w.la ? [w.a, w.c, s / w.la] : [w.c, w.b, (s - w.la) / (w.len - w.la)], r1 = Math.atan2(w.c.x - w.a.x, w.c.z - w.a.z), r2 = Math.atan2(w.b.x - w.c.x, w.b.z - w.c.z);
  return { x: lerp(p.x, q.x, u), z: lerp(p.z, q.z, u), ry: r1 + angleDelta(r1, r2) * ramp(s, w.la - 0.5, w.la + 0.5) };
}

/** Hub und Kippwinkel am Lifter, `t` = Zeit im Hub (0..1): anheben, überkippen, zweimal rütteln, zurück. */
export function liftPose(t: number) {
  const up = ramp(t, 0, 0.3) * (1 - ramp(t, 0.72, 1)), tip = ramp(t, 0.18, 0.45) * (1 - ramp(t, 0.62, 0.88));
  const shake = t > 0.46 && t < 0.62 ? Math.sin((t - 0.46) * 78) * 0.09 : 0;
  return { y: up * LIFT_Y, tip: tip * TIP + shake, lid: -Math.max(0, tip * 1.9 - 0.25) - Math.abs(shake) * 2 };
}

let bodyMat: THREE.Material | null = null;
const lidMats = new Map<number, THREE.Material>();
const lidMat = (c: number) => { let m = lidMats.get(c); if (!m) lidMats.set(c, m = new THREE.MeshLambertMaterial({ vertexColors: true, color: c })); return m; };

/** Tonne mit beweglichem Deckel (Fuß im Ursprung, Griff hinten). */
export function wheelieBin(lid: number) {
  if (!bodyMat) { const m = bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true }); m.color.setScalar(1.9); } // hell wie die Straßenmöbel (`PROP_BOOST`)
  const group = new THREE.Group(), tilt = new THREE.Group(), cover = new THREE.Mesh(streetGeometry('Tonne-Deckel'), lidMat(lid));
  const body = new THREE.Mesh(streetGeometry('Tonne-Rumpf'), bodyMat);
  cover.position.set(0, 0.92, -0.3);
  body.castShadow = true; tilt.add(body, cover); group.add(tilt);
  return { group, tilt, lid: cover };
}

type Bin = ReturnType<typeof wheelieBin> & { spot: BinSpot };
const behindOf = (s: BinSpot) => ({ x: s.x - Math.sin(s.ry) * HANDLE, z: s.z - Math.cos(s.ry) * HANDLE });
interface Worker { h: Human; x: number; z: number; face: number; step: number }

export class RefuseCrew {
  private workers: Worker[];
  private bins: Bin[] = [];
  private shifts: Shift[] | null = null;
  private bits: THREE.Mesh[] = [];
  private p = 0;

  /** So viel weiter hinten liegt das Heck als beim 7,2 m langen Wagen. */
  private lang: number;

  constructor(private scene: THREE.Object3D, readonly truck: Vehicle, private ground: (x: number, z: number) => number) {
    this.lang = truck.spec.length / 2 - 3.6;
    this.workers = [0, 1].map((k) => {
      const h = ownRandom(() => createHuman({ ...LOOKS.works, ...uniformTraits(truck.x + truck.z + k * 3.7), hair: 0xd8a010, hairStyle: 3, ...truck.spec.tracht }));
      scene.add(h.group);
      return { h, x: 0, z: 0, face: truck.heading, step: 1 };
    });
    ownRandom(() => {
      const geo = new THREE.BoxGeometry(0.1, 0.07, 0.12);
      for (const c of [0xc9c2ae, 0x2a2d31, 0x8a5a2c, 0x3f7a4d, 0xb03a2a, 0xd8dadb]) for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(geo, lidMat(c)); m.visible = false; scene.add(m); this.bits.push(m); }
    });
  }

  /** Tonnen der nächsten Haltestelle (oder keine). */
  setBins(spots: readonly BinSpot[]) {
    for (const b of this.bins) this.scene.remove(b.group);
    this.p = 0; this.shifts = null;
    this.bins = spots.map((spot) => ownRandom(() => {
      const b = { ...wheelieBin(spot.lid), spot };
      b.group.position.set(spot.x, this.ground(spot.x, spot.z), spot.z); b.group.rotation.y = spot.ry;
      this.scene.add(b.group);
      return b;
    }));
  }

  /** Bauraum des Wagens (z nach vorn, vom Heck aus gemessen) → Welt. */
  private at(lx: number, z: number) { const lz = z - this.lang, s = Math.sin(this.truck.heading), c = Math.cos(this.truck.heading); return { x: this.truck.x + c * lx + s * lz, z: this.truck.z - s * lx + c * lz }; }

  /** Weg von `a` nach `b`; steht einer der beiden neben dem Wagen und der andere dahinter, geht es um die Ecke. */
  private way(a: At, b: At): Way {
    const s = Math.sin(this.truck.heading), c = Math.cos(this.truck.heading), loc = (p: At) => { const dx = p.x - this.truck.x, dz = p.z - this.truck.z; return { r: c * dx - s * dz, f: s * dx + c * dz + this.lang }; }, la = loc(a), lb = loc(b), vorn = la.f > lb.f ? la : lb, hinten = vorn === la ? lb : la, w = this.truck.spec.width / 2;
    if (vorn.f < STEP_Z - 0.1 || hinten.f > STEP_Z - 0.1 || Math.sign(vorn.r) * hinten.r > w + 0.3) return { a, b, c: null, la: 0, len: Math.hypot(a.x - b.x, a.z - b.z) };
    const e = this.at(Math.sign(vorn.r) * (w + 0.45), DOCK_Z - 0.35), l = Math.hypot(a.x - e.x, a.z - e.z); return { a, b, c: e, la: l, len: l + Math.hypot(b.x - e.x, b.z - e.z) };
  }

  /** Dauer (s) der ganzen Haltestelle vom jetzigen Stand des Wagens aus. */
  get time() { return Math.max(0, ...this.plan().map((s) => s.home)) + STEP; }

  /** Zeitplan je Müllwerker; jede Strecke bekommt die Zeit, die man zu Fuß dafür braucht. */
  private plan(): Shift[] {
    return this.shifts ??= [0, 1].map((k) => {
      const sx = k ? 1 : -1, foot = this.at(sx * 1.3, STEP_Z - 0.75), dock = this.at(sx * 0.4, DOCK_Z), start = STEP + (k ? LAG : 0);
      let t = start, from: At = foot;
      const turns = this.bins.filter((_, i) => i % 2 === k).map((b) => {
        const go = this.way(from, behindOf(b.spot)), haul = this.way(b.spot, dock), HAUL = apart(haul, BIN_V, 1.2), WALK = apart(go, WALK_V, 0.5), TAKE = WALK + 0.3, PUSH = TAKE + HAUL, SET = PUSH + 0.3, LIFT = SET + HOIST, GRAB = LIFT + 0.25, BACK = GRAB + HAUL, CYCLE = BACK + 0.25;
        const turn = { b, go, haul, t0: t, WALK, TAKE, PUSH, SET, LIFT, GRAB, BACK, CYCLE };
        t += CYCLE; from = behindOf(b.spot);
        return turn;
      });
      const back = turns.length ? this.way(from, foot) : null; return { start, turns, end: t, home: back ? t + apart(back, WALK_V, 0.4) : 0, back };
    });
  }

  /** Ein Bild: `p` = Fortschritt der Arbeit 0..1, null = Mitfahrt auf den Trittbrettern. */
  update(dt: number, p: number | null) {
    if (p === null || (p > 0 && this.p <= 0)) this.shifts = null; // Wagen steht jetzt anders als bei der letzten Planung
    const t = p === null || !this.bins.length ? null : Math.min(1, p) * this.time;
    this.p = p ?? 0;
    for (const m of this.bits) m.visible = false;
    if (t === null || t <= 0) for (const b of this.bins) this.rest(b);
    this.workers.forEach((w, k) => this.work(w, k, t, dt));
  }

  private rest(b: Bin) {
    b.group.position.set(b.spot.x, this.ground(b.spot.x, b.spot.z), b.spot.z); b.group.rotation.y = b.spot.ry;
    b.tilt.position.set(0, 0, 0); b.tilt.rotation.x = 0; b.lid.rotation.x = 0;
  }

  private work(w: Worker, k: number, t: number | null, dt: number) {
    const sx = k ? 1 : -1, shift = this.plan()[k], { turns } = shift, head = this.truck.heading, g = w.h.group, ox = w.x, oz = w.z;
    const stand = this.at(sx * STEP_X, STEP_Z), foot = this.at(sx * 1.3, STEP_Z - 0.75), lever = this.at(sx * 1.42, DOCK_Z + 0.35);
    let to = foot, face = head, step = 0, grip = 0, mode = 1, reach = 0;
    if (t === null || !turns.length) step = 1;
    else {
      const start = shift.start, turn = t < start ? undefined : turns.find((q) => t < q.t0 + q.CYCLE);
      if (t < start) step = 1 - ramp(t, start - STEP, start);
      else if (!turn) step = ramp(t, shift.home, shift.home + STEP);
      for (const q of turns) if (q !== turn) this.rest(q.b);
      if (turn) {
        const { b, go: way, haul, WALK, TAKE, PUSH, SET, LIFT, GRAB, BACK, CYCLE } = turn, u = t - turn.t0;
        const dock = this.at(sx * 0.4, DOCK_Z), hold = this.at(sx * 0.4, DOCK_Z - HANDLE);
        const out = ramp(u, TAKE, PUSH), home = ramp(u, GRAB, BACK), y = this.ground(b.spot.x, b.spot.z), yd = this.ground(dock.x, dock.z);
        let bx = b.spot.x, bz = b.spot.z, ry = b.spot.ry, by = y, tilt = 0;
        b.lid.rotation.x = 0; b.tilt.position.set(0, 0, 0);
        if (u < TAKE) { // hinter die Tonne
          const a = ramp(u, 0, WALK);
          const q = along(way, a); to = q;
          face = a < 0.85 ? q.ry : b.spot.ry; grip = ramp(u, WALK, TAKE); tilt = grip * -0.42;
        } else if (u < SET) { // vor sich her zum Heck schieben, dort zum Wagen drehen und abstellen
          const q = along(haul, out), go = q.ry; bx = q.x; bz = q.z; by = lerp(y, yd, out);
          ry = b.spot.ry + angleDelta(b.spot.ry, go) * ramp(out, 0, 0.18); ry += angleDelta(ry, head) * ramp(out, 0.78, 1);
          to = { x: bx - Math.sin(ry) * HANDLE, z: bz - Math.cos(ry) * HANDLE }; face = ry; grip = 1 - ramp(u, PUSH, SET); tilt = -0.42 * (1 - ramp(u, PUSH, SET - 0.05));
        } else if (u < LIFT) { // Lifter: Arbeiter tritt zur Seite an den Hebel
          bx = dock.x; bz = dock.z; by = yd; ry = head;
          const q = (u - SET) / (LIFT - SET), l = liftPose(q), side = ramp(u, SET, SET + 0.4) * (1 - ramp(u, LIFT - 0.4, LIFT));
          // Drehpunkt ist der Kragen der Tonne am Lifterkamm (vorn oben)
          b.tilt.rotation.x = l.tip; const py = 0.88, pz = 0.27, c = Math.cos(l.tip), s = Math.sin(l.tip);
          b.tilt.position.set(0, l.y + py - (py * c - pz * s), pz - (py * s + pz * c)); b.lid.rotation.x = l.lid;
          to = { x: lerp(hold.x, lever.x, side), z: lerp(hold.z, lever.z, side) }; face = head - sx * side * 0.9; reach = side;
          this.spill(k, q, dock, yd);
        } else { // leer zurück: Tonne hinter sich herziehen
          const q = along(haul, 1 - home); bx = q.x; bz = q.z; by = lerp(yd, y, home);
          const back = q.ry; // Vorderseite bleibt der Straße zugewandt
          ry = head + angleDelta(head, back) * ramp(home, 0, 0.2); ry += angleDelta(ry, b.spot.ry) * ramp(home, 0.75, 1);
          to = { x: bx - Math.sin(ry) * HANDLE, z: bz - Math.cos(ry) * HANDLE }; face = u < BACK ? ry + Math.PI : ry; mode = u < BACK ? -1 : 1;
          grip = ramp(u, LIFT, GRAB) * (1 - ramp(u, BACK, CYCLE)); tilt = -0.42 * grip;
        }
        b.group.position.set(bx, by, bz); b.group.rotation.y = ry;
        if (u < SET || u >= LIFT) { b.tilt.rotation.x = tilt; const wy = 0.1, wz = -0.2, c = Math.cos(tilt), s = Math.sin(tilt); b.tilt.position.set(0, wy - (wy * c - wz * s), wz - (wy * s + wz * c)); } // kippt über die Räder
      } else if (t >= start) { // fertig: vom letzten Platz zum Trittbrett
        const a = ramp(t, shift.end, shift.home), q = along(shift.back!, a);
        to = q; face = a < 0.9 ? q.ry : head;
      }
    }
    if (step > 0) { to = { x: lerp(foot.x, stand.x, step), z: lerp(foot.z, stand.z, step) }; face = head; }
    w.x = to.x; w.z = to.z; w.step = step;
    const v = step >= 1 ? 0 : Math.min(5, Math.hypot(w.x - ox, w.z - oz) / Math.max(dt, 1e-3));
    w.face += angleDelta(w.face, face) * (step >= 1 ? 1 : Math.min(1, dt * 12));
    g.position.set(w.x, lerp(this.ground(w.x, w.z), this.truck.group.position.y + STEP_Y, step), w.z); g.rotation.y = w.face;
    w.h.grip(step >= 0.6 ? 1 : grip, step >= 0.6 ? 0 : mode); // auf dem Trittbrett am Haltegriff
    w.h.animate(dt > 0 ? v : 0, dt);
    if (reach > 0.01) for (const [n, x] of [[`arm${k ? 'L' : 'R'}`, -1.25], [`elbow${k ? 'L' : 'R'}`, -0.35]] as const) { const o = g.getObjectByName(n); if (o) o.rotation.x += (x - o.rotation.x) * reach; }
  }

  /** Abfall fällt aus der gekippten Tonne in die Schüttung. */
  private spill(k: number, q: number, dock: { x: number; z: number }, y: number) {
    const f = Math.sin(this.truck.heading), c = Math.cos(this.truck.heading);
    for (let n = 0; n < 6; n++) {
      const m = this.bits[k * 6 + n], a = (q - 0.38 - n * 0.025) / 0.16;
      if (!(m.visible = a > 0 && a < 1)) continue;
      const fwd = 0.55 + a * 0.35 + (n % 3) * 0.06, side = ((n * 37) % 11) / 11 - 0.5;
      m.position.set(dock.x + f * fwd + c * side * 0.4, y + 1.95 - a * a * 0.75, dock.z + c * fwd - f * side * 0.4);
      m.rotation.set(a * 5 + n, n * 1.3, a * 3);
    }
  }

  /** Ferne Fassung der Müllwerker (ein Zeichenaufruf je Figur). */
  far(on: boolean) { for (const w of this.workers) w.h.setFar(on); }

  /** Zustand für Tests und Debug. */
  get state() { return { p: this.p, workers: this.workers.map((w) => ({ x: w.x, z: w.z, step: w.step })), bins: this.bins.map((b) => ({ x: b.group.position.x, z: b.group.position.z, y: b.tilt.position.y, tip: b.tilt.rotation.x })) }; }

  end() {
    for (const w of this.workers) this.scene.remove(w.h.group);
    for (const b of this.bins) this.scene.remove(b.group);
    for (const m of this.bits) this.scene.remove(m);
    this.workers = []; this.bins = []; this.bits = [];
  }
}

/** Reichweite um den Spieler, in der KI-Müllwagen eine Mannschaft bekommen; Pause, bis dieselbe Reihe wieder dran ist (s). */
export const CREW_REACH = 95, CREW_DROP = 130, AGAIN = 300;
/** Fahrer eines Müllwagens: hält, solange `yieldT` läuft. */
export interface RefuseTruck { readonly vehicle: Vehicle; yieldT: number }
/** Tonnenreihe am Gehweg; `lids` = Deckelfarben (Standard: eine Tonne je Sorte). */
interface BinRow { x: number; z: number; ry: number; lids?: readonly number[] }
interface BinStreet { furnitureNear(x: number, z: number, r: number, model: 'Muelltonnen'): readonly BinRow[]; lendFurniture(x: number, z: number): (() => void) | null }
interface Round { ai: RefuseTruck; crew: RefuseCrew; job: { x: number; z: number; ry: number; lids: readonly number[]; t: number; wait: number; back: (() => void) | null } | null }

/** Müllwagen im Verkehr leeren die Tonnenreihen am Gehweg, an denen sie vorbeikommen. */
export class RefuseRounds {
  rounds: Round[] = [];
  private done = new Map<string, number>();
  private clock = 0;
  private lookT = 0;
  constructor(private scene: THREE.Object3D, private ground: (x: number, z: number) => number) {}

  update(dt: number, px: number, pz: number, trucks: readonly RefuseTruck[], city: BinStreet) {
    this.clock += dt;
    this.lookT -= dt;
    const look = this.lookT <= 0;
    if (look) {
      this.lookT = 0.4;
      for (const ai of trucks) if (this.rounds.length < 2 && !ai.vehicle.wrecked && !this.rounds.some((r) => r.ai === ai) && Math.hypot(ai.vehicle.x - px, ai.vehicle.z - pz) < CREW_REACH) this.rounds.push({ ai, crew: new RefuseCrew(this.scene, ai.vehicle, this.ground), job: null });
    }
    for (let i = this.rounds.length - 1; i >= 0; i--) {
      const r = this.rounds[i], v = r.ai.vehicle;
      if (v.wrecked || !trucks.includes(r.ai) || Math.hypot(v.x - px, v.z - pz) > CREW_DROP) { r.job?.back?.(); r.crew.end(); this.rounds.splice(i, 1); continue; }
      r.crew.far(Math.hypot(v.x - px, v.z - pz) > FIGURE_FAR + 6);
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      const local = (x: number, z: number) => ({ f: (x - v.x) * s + (z - v.z) * c, r: -(x - v.x) * c + (z - v.z) * s }); // nach vorn, nach rechts
      if (!r.job && look && v.speed > 2) {
        const hit = city.furnitureNear(v.x + s * 14, v.z + c * 14, 16, 'Muelltonnen').find((f) => { const q = local(f.x, f.z); return q.f > 1 && q.f < 26 && q.r > 1.7 && q.r < 8 && (this.done.get(`${f.x},${f.z}`) ?? 0) < this.clock; });
        if (hit) { r.job = { x: hit.x, z: hit.z, ry: hit.ry, lids: hit.lids ?? LID_COLORS, t: -1, wait: 0, back: null }; this.done.set(`${hit.x},${hit.z}`, this.clock + AGAIN); }
      }
      const j = r.job;
      if (!j) { r.crew.update(dt, null); continue; }
      const d = local(j.x, j.z).f + 2.6 + v.spec.length / 2; // Heck kurz vor der Reihe zum Stehen bringen
      if (j.t < 0) { // heranfahren
        j.wait += dt;
        if (d < (v.speed * v.speed) / 9 + 0.6) r.ai.yieldT = Math.max(r.ai.yieldT, 0.5); else if (v.speed < 0.3) r.ai.yieldT = 0; // zu früh gehalten: noch ein Stück vor
        if (v.speed < 0.3 && Math.abs(d) < (j.wait > 9 ? 7 : 1.5)) {
          j.back = city.lendFurniture(j.x, j.z);
          if (j.back) { j.t = 0; const cs = Math.cos(j.ry), sn = Math.sin(j.ry); r.crew.setBins(j.lids.map((lid, k) => { const o = (k - (j.lids.length - 1) / 2) * 0.66; return { x: j.x + cs * o, z: j.z - sn * o, ry: j.ry, lid }; })); } else r.job = null;
        } else if (j.wait > 18 || d < -7) r.job = null;
        r.crew.update(dt, null);
        continue;
      }
      r.ai.yieldT = Math.max(r.ai.yieldT, 0.5);
      const all = r.crew.time;
      if (v.speed < 0.6) j.t += dt; // nur im Stand weiterarbeiten
      r.crew.update(dt, j.t / all);
      if (j.t >= all) { r.crew.setBins([]); j.back?.(); r.job = null; r.ai.yieldT = 0; }
    }
  }

  clear() { for (const r of this.rounds) { r.job?.back?.(); r.crew.end(); } this.rounds = []; }
}
