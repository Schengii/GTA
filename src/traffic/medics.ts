import { rideHome, stationRuns } from './stationRuns';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight, EMS_LOTS } from '../world/city';
import type { Ped, PedestrianManager } from '../npc/pedestrians';
import type { Human } from '../npc/human';
import { driveRoute as driveTo, leaveSlow } from './autodrive';
import { spawnOnRoad, type Responder } from './responder';
import { kraefteHier } from '../npc/ortsKraefte';
import { Bay, StretcherCrew, type CrewBox, type CrewPatient } from './stretcher';
export { BRIBE, BRIBE_AMMO } from './hospitalTerms';

/** Sekunden zwischen Notruf und Abfahrt des Rettungswagens. */
export const DISPATCH_DELAY = 4;
/** Bei gefundenen Toten fährt der Rettungswagen später los: Die Polizei ist zuerst am Ort. */
export const DEAD_DELAY = 20;
/** Gefallene Beamte holt der Rettungswagen sofort: Kollegen rufen ihn im selben Moment. */
export const OFFICER_DELAY = 1.5;
/** Bei einem Großeinsatz (ab `MANY` Opfern) warten auch Tote nicht mehr so lange. */
export const MANY = 4, MANY_DEAD_DELAY = 8;
/** Höchstzahl der Einsätze, die gerade anfahren oder arbeiten: üblich, ab `MANY` und ab 7 Opfern; dazu alle Wagen auf der Rückfahrt bis `MAX_VANS`. */
export const LIMITS = [3, 4, 5] as const, MAX_VANS = 8;
/** Längste Zeit am Ort (s) für das erste und für jedes weitere Opfer, danach wird abgebrochen. */
export const CREW_LIMIT = 120, CREW_MORE = 80;
/** So weit (m) holt ein Trupp vom Wagen aus weitere Opfer. */
export const GROUP_R = 45, /** Umkreis (m) um den haltenden Wagen, in dem er einem anderen das dringendere Opfer abnimmt. */ SWAP_R = 26;
/** Zwei Wagen zur selben Stelle (`STAGGER_R` m) fahren mit diesem Abstand (s) los. */
export const STAGGER_R = 30, STAGGER_T = 5;
/** Plätze: Rettungswagen (Trage und Bank), Großraum-Rettungswagen (zwei Trupps, Liegeplätze in Etagen). */
export const CAPACITY = 2, BIG_CAPACITY = 6;

/** Höchstzahl wartender Patienten je Krankenhaus und Sekunden, nach denen ein Patient entlassen wird. */
export const MAX_PATIENTS = 3, PATIENT_STAY = 300;
export interface Patient { hx: number; hz: number; age: number }

/** Was der Rettungsdienst aufnimmt: Passant (`Ped`) oder gefallener Beamter (`Officer`). */
export interface Body { x: number; z: number; hp: number; human: Human; taken?: boolean; /** `false`: Die Trage ist noch unterwegs, ein Ersthelfer macht weiter (`npc/firstAid.ts`). */ relieved?: boolean; called?: boolean; injured?: boolean }
type Phase = 'wait' | 'drive' | 'crew' | 'transport' | 'leave';
export interface MedicIncident {
  hadPatient: boolean; ped: Body; officer?: boolean; phase: Phase; t: number; amb: Responder | null;
  /** Trupps mit Trage; `crew` ist der erste, der Großraumwagen hat zwei. */
  crew: StretcherCrew | null; crews: StretcherCrew[];
  /** Nur Tote: Tuch statt Versorgung, kein Krankenhaus; `quiet`: ohne Blaulicht (nicht bei gefallenen Beamten). */
  dead: boolean; quiet: boolean;
  big: boolean;
  /** Weitere Opfer, die dieser Wagen mitnehmen soll, und alle, die seine Trupps schon übernommen haben. */
  queue: Body[]; mine: Map<CrewPatient, Body>;
  /** Eingeladene Verletzte (kommen ins Krankenhaus). */
  rescued?: number;
  /** Sekunden, die der Wagen bei der Anfahrt schon steht. */
  still: number;
}

export interface MedicHooks {
  /** Krankenhäuser im Umkreis (Mittelpunkt). */
  hospitals: (x: number, z: number, r: number) => { x: number; z: number }[];
  /** Gefallene Beamte (liegend, tot) und Entfernen nach dem Einladen. */
  fallen?: { list: () => Body[]; remove: (b: Body) => void };
}

