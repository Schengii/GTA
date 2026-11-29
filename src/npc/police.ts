import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { CELL, groundHeight } from '../world/city';
import { createHuman, type Human } from './human';
import { nearestNode, nodeCoord, stepToward } from './pedGraph';
import { DIRS, ROAD_CENTER, intersectionCenter, laneOffset } from '../traffic/trafficAI';

const POLICE_SPEC: VehicleSpec = { ...VEHICLE_SPECS.sedan, name: 'Streifenwagen', style: 'police', color: 0x1b2a4a, maxSpeed: 46, accel: 17 };

interface Cop {
  vehicle: Vehicle;
  reverseT: number;
  stuckT: number;
  lights: THREE.Mesh;
  busted: number;
}

export interface Officer { human: Human; hp: number; stun?: number; meleeCd?: number; punchT?: number; x: number; z: number; state: 'run' | 'down'; downT: number; shootCd: number; side: number; node: [number, number] }

const AVOID_OFFSETS = [0, 0.5, 1.0, 1.6, 2.2];

/**
 * Hindernisumgehung ohne Karte: Richtung zum Ziel, bei Blockade seitlich ausweichen.
 * `side` (±1) merkt sich die Ausweichseite, damit der Läufer nicht hin und her springt.
 */
export function pickHeading(blocked: (x: number, z: number) => boolean, x: number, z: number, desired: number, side: number) {
  const free = (a: number) => !blocked(x + Math.sin(a) * 1.5, z + Math.cos(a) * 1.5) && !blocked(x + Math.sin(a) * 3.5, z + Math.cos(a) * 3.5);
  if (free(desired)) return { angle: desired, side }; // Seite merken, falls gleich wieder eine Wand kommt
  const s = side || 1;
  for (const k of AVOID_OFFSETS.slice(1)) {
    if (free(desired + s * k)) return { angle: desired + s * k, side: s };
    if (free(desired - s * k)) return { angle: desired - s * k, side: -s };
  }
  return { angle: desired + s * Math.PI, side: s }; // Sackgasse: zurück
}

/** Zahl der Polizisten zu Fuß: erst ab 2 Sternen, höchstens 4. */
export const officersForStars = (stars: number) => (stars < 1 ? 0 : stars === 1 ? 1 : Math.min(4, stars));

/** Verhalten der Polizisten zu Fuß: 1 Stern nur Nahkampf, ab 2 Sternen zusätzlich Schüsse. */
export type OfficerMode = 'none' | 'melee' | 'armed';
export const officerMode = (stars: number): OfficerMode => (stars < 1 ? 'none' : stars === 1 ? 'melee' : 'armed');

/** Schaden eines Polizeischlags und Abstand, ab dem ein Polizist zuschlägt. */
export const OFFICER_PUNCH_DAMAGE = 6;
const OFFICER_PUNCH_RANGE = 1.7;

const OFFICER_RANGE = 22;
/** Schaden eines Polizeischusses am Spieler (Trefferwahrscheinlichkeit ergibt sich aus Zielen und Trefferkörper). */
export const OFFICER_DAMAGE = 7;
export const OFFICER_HP = 70;

const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Zahl der Streifenwagen je Fahndungsstufe. */
export const copsForStars = (stars: number) => (stars <= 0 ? 0 : Math.min(8, stars * 2));

export class PoliceManager {
  readonly cops: Cop[] = [];
  readonly officers: Officer[] = [];
  /** Schuss eines Polizisten: Mündungsposition und Zielpunkt (der Spieler); das Geschoss erzeugt main.ts. */
  onOfficerFire: Array<(x: number, z: number, tx: number, tz: number) => void> = [];
  private spawnTimer = 0;
  private flash = 0;
  /** Sekunden, die der Spieler festgesetzt ist. */
  arrestTimer = 0;
  onBusted: Array<() => void> = [];
  /** Polizist schlägt den Spieler (Schaden). */
  onOfficerMelee: Array<(dmg: number) => void> = [];

  constructor(private scene: THREE.Scene, private vehicles: Vehicle[]) {}

  get count() { return this.cops.length; }
  get officerCount() { return this.officers.filter((o) => o.state === 'run').length; }

  /** Schaden an einem Polizisten. 'killed', wenn er dadurch zu Boden geht. */
  damageOfficer(o: Officer, amount: number, opts: { stun?: number } = {}): 'hit' | 'killed' {
    if (o.state !== 'run') return 'hit';
    o.hp -= amount;
    if (o.hp > 0 && !opts.stun) return 'hit';
    o.state = 'down';
    o.downT = 0;
    o.stun = o.hp > 0 ? opts.stun : 0;
    return o.hp > 0 ? 'hit' : 'killed';
  }

