import * as THREE from 'three';
import { CELL, CHUNK_SIZE } from '../world/city';
import { isCityChunk } from '../world/terrain';
import { crossingAt } from '../world/rail';
import { tramArc, tramComing } from '../world/tramRoute';
import { BusService } from './busService';
import { ZobTerminal, type ZobRun } from './zobTerminal';
import { ZOB_ARC_X, ZOB_LANE_Z, ZOB_TAKE_X } from './zobPaths';
import type { BusLine } from './busLines';
import { DWELL_NOM, loopArc, loopPoint, nominalState, V_NOM } from './busLines';
import type { ChunkManager } from '../world/chunkManager';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { POLICE_SPEC } from '../npc/police';

/** Geldtransporter: gepanzerter Kastenwagen, fährt zwischen den Banken (Streife fährt dahinter). */
export const BANKVAN_SPEC: VehicleSpec = { ...VEHICLE_SPECS.van, name: 'Geldtransporter', color: 0x2f5a3a, fixedColor: true, tough: 0.5, fragile: 0.5, maxSpeed: 26 };
/** Schmucktransporter: weißer, gepanzerter Kastenwagen mit Goldstreifen, fährt zwischen den Juwelieren (Streife folgt). */
export const JEWELVAN_SPEC: VehicleSpec = { ...VEHICLE_SPECS.van, name: 'Schmucktransporter', color: 0xe9e4d8, fixedColor: true, tough: 0.5, fragile: 0.5, maxSpeed: 26 };
/** Geld- und Schmucktransporter lassen sich nach einem Unfall ausrauben. */
export const isCashVan = (spec: VehicleSpec) => spec === BANKVAN_SPEC || spec === JEWELVAN_SPEC;
import { DIRS, ROAD_CENTER, TrafficAI, canApproach, intersectionCenter, laneTo, roadClosure, type Pt } from './trafficAI';

/** So viele Linienbusse sind höchstens gleichzeitig unterwegs. */
const LINE_BUS_MAX = 12;
/** Linienbus steht so lange (s) still, dann wird er außer Sicht abgeräumt. */
const IDLE_REMOVE = 30;

const COLORS = [0x2f6fb5, 0x3c8d4f, 0xe2b93b, 0xcfcfcf, 0x222222, 0x8a4fb0, 0xc9302c, 0x6e7a85, 0xe07a2f];
const S = VEHICLE_SPECS;
/** Verkehrsmix (gewichtet durch Wiederholung): Taxis häufig, Busse und Motorräder selten. */
const SPECS: VehicleSpec[] = [S.sedan, S.sedan, S.hatch, S.hatch, S.wagon, S.suv, S.suv, S.pickup, S.sport, S.van, S.taxi, S.taxi, S.bike, S.garbage, S.ambulance, S.muscle, S.cabrio, S.cabrio, S.limo, S.truck, S.truck, S.firetruck, S.camper];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Verwaltet KI-Autos rund um den Spieler. `vehicles` ist die gemeinsame Fahrzeugliste des Spiels. */
/**
 * Anteil und Höchstzahl der Streifenwagen unter neu erzeugten Autos. `night` (0 Tag … 1 Nacht) hebt beides an:
 * nachts fahren etwa doppelt so viele Streifen (Grundwert 2 → 4, an Banken und Wachen 4 → 6).
 */
export function patrolPlan(night: number, hot: boolean): { chance: number; max: number } {
  const n = Math.min(1, Math.max(0, night));
  return hot ? { chance: 0.3 + 0.15 * n, max: 5 + Math.round(2 * n) } : { chance: 0.12 + 0.1 * n, max: 3 + Math.round(2 * n) }; // mehr Streifen: sie sind (mit den Kameras) die Augen der Polizei
}

