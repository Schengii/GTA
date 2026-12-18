import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Human } from '../npc/human';

/**
 * Absperrung mit Aufbau-Animation: zwei Beamte gehen das Rechteck von der Ecke am Streifenwagen in entgegengesetzter
 * Richtung ab, stellen alle 2 m einen Leitkegel ab (bücken sich), an Ecken und Seitenmitten eine Bake mit gelber
 * Blinkleuchte, und wickeln dazwischen Flatterband ab. Jeder zweite Kegel trägt eine Leuchte (Lauflicht rundherum),
 * alle Leuchten haben einen Lichtschein (Points, additiv: nachts weithin sichtbar). Danach stehen die Beamten an zwei
 * Ecken Wache. Wenige Zeichenaufrufe: Kegel, Baken, Leuchten je ein InstancedMesh, Schein als ein Points-Objekt.
 */

/** Ein Beamter, den die Absperrung führt (Position wird von hier gesetzt). */
export interface CordonWalker { human: Human; x: number; z: number }
/** Schritt zum Punkt; true, wenn angekommen. Bestimmt der Aufrufer (Kollision, Bodenhöhe). */
export type WalkFn = (w: CordonWalker, tx: number, tz: number, dt: number) => boolean;

export const CONE_GAP = 2.1;
/** Dauer des Abstellens (bücken, Kegel hinstellen) bzw. der Bake. */
export const PLACE_TIME = 0.45, POST_TIME = 0.7;
const TAPE_Y = 0.95;

interface Slot { s: number; x: number; z: number; post: boolean; owner: 0 | 1; idx: number; placedAt: number | null }

let tapeTex: THREE.CanvasTexture | null = null;
/** Rot-weißes Flatterband (ohne DOM, also in Tests, einfarbig). */
export function tapeTexture(): THREE.CanvasTexture | null {
  if (tapeTex) return tapeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#f4f4f4' : '#d8261c'; g.fillRect(k * 16, 0, 16, 8); }
  tapeTex = new THREE.CanvasTexture(c); tapeTex.wrapS = THREE.RepeatWrapping; tapeTex.magFilter = THREE.NearestFilter;
  return tapeTex;
}

let glowTex: THREE.Texture | null | undefined;
function glowTexture(): THREE.Texture | null {
  if (glowTex !== undefined) return glowTex;
  if (typeof document === 'undefined') return (glowTex = null);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}

/** Teil mit Vertexfarbe (je Dreieck nach Höhe der Mitte). */
function colored(g: THREE.BufferGeometry, color: (y: number) => number): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  const p = n.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    col.setHex(color((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3));
    for (let k = 0; k < 3; k++) c.set([col.r, col.g, col.b], (i + k) * 3);
  }
  n.setAttribute('color', new THREE.BufferAttribute(c, 3));
  n.deleteAttribute('uv');
  return n;
}

let coneGeo: THREE.BufferGeometry | null = null, postGeo: THREE.BufferGeometry | null = null;
/** Leitkegel: orange mit zwei weißen Reflexbändern auf schwarzem Fuß. */
export function cordonConeGeometry() {
  return coneGeo ??= mergeGeometries([
    colored(new THREE.ConeGeometry(0.19, 0.68, 12, 6).translate(0, 0.38, 0), (y) => ((y > 0.36 && y < 0.45) || (y > 0.53 && y < 0.6) ? 0xf2f2f2 : 0xff5a10)),
    colored(new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.025, 0), () => 0x1a1a1a),
  ]);
}
/** Bake: rot-weiß geschrägte Tafel auf schwarzem Fuß, oben die Halterung der Leuchte. */
export function cordonPostGeometry() {
  return postGeo ??= mergeGeometries([
    colored(new THREE.BoxGeometry(0.26, 1.0, 0.07, 1, 8).translate(0, 0.62, 0), (y) => (Math.floor((y - 0.1) / 0.125) % 2 ? 0xf2f2f2 : 0xd8261c)),
    colored(new THREE.BoxGeometry(0.5, 0.1, 0.5).translate(0, 0.05, 0), () => 0x222222),
    colored(new THREE.BoxGeometry(0.05, 0.12, 0.05).translate(0, 1.18, 0), () => 0x333333),
  ]);
}
const lampGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10);
const TAPE_H = 0.11;
const AMBER = new THREE.Color(0xffb020), AMBER_OFF = new THREE.Color(0x3a2400), BLACK = new THREE.Color(0);