  private spawnOfficer(px: number, pz: number) {
    const ang = Math.random() * Math.PI * 2, dist = 45 + Math.random() * 25;
    const x = px + Math.cos(ang) * dist, z = pz + Math.sin(ang) * dist;
    const [ni, nj] = nearestNode(x, z); // auf dem Gehweg starten
    const sx = nodeCoord(ni), sz = nodeCoord(nj);
    const human = createHuman({ shirt: 0x1b2a4a, pants: 0x14192b, skin: 0xe8be96, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3 });
    human.group.position.set(sx, groundHeight(sx, sz), sz);
    this.scene.add(human.group);
    this.officers.push({ human, hp: OFFICER_HP, x: sx, z: sz, state: 'run', downT: 0, shootCd: 1 + Math.random(), side: 0, node: [ni, nj] });
  }

  private updateOfficers(dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null): boolean {
    const want = officersForStars(stars);
    const mode = officerMode(stars);
    let arresting = false;
    if (this.officerCount < want && Math.random() < dt * 0.8) this.spawnOfficer(tx, tz);
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i], g = o.human.group;
      const dx = tx - o.x, dz = tz - o.z, dist = Math.hypot(dx, dz);
      if (o.state === 'down') {
        o.downT += dt;
        o.human.fall(Math.min(1, o.downT / 0.35));
        if (o.hp > 0) { // niedergeschlagen: steht wieder auf
          if (o.downT > (o.stun ?? 2)) { o.state = 'run'; o.human.fall(0); }
        } else if (o.downT > 6) { this.scene.remove(g); this.officers.splice(i, 1); }
        continue;
      }
      if (stars < 1 || dist > 170) { this.scene.remove(g); this.officers.splice(i, 1); continue; }
      // Bewaffnet: bis ca. 9 m laufen, stehen bleiben und schießen. Nur Nahkampf (1 Stern): bis auf Schlagweite heran. Bei langsamem Ziel festnehmen
      const stopDist = mode === 'melee' ? 1.2 : 9;
      const speed = dist > stopDist ? 5.5 : 0;
      if (speed > 0) {
        let desired = Math.atan2(dx, dz);
        if (dist > 16) {
          // Weit weg: dem Gehwegraster Richtung Spieler folgen
          let [ni, nj] = o.node;
          if (Math.hypot(nodeCoord(ni) - o.x, nodeCoord(nj) - o.z) < 0.9) {
            const [gi, gj] = nearestNode(tx, tz);
            o.node = stepToward(ni, nj, gi, gj);
            [ni, nj] = o.node;
          }
          desired = Math.atan2(nodeCoord(ni) - o.x, nodeCoord(nj) - o.z);
        }
        const h = world && dist <= 16 ? pickHeading((bx, bz) => !!world.pushOutCircle(bx, bz, 0.7), o.x, o.z, desired, o.side) : { angle: desired, side: 0 };
        o.side = h.side;
        o.x += Math.sin(h.angle) * speed * dt;
        o.z += Math.cos(h.angle) * speed * dt;
        g.rotation.y = h.angle;
      } else g.rotation.y = Math.atan2(dx, dz);
      g.position.set(o.x, groundHeight(o.x, o.z), o.z);
      if (world) { world.resolveCollisions(g.position, 0.45); o.x = g.position.x; o.z = g.position.z; }
      o.human.animate(speed, dt);
      o.shootCd -= dt;
      // Nahkampf: Schlag mit der Faust, wenn der Spieler in Reichweite ist (auch bewaffnete Polizisten schlagen aus der Nähe)
      o.meleeCd = (o.meleeCd ?? 0.6) - dt;
      if (dist < OFFICER_PUNCH_RANGE && o.meleeCd <= 0) {
        o.meleeCd = 1.2;
        o.punchT = 1;
        this.onOfficerMelee.forEach((f) => f(OFFICER_PUNCH_DAMAGE));
      }
      if ((o.punchT ?? 0) > 0) { o.punchT = Math.max(0, (o.punchT ?? 0) - dt * 3); o.human.punch(1 - (o.punchT ?? 0), 0); }
      if (mode === 'armed' && dist < OFFICER_RANGE && dist >= OFFICER_PUNCH_RANGE && o.shootCd <= 0) {
        o.shootCd = 1.1 + Math.random() * 0.8;
        this.onOfficerFire.forEach((f) => f(o.x, o.z, tx, tz));
      }
      if (dist < 3 && targetSpeed < 3.5) arresting = true;
    }
    return arresting;
  }

  isCop(v: Vehicle) { return this.cops.some((c) => c.vehicle === v); }

  /** Kleinster Abstand eines Polizeiwagens zum Punkt. */
  nearest(x: number, z: number) {
    let d = Infinity;
    for (const c of this.cops) d = Math.min(d, Math.hypot(c.vehicle.x - x, c.vehicle.z - z));
    return d;
  }

  private spawn(px: number, pz: number) {
    for (let tries = 0; tries < 10; tries++) {
      const ang = Math.random() * Math.PI * 2, dist = 90 + Math.random() * 40;
      const gx = px + Math.cos(ang) * dist, gz = pz + Math.sin(ang) * dist;
      const c = intersectionCenter(Math.round((gx - ROAD_CENTER) / CELL), Math.round((gz - ROAD_CENTER) / CELL));
      const d = DIRS[Math.floor(Math.random() * 4)];
      const o = laneOffset(d);
      const x = c.x - d.dx * 40 + o.x, z = c.z - d.dz * 40 + o.z;
      if (Math.hypot(x - px, z - pz) < 70) continue;
      if (this.vehicles.some((v) => Math.hypot(v.x - x, v.z - z) < 10)) continue;
      const v = new Vehicle(POLICE_SPEC, x, z, Math.atan2(d.dx, d.dz));
      v.aiControlled = true;
      v.disposable = true;
      const lights = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
      lights.position.set(0, 1.62, -0.1);
      v.group.add(lights);
      this.scene.add(v.group);
      this.vehicles.push(v);
      this.cops.push({ vehicle: v, reverseT: 0, stuckT: 0, lights, busted: 0 });
      return;
    }
  }

  private remove(i: number) {
    const c = this.cops[i];
    this.scene.remove(c.vehicle.group);
    const k = this.vehicles.indexOf(c.vehicle);
    if (k >= 0) this.vehicles.splice(k, 1);
    this.cops.splice(i, 1);
  }

  /** `target`: Position des Spielers, `targetSpeed`: dessen Tempo (Auto oder zu Fuß). */
  update(dt: number, stars: number, tx: number, tz: number, targetSpeed: number, world: ChunkManager | null) {
    this.flash += dt;
    const officerArrest = this.updateOfficers(dt, stars, tx, tz, targetSpeed, world);
    const want = copsForStars(stars);
    this.spawnTimer -= dt;
    if (this.cops.length < want && this.spawnTimer <= 0) {
      this.spawn(tx, tz);
      this.spawnTimer = 1.2;
    }

    let arresting = false;
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i], v = c.vehicle;
      if (v.wrecked) { v.aiControlled = false; this.cops.splice(i, 1); continue; } // Wrack bleibt liegen
      const dx = tx - v.x, dz = tz - v.z;
      const dist = Math.hypot(dx, dz);
      // Überzählige oder weit entfernte Wagen abziehen
      if ((stars === 0 && dist > 120) || dist > 320 || (this.cops.length > want && dist > 160)) { this.remove(i); continue; }

      const red = Math.sin(this.flash * 14 + i) > 0;
      (c.lights.material as THREE.MeshBasicMaterial).color.setHex(red ? 0xff2020 : 0x2060ff);

      let throttle = 0, steer = 0;
      if (stars > 0) {
        const delta = angleDelta(v.heading, Math.atan2(dx, dz));
        if (c.reverseT > 0) {
          c.reverseT -= dt;
          throttle = -1;
          steer = -Math.sign(delta) * 0.8;
        } else {
          steer = THREE.MathUtils.clamp(delta * 2.2, -1, 1);
          throttle = Math.abs(delta) > 1.9 ? 0.4 : dist < 20 && targetSpeed < 3.5 ? 0 : 1;
          if (v.speed < 1 && dist > 20) {
            c.stuckT += dt;
            if (c.stuckT > 1.5) { c.reverseT = 1.4; c.stuckT = 0; }
          } else c.stuckT = 0;
        }
        if (dist < 14 && targetSpeed < 3.5) arresting = true;
      } else {
        throttle = 0.5; // ohne Fahndung langsam weiterrollen und verschwinden
        steer = 0;
      }
      v.update(dt, { throttle, steer, handbrake: stars > 0 && dist < 20 && targetSpeed < 3.5 }, world);
    }

    if (officerArrest) arresting = true;
    this.arrestTimer = arresting ? this.arrestTimer + dt : Math.max(0, this.arrestTimer - dt * 2);
    if (this.arrestTimer > 3) {
      this.arrestTimer = 0;
      this.onBusted.forEach((f) => f());
    }
  }

  clear() {
    for (let i = this.cops.length - 1; i >= 0; i--) this.remove(i);
    for (const o of this.officers) this.scene.remove(o.human.group);
    this.officers.length = 0;
    this.arrestTimer = 0;
  }
}