/**
 * Muss der Wagen `v` (Fahrtrichtung `d`) dem Einsatzwagen `e` Platz machen? Nur, wenn dieser auf derselben Straße herankommt oder auf der
 * Querstraße kurz vor derselben Kreuzung ist; ein Blaulicht, das sich entfernt oder eine Straße weiter fährt, hält niemanden auf.
 */
export function mustClear(v: { x: number; z: number }, d: { dx: number; dz: number }, e: { x: number; z: number; vx: number; vz: number; speed: number }): boolean {
  const dx = v.x - e.x, dz = v.z - e.z, dist = Math.hypot(dx, dz);
  if (e.speed < 3 || dist > Math.max(45, e.speed * 3)) return false; // schnelle Einsatzwagen hört man früher: sonst reicht die Zeit zum Ausweichen nicht
  const along = Math.abs(dx * d.dx + dz * d.dz), across = Math.abs(dx * d.dz - dz * d.dx);
  const closing = (e.vx * dx + e.vz * dz) / Math.max(1, dist);
  if (closing < 0.5 && dist > 9) return false;
  return across < 9 || along < 30; // gleiche Straße, sonst nur nahe der Kreuzung
}

export class TrafficManager {
  /** Dunkelheit 0..1 aus dem Tag-Nacht-Wechsel (main.ts), für die Zahl der Streifen. */
  night = 0;
  /** Chance auf einen Schmucktransporter je Einsatz nahe Juwelieren (Inhaber: seltener, gameplay/business.ts). */
  jewelChance = 0.12;
  private ais: TrafficAI[] = [];
  private spawnTimer = 0;
  /** Spielzeit in Sekunden, treibt die Ampelphasen. */
  time = 0;

  /** Orte mit erhöhter Polizeipräsenz und Geldtransportern (Banken, Wachen), setzt main.ts. */
  hotspots: () => { x: number; z: number; bank?: boolean; jewel?: boolean }[] = () => [];
  /** Streife, die dem Geldtransporter folgt: Kreuzung, Richtung und Abstand. */
  private escort: { c: Pt; d: { dx: number; dz: number }; back: number } | null = null;

