import * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CELL, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { isCityChunk } from '../world/terrain';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset } from '../traffic/trafficAI';
import { driveRoute as driveTo, type RouteState as DriveState } from '../traffic/autodrive';
import { approachOpen } from '../world/network';
import type { Cop, Officer, PoliceManager } from './police';

/** Sekunden, die die Beamten am Tatort ermitteln. */
export const INVESTIGATE_TIME = 25;
/** Gleichzeitige Einsätze. */
export const MAX_INVESTIGATIONS = 2;
const WALK = 1.9;

type Phase = 'drive' | 'work' | 'back' | 'leave';
interface Investigation {
  x: number; z: number;
  cop: Cop;
  phase: Phase;
  t: number;
  drive: DriveState;
  cops: Officer[];
  /** Position der Beamten am Tatort (je Beamter) */
  spots: { x: number; z: number }[];
  /** Unfallstelle: Beamte sichern sie mit Leitkegeln (Gruppe in der Szene, solange der Einsatz läuft) */
  accident?: boolean;
  cones?: THREE.Group;
}

/** Leitkegel im Ring um die Unfallstelle (kleine rot-weiße Kegel aus Quadern). */
export function buildCones(x: number, z: number, radius = 5, n = 8): THREE.Group {
  const g = new THREE.Group();
  const orange = new THREE.MeshLambertMaterial({ color: 0xff6a1a }), white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, cx = x + Math.cos(a) * radius, cz = z + Math.sin(a) * radius;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), orange), body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.3), orange), band = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.32), white);
    const y = groundHeight(cx, cz);
    base.position.set(cx, y + 0.03, cz); body.position.set(cx, y + 0.34, cz); band.position.set(cx, y + 0.42, cz);
    g.add(base, body, band);
  }
  return g;
}

/**
 * Tatortarbeit: Nach einem Überfall oder Mord fährt ein Streifenwagen mit Blaulicht zum Tatort, zwei Beamte steigen aus,
 * untersuchen den Ort (einer kniet) und fahren dann zurück zur Wache. Die Beamten sind normale Polizisten (verwundbar).
 */
export class Investigations {
  readonly list: Investigation[] = [];
  private flash = 0;