/**
 * Rettungsdienst: Schwer verletzte Passanten bleiben liegen. Ein Rettungswagen fährt mit Blaulicht hin, zwei Sanitäter holen
 * die Trage, versorgen den Verletzten kniend, heben ihn um und laden ihn ein (`StretcherCrew`, wie am Wrack). Der Wagen bringt
 * ihn ins nächste Krankenhaus, dort wartet er als Patient (Mitnahme nur gegen Bestechung). Tote holt der Rettungswagen ebenfalls,
 * sobald ein Zeuge sie gefunden hat (`Ped.called`): nach `DEAD_DELAY`, ohne Blaulicht, die Sanitäter decken sie zu und fahren weg.
 * Reihenfolge: Verletzte, gefallene Beamte, Tote. Jeder Wagen nimmt bis zu zwei Opfer aus dem Umkreis mit; liegen vier oder mehr
 * beieinander, kommt der Großraum-Rettungswagen mit zwei Trupps und sechs Plätzen.
 */
export class MedicService {
  readonly incidents: MedicIncident[] = [];
  readonly patients: Patient[] = [];
  private scanT = 0;
  private flash = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private peds: PedestrianManager, private hooks: MedicHooks) {}

  /** Rettungswagen im Einsatz (blinken, Sirene). */
  get vehiclesActive(): Vehicle[] { return this.incidents.filter((i) => i.amb && i.phase !== 'wait' && !i.quiet).map((i) => i.amb!.v); }
  /** Alle Rettungswagen im Einsatz, auch ohne Blaulicht (Kollision, Minikarte). */
  get vehiclesAll(): Vehicle[] { return this.incidents.filter((i) => i.amb).map((i) => i.amb!.v); }

  /** Patienten, die in diesem Krankenhaus (Eingang nahe x, z) liegen. */
  patientsAt(x: number, z: number, r = 60) { return this.patients.filter((p) => Math.hypot(p.hx - x, p.hz - z) < r); }
  takePatient(x: number, z: number, r = 60): boolean {
    const i = this.patients.findIndex((p) => Math.hypot(p.hx - x, p.hz - z) < r);
    if (i < 0) return false;
    this.patients.splice(i, 1);
    return true;
  }

  private flashLights(v: Vehicle, off = false) {
    const b = v.beacon;
    if (!b) return;
    if (off) { b.red.color.setHex(0x400000); b.blue.color.setHex(0x000a40); return; }
    const on = Math.sin(this.flash * 12) > 0;
    b.red.color.setHex(on ? 0xff3020 : 0x400000);
    b.blue.color.setHex(on ? 0x000a40 : 0x3a6bff);
  }

  /** Trupps auflösen: Eingeladene verschwinden aus dem Spiel, alle übrigen bleiben liegen und werden wieder frei. Liefert die Zahl der eingeladenen Verletzten. */
  private settle(inc: MedicIncident): number {
    let alive = 0;
    for (const c of inc.crews) {
      c.dispose();
      for (const p of c.loaded) { const b = inc.mine.get(p); if (!b) continue; inc.mine.delete(p); if (!p.dead) alive++; this.remove(b); inc.hadPatient = true; }
    }
    for (const b of inc.mine.values()) b.taken = false;
    inc.mine.clear(); inc.crews = []; inc.crew = null; inc.queue = [];
    return alive;
  }
  private remove(b: Body) { if (this.peds.peds.includes(b as Ped)) this.peds.removePed(b as Ped); else this.hooks.fallen?.remove(b); }

  /** Einsatz beenden: Besatzung aus der Szene, Wagen entfernen; ein nicht eingeladener Verletzter bleibt liegen. */
  private finish(i: number) {
    const inc = this.incidents[i];
    this.settle(inc);
    if (inc.amb) {
      this.scene.remove(inc.amb.v.group);
      const k = this.vehicles.indexOf(inc.amb.v);
      if (k >= 0) this.vehicles.splice(k, 1);
    }
    this.incidents.splice(i, 1);
  }

  /** Spieler übernimmt den Rettungswagen (oder der Wagen ist zerstört): Einsatz endet, das Fahrzeug bleibt. */
  release(v: Vehicle): boolean {
    const i = this.incidents.findIndex((n) => n.amb?.v === v);
    if (i < 0) return false;
    v.aiControlled = false; v.disposable = false; v.anchored = false;
    this.settle(this.incidents[i]);
    this.incidents.splice(i, 1);
    return true;
  }

  private exists(b: Body): boolean { return this.peds.peds.includes(b as Ped) || (this.hooks.fallen?.list().includes(b) ?? false); }

  /** Alle, die auf Abholung warten (niemand kümmert sich schon um sie), Dringendste zuerst: Verletzte, Beamte, Tote, dann nach Entfernung zum Spieler. */
  private waiting(px: number, pz: number): { b: Body; officer: boolean; rank: number }[] {
    const out: { b: Body; officer: boolean; rank: number; d: number }[] = [], busy = new Set(this.incidents.flatMap((n) => (n.phase === 'transport' || n.phase === 'leave' ? [] : [n.ped, ...n.queue])));
    const add = (b: Body, officer: boolean, rank: number) => { const d = Math.hypot(b.x - px, b.z - pz); if (!b.taken && !busy.has(b) && d <= 220) out.push({ b, officer, rank, d }); };
    for (const p of this.peds.peds) if (p.state === 'down' && (p.hp <= 0 ? p.called : p.injured)) add(p, false, p.hp <= 0 ? 2 : 0); // Tote erst, wenn ein Zeuge sie gefunden hat
    for (const o of this.hooks.fallen?.list() ?? []) add(o, true, 1);
    return out.sort((a, b) => a.rank - b.rank || a.d - b.d);
  }

  /**
   * Neue Einsätze: Die Opfer werden der Dringlichkeit nach reihum auf die freien Trupps verteilt (so liegt kein Beamter als Zweiter
   * auf der Liste, solange noch ein Trupp frei ist). Wer einen Wagen teilt, liegt höchstens `GROUP_R` m auseinander.
   */
  private scan(px: number, pz: number) {
    const list = this.waiting(px, pz), working = this.incidents.filter((n) => n.phase !== 'transport' && n.phase !== 'leave');
    const total = list.length + working.reduce((s, n) => s + 1 + n.queue.length, 0), limit = LIMITS[total >= 7 ? 2 : total >= MANY ? 1 : 0];
    const slots = Math.min(limit - working.length, MAX_VANS - this.incidents.length, list.length);
    if (slots <= 0) return;
    const dist = (a: Body, b: Body) => Math.hypot(a.x - b.x, a.z - b.z);
    const big = !working.some((n) => n.big) && list.filter((o) => dist(o.b, list[0].b) < GROUP_R).length >= MANY;
    const vans: (typeof list)[] = Array.from({ length: slots }, () => []), teams = [...(big ? [0] : []), ...vans.keys()].slice(0, Math.max(slots, Math.min(list.length, slots + (big ? 1 : 0))));
    list.forEach((o, i) => {
      for (let k = 0; k < teams.length; k++) {
        const n = teams[(i + k) % teams.length], van = vans[n];
        if (van.length < (big && n === 0 ? BIG_CAPACITY : CAPACITY) && (!van.length || dist(van[0].b, o.b) < GROUP_R)) { van.push(o); return; }
      }
    });
    vans.forEach((van, n) => {
      if (!van.length) return;
      const [p, ...rest] = van, dead = p.b.hp <= 0, quiet = van.every((o) => o.b.hp <= 0 && !o.officer);
      this.incidents.push({ hadPatient: false, ped: p.b, officer: p.officer, phase: 'wait', t: total >= MANY && quiet ? DEAD_DELAY - MANY_DEAD_DELAY : 0, amb: null, crew: null, crews: [], dead, quiet, big: big && n === 0, queue: rest.map((o) => o.b), mine: new Map(), still: 0 });
    });
  }

  /** Nächstes Opfer für einen Trupp dieses Wagens: erst die zugeteilten, dann andere in der Nähe. */
  private more(inc: MedicIncident, px: number, pz: number): CrewPatient | null {
    const v = inc.amb!.v, dist = (b: Body) => Math.hypot(b.x - v.x, b.z - v.z);
    if (inc.mine.size >= (inc.big ? BIG_CAPACITY : CAPACITY)) return null;
    inc.queue = inc.queue.filter((b) => this.exists(b) && !b.taken && dist(b) < GROUP_R * 1.5);
    const b = inc.queue.shift() ?? this.waiting(px, pz).find((o) => dist(o.b) < GROUP_R)?.b;
    return b ? this.claim(inc, this.swap(inc, b)) : null;
  }
  /** Dringlichkeit: Verletzte, gefallene Beamte, übrige Tote. */
  private rank(b: Body) { return b.hp > 0 ? 0 : this.hooks.fallen?.list().includes(b) ? 1 : 2; }
  /**
   * Wer zuerst da ist, nimmt den Dringendsten: Liegt in der Nähe jemand mit höherem Rang, dessen Wagen noch unterwegs ist, tauschen
   * die beiden Wagen ihre Opfer (sonst wartet der Verletzte auf den langsameren Großraumwagen, während nebenan ein Toter geholt wird).
   */
  private swap(inc: MedicIncident, b: Body): Body {
    const v = inc.amb!.v;
    let best = b, from: MedicIncident | null = null;
    for (const n of this.incidents) {
      if (n === inc || (n.phase !== 'wait' && n.phase !== 'drive')) continue;
      for (const o of [n.ped, ...n.queue]) if (!o.taken && this.exists(o) && this.rank(o) < this.rank(best) && Math.hypot(o.x - v.x, o.z - v.z) < SWAP_R) { best = o; from = n; }
    }
    if (!from) return b;
    if (from.ped === best) { from.ped = b; from.officer = this.rank(b) === 1; from.dead = b.hp <= 0; } else from.queue = from.queue.map((o) => (o === best ? b : o));
    return best;
  }
  private claim(inc: MedicIncident, b: Body): CrewPatient {
    b.relieved = false;
    b.taken = true; // die übrige Logik lässt das Opfer jetzt in Ruhe, die Sanitäter bewegen es
    const p: CrewPatient = { h: b.human, x: b.x, z: b.z, dead: b.hp <= 0 };
    inc.mine.set(p, b);
    return p;
  }

  private arrive(inc: MedicIncident, px: number, pz: number) {
    const v = inc.amb!.v, bay = new Bay(v, inc.big ? 2 : 1), more = () => this.more(inc, px, pz);
    inc.phase = 'crew'; inc.t = 0;
    v.anchored = true; v.vx = 0; v.vz = 0; // steht fest, andere Einsatzwagen schieben ihn nicht weg
    const ground = (x: number, z: number) => groundHeight(x, z);
    inc.ped = this.swap(inc, inc.ped); inc.dead = inc.ped.hp <= 0; inc.officer = this.rank(inc.ped) === 1;
    const first = this.claim(inc, inc.ped), second = inc.big ? more() : null;
    for (const [team, p] of [first, second].entries()) {
      if (!p) continue;
      const boxes = () => [...this.boxesNear(v.x, v.z, v), ...inc.crews.filter((c) => c !== crew && c.stretcher.visible).map((c) => ({ x: c.stretcher.position.x, z: c.stretcher.position.z, heading: c.stretcher.rotation.y, hl: 1.2, hw: 0.4 }))];
      const crew: StretcherCrew = new StretcherCrew(this.scene, v, p, ground, boxes, undefined, { more, bay, team: team as 0 | 1 });
      inc.crews.push(crew);
    }
    inc.crew = inc.crews[0];
  }

  /** Andere Fahrzeuge um den Einsatzort: die Trage wird um sie herumgeschoben. */
  private boxesNear(x: number, z: number, own: Vehicle): CrewBox[] {
    const out: CrewBox[] = [];
    for (const v of this.vehicles) if (v !== own && Math.hypot(v.x - x, v.z - z) < GROUP_R) out.push({ x: v.x, z: v.z, heading: v.heading, hl: v.spec.length / 2, hw: v.spec.width / 2 });
    return out;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.patients.length - 1; i >= 0; i--) { this.patients[i].age += dt; if (this.patients[i].age > PATIENT_STAY) this.patients.splice(i, 1); } // entlassen
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 1;
      this.scan(px, pz);
    }
    for (let i = this.incidents.length - 1; i >= 0; i--) {
      const inc = this.incidents[i], p = inc.ped;
      inc.t += dt;
      const gone = !this.exists(p);
      if (inc.amb && (inc.amb.v.wrecked || !this.vehicles.includes(inc.amb.v))) { this.release(inc.amb.v); continue; } // zerstört: die Opfer bekommen einen neuen Wagen
      if (inc.amb && Math.hypot(inc.amb.v.x - px, inc.amb.v.z - pz) > 420) { this.finish(i); continue; }
      if (inc.phase === 'wait') {
        if (gone) { this.incidents.splice(i, 1); continue; }
        const busy = this.incidents.some((n) => n !== inc && n.phase === 'drive' && n.t < STAGGER_T && Math.hypot(n.ped.x - p.x, n.ped.z - p.z) < STAGGER_R); // nicht zwei Wagen im selben Augenblick zur selben Stelle
        if (inc.t > (inc.officer ? OFFICER_DELAY : inc.quiet ? DEAD_DELAY : DISPATCH_DELAY) && !busy) {
          const spec = inc.big ? VEHICLE_SPECS.bigAmbulance : VEHICLE_SPECS.ambulance;
          inc.amb = stationRuns.current?.depart(spec, p.x, p.z) ?? spawnOnRoad(this.scene, this.vehicles, spec, p.x, p.z, px, pz, EMS_LOTS);
          if (inc.amb) { inc.phase = 'drive'; inc.t = 0; }
        }
      } else if (inc.phase === 'drive' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v, inc.quiet);
        // Ziel ist das vorderste Opfer der Gruppe, der Wagen hält eine Trage weit davor (nie zwischen oder auf den Liegenden)
        const near = inc.queue.reduce<Body>((a, b) => (Math.hypot(b.x - v.x, b.z - v.z) < Math.hypot(a.x - v.x, a.z - v.z) ? b : a), p), warten = kraefteHier(near.x, near.z)?.bereitstellung(inc, near.x, near.z) ?? 0, stop = 5.6 + v.spec.length / 2 + warten;
        if (warten) inc.t = Math.min(inc.t, 60); // Bereitstellung: Erst wenn die Polizei die Stelle freigibt, fährt er vor
        const d = driveTo(v, r, near.x, near.z, stop, dt, world, this.vehicles);
        inc.still = v.speed < 0.8 ? inc.still + dt : 0;
        if (gone) { // Hauptopfer weg: das nächste zugeteilte übernimmt seinen Platz
          const b = inc.queue.find((q) => this.exists(q) && !q.taken);
          if (!b) { inc.phase = 'leave'; inc.t = 0; continue; }
          inc.ped = b; inc.queue = inc.queue.filter((q) => q !== b); continue;
        }
        if (p.hp <= 0) inc.dead = true; // inzwischen gestorben: der Wagen holt ihn trotzdem
        // steht er hinter anderen Einsatzwagen fest, laufen die Sanitäter das letzte Stück
        if (!warten && ((d < stop + 2.5 && v.speed < 1.5) || (d < 24 && inc.still > 2.5) || inc.t > 100)) this.arrive(inc, px, pz);
      } else if (inc.phase === 'crew' && inc.amb && inc.crews.length) {
        const v = inc.amb.v;
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.flashLights(v, inc.quiet);
        let busy = false;
        for (const c of inc.crews) {
          if (!c.update(dt)) busy = true;
          const b = c.reached && c.current ? inc.mine.get(c.current) : undefined;
          if (b) b.relieved = true;
        }
        if (!busy || inc.t > CREW_LIMIT + CREW_MORE * (inc.mine.size - 1)) {
          const alive = this.settle(inc);
          inc.dead = alive === 0; v.anchored = false; inc.rescued = alive;
          inc.phase = inc.dead ? 'leave' : 'transport'; inc.t = 0; // Tote kommen nicht ins Krankenhaus
        }
      } else if (inc.phase === 'transport' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v);
        const h = this.hooks.hospitals(v.x, v.z, 900).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
        if (!h) { inc.phase = 'leave'; inc.t = 0; continue; }
        const d = driveTo(v, r, h.x, h.z, 32, dt, world, this.vehicles);
        leaveSlow(v, p.x, p.z); // langsam vom Unfallort weg
        if ((d < 34 && v.speed < 2) || inc.t > 150) { for (let k = 0; k < (inc.rescued ?? 1); k++) if (this.patientsAt(h.x, h.z).length < MAX_PATIENTS) this.patients.push({ hx: h.x, hz: h.z, age: 0 }); inc.phase = 'leave'; inc.t = 0; }
      } else if (inc.phase === 'leave' && inc.amb) {
        const r = inc.amb, v = r.v;
        this.flashLights(v, inc.quiet || r.quiet);
        const d = driveTo(v, r, r.origin.x, r.origin.z, 4, dt, world, this.vehicles);
        leaveSlow(v, p.x, p.z);
        const home = rideHome(r, d, inc.t, px, pz);
        if (home === 'taken') { inc.amb = null; this.finish(i); } // ab hier fährt er in die Wache
        else if (home === 'gone') this.finish(i);
      } else if (!inc.amb) this.incidents.splice(i, 1);
    }
  }
}
