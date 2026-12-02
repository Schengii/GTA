import * as THREE from 'three';
import { AIRPORT_CENTER, RUNWAY, TAXI_Z } from '../world/airport';
import { airportY } from '../world/terrain';
import { PoliceHeli } from '../npc/helicopter';
import { buildPlane } from '../vehicles/aircraft';

/** Wegpunkt: Position relativ zur Flughafenhöhe, Zielgeschwindigkeit, Wartezeit nach Ankunft. */
interface Key { x: number; y: number; z: number; v: number; wait?: number }

const R = RUNWAY.z;
/** Landung von Westen, Ausrollen, Rollweg zurück, Warten, Start nach Osten, Abflug. */
const ROUTE: Key[] = [
  { x: 1000, y: 75, z: R, v: 55 },
  { x: 1925, y: 1.2, z: R, v: 50 },
  { x: 1945, y: 0.12, z: R, v: 46 },
  { x: 2205, y: 0.12, z: R, v: 12 },
  { x: 2238, y: 0.12, z: R - 25, v: 6 },
  { x: 2240, y: 0.12, z: TAXI_Z, v: 7 },
  { x: 1965, y: 0.12, z: TAXI_Z, v: 8 },
  { x: 1950, y: 0.12, z: R - 18, v: 5 },
  { x: 1945, y: 0.12, z: R, v: 0, wait: 8 },
  { x: 2130, y: 0.12, z: R, v: 38 },
  { x: 2235, y: 1.0, z: R, v: 50 },
  { x: 2650, y: 60, z: R, v: 56 },
  { x: 3500, y: 170, z: R, v: 60 },
];

class Plane {
  readonly group: THREE.Group;
  x = 0; y = 0; z = 0; speed = 0;
  private k = 0;
  private wait = 0;
  /** Sekunden bis zum (Neu-)Start. */
  idle: number;

  constructor(color: number, jet: boolean, readonly s: number, delay: number) {
    this.group = buildPlane(color, jet, s);
    this.group.visible = false;
    this.idle = delay;
  }

  /** Maschine zerstört: verschwindet und startet nach einer Pause neu. */
  destroy() { this.group.visible = false; this.idle = 60; this.speed = 0; }

  private reset(y0: number) {
    const a = ROUTE[0];
    this.x = a.x; this.y = y0 + a.y; this.z = a.z; this.speed = a.v; this.k = 0; this.wait = 0;
    this.group.visible = true;
  }

  update(dt: number, y0: number) {
    if (!this.group.visible) {
      this.idle -= dt;
      if (this.idle <= 0) this.reset(y0);
      else return;
    }
    if (this.wait > 0) { this.wait -= dt; this.speed = 0; this.sync(); return; }
    const to = ROUTE[this.k + 1];
    if (!to) { this.group.visible = false; this.idle = 25 + Math.random() * 20; return; }
    const ty = y0 + to.y, dx = to.x - this.x, dy = ty - this.y, dz = to.z - this.z, dist = Math.hypot(dx, dy, dz);
    const rate = to.v < this.speed ? 8 : 6;
    this.speed += Math.sign(to.v - this.speed) * Math.min(Math.abs(to.v - this.speed), rate * dt);
    const step = Math.max(this.speed, 2.5) * dt;
    if (dist <= step) { this.x = to.x; this.y = ty; this.z = to.z; this.k++; if (to.wait) this.wait = to.wait; }
    else { this.x += (dx / dist) * step; this.y += (dy / dist) * step; this.z += (dz / dist) * step; }
    this.group.userData.dir = { dx, dy, dz };
    this.sync();
  }

  private sync() {
    const d = this.group.userData.dir as { dx: number; dy: number; dz: number } | undefined;
    this.group.position.set(this.x, this.y, this.z);
    if (!d) return;
    const h = Math.hypot(d.dx, d.dz);
    if (h > 0.01) {
      const want = Math.atan2(d.dx, d.dz);
      this.group.rotation.order = 'YXZ';
      const cur = this.group.rotation.y, diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
      this.group.rotation.y = cur + diff * 0.2;
      this.group.rotation.x = -Math.atan2(d.dy, h) * (this.speed > 20 ? 1 : 0);
    }
  }
}

/**
 * Flugverkehr am Flughafen: zwei Flugzeuge landen und starten abwechselnd (Landung, Rollweg, Start, Abflug), ein Hubschrauber kreist.
 * Alles läuft nur, solange der Spieler in der Nähe ist; die Flieger sind reine Kulisse (keine Kollision, nicht steuerbar).
 */
export class AirTraffic {
  private planes: Plane[] = [];
  private heli: PoliceHeli | null = null;
  private active = false;

  constructor(private scene: THREE.Scene) {}

  get count() { return this.planes.filter((p) => p.group.visible).length + (this.heli ? 1 : 0); }
  get positions() { return [...this.planes.filter((p) => p.group.visible).map((p) => ({ x: p.x, z: p.z })), ...(this.heli ? [{ x: this.heli.x, z: this.heli.z }] : [])]; }

  /**
   * Trifft ein Körper (Mitte x,y,z, Radius r) eine Verkehrsmaschine oder den Hubschrauber? Gibt dessen Mitte zurück.
   * Mit destroy = true verschwindet die getroffene Maschine (Zusammenstoß in der Luft).
   */
  hit(x: number, y: number, z: number, r: number, destroy = false): { x: number; y: number; z: number } | null {
    for (const p of this.planes) {
      if (!p.group.visible) continue;
      if (Math.hypot(p.x - x, p.z - z) < 8 * p.s + r && Math.abs(p.y + 1.2 * p.s - y) < 3.5 * p.s + r) {
        const at = { x: p.x, y: p.y + p.s, z: p.z };
        if (destroy) p.destroy();
        return at;
      }
    }
    if (this.heli && Math.hypot(this.heli.x - x, this.heli.z - z) < 6 + r && Math.abs(this.heli.y - y) < 4 + r) return { x: this.heli.x, y: this.heli.y, z: this.heli.z };
    return null;
  }

  /** Rollende oder tief fliegende Maschine an dieser Bodenstelle (für Fußgänger und Fahrzeuge)? */
  groundHazard(x: number, z: number, r: number): boolean {
    const y0 = airportY();
    return this.planes.some((p) => p.group.visible && p.speed > 4 && p.y < y0 + 6 && Math.hypot(p.x - x, p.z - z) < 4.5 * p.s + r);
  }

  private start() {
    this.planes = [new Plane(0x1f5fbf, true, 1.5, 3), new Plane(0xc9302c, true, 1.3, 38), new Plane(0xe0a21f, false, 0.8, 70)];
    for (const p of this.planes) this.scene.add(p.group);
    const y = airportY();
    this.heli = new PoliceHeli(AIRPORT_CENTER.x + 300, AIRPORT_CENTER.z, true, y + 40, 0xe8e8f0);
    this.scene.add(this.heli.group);
    this.active = true;
  }

  private stop() {
    for (const p of this.planes) this.scene.remove(p.group);
    if (this.heli) this.scene.remove(this.heli.group);
    this.planes = []; this.heli = null; this.active = false;
  }

  update(dt: number, px: number, pz: number) {
    const d = Math.hypot(px - AIRPORT_CENTER.x, pz - AIRPORT_CENTER.z);
    if (!this.active && d < 1500) this.start();
    else if (this.active && d > 2200) this.stop();
    if (!this.active) return;
    const y0 = airportY();
    for (const p of this.planes) p.update(dt, y0);
    if (this.heli) this.heli.update(dt, AIRPORT_CENTER.x + 40, AIRPORT_CENTER.z - 40, y0, false, false);
  }
}