const easeBack = (t: number) => { const c = 1.7; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };

/** Rein: Schub aus dem gedrehten Rechteck (Mitte cx/cz, halbe Seiten hx/hz, Drehung rot) heraus, siehe `CordonBuild.pushOut`. */
export function cordonPushOut(cx: number, cz: number, hx: number, hz: number, rot: number, x: number, z: number, step: number, margin: number): { x: number; z: number } | null {
  const s = Math.sin(rot), c = Math.cos(rot), dx = x - cx, dz = z - cz;
  const lx = dx * c - dz * s, lz = dx * s + dz * c; // Umkehrung der Eckenformel im Konstruktor
  const ox = hx + margin - Math.abs(lx), oz = hz + margin - Math.abs(lz);
  if (ox <= 0 || oz <= 0) return null;
  let mx = 0, mz = 0;
  if (ox < oz) mx = Math.sign(lx || 1) * Math.min(step, ox); else mz = Math.sign(lz || 1) * Math.min(step, oz);
  return { x: x + mx * c + mz * s, z: z - mx * s + mz * c };
}

export class CordonBuild {
  readonly group = new THREE.Group();
  readonly length: number;
  readonly slots: Slot[] = [];
  /** Zurückgelegter Weg je Beamter (0: vorwärts ab s=0, 1: rückwärts ab s=length). */
  readonly covered: [number, number] = [0, 0];
  /** Wache-Plätze nach dem Aufbau (außen an zwei Ecken, Blick nach außen). */
  readonly guardSpots: { x: number; z: number; heading: number }[];
  private corners: { x: number; z: number }[];
  private cones: THREE.InstancedMesh;
  private posts: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh;
  private halo: THREE.Points;
  private lampSlots: Slot[] = [];
  private tapes: { a: Slot; b: Slot }[] = [];
  /** Alle Bandabschnitte als ein Mesh: je Abschnitt vier Ecken (unten/oben am Anfang, unten/oben am Ende). */
  private tape: THREE.Mesh;
  private walkers: ({ next: number; t: number; state: 'walk' | 'place' | 'guard' } | null)[] = [null, null];
  private clock = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private sc = new THREE.Vector3();

