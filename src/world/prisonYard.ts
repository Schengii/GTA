/**
 * Leben am Gefängnis (nachgeladen): Schiebetor der Einfahrt, Häftlinge beim Basketball, Hanteltraining und Rundgang, Wachen auf den Türmen.
 * Nur in der Nähe vorhanden; das Tor ersetzt den festen Flügel der einfachen Fassung, sobald das feine Mauermodell steht.
 */
import * as THREE from 'three';
import { createHuman, type Human, type HumanOpts } from '../npc/human';
import { ownRandom } from '../ownRandom';
import { groundHeight } from './city';
import { single } from './furnishing';
import { INMATE, WARDEN } from './prisonRoom';

/** Ab hier (m bis zur Blockmitte) stehen Figuren und Tor, ab hier (m bis zum Tor) fährt es auf. */
export const YARD_REACH = 110, GATE_NEAR = 13;
const DAY: readonly [number, number] = [0.27, 0.79];
/** Ballflug zwischen zwei Spielern und zum Korb: Lage bei Fortschritt k mit Scheitelhöhe h. */
export const arc = (a: number, b: number, k: number, h: number) => a + (b - a) * k + 4 * h * k * (1 - k);

interface Person { h: Human; step(dt: number, t: number): void }

export class PrisonYard {
  readonly group = new THREE.Group();
  private gate = single('Gefaengnistor');
  private open = 0;
  private held: number | null = null;
  private people: Person[] = [];
  private outdoors: THREE.Object3D[] = [];
  private ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshLambertMaterial({ color: 0xd8701e }));
  private t = 0;
  private built = false;

  /** (x, z) = Blockmitte; Tor im Süden (+z). */
  constructor(private scene: THREE.Object3D, private x: number, private z: number, private door: (open: boolean) => void) { this.group.name = 'gefaengnishof'; }

  /** Szene steuert das Tor (0 zu, 1 offen); null = von selbst. */
  hold(k: number | null) { this.held = k; if (k !== null) { this.open = k; this.place(); } }
  private place() { this.gate.position.x = this.open * 5.5; }

  private build() {
    this.built = true;
    this.group.position.set(this.x, groundHeight(this.x, this.z + 8), this.z);
    this.gate.position.set(0, 0.05, 19.64);
    this.group.add(this.gate, this.ball);
    this.ball.castShadow = true;
    const add = (o: HumanOpts, x: number, z: number, ry: number, y = 0) => { const h = ownRandom(() => createHuman(o)); h.group.position.set(x, y, z); h.group.rotation.y = ry; this.group.add(h.group); return h; };
    const inmate = (skin: number, hair: number, hairStyle: HumanOpts['hairStyle'], x: number, z: number, ry: number, y = 0, more: Partial<HumanOpts> = {}) => { const h = add({ ...INMATE, skin, hair, hairStyle, scale: 1.08, ...more }, x, z, ry, y); this.outdoors.push(h.group); return h; };
    // Basketball: zwei werfen sich den Ball zu, jeder vierte Wurf geht auf den Korb
    const a = inmate(0x7a4e2f, 0x1a1410, 0, 10.2, 15.2, 0), b = inmate(0xf0c8a0, 0x6b4423, 1, 13.9, 16.6, 0), hoop = { x: 12, y: 3.05, z: 13.2 + 6.5 - 0.9 - 0.32 };
    const throwing = (h: Human, k: number) => { const u = Math.max(0, 1 - Math.abs(k) * 3); for (const s of ['L', 'R']) { h.group.getObjectByName(`arm${s}`)!.rotation.x = -0.9 - 1.5 * u; h.group.getObjectByName(`elbow${s}`)!.rotation.x = -1.2 + 0.9 * u; } };
    this.people.push({ h: a, step: (dt, t) => {
      const turn = Math.floor(t / 1.7), k = (t / 1.7) % 1, from = turn % 2 ? b : a, to = turn % 2 ? a : b, shot = turn % 4 === 3, P = from.group.position, Q = shot ? hoop : to.group.position;
      for (const [h, o] of [[a, b], [b, a]] as const) { const at = shot && h === from ? hoop : o.group.position; h.group.rotation.y = Math.atan2(at.x - h.group.position.x, at.z - h.group.position.z); h.animate(0, dt); throwing(h, h === from ? k : 1 - k); }
      const f = Math.min(1, k / 0.8), drop = shot && k > 0.8 ? (k - 0.8) / 0.2 : 0;
      this.ball.position.set(P.x + (Q.x - P.x) * f, arc(1.75, shot ? hoop.y + 0.1 : 1.45, f, shot ? 1.5 : 0.7) - drop * 1.6, P.z + (Q.z - P.z) * f);
      this.ball.rotation.x += dt * 9;
    } });
    // Hantelecke: einer drückt Kniebeugen, einer schaut zu
    const lifter = inmate(0xd9a577, 0x1a1410, 10, -14.4, 16.9, Math.PI, 0.02, { beard: true, girth: 0.5 }), mate = inmate(0xa8714a, 0x222222, 1, -12.9, 17.2, -2.2);
    const bar = new THREE.Group(), iron = new THREE.MeshLambertMaterial({ color: 0x23272d });
    bar.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.7, 8).rotateZ(Math.PI / 2), iron), ...[-0.74, 0.74].map((x) => new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 18).rotateZ(Math.PI / 2).translate(x, 0, 0), iron)));
    lifter.group.add(bar);
    this.people.push({ h: lifter, step: (dt, t) => { // Überkopfdrücken
      const k = 0.5 + 0.5 * Math.sin(t * 1.9); lifter.animate(0, dt);
      for (const s of ['L', 'R']) { lifter.group.getObjectByName(`arm${s}`)!.rotation.set(-1.35 - 1.6 * k, 0, 0); lifter.group.getObjectByName(`elbow${s}`)!.rotation.x = -1.75 + 1.6 * k; }
      bar.position.set(0, 1.5 + 0.52 * k, 0.3 - 0.12 * k);
    } }, { h: mate, step: (dt) => mate.animate(0, dt) });
    // Rundgang zu zweit am gelben Strich, zwei sitzen am Tisch
    const walkers = [inmate(0xe6b48e, 0x8f7a5a, 1, 0, 0, 0, 0, { old: true }), inmate(0x5c3a25, 0x1a1410, 0, 0, 0, 0)], track: [number, number][] = [[-4.4, 7], [-4.4, 18.6], [-10.6, 18.6], [-10.6, 7]];
    const lens = track.map((p, i) => { const q = track[(i + 1) % 4]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), round = lens.reduce((n, l) => n + l, 0);
    walkers.forEach((h, i) => this.people.push({ h, step: (dt, t) => {
      let s = (t * 1.15 + i * 0.95) % round, k = 0;
      while (s > lens[k]) { s -= lens[k]; k = (k + 1) % 4; }
      const p = track[k], q = track[(k + 1) % 4], u = s / lens[k];
      h.group.position.x = p[0] + (q[0] - p[0]) * u; h.group.position.z = p[1] + (q[1] - p[1]) * u; h.group.rotation.y = Math.atan2(q[0] - p[0], q[1] - p[1]);
      h.animate(1.15, dt);
    } }));
    for (const [z, ry, skin] of [[13.2 - 0.75, 0, 0xc08a5c], [13.2 + 0.75, Math.PI, 0xf0c8a0]] as const) { const h = inmate(skin, 0x3b2616, 1, -7.4, z, ry, -0.03); h.sit(1); this.people.push({ h, step: (dt) => h.animate(0, dt) }); }
    // Wachen: Rundblick auf den beiden vorderen Türmen, Posten am Pförtnerhaus
    for (const [x, z, face] of [[-21, 21, 2.4], [21, 21, -2.4]] as const) { const h = add({ ...WARDEN, seed: x * 0.013 }, x - Math.sign(x) * 1.2, z - 1.2, face, 11.7); this.people.push({ h, step: (dt, t) => { h.group.rotation.y = face + 0.7 * Math.sin(t * 0.35 + x); h.animate(0, dt); } }); }
    const post = add({ ...WARDEN, skin: 0xd9a577, seed: 0.3 }, -3.4, 17.3, 0.5);
    this.people.push({ h: post, step: (dt) => post.animate(0, dt) });
  }

  update(dt: number, px: number, pz: number, time: number) {
    const near = Math.hypot(px - this.x, pz - this.z) < YARD_REACH;
    if (near !== !!this.group.parent) { if (near) { if (!this.built) this.build(); this.scene.add(this.group); } else this.group.removeFromParent(); }
    if (!near) return;
    this.t += dt;
    const day = time > DAY[0] && time < DAY[1];
    for (const o of this.outdoors) o.visible = day; // nachts sind alle in den Zellen
    this.ball.visible = day;
    for (const p of this.people) if (p.h.group.visible) p.step(dt, this.t);
    if (this.held !== null) return;
    const want = Math.hypot(px - this.x, pz - this.z - 21) < GATE_NEAR ? 1 : 0;
    if (want !== this.open) {
      if (this.open === 0 || this.open === 1) this.door(want > 0);
      this.open = want > this.open ? Math.min(1, this.open + dt / 2.4) : Math.max(0, this.open - dt / 2.4);
      this.place();
    }
  }
}
