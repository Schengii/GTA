import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';

/** Abstand des Wracks hinter dem Abschleppwagen (Mitte zu Mitte), Aufbockwinkel vorn und Dauer der Anhänge-Szene. */
export const TOW_HITCH = 7.2, TOW_TILT = 0.28, HOOK_TIME = 6.2, DROP_TIME = 1.8;
/** Zeitpunkte der Anhänge-Szene: Fahrer läuft hin, kniet und hängt ein, läuft zurück, Winde zieht das Wrack heran. */
export const T_WALK = 1.4, T_ATTACH = 2.6, T_BACK = 3.8;

const smooth = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const box = new THREE.BoxGeometry(1, 1, 1);
const cableMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
const hookMat = new THREE.MeshLambertMaterial({ color: 0xc8c8c8 });

/** Wo das Wrack hängt: hinter dem Abschleppwagen, in dessen Fahrtrichtung. */
export function hitchPose(truck: { x: number; z: number; heading: number }) {
  return { x: truck.x - Math.sin(truck.heading) * TOW_HITCH, z: truck.z - Math.cos(truck.heading) * TOW_HITCH, h: truck.heading };
}

/**
 * Animation des Abschleppens: Der Fahrer steigt aus, läuft zum Wrack, kniet und hängt das Seil ein, läuft zurück; die Seilwinde
 * zieht das Wrack heran und hebt dessen Front an. Beim Schrottplatz senkt sich das Wrack wieder. Das Seil läuft vom Heck des
 * Abschleppwagens zur Front des Wracks.
 */
export class TowRig {
  t = 0;
  private cable: THREE.Mesh;
  private hook: THREE.Mesh;
  private driver: Human;
  private door: { x: number; z: number };
  private start: { x: number; z: number; h: number };
  private tilt = 0;
  private dropT = 0;

  constructor(private scene: THREE.Scene, private truck: Vehicle, private wreck: Vehicle) {
    this.start = { x: wreck.x, z: wreck.z, h: wreck.heading };
    const s = Math.sin(truck.heading), c = Math.cos(truck.heading);
    this.door = { x: truck.x + c * 1.7, z: truck.z - s * 1.7 };
    this.driver = createHuman({ shirt: 0xe0b400, pants: 0x2a3140, skin: 0xe0b48c, scale: 1.1, top: 6, accent: 0xd8e2e2 });
    this.driver.group.position.set(this.door.x, truck.group.position.y, this.door.z);
    this.cable = new THREE.Mesh(box, cableMat);
    this.hook = new THREE.Mesh(box, hookMat);
    this.hook.scale.set(0.16, 0.16, 0.16);
    scene.add(this.driver.group, this.cable, this.hook);
    wreck.group.rotation.order = 'YXZ';
  }

  /** Anker am Heck des Abschleppwagens. */
  private anchor() {
    const t = this.truck, L = t.spec.length / 2 + 0.25;
    return new THREE.Vector3(t.x - Math.sin(t.heading) * L, t.group.position.y + 1.35, t.z - Math.cos(t.heading) * L);
  }
  /** Einhängepunkt an der Front des Wracks (die dem Abschleppwagen zugewandte Seite folgt aus dessen Ausrichtung). */
  private front() {
    const w = this.wreck, L = w.spec.length / 2 - 0.1;
    return new THREE.Vector3(w.x + Math.sin(w.heading) * L, w.group.position.y + 0.55, w.z + Math.cos(w.heading) * L);
  }

  /** Seil zwischen zwei Punkten zeichnen (dünner Quader) und den Haken ans Ende setzen. */
  private drawCable(a: THREE.Vector3, b: THREE.Vector3) {
    const len = Math.max(0.05, a.distanceTo(b));
    this.cable.position.copy(a).add(b).multiplyScalar(0.5);
    this.cable.scale.set(0.05, 0.05, len);
    this.cable.lookAt(b);
    this.hook.position.copy(b);
  }

