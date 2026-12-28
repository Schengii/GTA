import * as THREE from 'three';
import { CHUNK_SIZE } from '../world/city';
import { bonnNah, inBonn } from '../bonn/region';
import { HW_ENG, HW_Z, hwRest, hwVoll, highwayDist, ROAD_OFFSET, SEA_LEVEL, WILD_ROAD_SPACING, isCityChunk, terrainHeight } from '../world/terrain';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { createHuman, randomLook, type Human } from '../npc/human';
import { laneOffset, type Pt } from './trafficAI';
import { lookahead, steerTo } from './lanePath';
import { hazardAt, oncomingFree } from './obstacleAvoid';
import { LANE_SIDE } from '../world/network';
import { detourCrossing, inStretch, wildClosure } from './wildClosure';

const S = VEHICLE_SPECS;
const COLORS = [0x2f6fb5, 0x3c8d4f, 0xcfcfcf, 0x222222, 0xc9302c, 0x6e7a85, 0xe07a2f, 0xb89a6a];
/** Landstraßenmix: Pickups und Geländewagen häufig, ab und zu Lieferwagen oder Motorrad. */
const SPECS: VehicleSpec[] = [S.pickup, S.pickup, S.suv, S.suv, S.sedan, S.wagon, S.van, S.hatch, S.bike, S.truck, S.camper, S.muscle, S.cabrio];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Spurmitte auf der Landstraße (9 m breit). */
const LANE = LANE_SIDE;
/** Verzögerung (m/s²), mit der ein Wagen vor einer Sperre zum Stehen kommen soll; schwache Bremsen (Wohnmobil, LKW) brauchen Reserve. */
/** So lange (s) steht ein Wagen vor der Sperre, bevor er hupt. */
export const JAM_HONK_AFTER = 6;
/** Nach so vielen Sekunden Stillstand steigt jeder dritte Fahrer aus und wartet neben dem Wagen (nur nahe am Spieler). */
/** Wie weit (m) der ausgestiegene Fahrer hinter der Wagenmitte steht (negativ: davor), damit er an der Fahrertür steht. */
const DOOR_BACK = -0.2;
export const JAM_EXIT_AFTER = 18, EXIT_SEEN = 140;
const SHUT_DECEL = 3.5;
const snap = (v: number) => ROAD_OFFSET + Math.round((v - ROAD_OFFSET) / WILD_ROAD_SPACING) * WILD_ROAD_SPACING;

interface Driver { /** Ausgestiegener Fahrer neben dem Wagen (Stau vor einer Sperre) */ out?: Human; /** Wie lange der Wagen vor einer Sperre steht (s) und Zeit bis zur nächsten Hupe */ jam?: number; hornT?: number; vehicle: Vehicle; alongZ: boolean; sign: 1 | -1; cruise: number; line: number; /** Abstand der Spurmitte von der Straßenmitte */ lane: number; /** Überholt ein stehendes Hindernis: Ende (Längskoordinate) und seitliche Lage der Fahrlinie rechts der Straßenmitte; Wartezeit dahinter */ passEnd?: number; at?: number; waitT?: number; /** Wie lange der Wagen vor einer Sperre steht (s). */ stuck?: number }

/** Lage eines Wagens rechts der Straßenmitte, in Fahrtrichtung von d. */
const lateral = (o: { x: number; z: number }, d: Driver) => (d.alongZ ? -(o.x - d.line) : o.z - d.line) * d.sign;

/**
 * Verkehr auf den Landstraßen außerhalb der Stadt: Autos fahren geradeaus auf ihrer Spur (Rechtsverkehr),
 * halten Abstand zu Fahrzeugen und zum Spieler und verschwinden in der Ferne. Kreuzungen werden ohne Ampel passiert.
 */
const autobahn = (d: Driver) => !d.alongZ && d.line === HW_Z;

