import { roadHazards } from './obstacleAvoid';
import * as THREE from 'three';
import { bakeGeometry, coneGeometry, kitMaterial } from '../render/trafficKit';
import { TrunkLid, trunkWalk } from '../npc/spikeCrew';
import { gearGeometry, gearMat } from './gearModels';
import type { Human } from '../npc/human';
import type { Vehicle } from '../vehicles/vehicle';

/**
 * Absperrung mit Auf- und Abbau: Die beiden Beamten holen das Material aus dem Kofferraum des Streifenwagens (Klappe geht auf),
 * tragen Kegelstapel und Ständerbündel und gehen das Rechteck von der Ecke am Wagen in entgegengesetzter Richtung ab. Alle 2 m
 * setzen sie einen Leitkegel ab, an Ecken und Seitenmitten einen Absperrständer mit gelber Blinkleuchte, und wickeln dazwischen
 * Flatterband ab, das durchhängt und im Wind flattert. Danach klappt jeder ein Faltsignal auf und hält Wache. `pack` räumt alles in
 * umgekehrter Reihenfolge wieder ein. Jeder zweite Kegel trägt eine Leuchte (Lauflicht rundherum), alle Leuchten haben einen
 * Lichtschein (Points, additiv: nachts weithin sichtbar). Wenige Zeichenaufrufe: Kegel, Ständer, Leuchten, Faltsignale je ein
 * InstancedMesh (auch für das getragene Material), Schein als ein Points-Objekt. Ständer und Faltsignal: `scripts/blender/absperrung.py`.
 */

/** Ein Beamter, den die Absperrung führt (Position wird von hier gesetzt). */
export interface CordonWalker { human: Human; x: number; z: number }
/** Schritt zum Punkt; true, wenn angekommen. Bestimmt der Aufrufer (Kollision, Bodenhöhe). */
export type WalkFn = (w: CordonWalker, tx: number, tz: number, dt: number) => boolean;

export const CONE_GAP = 2.1;
/** Dauer des Abstellens (bücken, Kegel hinstellen) bzw. der Bake. */
export const PLACE_TIME = 0.45, POST_TIME = 0.7;
/** Am Kofferraum Material nehmen bzw. verstauen, Faltsignal aufklappen (s). */
export const TAKE_TIME = 1.1, SIGN_TIME = 0.9;
const TAPE_Y = 0.95;
/** Teilstücke je Bandabschnitt (Durchhang), so viele Kegel sieht man höchstens im getragenen Stapel. */
const TAPE_STEPS = 6, STACK = 5;

interface Slot { s: number; x: number; z: number; post: boolean; owner: 0 | 1; idx: number; placedAt: number | null; /** von Hand abgestellt (kein Aufpoppen) */ hand?: boolean }
/** Was ein Beamter gerade trägt: Standort, Blick, Teile (oberstes zuerst) und das Teil zwischen Hand und Boden (0 = Hand, 1 = Boden). */
interface Carry { x: number; z: number; h: number; seen: number; held: Slot[]; move: { sl: Slot; k: number } | null }
type BuildState = 'fetch' | 'take' | 'walk' | 'place' | 'guard';
interface Packer { halves: (0 | 1)[]; next: number; t: number; state: 'walk' | 'lift' | 'stow' | 'gone'; way?: { x: number; z: number }[] }

let tapeTex: THREE.CanvasTexture | null = null;
/** Rot-weißes Flatterband mit Aufdruck, eine Wiederholung je 2 m (ohne DOM, also in Tests, einfarbig). */
export function tapeTexture(): THREE.CanvasTexture | null {
  if (tapeTex) return tapeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 512, 32); // zwei Meter: Schrägstreifen, dazwischen der Aufdruck
  g.fillStyle = '#d0221a';
  for (let k = 0; k < 6; k++) { const x = k * 32; g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
  g.fillRect(208, 0, 304, 5); g.fillRect(208, 27, 304, 5);
  g.font = '800 21px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POLIZEIABSPERRUNG', 360, 17, 286);
  tapeTex = new THREE.CanvasTexture(c); tapeTex.wrapS = THREE.RepeatWrapping; tapeTex.colorSpace = THREE.SRGBColorSpace; tapeTex.anisotropy = 8;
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

const lampGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10);
const TAPE_H = 0.11, TAPE_VERTS = (TAPE_STEPS + 1) * 2;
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
  private cones: THREE.InstancedMesh;
  private posts: THREE.InstancedMesh;
  private lamps: THREE.InstancedMesh;
  private halo: THREE.Points;
  private signs: THREE.InstancedMesh | null = null;
  /** Aufklappzeit und Platz der beiden Faltsignale. */
  private signAt: (number | null)[] = [null, null];
  private lampSlots: Slot[] = [];
  private tapes: { a: Slot; b: Slot }[] = [];
  /** Alle Bandabschnitte als ein Mesh: je Abschnitt `TAPE_STEPS` Teilstücke mit Ecken unten/oben. */
  private tape: THREE.Mesh;
  private walkers: ({ next: number; t: number; state: BuildState; way?: { x: number; z: number }[] } | null)[] = [null, null];
  private carries: (Carry | null)[] = [null, null];
  private packers: Packer[] = [];
  private lid: TrunkLid | null = null;
  private lidK = 0;
  private lidWant = 0;
  private clock = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private sc = new THREE.Vector3();

  /** Rechteck um (x, z) mit halben Seiten hx, hz, gedreht um `rot`; s = 0 liegt an der Ecke nächst `start`. `car`: Streifenwagen, aus dem das Material kommt. */
  constructor(readonly cx: number, readonly cz: number, private y: number, private hx: number, private hz: number, private rot = 0, start?: { x: number; z: number }, private car: Vehicle | null = null) {
    const s = Math.sin(rot), c = Math.cos(rot);
    let cs = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => ({ x: cx + a * c + b * s, z: cz - a * s + b * c }));
    if (start) { // an der nächsten Ecke beginnen
      let best = 0;
      cs.forEach((p, i) => { if (Math.hypot(p.x - start.x, p.z - start.z) < Math.hypot(cs[best].x - start.x, cs[best].z - start.z)) best = i; });
      cs = [...cs.slice(best), ...cs.slice(0, best)];
    }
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
    this.cones = new THREE.InstancedMesh(coneGeometry(), kitMaterial(), Math.max(1, nCones));
    this.posts = new THREE.InstancedMesh(gearGeometry('Absperrstaender') ?? bakeGeometry(), gearGeometry('Absperrstaender') ? gearMat : kitMaterial(), Math.max(1, nPosts));
    const fold = gearGeometry('Faltsignal');
    if (fold) { this.signs = new THREE.InstancedMesh(fold, gearMat, 2); this.signs.castShadow = true; this.signs.frustumCulled = false; this.signs.name = 'faltsignale'; this.group.add(this.signs); }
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
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.tapes.length * TAPE_VERTS * 3), 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.tapes.length * TAPE_VERTS * 2), 2)); // u: eine Wiederholung je 2 m
    tg.setIndex(this.tapes.flatMap((_t, i) => Array.from({ length: TAPE_STEPS }, (_q, n) => [0, 2, 1, 1, 2, 3].map((k) => i * TAPE_VERTS + n * 2 + k)).flat()));
    tg.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, y + TAPE_Y, cz), Math.hypot(hx, hz) + 1.5);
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

  /** Plätze eines Beamten in seiner Reihenfolge (0 vorwärts, 1 rückwärts; die Endecke gegenüber gehört Beamtem 0). */
  private route(k: 0 | 1) {
    const own = this.slots.filter((s) => s.owner === k);
    return k === 0 ? own : [...own].reverse();
  }

  /** Merkt, wo Beamter `i` steht und was er trägt; solange er etwas in den Händen hat, greifen beide Hände zu. */
  private hold(i: number, w: CordonWalker, held: Slot[], move: Carry['move'] = null) {
    this.carries[i] = { x: w.x, z: w.z, h: w.human.group.rotation.y, seen: this.clock, held, move };
    w.human.grip?.(held.length || move ? 1 : 0);
  }
  private turn(w: CordonWalker, tx: number, tz: number, k: number) {
    let d = Math.atan2(tx - w.x, tz - w.z) - w.human.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    w.human.group.rotation.y += d * Math.min(1, k);
  }
  /** Am Kofferraum: hinter dem Wagen stehen, Klappe offen, über die Kante beugen. true nach `TAKE_TIME`. */
  private atTrunk(w: CordonWalker, t: number, dt: number): boolean {
    this.lidWant = this.clock;
    this.turn(w, this.car!.x, this.car!.z, dt * 10);
    w.human.crouch(0.32 * Math.sin(Math.min(1, t / TAKE_TIME) * Math.PI)); w.human.animate(0, dt);
    return t >= TAKE_TIME;
  }
  /** Weg zum Kofferraum: um die Heckecke auf der Seite, auf der der Beamte steht; der zweite stellt sich daneben. */
  private toTrunk(w: CordonWalker, i: number) {
    const v = this.car!, p = trunkWalk(v), rx = Math.cos(v.heading), rz = -Math.sin(v.heading), lat = (w.x - v.x) * rx + (w.z - v.z) * rz;
    const corner = { x: p.trunk.x + rx * Math.sign(lat || 1) * (v.spec.width / 2 + 0.75), z: p.trunk.z + rz * Math.sign(lat || 1) * (v.spec.width / 2 + 0.75) }, o = i ? 0.42 : -0.42;
    const behind = (w.x - v.x) * Math.sin(v.heading) + (w.z - v.z) * Math.cos(v.heading) < -v.spec.length / 2 - 0.4;
    return [...(behind ? [] : [corner]), { x: p.trunk.x + rx * o, z: p.trunk.z + rz * o }];
  }

  /**
   * Führt Beamten k (0 vorwärts, 1 rückwärts) einen Schritt: Material aus dem Kofferraum holen, zum nächsten Platz gehen, sich
   * bücken und Kegel bzw. Ständer abstellen, danach Faltsignal aufklappen und Wache stehen. Gibt true, sobald seine Hälfte steht.
   */
  drive(k: 0 | 1, w: CordonWalker, dt: number, walk: WalkFn): boolean {
    const st = this.walkers[k] ??= { next: 0, t: 0, state: this.car ? 'fetch' : 'walk' };
    const route = this.route(k);
    if (st.state === 'fetch' || st.state === 'take') {
      st.t += dt; this.hold(k, w, []);
      if (st.state === 'fetch') {
        w.human.crouch(0);
        const way = st.way ??= this.toTrunk(w, k);
        if (walk(w, way[0].x, way[0].z, dt)) way.shift();
        if (!way.length || st.t > 7) { st.state = 'take'; st.t = 0; }
      } else if (this.atTrunk(w, st.t, dt)) { st.state = 'walk'; st.t = 0; w.human.crouch(0); }
      return false;
    }
    if (st.state === 'guard' || st.next >= route.length) {
      if (st.state !== 'guard') { this.covered[k] = this.length / 2; st.t = 0; } // Band am Ständer am Treffpunkt festknoten
      st.state = 'guard';
      this.hold(k, w, []);
      const g = this.guardSpots[k];
      if (walk(w, g.x, g.z, dt)) {
        const sp = this.signSpot(k);
        if (st.t < SIGN_TIME && this.signs) { // Faltsignal aufstellen und aufklappen
          st.t += dt;
          this.turn(w, sp.x, sp.z, dt * 10);
          w.human.crouch(0.6 * Math.sin(Math.min(1, st.t / SIGN_TIME) * Math.PI)); w.human.animate(0, dt);
          if (st.t > SIGN_TIME * 0.4) this.signAt[k] ??= this.clock;
          return true;
        }
        let d = g.heading - w.human.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        w.human.group.rotation.y += d * Math.min(1, dt * 4);
      }
      w.human.crouch(0);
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
      const p = this.beside(sl);
      st.t += dt; // hängt der Beamte fest (Hauswand, Auto), stellt er nach 5 s trotzdem ab
      if (walk(w, p.x, p.z, dt) || st.t > 5) { st.state = 'place'; st.t = 0; }
      this.hold(k, w, route.slice(st.next));
      return false;
    }
    // Abstellen: bücken (Ständer: tiefer und länger), das oberste Teil wandert aus den Händen auf den Boden
    const dur = sl.post ? POST_TIME : PLACE_TIME;
    st.t += dt;
    const f = Math.min(1, st.t / dur);
    w.human.crouch(Math.sin(f * Math.PI) * (sl.post ? 0.75 : 0.55));
    w.human.animate(0, dt);
    this.turn(w, sl.x, sl.z, dt * 10);
    if (f >= 0.5 && sl.placedAt === null) { sl.placedAt = this.clock; sl.hand = true; this.covered[k] = Math.max(this.covered[k], this.along(k, sl)); }
    this.hold(k, w, route.slice(st.next + 1), sl.placedAt === null ? { sl, k: f / 0.5 } : null);
    if (f >= 1) { st.state = 'walk'; st.t = 0; st.next++; w.human.crouch(0); }
    return false;
  }

  /** Standplatz neben einem Kegel (leicht innen). */
  private beside(sl: Slot) { const ix = this.cx - sl.x, iz = this.cz - sl.z, il = Math.hypot(ix, iz) || 1; return { x: sl.x + (ix / il) * 0.55, z: sl.z + (iz / il) * 0.55 }; }
  /** Faltsignal: vor dem Wachposten, vom Tatort weg. */
  private signSpot(k: number) { const g = this.guardSpots[k]; return { x: g.x + Math.sin(g.heading) * 0.95, z: g.z + Math.cos(g.heading) * 0.95 }; }

  /**
   * Abbau: Die Beamten `ws` (ein oder zwei) sammeln Kegel und Ständer in umgekehrter Reihenfolge ein, wickeln das Band auf und
   * verstauen alles im Kofferraum. true, wenn alles eingeräumt ist (auch ohne Beamte: dann räumt der Aufrufer auf).
   */
  pack(ws: readonly CordonWalker[], dt: number, walk: WalkFn): boolean {
    let all = true;
    if (this.packers.length > ws.length) this.packers = []; // einer fällt aus: der andere räumt alles ein
    ws.slice(0, 2).forEach((w, i) => {
      const p = this.packers[i] ??= { halves: ws.length > 1 ? [i as 0 | 1] : [1, 0], next: 0, t: 0, state: 'walk' };
      if (p.state === 'gone') return;
      all = false;
      p.t += dt;
      const list = p.halves.flatMap((k) => this.route(k).reverse().map((sl) => ({ sl, k }))), held = list.slice(0, p.next).map((q) => q.sl).reverse();
      if (p.next === 0 && p.t < 3) for (const k of p.halves) if (this.signAt[k] !== null) { // zuerst das Faltsignal zuklappen
        this.signAt[k] = null; if (ws.length === 1) this.signAt[1 - k] = null;
      }
      const cur = list[p.next];
      if (cur && cur.sl.placedAt === null && p.state === 'walk') { p.next++; return; } // stand noch gar nicht
      if (cur && p.state === 'walk') {
        w.human.crouch(0);
        const prev = list[p.next + 1], to = this.along(cur.k, cur.sl), at = this.beside(cur.sl);
        this.covered[cur.k] = Math.min(this.covered[cur.k], Math.max(to, prev && prev.k === cur.k ? this.along(prev.k, prev.sl) : 0));
        this.hold(i, w, held);
        if (walk(w, at.x, at.z, dt) || p.t > 6) { p.state = 'lift'; p.t = 0; }
      } else if (cur) {
        const dur = cur.sl.post ? POST_TIME : PLACE_TIME, f = Math.min(1, p.t / dur);
        w.human.crouch(Math.sin(f * Math.PI) * (cur.sl.post ? 0.75 : 0.55)); w.human.animate(0, dt);
        this.turn(w, cur.sl.x, cur.sl.z, dt * 10);
        if (f >= 0.4 && cur.sl.placedAt !== null) { cur.sl.placedAt = null; this.covered[cur.k] = list[p.next + 1]?.k === cur.k ? Math.min(this.covered[cur.k], this.along(cur.k, cur.sl)) : 0; } // letztes Teil der Hälfte: Band ganz aufgewickelt
        this.hold(i, w, held, f >= 0.4 ? { sl: cur.sl, k: 1 - (f - 0.4) / 0.6 } : null);
        if (f >= 1) { p.state = 'walk'; p.t = 0; p.next++; w.human.crouch(0); }
      } else if (this.car && p.state !== 'stow') { // alles eingesammelt: zum Wagen
        p.way ??= this.toTrunk(w, i);
        this.hold(i, w, held);
        if (walk(w, p.way[0].x, p.way[0].z, dt)) p.way.shift();
        if (!p.way.length || p.t > 14) { p.state = 'stow'; p.t = 0; }
      } else if (this.car) {
        this.hold(i, w, p.t < TAKE_TIME * 0.5 ? held : []);
        if (this.atTrunk(w, p.t, dt)) { p.state = 'gone'; w.human.crouch(0); this.hold(i, w, []); }
      } else { p.state = 'gone'; this.hold(i, w, []); }
    });
    return all;
  }

  /** Steht die Hälfte k (Kegel, Baken, Band)? */
  laid(k: 0 | 1) { return this.walkers[k]?.state === 'guard'; }
  /** Wie `drive`; leistet der Kollege gerade Erste Hilfe (`alone`), übernimmt der Beamte nach seiner Hälfte auch dessen. */
  driveFor(k: 0 | 1, w: CordonWalker, dt: number, walk: WalkFn, alone: boolean) { const o = (1 - k) as 0 | 1; return this.drive(alone && this.laid(k) && !this.laid(o) ? this.spare(o) : k, w, dt, walk); }
  /** Der Partner ist beschäftigt: Seine Hälfte geht ohne neuen Gang zum Kofferraum los. */
  private spare(k: 0 | 1): 0 | 1 { const st = this.walkers[k] ??= { next: 0, t: 0, state: 'walk' }; if (st.state === 'fetch' || st.state === 'take') { st.state = 'walk'; st.t = 0; } return k; }
  /** Streifenwagen ist weg oder zerstört: Material bleibt bei den Beamten. */
  loseCar() { this.lid?.dispose(); this.lid = null; this.car = null; for (const k of [0, 1] as const) if (this.walkers[k]) this.spare(k); }

  /** Weg des Beamten k bis zum Platz (0 vorwärts ab s=0, 1 rückwärts ab s=length). */
  private along(k: 0 | 1, sl: Slot) { return k === 0 ? sl.s : this.length - sl.s; }

  /** Alles sofort aufstellen (z. B. wenn kein Beamter da ist). */
  placeAll(stagger = 0) {
    this.slots.forEach((s, i) => { if (s.placedAt === null) s.placedAt = this.clock - 1 + (stagger > 0 ? 1 + i * stagger : 0); });
    if (stagger > 0) this.staggered = true; else this.covered[0] = this.covered[1] = this.length / 2;
    this.signAt = this.signAt.map((t) => t ?? this.clock - 1);
  }
  private staggered = false;
  private known = 0;

  /** Aufpopp-Animation, Band, Blinken. */
  update(dt: number) {
    const placed = this.slots.filter((sl) => sl.placedAt !== null);
    if (placed.length !== this.known) { this.known = placed.length; roadHazards.set(this, placed.map((sl) => ({ x: sl.x, z: sl.z, r: 0.5 }))); } // der Verkehr fährt außen herum
    this.clock += dt;
    if (this.car && (this.lidWant || this.lid)) { // Kofferraumklappe
      const open = this.clock - this.lidWant < 0.25;
      this.lid ??= new TrunkLid(this.car);
      this.lidK = Math.max(0, Math.min(1, this.lidK + (open ? 1 : -1) * dt * 2.6)); this.lid.set(this.lidK * this.lidK * (3 - 2 * this.lidK));
      if (!open && this.lidK === 0) { this.lid.dispose(); this.lid = null; this.lidWant = 0; }
    }
    if (this.staggered) { // Band folgt den schon stehenden Plätzen
      for (const k of [0, 1] as const) for (const sl of this.slots) if (sl.owner === k && sl.placedAt !== null && sl.placedAt <= this.clock) this.covered[k] = Math.max(this.covered[k], this.along(k, sl));
      if (this.slots.every((sl) => sl.placedAt !== null && sl.placedAt <= this.clock)) { this.staggered = false; this.covered[0] = this.covered[1] = this.length / 2; }
    }
    this.refresh();
  }

  private refresh() {
    const { m, q, v, sc } = this, y = this.y, up = CordonBuild.UP;
    for (const sl of this.slots) {
      const age = sl.placedAt === null ? -1 : this.clock - sl.placedAt;
      const k = age < 0 ? 0 : sl.hand ? 1 : easeBack(Math.min(1, age / 0.25));
      q.setFromAxisAngle(up, sl.post ? Math.atan2(this.cx - sl.x, this.cz - sl.z) : sl.idx * 0.7);
      // ohne Beamten aufgestellt: Kegel fällt aus Handhöhe auf den Boden und federt kurz nach
      const drop = age < 0 || sl.hand ? 0 : Math.max(0, 1 - age / 0.22), lift = drop * drop * (sl.post ? 0.5 : 0.35);
      m.compose(v.set(sl.x, y + lift, sl.z), q, sc.setScalar(age < 0 ? 0 : Math.max(0.01, 0.85 + 0.15 * k)));
      (sl.post ? this.posts : this.cones).setMatrixAt(sl.idx, m);
    }
    for (const c of this.carries) { // getragenes Material: Kegelstapel vor dem Bauch, Ständer als Bündel unter dem rechten Arm
      if (!c || this.clock - c.seen > 0.3) continue;
      const fx = Math.sin(c.h), fz = Math.cos(c.h), cones = c.held.filter((sl) => !sl.post).slice(0, STACK), posts = c.held.filter((sl) => sl.post).slice(0, 4);
      const spot = (sl: Slot, rank: number, n: number) => {
        if (sl.post) {
          q.setFromAxisAngle(up, c.h).multiply(CordonBuild.LAY);
          v.set(c.x - fz * (0.36 + 0.08 * (rank % 2)) - fx * 0.5, y + 0.98 + 0.08 * (rank >> 1), c.z + fx * (0.36 + 0.08 * (rank % 2)) - fz * 0.5);
        } else { q.setFromAxisAngle(up, c.h + rank * 0.2); v.set(c.x + fx * 0.44, y + 0.62 + (n - 1 - rank) * 0.085, c.z + fz * 0.44); }
      };
      cones.forEach((sl, i) => { spot(sl, i, cones.length); this.cones.setMatrixAt(sl.idx, m.compose(v, q, sc.setScalar(0.92))); });
      posts.forEach((sl, i) => { spot(sl, i, posts.length); this.posts.setMatrixAt(sl.idx, m.compose(v, q, sc.setScalar(0.96))); });
      if (c.move) { // zwischen Hand und Boden
        const { sl } = c.move, f = c.move.k * c.move.k * (3 - 2 * c.move.k);
        spot(sl, 0, cones.length + 1);
        const g = CordonBuild.Q.setFromAxisAngle(up, sl.post ? Math.atan2(this.cx - sl.x, this.cz - sl.z) : sl.idx * 0.7);
        q.slerp(g, f); v.set(v.x + (sl.x - v.x) * f, v.y + (y - v.y) * f, v.z + (sl.z - v.z) * f);
        (sl.post ? this.posts : this.cones).setMatrixAt(sl.idx, m.compose(v, q, sc.setScalar(0.92 + 0.08 * f)));
      }
    }
    if (this.signs) {
      this.signAt.forEach((t, i) => { // klappt wie ein Schirm auf
        const p = this.signSpot(i), k = t === null ? 0 : easeBack(Math.min(1, (this.clock - t) / 0.4));
        m.compose(v.set(p.x, y, p.z), q.setFromAxisAngle(up, this.guardSpots[i].heading), sc.set(Math.max(0, k), t === null ? 0 : 0.8 + 0.2 * k, Math.max(0, k)));
        this.signs!.setMatrixAt(i, m);
      });
      this.signs.instanceMatrix.needsUpdate = true;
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
    // Band: vom Ständer bis zur Hand des Beamten, der den Abschnitt abgeht; hängt durch und flattert
    const pos = this.tape.geometry.attributes.position as THREE.BufferAttribute, uv = this.tape.geometry.attributes.uv as THREE.BufferAttribute;
    this.tapes.forEach(({ a, b }, i) => {
      const sa = a.s, sb = b.s === 0 ? this.length : b.s;
      const fwd = sb <= this.length / 2 + 1e-6; // Abschnitt in der Hälfte von Beamtem 0
      const reach = fwd ? this.covered[0] - sa : this.covered[1] - (this.length - sb);
      const f = THREE.MathUtils.clamp(reach / (sb - sa), 0, 1);
      const [from, to] = fwd ? [a, b] : [b, a], g = f > 0.01 ? f : 0; // noch nicht abgewickelt: Fläche ohne Länge
      let ex = from.x + (to.x - from.x) * g, ez = from.z + (to.z - from.z) * g, ey = 0;
      if (g > 0.05 && g < 0.98) for (const c of this.carries) if (c && this.clock - c.seen < 0.3 && Math.hypot(c.x - ex, c.z - ez) < 1.6) { ex = c.x + Math.cos(c.h) * 0.3 + Math.sin(c.h) * 0.2; ez = c.z - Math.sin(c.h) * 0.3 + Math.cos(c.h) * 0.2; ey = 0.12; } // linke Hand
      const dx = ex - from.x, dz = ez - from.z, len = Math.hypot(dx, dz), nx = len > 0.01 ? -dz / len : 0, nz = len > 0.01 ? dx / len : 0, sag = Math.min(0.15, len * 0.03);
      for (let n = 0; n <= TAPE_STEPS; n++) {
        const t = n / TAPE_STEPS, belly = 4 * t * (1 - t), wind = belly * Math.min(1, len / 2);
        const sway = wind * (0.05 * Math.sin(this.clock * 2.7 + from.x + t * 5) + 0.025 * Math.sin(this.clock * 7.1 + from.z + t * 11)), twist = wind * 0.045 * Math.sin(this.clock * 4.3 + from.z * 0.7 + t * 8);
        for (const s of [0, 1]) {
          const o = sway + (s - 0.5) * 2 * twist, k = i * TAPE_VERTS + n * 2 + s;
          pos.setXYZ(k, from.x + dx * t + nx * o, y + TAPE_Y + ey * t - sag * belly + (s - 0.5) * TAPE_H, from.z + dz * t + nz * o);
          uv.setXY(k, (len * t) / 2, s);
        }
      }
    });
    pos.needsUpdate = uv.needsUpdate = true;
  }

  private static readonly UP = new THREE.Vector3(0, 1, 0);
  private static readonly LAY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.12);
  private static readonly Q = new THREE.Quaternion();

  /** Aus der Szene nehmen und eigene Materialien freigeben (Geometrien und `gearMat` sind geteilt). */
  dispose() {
    roadHazards.delete(this);
    this.group.removeFromParent();
    this.lid?.dispose(); this.lid = null;
    for (const o of [this.cones, this.posts, this.lamps, ...(this.signs ? [this.signs] : [])]) { if (o.material !== gearMat) (o.material as THREE.Material).dispose(); o.dispose(); }
    this.halo.geometry.dispose(); (this.halo.material as THREE.Material).dispose();
    this.tape.geometry.dispose(); (this.tape.material as THREE.Material).dispose();
  }
}