  private setWreckPose(x: number, z: number, h: number, tilt: number) {
    const w = this.wreck, t = this.truck;
    w.vx = 0; w.vz = 0;
    w.x = x; w.z = z; w.heading = h;
    w.group.position.x = x; w.group.position.z = z;
    w.group.position.y = groundHeight(x, z) + 0.12 + tilt * 1.4 + (t.group.position.y - groundHeight(t.x, t.z));
    w.group.rotation.y = h;
    w.group.rotation.x = -tilt; // Front hoch
    w.group.rotation.z = 0;
    this.tilt = tilt;
  }

  /** Anhänge-Szene; liefert true, wenn das Wrack hängt und die Fahrt beginnen kann. */
  hookUpdate(dt: number): boolean {
    this.t += dt;
    const t = this.t, d = this.driver, g = d.group;
    const f = this.front(), A = this.anchor();
    // Punkt neben der Front des Wracks, an dem der Fahrer das Seil einhängt
    const wp = { x: f.x + (this.truck.x - f.x) * 0.12, z: f.z + (this.truck.z - f.z) * 0.12 };
    const lerp = (a: { x: number; z: number }, b: { x: number; z: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
    let pos = this.door, crouch = 0, speed = 0, end = A.clone();
    if (t < T_WALK) { pos = lerp(this.door, wp, smooth(t / T_WALK)); speed = 2; end = new THREE.Vector3(pos.x, 1.0, pos.z); }
    else if (t < T_ATTACH) { pos = wp; crouch = 0.85; const k = smooth((t - T_WALK) / (T_ATTACH - T_WALK)); end = new THREE.Vector3(wp.x + (f.x - wp.x) * k, 0.9 - 0.3 * k, wp.z + (f.z - wp.z) * k); }
    else if (t < T_BACK) { pos = lerp(wp, this.door, smooth((t - T_ATTACH) / (T_BACK - T_ATTACH))); speed = 2; end = f.clone(); }
    else { pos = this.door; end = f.clone(); }
    g.visible = t < T_BACK;
    g.position.set(pos.x, groundHeight(pos.x, pos.z, this.truck.group.position.y + 0.5), pos.z);
    g.rotation.y = Math.atan2((t < T_ATTACH ? wp.x : this.door.x) - pos.x || Math.sin(this.truck.heading), (t < T_ATTACH ? wp.z : this.door.z) - pos.z || Math.cos(this.truck.heading));
    d.crouch(crouch); d.animate(speed, dt);
    // Winde: Wrack gleitet an den Haken und hebt die Front an
    if (t >= T_BACK) {
      const u = smooth((t - T_BACK) / (HOOK_TIME - T_BACK)), h = hitchPose(this.truck);
      this.setWreckPose(this.start.x + (h.x - this.start.x) * u, this.start.z + (h.z - this.start.z) * u, this.start.h + angleDelta(this.start.h, h.h) * u, TOW_TILT * u);
      end = this.front();
    }
    this.drawCable(A, end);
    return t >= HOOK_TIME;
  }

  /** Während der Fahrt: Wrack folgt dem Abschleppwagen, Seil gespannt. */
  haulUpdate() {
    const h = hitchPose(this.truck);
    this.setWreckPose(h.x, h.z, h.h, TOW_TILT);
    this.drawCable(this.anchor(), this.front());
    this.driver.group.visible = false;
  }

  /** Beim Schrottplatz: Front senkt sich wieder; liefert true, wenn das Wrack abgesetzt ist. */
  dropUpdate(dt: number): boolean {
    this.dropT += dt;
    const h = hitchPose(this.truck), k = Math.min(1, this.dropT / DROP_TIME);
    this.setWreckPose(h.x, h.z, h.h, TOW_TILT * (1 - smooth(k)));
    this.drawCable(this.anchor(), this.front());
    return this.dropT >= DROP_TIME;
  }

  get tiltNow() { return this.tilt; }
  get driverVisible() { return this.driver.group.visible; }

  dispose() {
    this.scene.remove(this.driver.group, this.cable, this.hook);
    this.wreck.group.rotation.x = 0;
  }
}
