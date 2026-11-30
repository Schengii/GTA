import * as THREE from 'three';
import { CELL, CHUNK_SIZE } from '../world/city';
import { isCityChunk } from '../world/terrain';
import type { ChunkManager } from '../world/chunkManager';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { POLICE_SPEC } from '../npc/police';
import { DIRS, ROAD_CENTER, TrafficAI, canApproach, intersectionCenter, laneOffset, type Pt } from './trafficAI';

const COLORS = [0x2f6fb5, 0x3c8d4f, 0xe2b93b, 0xcfcfcf, 0x222222, 0x8a4fb0, 0xc9302c, 0x6e7a85, 0xe07a2f];
const S = VEHICLE_SPECS;
/** Verkehrsmix (gewichtet durch Wiederholung): Taxis häufig, Busse und Motorräder selten. */
const SPECS: VehicleSpec[] = [S.sedan, S.sedan, S.hatch, S.hatch, S.wagon, S.suv, S.suv, S.pickup, S.sport, S.van, S.taxi, S.taxi, S.bike, S.bus, S.garbage, S.ambulance, S.muscle, S.cabrio, S.cabrio, S.limo, S.truck, S.truck, S.firetruck, S.camper];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Verwaltet KI-Autos rund um den Spieler. `vehicles` ist die gemeinsame Fahrzeugliste des Spiels. */
export class TrafficManager {
  private ais: TrafficAI[] = [];
  private spawnTimer = 0;
  /** Spielzeit in Sekunden, treibt die Ampelphasen. */
  time = 0;

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[], private target = 14) {}

  get count() { return this.ais.length; }

  /** Linienbusse (für Fahrgäste an den Haltestellen). */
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
      if (lat > 2.5 || ahead < -2 || ahead > 45) continue;
      if (best === null || ahead < best) best = ahead;
    }
    if (best === null) ai.served = false; // Haltestelle passiert: nächste darf bedient werden
    ai.stopAhead = ai.served ? null : best;
  }

  private remove(ai: TrafficAI) {
    this.scene.remove(ai.vehicle.group);
    const i = this.vehicles.indexOf(ai.vehicle);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.ais.splice(this.ais.indexOf(ai), 1);
  }

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 8; tries++) {
      const ang = Math.random() * Math.PI * 2, dist = rand(90, 200);
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      const c: Pt = intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
      const d = DIRS[Math.floor(Math.random() * 4)];
      if (!canApproach(c, d)) continue;
      if (!isCityChunk(Math.floor(c.x / CHUNK_SIZE), Math.floor(c.z / CHUNK_SIZE))) continue;
      const o = laneOffset(d);
      // Weit genug vor der Kreuzung (>45 m), damit das Auto an einer roten Ampel noch anhalten kann,
      // aber nicht mehr in der Kreuzung davor (Abstand der Mitten ist 62 m, die Kreuzung ist 14 m breit)
      const back = rand(46, 53);
      const x = c.x - d.dx * back + o.x, z = c.z - d.dz * back + o.z;
      if (Math.hypot(x - px, z - pz) < 80) continue;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 12)) continue;

      let base = SPECS[Math.floor(Math.random() * SPECS.length)];
      if (Math.random() < 0.07 && this.ais.filter((a) => a.vehicle.spec === POLICE_SPEC).length < 2) base = POLICE_SPEC; // wenige Streifenwagen im Alltagsverkehr
      const spec: VehicleSpec = base.fixedColor ? base : { ...base, color: COLORS[Math.floor(Math.random() * COLORS.length)] };
      // Der Bus ist lang: mehr Platz beim Spawnen, gemächlicheres Tempo
      if (spec.length > 6 && this.vehicles.some((o) => Math.hypot(o.x - x, o.z - z) < 20)) continue;
      if (spec.kind === 'bus' && this.ais.filter((a) => a.vehicle.spec.kind === 'bus').length >= 2) continue; // höchstens zwei Busse
      const v = new Vehicle(spec, x, z, Math.atan2(d.dx, d.dz));
      // Linienbus: fester Rundkurs über 3x3 Straßenabschnitte um das Stück, in dem er startet
      const ci = Math.round((c.x - ROAD_CENTER) / CELL), cj = Math.round((c.z - ROAD_CENTER) / CELL);
      const loop = spec.kind === 'bus' ? { i0: Math.floor(ci / 3) * 3, j0: Math.floor(cj / 3) * 3, n: 3 } : undefined;
      const ai = new TrafficAI(v, c, d, spec.kind === 'bus' ? 9 + Math.random() * 2 : undefined, loop);
      v.vx = d.dx * ai.cruise * 0.8;
      v.vz = d.dz * ai.cruise * 0.8;
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.ais.push(ai);
      return;
    }
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null, peds: Pt[], emergency: Vehicle[] = []) {
    this.time += dt;
    for (const ai of [...this.ais]) {
      const v = ai.vehicle;
      if (v.wrecked) { this.release(v); continue; } // Wracks rollen aus
      this.updateBusStop(ai, world);
      for (const e of emergency) { // Blaulichtfahrt: Autos in 38 m halten an und lassen den Einsatzwagen vorbei
        if (e !== v && e.speed > 3 && Math.hypot(e.x - v.x, e.z - v.z) < 38) { ai.yieldT = Math.max(ai.yieldT, 1.4); break; }
      }
      ai.step(dt, world, this.vehicles, peds, this.time);
      if (ai.stuck || Math.hypot(v.x - px, v.z - pz) > 270 || !isCityChunk(Math.floor(v.x / CHUNK_SIZE), Math.floor(v.z / CHUNK_SIZE))) this.remove(ai);
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.ais.length < this.target) {
      this.spawn(px, pz);
      this.spawnTimer = 0.4;
    }
  }
}