  /** @param target Zielzahl der KI-Autos (main.ts passt sie über gameplay/crowd.ts an die Tageszeit an) */
  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], public target = 14) {}

  /** Aktive Geldtransporter. */
  get vans() { return this.ais.filter((a) => isCashVan(a.vehicle.spec)).map((a) => a.vehicle); }

  get count() { return this.ais.length; }
  /** Davon Linienbusse nach Fahrplan (zählen nicht zur Zielzahl der Autos). */
  get lineBuses() { return this.ais.filter((a) => a.run).length + this.zob.runs.length; }

  /** Fahrzeuge der KI-Wagen (für Ereignisse wie Unfälle). */
  get aiVehicles() { return this.ais.map((a) => a.vehicle); }

  /** Alle Linienbusse mit Fahrplan: fahrende und die am Busbahnhof (für Tafeln und Fahrgäste, wie `TrafficAI`). */
  get lineRunners(): TrafficAI[] { return [...this.ais.filter((a) => a.run), ...(this.zob.runs as unknown as TrafficAI[])]; }
  /** Linienbusse (für Fahrgäste an den Haltestellen). */
  get taxis() { return this.ais.filter((a) => a.vehicle.spec.name === S.taxi.name); }
  get buses() { return this.ais.filter((a) => a.vehicle.spec.kind === 'bus'); }

  /** Spieler übernimmt ein Auto: KI endet, das Auto bleibt als normales Fahrzeug bestehen. */
  release(v: Vehicle) {
    const i = this.ais.findIndex((a) => a.vehicle === v);
    if (i >= 0) this.ais.splice(i, 1);
    v.aiControlled = false;
    v.disposable = true;
  }

  /** Busse halten an Haltestellen auf ihrer Spur: nächste Haltestelle voraus bestimmen. */
  private updateBusStop(ai: TrafficAI, world: ChunkManager | null) {
    if (!world || ai.vehicle.spec.kind !== 'bus' || ai.dwell > 0) return;
    const v = ai.vehicle, d = ai.dir;
    let best: number | null = null;
    for (const s of world.busStopsNear(v.x, v.z, 60)) {
      if (s.dx !== d.dx || s.dz !== d.dz) continue;
      const dx = s.x - v.x, dz = s.z - v.z;
      const ahead = dx * d.dx + dz * d.dz, lat = Math.abs(dx * d.dz - dz * d.dx);
      if (lat > 5 || ahead < -2 || ahead > 45) continue; // lange Busse pendeln nach der Kurve in der Spur: bis 5 m Abstand gilt die Haltestelle noch
      if (best === null || ahead < best) best = ahead;
    }
    if (best === null) ai.served = false; // Haltestelle passiert: nächste darf bedient werden
    ai.stopAhead = ai.served ? null : best;
  }

  /**
   * Linienbus am Fahrplan halten: Liegt er vor dem Soll, fährt er langsamer und steht länger an der Haltestelle, liegt er
   * dahinter, fährt er etwas schneller und hält kürzer. So bleibt der Abstand zwischen den Bussen gleichmäßig. Ein Bus, der
   * außer Sicht weit vom Soll abweicht, verschwindet und kommt an seiner Soll-Stelle neu (`spawnLineBus`).
   */
  private regulate(ai: TrafficAI, px: number, pz: number, dt: number): boolean {
    const run = ai.run, line = run && this.busService.lines.get(run.key);
    if (!run || !line) return false;
    const v = ai.vehicle, len = line.length;
    const err = ((((loopArc(line.loop, v.x, v.z).s - nominalState(line, run.b, this.time).s + len / 2) % len) + len) % len) - len / 2; // + = vor dem Fahrplan
    ai.cruise = Math.max(ai.baseCruise * 0.7, Math.min(ai.baseCruise * 1.3, ai.baseCruise * (1 - err / 220)));
    ai.dwellTime = Math.max(3, Math.min(30, DWELL_NOM - err / V_NOM));
    if (ai.dwell <= 0 && Math.hypot(v.vx, v.vz) < 0.3) ai.idleT += dt; else ai.idleT = 0;
    const away = Math.hypot(v.x - px, v.z - pz);
    // Festhänger (Blockade, Sperre, Rückstau) räumt der Fahrplan ab, sobald der Spieler nicht zusieht; er setzt den Bus später neu ein
    return (Math.abs(err) > 90 && away > 100) || (ai.idleT > IDLE_REMOVE && away > 40);
  }

  private remove(ai: TrafficAI) {
    this.scene.remove(ai.vehicle.group);
    const i = this.vehicles.indexOf(ai.vehicle);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.ais.splice(this.ais.indexOf(ai), 1);
  }

  /** Fahrplan und Abfahrtstafeln der Buslinien (siehe `traffic/busService.ts`). */
  readonly busService = new BusService();
  /** Busbahnhof: Busse fahren zu Beginn und Ende ihres Kurses in eine Bucht (`traffic/zobTerminal.ts`). */
  readonly zob = new ZobTerminal({
    line: (key) => this.busService.lines.get(key),
    time: () => this.time,
    resume: (r, line) => this.resumeLine(r, line),
    drop: (v) => { this.scene.remove(v.group); const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1); },
  });

  /** Bus verlässt den Busbahnhof (oder ist neu am Kurs): Fahr-KI auf den Kurs setzen. */
  private resumeLine(r: ZobRun, line: BusLine) {
    const v = r.vehicle, s = loopArc(line.loop, v.x, v.z).s, p = loopPoint(line.loop, s);
    const ai = new TrafficAI(v, p.next, { dx: p.dx, dz: p.dz }, 9 + Math.random() * 2, line.loop);
    ai.run = r.run; ai.served = true;
    v.vx = p.dx * ai.cruise * 0.6; v.vz = p.dz * ai.cruise * 0.6;
    this.ais.push(ai);
  }

  /** Erreicht ein Linienbus die Einfahrt des Busbahnhofs, übernimmt dieser ihn. */
  private tryTerminal(ai: TrafficAI): boolean {
    const run = ai.run, line = run && this.busService.lines.get(run.key);
    if (!run || !line || line.terminal === undefined || ai.dir.dx !== 1) return false;
    const v = ai.vehicle;
    if (Math.abs(v.z - ZOB_LANE_Z) > 2.5 || v.x < ZOB_TAKE_X || v.x > ZOB_ARC_X + 1 || ai.dwell > 0) return false;
    if (!this.zob.take(v, run)) return false;
    this.ais.splice(this.ais.indexOf(ai), 1);
    return true;
  }
  private lineTimer = 0;

  /**
   * Linienbusse fahren nach Fahrplan: Fehlt ein Bus, den der Fahrplan jetzt in der Nähe des Spielers (außerhalb der Sicht)
   * vorsieht, kommt er an seiner Soll-Stelle auf die Strecke. Weit entfernte Busse verschwinden wie anderer Verkehr; der
   * Fahrplan läuft weiter und setzt sie später wieder an die dann richtige Stelle.
   */
  private spawnLineBus(px: number, pz: number): boolean {
    const live = this.lineRunners;
    if (live.length >= LINE_BUS_MAX) return false;
    for (const m of this.busService.missing(this.time, px, pz, live)) {
      const { line, b } = m;
      if (m.terminal) { // der Fahrplan hat den Bus gerade am Steig des Busbahnhofs
        if (this.zob.freeBay() < 0) continue;
        const v = new Vehicle({ ...VEHICLE_SPECS[line.model], color: line.color }, m.p.x, m.p.z, m.p.heading);
        this.scene.add(v.group); this.vehicles.push(v);
        if (this.zob.place(v, { key: line.key, b })) { v.aiControlled = true; return true; }
        this.scene.remove(v.group); this.vehicles.pop();
        continue;
      }
      // Weit genug vor der nächsten Kreuzung, damit der Bus an einer roten Ampel noch halten kann
      const p = loopPoint(line.loop, Math.max(0, m.s - Math.max(0, 40 - m.p.rest)));
      if (p.rest > CELL - 14) continue; // noch in der Kreuzung davor (Querverkehr, Straßenbahn): gleich ist die Soll-Stelle dahinter
      const rail = tramArc(p.x, p.z);
      if (rail.d < 6 && tramComing(rail.s, 5, 20)) continue; // nie vor oder in eine Bahn setzen
      if (this.vehicles.some((v) => Math.hypot(v.x - p.x, v.z - p.z) < 22)) continue;
      if (roadClosure.at && (roadClosure.at(p.x, p.z) || roadClosure.at(p.next.x, p.next.z))) continue;
      const v = new Vehicle({ ...VEHICLE_SPECS[line.model], color: line.color }, p.x, p.z, p.heading);
      const ai = new TrafficAI(v, p.next, { dx: p.dx, dz: p.dz }, 9 + Math.random() * 2, line.loop);
      ai.run = { key: line.key, b };
      v.vx = p.dx * ai.cruise * 0.8; v.vz = p.dz * ai.cruise * 0.8;
      this.scene.add(v.group); this.vehicles.push(v); this.ais.push(ai);
      return true;
    }
    return false;
  }

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 8; tries++) {
      const ang = Math.random() * Math.PI * 2, dist = rand(90, 200);
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      const esc = this.escort; this.escort = null;
      const c: Pt = esc ? esc.c : intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
      const d = esc ? esc.d : DIRS[Math.floor(Math.random() * 4)];
      if (!canApproach(c, d)) continue;
      if (!isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE))) continue;
      const o = laneTo(c, d);
      // Weit genug vor der Kreuzung (>45 m), damit das Auto an einer roten Ampel noch anhalten kann,
      // aber nicht mehr in der Kreuzung davor (Abstand der Mitten ist 62 m, die Kreuzung ist 14 m breit)
      const back = esc ? esc.back + 16 : rand(46, 53);
      const x = c.x - d.dx * back + o.x, z = c.z - d.dz * back + o.z;
      if (!esc && Math.hypot(x - px, z - pz) < 80) continue;
      if (roadClosure.at && (roadClosure.at(x, z) || roadClosure.at(c.x, c.z))) continue; // nicht im gesperrten Bereich einsetzen
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 12)) continue;

      let base = SPECS[Math.floor(Math.random() * SPECS.length)];
      const hot = this.hotspots().filter((h) => Math.hypot(h.x - x, h.z - z) < 170);
      const patrols = this.ais.filter((a) => a.vehicle.spec === POLICE_SPEC).length;
      if (esc) base = POLICE_SPEC; // Streife folgt dem Geldtransporter
      else if (hot.some((h) => h.bank) && Math.random() < 0.12 && this.vans.length < 1) base = BANKVAN_SPEC;
      else if (hot.some((h) => h.jewel) && Math.random() < this.jewelChance && this.vans.length < 1) base = JEWELVAN_SPEC;
      else { const pl = patrolPlan(this.night, hot.length > 0); if (Math.random() < pl.chance && patrols < pl.max) base = POLICE_SPEC; } // Streifen: an Banken und Wachen und nachts mehr
      const spec: VehicleSpec = base.fixedColor ? base : { ...base, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
      // Der Bus ist lang: mehr Platz beim Spawnen, gemächlicheres Tempo
      if (spec.length > 6 && this.vehicles.some((o) => Math.hypot(o.x - x, o.z - z) < 20)) continue;
      const v = new Vehicle(spec, x, z, Math.atan2(d.dx, d.dz));
      const ai = new TrafficAI(v, c, d);
      v.vx = d.dx * ai.cruise * 0.8;
      v.vz = d.dz * ai.cruise * 0.8;
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.ais.push(ai);
      if (isCashVan(spec)) this.escort = { c, d, back };
      return;
    }
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null, peds: Pt[], emergency: Vehicle[] = []) {
    this.time += dt;
    for (const ai of [...this.ais]) {
      const v = ai.vehicle;
      if (v.wrecked) { this.release(v); continue; } // Wracks rollen aus
      this.updateBusStop(ai, world);
      if (ai.run && this.regulate(ai, px, pz, dt)) { this.remove(ai); continue; }
      if (ai.run && this.tryTerminal(ai)) continue;
      for (const e of emergency) { // Blaulichtfahrt: Autos in 38 m halten an und lassen den Einsatzwagen vorbei
        if (e !== v && mustClear(v, ai.dir, e) && crossingAt(v.x, v.z) === null) { ai.yieldT = Math.max(ai.yieldT, 1.4); break; } // nie auf einem Bahnübergang anhalten
      }
      ai.step(dt, world, this.vehicles, peds, this.time);
      if ((ai.stuck && (ai.hopeless || Math.hypot(v.x - px, v.z - pz) > 60)) || Math.hypot(v.x - px, v.z - pz) > 270 || !isCityChunk(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE))) this.remove(ai);
    }
    this.zob.update(dt, px, pz);
    this.lineTimer -= dt;
    if (this.lineTimer <= 0) { // Linien bauen (eine je Takt) und fehlende Fahrplanbusse einsetzen, unabhängig von der Zielzahl der Autos
      if (this.busService.ensureNear(px, pz, true)) this.lineTimer = 0.15; else { this.lineTimer = 0.4; this.spawnLineBus(px, pz); }
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.ais.length - this.lineBuses < this.target) {
      this.spawn(px, pz);
      this.spawnTimer = 0.4;
    }
  }
}