export class CountryTraffic {
  private drivers: Driver[] = [];
  private spawnTimer = 0;
  private px = 0;
  private pz = 0;
  /** Wartende Fahrer vor einer Sperre hupen (Spielcode setzt die Tonausgabe, `x`/`z` des Wagens). */
  onHorn: ((x: number, z: number) => void) | null = null;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private target = 6) {}

  get count() { return this.drivers.length; }

  /** Spieler übernimmt ein Auto: Fahrer endet, das Auto bleibt als normales Fahrzeug. */
  release(v: Vehicle) {
    const i = this.drivers.findIndex((d) => d.vehicle === v);
    if (i < 0) return false;
    this.boardAgain(this.drivers[i]);
    this.drivers.splice(i, 1);
    v.aiControlled = false;
    v.disposable = true;
    return true;
  }

  /** Ausgestiegenen Fahrer wieder aus der Szene nehmen (Wagen fährt an, Fahrer entfernt oder zu weit weg). */
  private boardAgain(d: Driver) {
    if (!d.out) return;
    this.scene.remove(d.out.group);
    d.out = undefined;
  }

  private remove(d: Driver) {
    this.boardAgain(d);
    this.scene.remove(d.vehicle.group);
    const i = this.vehicles.indexOf(d.vehicle);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.drivers.splice(this.drivers.indexOf(d), 1);
  }

  /** Ein Wagen fährt über die Stadtgrenze nach Bonn: `true`, wenn der Bonner Verkehr ihn weiterfährt. */
  nachBonn: ((v: Vehicle) => boolean) | null = null;
  /** Übernimmt einen Wagen, der aus Bonn auf die Autobahn fährt. */
  uebernehmen(v: Vehicle): boolean {
    const at = v.z - HW_Z; if (hwRest(v.x) < 0 || Math.abs(at) > 8 || Math.sin(v.heading) < 0.8) return false;
    const inner = Math.random() < 0.45; this.drivers.push({ vehicle: v, alongZ: false, sign: 1, cruise: inner ? 27 + Math.random() * 9 : 19 + Math.random() * 7, line: HW_Z, lane: inner ? 2.75 : 6.25, at }); return true;
  }

  /** Autobahn: je Richtung zwei Spuren (innen schneller), Verkehr nur in der Nähe des Spielers. */
  private spawnHighway(px: number) {
    const sign: 1 | -1 = Math.random() < 0.5 ? 1 : -1, inner = Math.random() < 0.45, lane = inner ? 2.75 : 6.25;
    const x = px + (Math.random() - 0.5) * 2 * 260, z = HW_Z + sign * lane;
    if (hwRest(x) < HW_ENG + 20 || inBonn(x, z) || isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return false;
    if (Math.abs(x - px) < 90 || this.vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 30) || this.nearShut(x, z)) return false;
    const base = SPECS[Math.floor(Math.random() * SPECS.length)];
    const spec: VehicleSpec = base.fixedColor ? base : { ...base, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
    const v = new Vehicle(spec, x, z, Math.atan2(sign, 0));
    v.aiControlled = true;
    v.disposable = true;
    const cruise = inner ? 27 + Math.random() * 9 : 19 + Math.random() * 7;
    v.vx = sign * cruise * 0.8; v.vz = 0;
    this.scene.add(v.group);
    this.vehicles.push(v);
    this.drivers.push({ vehicle: v, alongZ: false, sign, cruise, line: HW_Z, lane });
    return true;
  }

  private spawn(px: number, pz: number) {
    if (highwayDist(px, pz) < 400 && Math.random() < 0.7 && this.spawnHighway(px)) return;
    for (let tries = 0; tries < 8; tries++) {
      const ang = Math.random() * Math.PI * 2, dist = 110 + Math.random() * 110;
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      const alongZ = Math.abs(gx - snap(gx)) < Math.abs(gz - snap(gz));
      const sign: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const d = alongZ ? { dx: 0, dz: sign } : { dx: sign, dz: 0 };
      const o = laneOffset(d, LANE);
      const x = (alongZ ? snap(gx) : gx) + o.x, z = (alongZ ? gz : snap(gz)) + o.z;
      if (bonnNah(x, z) || isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) continue;
      if (Math.hypot(x - px, z - pz) < 90 || terrainHeight(x, z) < SEA_LEVEL + 0.8) continue;
      if (this.vehicles.some((w) => Math.hypot(w.x - x, w.z - z) < 25) || this.nearShut(x, z)) continue;
      const base = SPECS[Math.floor(Math.random() * SPECS.length)];
      const spec: VehicleSpec = base.fixedColor ? base : { ...base, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
      const v = new Vehicle(spec, x, z, Math.atan2(d.dx, d.dz));
      v.aiControlled = true;
      v.disposable = true;
      const cruise = 17 + Math.random() * 7;
      v.vx = d.dx * cruise * 0.8; v.vz = d.dz * cruise * 0.8;
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.drivers.push({ vehicle: v, alongZ, sign, cruise, line: alongZ ? snap(gx) : snap(gz), lane: LANE });
      return;
    }
  }

  /** Liegt der Punkt in oder kurz vor einer gesperrten Strecke (dort setzt kein neues Auto ein)? */
  private nearShut(x: number, z: number) { return wildClosure.stretches.some((s) => inStretch(s, x, z, 120)); }

  /**
   * Gesperrte Strecke voraus: biegt an der letzten Kreuzung davor nach rechts ab (Umleitung, `detourCrossing`), sonst bremst der
   * Wagen vor der Sperre und wendet nach kurzem Warten. Liefert das Höchsttempo (m/s) oder Infinity.
   */
  private shut(dt: number, d: Driver): number {
    const v = d.vehicle;
    const pos = d.alongZ ? v.z : v.x, lineNow = d.alongZ ? v.x : v.z;
    for (const s of wildClosure.stretches) {
      if (s.alongX === d.alongZ) { // Querstraße: die Kreuzung mit der gesperrten Straße gehört zur Sperre (Wracks liegen dort), davor anhalten und wenden
        if (d.line < s.from - 5 || d.line > s.to + 5) continue;
        const stop = d.sign * (s.line - pos) - (s.hw + 12);
        if (stop <= 0 || stop > 400) continue;
        if (v.forwardSpeed < 0.6 && stop < 30) { d.stuck = (d.stuck ?? 0) + dt; if (d.stuck > 3) { d.sign = -d.sign as 1 | -1; d.stuck = 0; } }
        return Math.sqrt(2 * SHUT_DECEL * Math.max(0, stop - 6));
      }
      if (Math.abs(s.line - d.line) > 1 || Math.abs(lineNow - s.line) > 14) continue;
      const entry = d.sign > 0 ? s.from : s.to, remaining = d.sign * (entry - pos);
      if (remaining <= 0 || remaining > 900) continue;
      const c = detourCrossing(pos, d.sign, entry);
      if (c !== null) {
        const dist = d.sign * (c - pos);
        if (dist <= 3) { // Kreuzung erreicht: nach rechts auf die Querstraße
          const dx = d.alongZ ? 0 : d.sign, dz = d.alongZ ? d.sign : 0, nx = -dz, nz = dx;
          d.alongZ = nz !== 0; d.sign = (nx + nz) as 1 | -1; d.line = c; d.lane = LANE; d.stuck = 0;
          return Infinity;
        }
        return dist < 100 ? 6 + dist * 0.45 : Infinity;
      }
      // keine Abzweigung: vor der Sperre anhalten, dann wenden
      if (v.forwardSpeed < 0.6 && remaining < 40) { d.stuck = (d.stuck ?? 0) + dt; if (d.stuck > 3) { d.sign = -d.sign as 1 | -1; d.stuck = 0; } }
      return Math.sqrt(2 * SHUT_DECEL * Math.max(0, remaining - 24));
    }
    return Infinity;
  }

  private step(dt: number, d: Driver, others: Vehicle[], peds: Pt[], world: Parameters<Vehicle['update']>[2]) {
    const v = d.vehicle, fs = v.forwardSpeed;
    const dir = d.alongZ ? { dx: 0, dz: d.sign } : { dx: d.sign, dz: 0 };
    // Ziel: Spurmitte voraus; beim Überholen eines stehenden Hindernisses wandert die Fahrlinie auf die Gegenspur und zurück
    const pos = (d.alongZ ? v.z : v.x) * d.sign;
    if (d.passEnd !== undefined && pos > d.passEnd) d.passEnd = undefined;
    const spur = d.passEnd === undefined ? d.lane : autobahn(d) ? (d.lane > 4 ? 2.75 : 6.25) : -d.lane, goal = autobahn(d) ? 3 + (spur - 3) * hwVoll(v.x + dir.dx * 25) : spur, at0 = d.at ?? d.lane; // Autobahn: auf die andere Spur der eigenen Richtung
    d.at = at0 + clamp(goal - at0, -Math.max(0, fs) * 0.25 * dt, Math.max(0, fs) * 0.25 * dt);
    const ahead = Math.max(7, lookahead(fs, v.spec.length)), off = d.at + clamp(goal - d.at, -ahead * 0.25, ahead * 0.25);
    const laneC = d.line + (d.alongZ ? -dir.dz * off : dir.dx * off); // Rechtsverkehr, wie laneOffset
    const tx = d.alongZ ? laneC : v.x + dir.dx * ahead, tz = d.alongZ ? v.z + dir.dz * ahead : laneC;
    const steer = steerTo(v, fs, tx, tz);

    const shut = wildClosure.stretches.length ? this.shut(dt, d) : Infinity;
    let desired = Math.min(d.cruise, shut, autobahn(d) && d.sign < 0 ? 14 + Math.max(0, hwRest(v.x) - 40) * 0.1 : Infinity); // vor Bonn auf Tempo 50
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    let nearest = Infinity, stopped: Vehicle | null = null;
    if (d.passEnd !== undefined) desired = Math.min(desired, 9);
    desired = Math.min(desired, this.giveWay(d, pos, fs));
    for (let q = 4; q < 14 + Math.max(0, fs) * 1.5; q += 1.5) if (hazardAt(v.x + dir.dx * q, v.z + dir.dz * q, v.spec.width / 2)) { nearest = q; break; } // Absperrung auf der Spur
    for (const o of others) {
      if (o === v || (d.passEnd !== undefined && o.speed < 0.5 && Math.abs(lateral(o, d) - off) > (v.spec.width + o.spec.width) / 2 + 0.2)) continue; // schon auf dem Weg daran vorbei
      const dx = o.x - v.x, dz = o.z - v.z, lz = dx * s + dz * c, lx = dx * -c + dz * s;
      const reach = 14 + Math.max(0, fs) ** 2 / 14;
      if (lz > 0.5 && lz < reach + o.spec.length / 2 && Math.abs(lx) < (v.spec.width + o.spec.width) / 2 + 0.9 && lz - o.spec.length / 2 < nearest) { nearest = lz - o.spec.length / 2; stopped = o.speed < 0.5 ? o : null; }
    }
    // Wrack oder Panne auf der Spur: bei freier Gegenspur daran vorbei (nicht im Stau vor einer Sperre)
    const queue = stopped && this.drivers.some((q) => q.vehicle === stopped);
    d.waitT = stopped && !queue && nearest < 22 ? (d.waitT ?? 0) + dt : 0;
    if (stopped && shut === Infinity && d.waitT > 1 && d.passEnd === undefined) {
      const dist = nearest + stopped.spec.length + v.spec.length + 6;
      const parked = others.some((o) => o !== v && o.speed < 0.5 && lateral(o, d) < 0 && lateral(o, d) > -4.5 && Math.abs((d.alongZ ? o.z : o.x) * d.sign - pos - dist / 2) < dist / 2 + 3); // auch die Gegenspur ist zugestellt
      if (autobahn(d) || (!parked && oncomingFree(v, dir, d.lane, 4.5, dist, dist / 8 + 2, others))) { d.passEnd = pos + dist; d.waitT = 0; }
    }
    for (const p of peds) {
      const dx = p.x - v.x, dz = p.z - v.z, lz = dx * s + dz * c, lx = dx * -c + dz * s;
      if (lz > 0.5 && lz < 9 + Math.max(0, fs) && Math.abs(lx) < 2.6) nearest = Math.min(nearest, lz);
    }
    if (nearest < Infinity) desired = Math.min(desired, Math.sqrt(2 * 7 * Math.max(0, nearest - 5))); // bremst so, dass er vor dem Hindernis steht
    const throttle = clamp((desired - fs) * 0.5, -1, 1);
    v.update(dt, { throttle: throttle < 0 && fs < 0.5 ? 0 : throttle, steer, handbrake: desired < 0.1 && fs < 1 }, world);
    this.honk(dt, d);
  }

  /** Kreuzung zweier Landstraßen: rechts vor links, also vor einem Wagen von rechts abbremsen. Liefert das Höchsttempo. */
  private giveWay(d: Driver, pos: number, fs: number): number {
    if (autobahn(d)) return Infinity; // Autobahn
    const c = d.sign * snap(d.sign * (pos + WILD_ROAD_SPACING / 2)), dist = c - pos; // nächste Kreuzung voraus (Längskoordinate in Fahrtrichtung)
    if (dist < 13 || dist > 60) return Infinity;
    const cross = d.sign * c;
    for (const o of this.drivers) {
      if (o.alongZ === d.alongZ || Math.abs(o.line - cross) > 1 || autobahn(o)) continue;
      // von rechts: Fahrtrichtung nach +z hat Wagen Richtung +x rechts, Fahrtrichtung nach +x Wagen Richtung -z
      if (o.sign !== (d.alongZ ? d.sign : -d.sign)) continue;
      const rest = o.sign * (d.line - (o.alongZ ? o.vehicle.z : o.vehicle.x));
      if (rest > -8 && rest < 60 && rest / Math.max(6, o.vehicle.speed) < dist / Math.max(6, fs) + 2) return Math.sqrt(2 * 3.5 * Math.max(0, dist - 13));
    }
    return Infinity;
  }

  /** Fahrer steigt nach langem Stillstand aus (jeder dritte, kein Motorrad) und gestikuliert neben dem Wagen Richtung Sperre. */
  private stepOut(dt: number, d: Driver) {
    const v = d.vehicle, near = Math.hypot(v.x - this.px, v.z - this.pz) < EXIT_SEEN;
    if (d.out && !near) { this.boardAgain(d); return; }
    if (!d.out && d.jam! >= JAM_EXIT_AFTER && near && v.spec.kind !== 'bike' && Math.abs(Math.round(v.x * 3 + v.z * 5)) % 3 === 0) {
      const h = createHuman(randomLook());
      // Fahrerseite: zur Straßenmitte hin (Rechtsverkehr), eine Wagenbreite neben der Tür
      const toLine = d.alongZ ? Math.sign(d.line - v.x) || 1 : Math.sign(d.line - v.z) || 1, off = v.spec.width / 2 + 0.9;
      const x = d.alongZ ? v.x + toLine * off : v.x - Math.sin(v.heading) * DOOR_BACK, z = d.alongZ ? v.z - Math.cos(v.heading) * DOOR_BACK : v.z + toLine * off;
      h.group.position.set(x, terrainHeight(x, z), z);
      h.group.rotation.y = v.heading; // schaut Richtung Sperre
      h.wave(true);
      this.scene.add(h.group);
      d.out = h;
    }
    d.out?.animate(0, dt);
  }

  /** Steht ein Wagen wegen einer Sperre länger, hupt er ab und zu (Stau vor der Absperrung). */
  private honk(dt: number, d: Driver) {
    if (!wildClosure.stretches.length || d.vehicle.forwardSpeed > 0.6) { d.jam = 0; if (d.out && d.vehicle.forwardSpeed > 1.5 || !wildClosure.stretches.length) this.boardAgain(d); return; }
    d.jam = (d.jam ?? 0) + dt;
    this.stepOut(dt, d);
    if (d.jam < JAM_HONK_AFTER) return;
    d.hornT = (d.hornT ?? 0) - dt;
    if (d.hornT > 0) return;
    d.hornT = 4 + ((Math.abs(Math.round(d.vehicle.x * 7 + d.vehicle.z * 13 + d.jam)) % 50) / 10); // 4 bis 9 s, ohne Math.random
    this.onHorn?.(d.vehicle.x, d.vehicle.z);
  }

  update(dt: number, px: number, pz: number, world: Parameters<Vehicle['update']>[2], peds: Pt[]) {
    this.px = px; this.pz = pz;
    for (const d of [...this.drivers]) {
      const v = d.vehicle;
      const off = Math.hypot(v.x - px, v.z - pz) > 300 || inBonn(v.x, v.z) || (d.line !== HW_Z && bonnNah(v.x, v.z)) || isCityChunk(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE));
      const lane = d.alongZ ? Math.abs(v.x - d.line) : Math.abs(v.z - d.line);
      if (d.sign < 0 && autobahn(d) && inBonn(v.x, v.z) && this.nachBonn?.(v)) { this.drivers.splice(this.drivers.indexOf(d), 1); continue; }
      if (v.wrecked || lane > 12) { this.release(v); continue; } // Wracks und Abgekommene rollen aus
      if (off) { this.remove(d); continue; }
      this.step(dt, d, this.vehicles, peds, world);
    }
    this.spawnTimer -= dt;
    const wild = !inBonn(px, pz) && !isCityChunk(Math.floor(px / CHUNK_SIZE), Math.floor(pz / CHUNK_SIZE));
    if (wild && this.spawnTimer <= 0 && this.drivers.length < this.target + (highwayDist(px, pz) < 400 ? 8 : 0)) {
      this.spawn(px, pz);
      this.spawnTimer = 1.5;
    }
  }
}
