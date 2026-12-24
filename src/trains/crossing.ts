import * as THREE from 'three';
import { Mesher } from '../render/mesher';
import { merge, rod, type Geo } from '../render/vcGeo';
import { ROAD } from '../world/dims';
import { GATE_DZ, GATE_X, RAIL_H, crossingTracks, gapX } from '../world/rail';
import type { Collider } from '../world/city';
import { railMaterial } from '../world/railScene';
import { modelKit } from '../world/modelKit';
import { carModel } from '../vehicles/carData';

/**
 * Bahnübergang (Teil des nachgeladenen Zug-Moduls): je Anfahrt eine Halbschranke mit Antriebskasten, Gegengewicht und roten
 * Leuchten am Baum, daneben das Andreaskreuz mit rotem Wechselblinklicht und Läutewerk. Alle Übergänge teilen sich die Geometrien.
 */
/** Länge des Baums (deckt die ankommende Fahrspur) und Winkel der offenen Schranke (Bogenmaß). */
export const GATE_LEN = ROAD / 2 + 0.1, GATE_OPEN = 1.42;
/** Drehpunkt über dem Gehweg. */
const PIVOT_Y = 1.0;
/** Unter diesem Winkel (Bogenmaß) ist der Baum tief genug für die Hitbox; Ausfahrt-Schranken schließen so viele Sekunden nach dem Beginn. */
const HIT_ANGLE = 0.45, EXIT_DELAY = 3.5;
const RED = 0xc4281c, WHITE = 0xf4f0e4, GREY = 0x8d949a, DARK = 0x1b1e22, STEEL = 0x59616a;

/** Andreaskreuz: zwei weiße Balken mit roten Enden, Mitte (0, y, z). Spitzwinklig liegend wie im Original. */
function saltire(m: Mesher, y: number, z: number) {
  for (const a of [0.62, -0.62]) {
    const c = Math.cos(a), s = Math.sin(a), bar = (d0: number, d1: number, w: number, dz: number, col: number) => {
      const p = (d: number, e: number): [number, number, number] => [d * c - e * s, y + d * s + e * c, z + dz];
      m.quad(p(d0, -w), p(d1, -w), p(d1, w), p(d0, w), col);
    };
    bar(-0.72, 0.72, 0.105, 0.02, RED); bar(-0.5, 0.5, 0.075, 0.026, WHITE);
    const back = (d: number, e: number): [number, number, number] => [d * c - e * s, y + d * s + e * c, z + 0.012];
    m.quad(back(0.72, -0.105), back(-0.72, -0.105), back(-0.72, 0.105), back(0.72, 0.105), GREY);
  }
}

/** Feste Teile einer Anfahrt; lokal: Straße in +x, Blick des Autofahrers nach -z (die Vorderseite zeigt nach +z). */
function postGeometry(): THREE.BufferGeometry {
  const m = new Mesher();
  // Antrieb: Betonsockel, Gehäuse mit Tür, Dach
  m.box(0, 0, 0, 0.62, 0.12, 0.75, 0x9a978f, 2).box(0, 0.12, 0, 0.42, 1.05, 0.55, 0xb9bec2).box(0, 1.17, 0, 0.48, 0.06, 0.62, STEEL).box(0, 0.25, 0.278, 0.3, 0.75, 0.01, 0xa3a9ae).box(0.1, 0.6, 0.285, 0.03, 0.12, 0.012, DARK);
  m.box(0, 0.9, 0.283, 0.3, 0.1, 0.008, RED);
  // Mast mit Andreaskreuz, Lichtzeichen und Läutewerk, neben dem Antrieb nach außen versetzt
  m.rod([-0.05, 0, 0.75], [-0.05, 3.3, 0.75], 0.055, GREY, 7); m.box(-0.05, 0, 0.75, 0.4, 0.1, 0.4, 0x9a978f, 2);
  saltire(m, 2.95, 0.8);
  m.box(-0.05, 1.75, 0.8, 0.86, 0.5, 0.05, DARK).box(-0.05, 1.71, 0.79, 0.92, 0.04, 0.06, WHITE).box(-0.05, 2.25, 0.79, 0.92, 0.04, 0.06, WHITE); // Blende
  for (const x of [-0.27, 0.17]) for (let k = 0; k < 6; k++) { // Schuten über den Leuchten
    const a = (k / 5) * Math.PI, b = ((k + 1) / 5) * Math.PI;
    if (k < 5) m.quad([x + Math.cos(b) * 0.165, 2.0 + Math.sin(b) * 0.165, 0.82], [x + Math.cos(b) * 0.165, 2.0 + Math.sin(b) * 0.165, 1.0], [x + Math.cos(a) * 0.165, 2.0 + Math.sin(a) * 0.165, 1.0], [x + Math.cos(a) * 0.165, 2.0 + Math.sin(a) * 0.165, 0.82], 0x2a2d31, 0, true);
  }
  m.rod([-0.05, 3.3, 0.75], [-0.05, 3.42, 0.75], 0.15, 0x6b7177, 10, 0.05); // Läutewerk (Glocke)
  return m.build();
}