  constructor(private police: PoliceManager, private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  get active() { return this.list.length; }
  hasCar(v: Vehicle) { return this.list.some((n) => n.cop.vehicle === v); }

  /** Spieler übernimmt den Einsatzwagen: Einsatz endet, die Beamten bleiben zurück. */
  release(v: Vehicle): boolean {
    const i = this.list.findIndex((n) => n.cop.vehicle === v);
    if (i < 0) return false;
    const n = this.list[i];
    this.police.setBeaconPhase(n.cop, 0);
    v.aiControlled = false; v.disposable = false;
    this.dismiss(n);
    this.dropCones(n);
    this.list.splice(i, 1);
    return true;
  }

  /** Tat melden: schickt (wenn nötig) einen Streifenwagen zum Tatort. */
  report(x: number, z: number, accident = false): boolean {
    if (this.list.length >= MAX_INVESTIGATIONS || this.list.some((n) => Math.hypot(n.x - x, n.z - z) < 40)) return false;
    if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return false;
    let cop: Cop | null = null;
    const idle = this.police.dispatchIdle(x, z);
    if (idle) cop = this.police.makeCopCar(idle.x, idle.z, idle.heading, undefined, idle);
    else {
      for (let tries = 0; tries < 12 && !cop; tries++) { // keine Wache in der Nähe: Wagen taucht auf einer Straße in 130 m Abstand auf
        const ang = Math.random() * Math.PI * 2, gx = x + Math.cos(ang) * 130, gz = z + Math.sin(ang) * 130;
        if (!isCityChunk(Math.floor(gx / CHUNK_SIZE), Math.floor(gz / CHUNK_SIZE))) continue;
        const ci = Math.round((gx - ROAD_CENTER) / CELL), cj = Math.round((gz - ROAD_CENTER) / CELL), c = intersectionCenter(ci, cj);
        const d = DIRS[Math.floor(Math.random() * 4)], o = laneOffset(d);
        if (!approachOpen(ci, cj, d.dx, d.dz)) continue; // nicht in einer Sackgasse vor der Schranke starten
        const sx = c.x - d.dx * 40 + o.x, sz = c.z - d.dz * 40 + o.z;
        if (this.vehicles.some((w) => Math.hypot(w.x - sx, w.z - sz) < 12)) continue;
        cop = this.police.makeCopCar(sx, sz, Math.atan2(d.dx, d.dz));
      }
    }
    if (!cop) return false;
    cop.vehicle.aiControlled = true;
    this.list.push({ x, z, cop, phase: 'drive', t: 0, drive: { side: 0, stuckT: 0, reverseT: 0 }, cops: [], spots: [], accident });
    return true;
  }

  private dropCones(n: Investigation) {
    if (!n.cones) return;
    n.cones.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    this.scene.remove(n.cones);
    n.cones = undefined;
  }

  private dismiss(n: Investigation) {
    for (const o of n.cops) o.invest = false; // übrige Beamte verhalten sich wieder wie normale Polizisten (verschwinden ohne Fahndung)
  }

  private removeCop(o: Officer) {
    this.scene.remove(o.human.group);
    const k = this.police.officers.indexOf(o);
    if (k >= 0) this.police.officers.splice(k, 1);
  }

  /** Beamten Schritt zum Punkt führen; gibt true, wenn angekommen. */
  private walk(o: Officer, tx: number, tz: number, dt: number, world: ChunkManager | null): boolean {
    const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
    if (d < 0.35) { o.human.animate(0, dt); return true; }
    o.x += (dx / d) * WALK * dt; o.z += (dz / d) * WALK * dt;
    o.human.group.rotation.y = Math.atan2(dx, dz);
    o.human.group.position.set(o.x, groundHeight(o.x, o.z), o.z);
    if (world) { world.resolveCollisions(o.human.group.position, 0.45); o.x = o.human.group.position.x; o.z = o.human.group.position.z; }
    o.human.animate(WALK, dt);
    return false;
  }

  update(dt: number, px: number, pz: number, world: ChunkManager | null) {
    this.flash += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i], v = n.cop.vehicle;
      n.t += dt;
      if (!this.vehicles.includes(v) || v.wrecked || Math.hypot(v.x - px, v.z - pz) > 420) { // Wagen weg, zerstört oder weit entfernt
        for (const o of n.cops) this.removeCop(o);
        this.dropCones(n);
        this.police.setBeaconPhase(n.cop, 0);
        n.cop.glowR?.removeFromParent(); n.cop.glowB?.removeFromParent();
        if (this.vehicles.includes(v) && !v.wrecked) { v.group.removeFromParent(); this.vehicles.splice(this.vehicles.indexOf(v), 1); }
        this.list.splice(i, 1);
        continue;
      }
      const lamp = Math.sin(this.flash * 12) > 0 ? 1 : 2;
      if (n.phase === 'drive') {
        this.police.setBeaconPhase(n.cop, lamp);
        const d = driveTo(v, n.drive, n.x, n.z, 9, dt, world);
        if ((d < 11 && v.speed < 1.5) || n.t > 120) {
          n.phase = 'work'; n.t = 0;
          const s = Math.sin(v.heading), c = Math.cos(v.heading);
          for (const k of [0, 1]) { // Beamte steigen auf der Beifahrerseite aus und gehen zum Tatort
            const o = this.police.spawnOfficerAt(v.x - c * 1.6 + s * (k * 1.2 - 0.6), v.z + s * 1.6 + c * (k * 1.2 - 0.6), true);
            o.invest = true;
            n.cops.push(o);
          }
          n.spots = [{ x: n.x + 0.9, z: n.z + 0.4 }, { x: n.x - 1.4, z: n.z - 0.8 }];
          if (n.accident) { n.cones = buildCones(n.x, n.z); this.scene.add(n.cones); }
        }
      } else if (n.phase === 'work') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.police.setBeaconPhase(n.cop, lamp);
        let alive = 0;
        n.cops.forEach((o, k) => {
          if (!this.police.officers.includes(o)) return;
          alive++;
          if (o.state !== 'run') return;
          const here = this.walk(o, n.spots[k].x, n.spots[k].z, dt, world);
          if (here) {
            const fx = n.x - o.x, fz = n.z - o.z;
            if (Math.hypot(fx, fz) > 0.2) o.human.group.rotation.y = Math.atan2(fx, fz);
            o.human.crouch(k === 0 ? 0.85 : 0); // einer kniet am Tatort, der andere macht Notizen
          }
        });
        if (n.t > INVESTIGATE_TIME || alive === 0) { n.phase = 'back'; n.t = 0; for (const o of n.cops) o.human.crouch(0); }
      } else if (n.phase === 'back') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world);
        this.police.setBeaconPhase(n.cop, lamp);
        let waiting = 0;
        for (const o of n.cops) {
          if (!this.police.officers.includes(o) || o.state !== 'run') continue;
          if (this.walk(o, v.x, v.z, dt, world) || Math.hypot(o.x - v.x, o.z - v.z) < 2.2) { this.removeCop(o); } else waiting++;
        }
        if (n.cones && (waiting === 0 || n.t > 20)) this.dropCones(n);
        if (waiting === 0 || n.t > 20) { for (const o of n.cops) if (this.police.officers.includes(o)) this.removeCop(o); n.phase = 'leave'; n.t = 0; }
      } else {
        // Abfahrt: ab jetzt wie ein Streifenwagen ohne Fahndung (fährt zur Wache und parkt dort)
        this.police.setBeaconPhase(n.cop, 0);
        this.police.cops.push(n.cop);
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    for (const n of this.list) { for (const o of n.cops) this.removeCop(o); this.dropCones(n); }
    this.list.length = 0;
  }
}
