import * as THREE from 'three';
import { AIRPORT_CENTER, RUNWAY, TAXI_Z } from '../world/airport';
import { airportY } from '../world/terrain';
import { PoliceHeli } from '../npc/helicopter';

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

const box = (w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z);
  return m;
};

/** Flugzeug, Nase nach +z. */
function buildPlane(color: number, jet: boolean, s: number) {
  const g = new THREE.Group();
  g.add(box(1.7 * s, 1.7 * s, 14 * s, 0xf2f3f5, 0, 1.2 * s, 0));
  g.add(box(1.3 * s, 1.3 * s, 1.8 * s, 0xf2f3f5, 0, 1.2 * s, 7.4 * s));
  g.add(box(1.75 * s, 0.55 * s, 3 * s, 0x22303c, 0, 1.7 * s, 4.5 * s));
  g.add(box(1.75 * s, 0.22 * s, 8 * s, color, 0, 1.6 * s, 0));
  g.add(box(17 * s, 0.25 * s, 3.2 * s, 0xdadde2, 0, 1.0 * s, -0.4 * s));
  g.add(box(0.25 * s, 2.6 * s, 2.2 * s, color, 0, 2.5 * s, -6.6 * s));
  g.add(box(5.5 * s, 0.2 * s, 1.8 * s, 0xdadde2, 0, 1.9 * s, -6.8 * s));
  if (jet) for (const sd of [-1, 1]) g.add(box(1.0 * s, 1.0 * s, 3.4 * s, 0x8b9096, sd * 4.2 * s, 0.5 * s, 0.4 * s));
  else g.add(box(3.2 * s, 0.25 * s, 0.25 * s, 0x2a2c30, 0, 1.2 * s, 8.4 * s));
  for (const [wx, wz] of [[0, 4], [-1.2, -1.5], [1.2, -1.5]]) g.add(box(0.35 * s, 0.7 * s, 0.6 * s, 0x1a1b1d, wx * s, 0.35 * s, wz * s));
  return g;
}

class Plane {
  readonly group: THREE.Group;
  x = 0; y = 0; z = 0; speed = 0;
  private k = 0;
  private wait = 0;
  /** Sekunden bis zum (Neu-)Start. */
  idle: number;

  constructor(color: number, jet: boolean, s: number, delay: number) {
    this.group = buildPlane(color, jet, s);
    this.group.visible = false;
    this.idle = delay;
  }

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