/** Schrankenbaum: lokal entlang +x ab Drehpunkt, rot-weiße Felder, Gegengewicht, zwei Verstrebungen; Auflage an der Spitze. */
function armGeometry(): THREE.BufferGeometry {
  const m = new Mesher(), n = 8, l = GATE_LEN / n;
  for (let k = 0; k < n; k++) m.box(0.25 + (k + 0.5) * l, -0.06, 0, l, 0.12 - k * 0.004, 0.06, k % 2 ? WHITE : RED, 0, 0, true);
  m.box(-0.1, -0.1, 0, 0.75, 0.2, 0.1, STEEL, 0, 0, true);
  for (const z of [-0.36, 0.36]) m.box(-0.5, -0.05, z * 0.5, 0.8, 0.1, 0.05, STEEL, 0, 0, true);
  m.box(-0.95, -0.24, 0, 0.3, 0.48, 0.5, 0x3a3e44, 0, 0, true); // Gegengewicht
  for (let k = 0; k < 9; k++) { const x = 1.0 + k * 0.72; m.rod([x, -0.06, 0], [x, -0.52, 0], 0.012, k % 2 ? RED : WHITE, 4); } // Behang gegen Unterlaufen
  m.rod([1.0, -0.52, 0], [1.0 + 8 * 0.72, -0.52, 0], 0.012, WHITE, 4);
  return m.build();
}

const disc = (x: number, y: number, z: number, r: number, color: number): Geo => rod(x, y, z, x, y, z + 0.05, r, color, 12);
/** Modell aus Blender (`railModels.ts`), sonst das einfache Teil. */
const model = (name: string, simple: () => THREE.BufferGeometry) => (carModel(name) ? modelKit().put(name, 0, 0, 0).all()! : simple());
const fineMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
interface Shared { post: THREE.BufferGeometry; arm: THREE.BufferGeometry; lamp: [THREE.BufferGeometry, THREE.BufferGeometry]; led: THREE.BufferGeometry }
let shared: Shared | null = null;
const geometries = (): Shared => (shared ??= {
  post: model('Schrankenantrieb', postGeometry), arm: model('Schrankenbaum', armGeometry),
  lamp: [-0.27, 0.17].map((x) => disc(x, 2.0, 0.82, 0.13, 0xffffff)) as [Geo, Geo],
  led: (() => { const m = new Mesher(); for (const x of [2.4, 4.6, GATE_LEN + 0.1]) m.box(x, 0.06, 0, 0.16, 0.1, 0.12, 0xffffff); return m.build(); })(),
});
const on = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(1.6) }), off = new THREE.MeshBasicMaterial({ color: 0x3a0c0a });