  /** Rechteck um (x, z) mit halben Seiten hx, hz, gedreht um `rot`; s = 0 liegt an der Ecke nächst `start`. */
  constructor(private cx: number, private cz: number, private y: number, private hx: number, private hz: number, private rot = 0, start?: { x: number; z: number }) {
    const s = Math.sin(rot), c = Math.cos(rot);
    let cs = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => ({ x: cx + a * c + b * s, z: cz - a * s + b * c }));
    if (start) { // an der nächsten Ecke beginnen
      let best = 0;
      cs.forEach((p, i) => { if (Math.hypot(p.x - start.x, p.z - start.z) < Math.hypot(cs[best].x - start.x, cs[best].z - start.z)) best = i; });
      cs = [...cs.slice(best), ...cs.slice(0, best)];
    }
    this.corners = cs;
    const side = (i: number) => Math.hypot(cs[(i + 1) % 4].x - cs[i].x, cs[(i + 1) % 4].z - cs[i].z);
    this.length = side(0) + side(1) + side(2) + side(3);
    // Plätze: Baken an Ecken und Seitenmitten, dazwischen Kegel im Abstand CONE_GAP
    let s0 = 0, ci = 0, pi = 0;
    for (let i = 0; i < 4; i++) {
      const L = side(i), a = cs[i], b = cs[(i + 1) % 4];
      const n = Math.max(2, Math.round(L / 2 / CONE_GAP) * 2); // gerade Zahl Abschnitte: Mitte ist eine Bake
      for (let k = 0; k < n; k++) {
        const f = k / n, post = k === 0 || k === n / 2;
        this.slots.push({ s: s0 + f * L, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, post, owner: 0, idx: post ? pi++ : ci++, placedAt: null });
      }
      s0 += L;
    }
    const half = this.length / 2;
    for (const sl of this.slots) sl.owner = sl.s <= half + 1e-6 ? 0 : 1;
    const nCones = ci, nPosts = pi;
    this.cones = new THREE.InstancedMesh(cordonConeGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, nCones));
    this.posts = new THREE.InstancedMesh(cordonPostGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, nPosts));
    for (const im of [this.cones, this.posts]) { im.castShadow = true; im.frustumCulled = false; im.count = im === this.cones ? nCones : nPosts; }
    this.lampSlots = this.slots.filter((sl) => sl.post || sl.idx % 2 === 0);
    this.lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.lampSlots.length);
    this.lamps.frustumCulled = false;
    const hp = new Float32Array(this.lampSlots.length * 3), hc = new Float32Array(this.lampSlots.length * 3);
    this.lampSlots.forEach((sl, i) => hp.set([sl.x, y + (sl.post ? 1.3 : 0.8), sl.z], i * 3));
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hp, 3)); hg.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const tex = glowTexture();
    this.halo = new THREE.Points(hg, new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...(tex ? { map: tex } : {}) }));
    this.halo.frustumCulled = false;
    // Flatterband zwischen benachbarten Baken
    const posts = this.slots.filter((sl) => sl.post);
    this.tapes = posts.map((a, i) => ({ a, b: posts[(i + 1) % posts.length] }));
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.tapes.length * 12), 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.tapes.length * 8), 2)); // u in Metern: ein Muster je Meter
    tg.setIndex(this.tapes.flatMap((_t, i) => [0, 2, 1, 1, 2, 3].map((k) => i * 4 + k)));
    tg.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, y + TAPE_Y, cz), Math.hypot(hx, hz) + 0.2);
    const map = tapeTexture(); // geteilt, nie freigeben
    this.tape = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...(map ? { map } : { color: 0xd8261c }) }));
    this.tape.name = 'tape';
    this.group.add(this.tape, this.cones, this.posts, this.lamps, this.halo);
    this.group.name = 'cordon';
    // Wache: außen an der Start- und der gegenüberliegenden Ecke, Blick nach außen
    this.guardSpots = [cs[0], cs[2]].map((p) => {
      const ox = p.x - cx, oz = p.z - cz, l = Math.hypot(ox, oz) || 1;
      return { x: p.x + (ox / l) * 1.4, z: p.z + (oz / l) * 1.4, heading: Math.atan2(ox, oz) };
    });
    this.refresh();
  }

  get done() { return this.slots.every((s) => s.placedAt !== null); }
  /**
   * Liegt (x, z) innerhalb der Absperrung, schiebt `step` Meter Richtung nächster Seite hinaus
   * (bis `margin` außerhalb); sonst null. Für den Spieler zu Fuß, damit das Band nicht durch ihn läuft.
   */
  pushOut(x: number, z: number, step: number, margin = 0.6): { x: number; z: number } | null {
    return cordonPushOut(this.cx, this.cz, this.hx, this.hz, this.rot, x, z, step, margin);
  }
  get placedCount() { return this.slots.filter((s) => s.placedAt !== null).length; }

  /** Punkt auf dem Umfang bei Bogenlänge s. */
  pointAt(s: number) {
    let r = ((s % this.length) + this.length) % this.length;
    for (let i = 0; i < 4; i++) {
      const a = this.corners[i], b = this.corners[(i + 1) % 4], L = Math.hypot(b.x - a.x, b.z - a.z);
      if (r <= L || i === 3) { const f = Math.min(1, r / L); return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }; }
      r -= L;
    }
    return { ...this.corners[0] };
  }

  /** Plätze eines Beamten in seiner Reihenfolge (0 vorwärts, 1 rückwärts; die Endecke gegenüber gehört Beamtem 0). */
  private route(k: 0 | 1) {
    const own = this.slots.filter((s) => s.owner === k);
    return k === 0 ? own : [...own].reverse();
  }

  /**
   * Führt Beamten k (0 vorwärts, 1 rückwärts) einen Schritt: zum nächsten Platz gehen, sich bücken und Kegel bzw. Bake
   * aufstellen, danach Wache stehen. Gibt true, sobald seine Hälfte steht.
   */
  drive(k: 0 | 1, w: CordonWalker, dt: number, walk: WalkFn): boolean {
    const st = this.walkers[k] ??= { next: 0, t: 0, state: 'walk' };
    const route = this.route(k);
    if (st.state === 'guard' || st.next >= route.length) {
      if (st.state !== 'guard') this.covered[k] = this.length / 2; // Band an der Bake am Treffpunkt festknoten
      st.state = 'guard';
      w.human.crouch(0);
      const g = this.guardSpots[k];
      if (walk(w, g.x, g.z, dt)) {
        let d = g.heading - w.human.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        w.human.group.rotation.y += d * Math.min(1, dt * 4);
      }
      return true;
    }
    const sl = route[st.next];
    if (st.state === 'walk') {
      w.human.crouch(0);
      const prev = st.next > 0 ? route[st.next - 1] : null;
      const before = prev ? this.along(k, prev) : 0, target = this.along(k, sl);
      // Band wickelt sich mit dem Schritt ab: Fortschritt nach verbleibender Entfernung zum Platz
      const segLen = Math.max(0.01, target - before), dist = Math.hypot(sl.x - w.x, sl.z - w.z);
      this.covered[k] = Math.max(this.covered[k], before + segLen * THREE.MathUtils.clamp(1 - dist / segLen, 0, 1));
      // Kegel stellen sie beim Vorbeigehen ab: Ziel leicht innen neben dem Platz, damit der Kegel nicht im Fuß steht
      const ix = this.cx - sl.x, iz = this.cz - sl.z, il = Math.hypot(ix, iz) || 1;
      st.t += dt; // hängt der Beamte fest (Hauswand, Auto), stellt er nach 5 s trotzdem ab
      if (walk(w, sl.x + (ix / il) * 0.55, sl.z + (iz / il) * 0.55, dt) || st.t > 5) { st.state = 'place'; st.t = 0; }
      return false;
    }
    // Abstellen: bücken (Bake: tiefer und länger), Kegel erscheint in der Mitte der Bewegung
    const dur = sl.post ? POST_TIME : PLACE_TIME;
    st.t += dt;
    const f = Math.min(1, st.t / dur);
    w.human.crouch(Math.sin(f * Math.PI) * (sl.post ? 0.75 : 0.55));
    w.human.animate(0, dt);
    let d = Math.atan2(sl.x - w.x, sl.z - w.z) - w.human.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    w.human.group.rotation.y += d * Math.min(1, dt * 10);
    if (f >= 0.5 && sl.placedAt === null) { sl.placedAt = this.clock; this.covered[k] = Math.max(this.covered[k], this.along(k, sl)); }
    if (f >= 1) { st.state = 'walk'; st.t = 0; st.next++; w.human.crouch(0); }
    return false;
  }

  /** Weg des Beamten k bis zum Platz (0 vorwärts ab s=0, 1 rückwärts ab s=length). */
  private along(k: 0 | 1, sl: Slot) { return k === 0 ? sl.s : this.length - sl.s; }

  /** Alles sofort aufstellen (z. B. wenn kein Beamter da ist). */
  placeAll(stagger = 0) {
    this.slots.forEach((s, i) => { if (s.placedAt === null) s.placedAt = this.clock - 1 + (stagger > 0 ? 1 + i * stagger : 0); });
    if (stagger > 0) this.staggered = true; else this.covered[0] = this.covered[1] = this.length / 2;
  }
  private staggered = false;

  /** Aufpopp-Animation, Band, Blinken. */
  update(dt: number) {
    this.clock += dt;
    if (this.staggered) { // Band folgt den schon stehenden Plätzen
      for (const k of [0, 1] as const) for (const sl of this.slots) if (sl.owner === k && sl.placedAt !== null && sl.placedAt <= this.clock) this.covered[k] = Math.max(this.covered[k], this.along(k, sl));
      if (this.slots.every((sl) => sl.placedAt !== null && sl.placedAt <= this.clock)) { this.staggered = false; this.covered[0] = this.covered[1] = this.length / 2; }
    }
    this.refresh();
  }

  private refresh() {
    const { m, q, v, sc } = this, y = this.y;
    for (const sl of this.slots) {
      const age = sl.placedAt === null ? -1 : this.clock - sl.placedAt;
      const k = age < 0 ? 0 : easeBack(Math.min(1, age / 0.25));
      q.setFromAxisAngle(v.set(0, 1, 0), sl.post ? Math.atan2(this.cx - sl.x, this.cz - sl.z) : sl.idx * 0.7);
      // Kegel fällt aus Handhöhe auf den Boden und federt kurz nach (statt am Boden aufzupoppen)
      const drop = age < 0 ? 0 : Math.max(0, 1 - age / 0.22), lift = drop * drop * (sl.post ? 0.5 : 0.35);
      m.compose(v.set(sl.x, y + lift, sl.z), q, sc.setScalar(age < 0 ? 0 : Math.max(0.01, 0.85 + 0.15 * k)));
      (sl.post ? this.posts : this.cones).setMatrixAt(sl.idx, m);
    }
    this.cones.instanceMatrix.needsUpdate = true; this.posts.instanceMatrix.needsUpdate = true;
    // Leuchten: Baken blinken doppelt im Wechsel, Kegelleuchten laufen als Lauflicht um die Absperrung
    const hc = this.halo.geometry.attributes.color as THREE.BufferAttribute;
    const chase = Math.floor(this.clock * 9);
    this.lampSlots.forEach((sl, i) => {
      const placed = sl.placedAt !== null && sl.placedAt <= this.clock;
      const on = sl.post ? ((this.clock * 1.6 + (sl.idx % 2) * 0.5) % 1) < 0.18 || (((this.clock * 1.6 + (sl.idx % 2) * 0.5) % 1) > 0.28 && ((this.clock * 1.6 + (sl.idx % 2) * 0.5) % 1) < 0.4) : ((sl.idx / 2 - chase) % 5 + 5) % 5 === 0;
      m.compose(v.set(sl.x, y + (sl.post ? 1.29 : 0.77), sl.z), q.identity(), sc.setScalar(placed ? 1 : 0));
      this.lamps.setMatrixAt(i, m);
      this.lamps.setColorAt(i, placed && on ? AMBER : AMBER_OFF);
      const c = placed && on ? AMBER : BLACK;
      hc.setXYZ(i, c.r, c.g, c.b);
    });
    this.lamps.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    hc.needsUpdate = true;
    // Band: von der Bake bis zur Hand des Beamten, der den Abschnitt abgeht
    const pos = this.tape.geometry.attributes.position as THREE.BufferAttribute, uv = this.tape.geometry.attributes.uv as THREE.BufferAttribute;
    this.tapes.forEach(({ a, b }, i) => {
      const sa = a.s, sb = b.s === 0 ? this.length : b.s, len = Math.hypot(b.x - a.x, b.z - a.z);
      const fwd = sb <= this.length / 2 + 1e-6; // Abschnitt in der Hälfte von Beamtem 0
      const reach = fwd ? this.covered[0] - sa : this.covered[1] - (this.length - sb);
      const f = THREE.MathUtils.clamp(reach / (sb - sa), 0, 1);
      const [from, to] = fwd ? [a, b] : [b, a], g = f > 0.01 ? f : 0; // noch nicht abgewickelt: Fläche ohne Länge
      for (let k = 0; k < 4; k++) {
        const end = k >> 1, up = k & 1, at = end ? g : 0;
        pos.setXYZ(i * 4 + k, from.x + (to.x - from.x) * at, y + TAPE_Y + (up - 0.5) * TAPE_H, from.z + (to.z - from.z) * at);
        uv.setXY(i * 4 + k, len * at, up);
      }
    });
    pos.needsUpdate = uv.needsUpdate = true;
  }

  /** Aus der Szene nehmen und eigene Materialien freigeben (Geometrien sind geteilt). */
  dispose() {
    this.group.removeFromParent();
    for (const o of [this.cones, this.posts, this.lamps]) { (o.material as THREE.Material).dispose(); o.dispose(); }
    this.halo.geometry.dispose(); (this.halo.material as THREE.Material).dispose();
    this.tape.geometry.dispose(); (this.tape.material as THREE.Material).dispose();
  }
}