/** Ein aufgebauter Bahnübergang; `update` stellt Schranken und Blinklicht. */
export class CrossingGate {
  readonly group = new THREE.Group();
  readonly arms: THREE.Group[] = [];
  private readonly lamps: [THREE.Mesh, THREE.Mesh][] = [];
  private readonly leds: THREE.Mesh[] = [];
  /** Baumstellung der Einfahrt-Schranken (je Seite die Fahrspur, die auf den Übergang zufährt): 0 = geschlossen, `GATE_OPEN` = offen. */
  angle = GATE_OPEN;
  /** Baumstellung der Ausfahrt-Schranken (die andere Fahrspur je Seite): schließen verzögert und nie über einem Fahrzeug im Übergang. */
  exitAngle = GATE_OPEN;
  private readonly exit: boolean[] = [];
  /** Hitbox je Baum: Kreise entlang des Baums; aktiv nur bei gesenktem Baum. */
  private readonly hit: { cols: Collider[] }[] = [];
  constructor(readonly k: number, scene: THREE.Scene, private extra: Collider[] = []) {
    const g = geometries(), ts = crossingTracks(k), mat = carModel('Schrankenbaum') ? fineMat : railMaterial();
    // Ruhende Teile (Pfosten mit Andreaskreuz, je Blinklicht eine Lampe) aller vier Seiten fassen wir zu je einem Mesh zusammen: 20 statt 5 Draw-Calls je Seite
    const posts: THREE.BufferGeometry[] = [], lampsA: Geo[] = [], lampsB: Geo[] = [], at = new THREE.Matrix4();
    for (const s of [-1, 1]) for (const l of [-1, 1]) { // beide Seiten des Gleises, beide Fahrspuren (l = Straßenhälfte); Einfahrt: s === l
      const side = new THREE.Group();
      side.position.set(gapX(k) + l * GATE_X, RAIL_H, (s < 0 ? ts[0] : ts[ts.length - 1]) + s * GATE_DZ);
      side.rotation.y = s < 0 ? Math.PI : 0; // Andreaskreuz und Lichtzeichen blicken auf beiden Straßenseiten vom Gleis weg, zu den Wartenden
      const arm = new THREE.Group(), boom = new THREE.Mesh(g.arm, mat), led = new THREE.Mesh(g.led, off);
      boom.castShadow = true;
      side.updateMatrix(); at.copy(side.matrix);
      posts.push(g.post.clone().applyMatrix4(at)); lampsA.push(g.lamp[0].clone().applyMatrix4(at)); lampsB.push(g.lamp[1].clone().applyMatrix4(at));
      arm.position.set(0, PIVOT_Y, -0.36); arm.rotation.y = s === l ? Math.PI : 0; // der Baum zeigt zur Straßenmitte (Einfahrt: lokal -x)
      const tilt = new THREE.Group(); tilt.add(boom, led); arm.add(tilt);
      side.add(arm);
      this.arms.push(tilt); this.leds.push(led); this.exit.push(s !== l);
      const pz = side.position.z - s * 0.36, cols: Collider[] = [];
      for (let t = 0.5; t < GATE_LEN; t += 0.55) cols.push({ x: side.position.x - l * t, z: pz, r: -1e3, h: 1.4 });
      this.extra.push(...cols); this.hit.push({ cols });
      this.group.add(side);
    }
    const post = new THREE.Mesh(merge(posts), mat);
    post.castShadow = true;
    const pair: [THREE.Mesh, THREE.Mesh] = [new THREE.Mesh(merge(lampsA), off), new THREE.Mesh(merge(lampsB), off)];
    this.group.add(post, ...pair);
    this.lamps.push(pair);
    scene.add(this.group);
    this.pose();
  }
  private since = 0;
  private pose() {
    this.arms.forEach((a, i) => { a.rotation.z = this.exit[i] ? this.exitAngle : this.angle; });
    this.hit.forEach((h, i) => { const a = this.exit[i] ? this.exitAngle : this.angle, on = a < HIT_ANGLE; for (const c of h.cols) c.r = on ? 0.22 : -1e3; });
  }
  /** `blink`: laufende Zeit (s). Beim Schließen blinkt erst das Licht, die Bäume folgen kurz danach. */
  update(dt: number, closed: boolean, blink: number, occupied = false) {
    this.since = closed ? this.since + dt : 0;
    const target = closed && this.since > 1.2 ? 0 : closed ? this.angle : GATE_OPEN, step = dt * 0.55;
    this.angle += Math.max(-step, Math.min(step, target - this.angle));
    // Ausfahrt: erst nach den Einfahrt-Schranken und nur, wenn kein Fahrzeug mehr im Übergang steht (nie ein Wagen eingesperrt)
    const exitTarget = !closed ? GATE_OPEN : this.since > EXIT_DELAY && !occupied ? 0 : this.exitAngle;
    this.exitAngle += Math.max(-step, Math.min(step, exitTarget - this.exitAngle));
    this.pose();
    const phase = Math.floor(blink * 2) % 2, lit = closed || this.angle < GATE_OPEN - 0.05 || this.exitAngle < GATE_OPEN - 0.05;
    for (const [a, b] of this.lamps) { a.material = lit && phase === 0 ? on : off; b.material = lit && phase === 1 ? on : off; }
    for (const l of this.leds) l.material = lit ? on : off;
  }
  dispose() {
    this.group.removeFromParent();
    for (const h of this.hit) for (const c of h.cols) { const i = this.extra.indexOf(c); if (i >= 0) this.extra.splice(i, 1); }
  }
}
