import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KIND, Mesher } from '../render/mesher';
import { formatClock } from '../render/daynight';
import { HUB, RAIL_H, RING_TRACK, ROOF_Y, SERVICES, STATIONS, nextOnService, platformAxis, stationX } from './rail';
import { railMaterial } from './railScene';
import { modelKit } from './modelKit';
import { carModel } from '../vehicles/carData';
import { railSignals, signalAspect, type Aspect, type RailSignal, type SignalTrain } from './railSignals';

/**
 * Bahnhofsausstattung (nachgeladen): Anzeigetafeln auf jedem Bahnsteig mit berechneten Abfahrten in beide Richtungen, Stationsschilder,
 * Bahnhofsuhren mit der Spielzeit sowie die Ein- und Ausfahrsignale (Logik in `world/railSignals.ts`).
 */

/** Was die Tafel vom Zug wissen muss. */
export interface BoardTrain {
  x: number; dir: 1 | -1; speed: number;
  /** Nächster (oder aktueller) Halt als Index in STATIONS. */
  target: number;
  /** Index des Bahnhofs, an dem der Zug gerade steht, sonst -1. */
  stopAt: number;
  /** Restliche Haltezeit in Sekunden. */
  dwell: number;
}
const AVG_SPEED = 21, STOP_COST = 36;

/** Richtung der nächsten Abfahrt eines haltenden Zuges: weiter in Fahrtrichtung, am Linienende kehrt er um. */
export function departDir(t: Pick<BoardTrain, 'dir' | 'target'>, count = STATIONS.length): 1 | -1 {
  const next = t.target + t.dir;
  return next >= 0 && next < count ? t.dir : (-t.dir as 1 | -1);
}

export interface Eta { sec: number; phase: 'halt' | 'near' | 'later'; /** Richtung bei der Ankunft bzw. Abfahrt */ dir: 1 | -1 }

/** Wann kommt `t` an Bahnhof `i` an (oder: wann fährt er dort ab)? Grobe Schätzung aus Strecke, Durchschnittstempo und Halten unterwegs. */
export function etaTo(t: BoardTrain, i: number, xs: readonly number[]): Eta {
  const last = xs.length - 1;
  if (t.stopAt === i) return { sec: Math.max(0, t.dwell), phase: 'halt', dir: departDir(t, xs.length) };
  const d = t.stopAt >= 0 ? departDir(t, xs.length) : t.dir;
  const wait = t.stopAt >= 0 ? t.dwell : 0;
  const between = (a: number, b: number) => xs.filter((_, k) => k !== i && (xs[k] - a) * (xs[k] - b) < 0).length; // Halte dazwischen
  let dist: number, stops: number, arriveDir: 1 | -1;
  if ((xs[i] - t.x) * d > 1) {
    dist = Math.abs(xs[i] - t.x); stops = between(t.x, xs[i]); arriveDir = d;
  } else {
    const end = d > 0 ? last : 0; // erst bis ans Ende, wenden, zurück
    dist = Math.abs(xs[end] - t.x) + Math.abs(xs[end] - xs[i]);
    stops = between(t.x, xs[end]) + between(xs[end], xs[i]) + 1; arriveDir = (-d) as 1 | -1;
    if (end === i) { dist = Math.abs(xs[end] - t.x); stops = between(t.x, xs[end]); arriveDir = d; }
  }
  const sec = wait + dist / AVG_SPEED + stops * STOP_COST;
  return { sec, phase: sec < 25 && t.speed > 1 ? 'near' : 'later', dir: arriveDir };
}

/** Anzeigetext der Zeile: Halt mit Sekunden, Einfahrt, sonst Sekunden bzw. Minuten. */
export function etaText(e: Eta): string {
  if (e.phase === 'halt') return e.sec > 2 ? `Halt ${Math.ceil(e.sec)} s` : 'Abfahrt';
  if (e.phase === 'near') return 'Einfahrt';
  if (e.sec < 90) return `${Math.max(5, Math.round(e.sec / 5) * 5)} s`;
  return `${Math.round(e.sec / 60)} Min`;
}

/** Nach der Ankunft `e` an Bahnhof `i`: Richtung der Abfahrt und die nächste Wiederkehr in Gegenrichtung (der Zug wendet am Linienende). */
export function followUp(e: Eta, i: number, xs: readonly number[]): { depart: 1 | -1; next: { sec: number; dir: 1 | -1 } } {
  const last = xs.length - 1, depart = e.phase === 'halt' ? e.dir : departDir({ dir: e.dir, target: i }, xs.length), end = depart > 0 ? last : 0;
  const between = xs.filter((_, k) => (k - i) * (k - end) < 0).length, sec = e.sec + (2 * Math.abs(xs[end] - xs[i])) / AVG_SPEED + (2 * between + 2) * STOP_COST;
  return { depart, next: { sec, dir: i === 0 ? 1 : i === last ? -1 : (-depart as 1 | -1) } };
}

/** Bahnsteigseiten mit Tafel; in Gleisnähe versetzt, damit die Stützen sie nicht verdecken. */
const SIDES = [-1, 1] as const;
const BOARD_DX = [-13.6, 7.4], BOARD_W = 2.9, BOARD_H = 1.0, BOARD_PX = [1024, 352] as const;
const SIGN_DX = [-12.5, 0.4, 14], CLOCK_DX = 2.6;
/** Sichtweite der Tafeln und Schilder (m). */
const REACH = 230;

interface Board { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D; station: number; sx: number; last: string; meshes: THREE.Mesh[] }
/** Zustand des Ringzugs am Hauptbahnhof (Gleis 2): steht er dort, wie lange noch, wann kommt er sonst, und seine Lage auf der Bodenstrecke (für die Signale). */
export interface RingInfo { atHub: boolean; ready: boolean; sec: number; ground?: SignalTrain | null }
/** Zeile der Anzeigetafel. */
interface Row { gleis: number; code: string; color: string; dest: string; via: string; text: string; soon: boolean }

const canvasTexture = (w: number, h: number) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { tex, ctx: canvas.getContext('2d')! };
};
/** Rechteckflächen zu einem Netz zusammenfassen: Mitte, Maße, Drehung um die Hochachse. */
function planes(list: readonly { x: number; y: number; z: number; w: number; h: number; ry: number }[]): THREE.BufferGeometry {
  const parts = list.map((p) => new THREE.PlaneGeometry(p.w, p.h).rotateY(p.ry).translate(p.x, p.y, p.z)), g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}
const COLORS: Record<Aspect, [number, number, number]> = { halt: [0xff2410, 0x06210c, 0x2a2004], fahrt: [0x2c0704, 0x22ff5a, 0x2a2004], erwarten: [0x2c0704, 0x06210c, 0xffb012] };

export class StationFixtures {
  readonly group = new THREE.Group();
  private boards: Board[] = [];
  readonly signals = railSignals();
  /** Zuletzt gezeigte Signalbilder (gleiche Reihenfolge wie `signals`). */
  aspects: Aspect[] = this.signals.map(() => 'halt');
  private lamps: THREE.InstancedMesh;
  /** Signalmasten: einfach und (wenn geladen) das Modell aus Blender für die nahen. */
  private masts: THREE.InstancedMesh[];
  private nearKey = '';
  private placeMasts(px: number) {
    const near = this.signals.map((s) => (this.masts.length > 1 && Math.abs(s.x - px) < SIGNAL_NEAR ? 1 : 0)), key = near.join('');
    if (key === this.nearKey) return;
    this.nearKey = key;
    const m = new THREE.Matrix4();
    this.masts.forEach((o, i) => {
      o.count = 0;
      this.signals.forEach((s, n) => { if (near[n] === i) o.setMatrixAt(o.count++, m.makeRotationY(s.dir < 0 ? 0 : Math.PI).setPosition(s.x, 0, s.z)); });
      o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true;
      if (o.count) o.computeBoundingSphere();
    });
  }
  private clock = canvasTexture(128, 128);
  private clockAt = '';
  private xs = STATIONS.map((s) => stationX(s));
  private tick = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'stationFixtures';
    const solid = new Mesher(), by = ROOF_Y - 0.32 - BOARD_H / 2, cy = ROOF_Y - 0.55;
    const clocks: Parameters<typeof planes>[0][number][] = [], numbers: (typeof clocks)[] = [[], []];
    STATIONS.forEach((st, si) => {
      const { tex, ctx } = canvasTexture(...BOARD_PX), faces: typeof clocks = [], signs: typeof clocks = [], sx = this.xs[si];
      for (const s of SIDES) {
        const axis = platformAxis(st.i, s), bz = axis - s * 0.3;
        for (const dx of BOARD_DX) { // Anzeigetafel quer zum Bahnsteig, Vorder- und Rückseite
          const x = sx + dx;
          for (const f of [1, -1]) faces.push({ x: x + f * 0.085, y: by, z: bz, w: BOARD_W, h: BOARD_H, ry: (f * Math.PI) / 2 });
          solid.box(x, by - BOARD_H / 2 - 0.06, bz, 0.16, BOARD_H + 0.12, BOARD_W + 0.12, 0x1b1e22, 0, 0, true);
          for (const o of [-1, 1]) solid.rod([x, by + BOARD_H / 2, bz + o], [x, ROOF_Y + 0.12, bz + o], 0.025, 0x59616a, 5);
        }
        for (const dx of SIGN_DX) { // Stationsschild längs, von beiden Gleisen und aus dem Zug lesbar
          const x = sx + dx, y = ROOF_Y - 0.72;
          for (const f of [1, -1]) signs.push({ x, y, z: axis + f * 0.045, w: 3.0, h: 0.56, ry: f > 0 ? 0 : Math.PI });
          solid.box(x, y - 0.31, axis, 3.08, 0.62, 0.07, 0x1b1e22, 0, 0, true);
          for (const o of [-1.2, 1.2]) solid.rod([x + o, y + 0.3, axis], [x + o, ROOF_Y + 0.05, axis], 0.02, 0x59616a, 4);
        }
        for (const dx of [-16.2, 16.2]) for (const n of st.i === STATIONS[HUB].i && s > 0 ? [0, 1] : [0]) { // Gleisnummer quer zum Bahnsteig, zum Gleis hin
          const x = sx + dx, z = axis + (n ? 1.15 : -s * 1.15), y = ROOF_Y - 0.62;
          solid.box(x, y - 0.43, z, 0.06, 0.86, 0.86, 0x1b1e22, 0, 0, true).rod([x, y + 0.4, z], [x, ROOF_Y + 0.14, z], 0.02, 0x59616a, 4);
          for (const f of [1, -1]) numbers[n].push({ x: x + f * 0.036, y, z, w: 0.8, h: 0.8, ry: (f * Math.PI) / 2 });
        }
        const ux = sx + CLOCK_DX;
        solid.rod([ux - 0.09, cy, axis], [ux + 0.09, cy, axis], 0.4, 0x24292e, 20);
        for (const f of [1, -1]) clocks.push({ x: ux + f * 0.095, y: cy, z: axis, w: 0.8, h: 0.8, ry: (f * Math.PI) / 2 });
      }
      const name = nameTexture(st.name);
      const meshes = [new THREE.Mesh(planes(faces), new THREE.MeshBasicMaterial({ map: tex })), new THREE.Mesh(planes(signs), new THREE.MeshBasicMaterial({ map: name, color: 0xe6e6e6 }))];
      this.group.add(...meshes);
      this.boards.push({ tex, ctx, station: si, sx, last: '', meshes });
    });
    this.group.add(new THREE.Mesh(planes(clocks), new THREE.MeshBasicMaterial({ map: this.clock.tex, transparent: true, alphaTest: 0.5 })));
    numbers.forEach((list, n) => this.group.add(new THREE.Mesh(planes(list), new THREE.MeshBasicMaterial({ map: trackTexture(n + 1), color: 0xe6e6e6 }))));
    // Signale: Mast mit weiß-rot-weißem Schild, Schirm mit drei Optiken, Leiter; die Lampen sind ein InstancedMesh mit Farbe je Instanz
    const simple = new Mesher();
    signalPost(simple, { ...this.signals[0], x: 0, z: 0, dir: -1 }); // Blick nach +x
    this.masts = [new THREE.InstancedMesh(simple.build(), railMaterial(), this.signals.length)];
    if (carModel('Ausfahrsignal')) this.masts.push(new THREE.InstancedMesh(modelKit().put('Ausfahrsignal', 0, RAIL_H, 0, Math.PI / 2).all()!, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.signals.length));
    this.masts.forEach((o, i) => { o.name = i ? 'ausfahrsignale-nah' : 'ausfahrsignale'; this.group.add(o); });
    this.placeMasts(Infinity);
    const solidMesh = new THREE.Mesh(solid.build(), railMaterial());
    solidMesh.name = 'bahnsteig-tafeln';
    this.group.add(solidMesh);
    const lens = new THREE.CircleGeometry(0.115, 14);
    this.lamps = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.signals.length * 3);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    this.signals.forEach((s, n) => {
      q.setFromAxisAngle(up, (-s.dir * Math.PI) / 2); // die Optik zeigt dem kommenden Zug entgegen
      LENS_Y.forEach((y, k) => this.lamps.setMatrixAt(n * 3 + k, m4.compose(new THREE.Vector3(s.x - s.dir * 0.115, RAIL_H + y, s.z), q, one)));
    });
    this.lamps.instanceMatrix.needsUpdate = true;
    this.lamps.computeBoundingSphere();
    this.group.add(this.lamps);
    scene.add(this.group);
    this.setSignals([]);
  }

  private setSignals(trains: readonly SignalTrain[]) {
    const c = new THREE.Color();
    this.aspects = this.signals.map((s) => signalAspect(s, trains));
    this.aspects.forEach((a, n) => COLORS[a].forEach((hex, k) => { c.setHex(hex); if (c.r + c.g + c.b > 0.6) c.multiplyScalar(1.7); this.lamps.setColorAt(n * 3 + k, c); }));
    this.lamps.instanceColor!.needsUpdate = true;
  }

  private rows(b: Board, trains: readonly BoardTrain[], ring: RingInfo | null): Row[] {
    const rows: Row[] = [];
    trains.forEach((t, ti) => {
      const sv = SERVICES[ti], stops = sv.stops, k = stops.indexOf(b.station);
      if (k < 0) return;
      // Fahrplan der Linie: nur ihre Halte zählen
      const local: BoardTrain = { ...t, target: Math.max(0, stops.indexOf(t.target)), stopAt: stops.indexOf(t.stopAt) }, xs = stops.map((q) => this.xs[q]);
      const e = etaTo(local, k, xs), f = followUp(e, k, xs), color = `#${sv.color.toString(16).padStart(6, '0')}`;
      const row = (dir: 1 | -1, text: string, soon: boolean): Row => {
        const end = dir > 0 ? stops.length - 1 : 0, via = stops.slice(Math.min(k, end) + 1, Math.max(k, end)).map((q) => STATIONS[q].name);
        if (dir < 0) via.reverse();
        return { gleis: ti + 1, code: sv.code, color, dest: STATIONS[stops[end]].name, via: via.length ? `über ${via.join(' · ')}` : 'ohne Zwischenhalt', text, soon };
      };
      rows.push(row(f.depart, etaText(e), e.phase !== 'later'), row(f.next.dir, etaText({ sec: f.next.sec, phase: 'later', dir: f.next.dir }), false));
    });
    if (b.station === HUB && ring) { // Gleis 2: Ringbahn (Abstecher), sie wendet hier
      const text = ring.atHub ? (ring.ready ? 'Abfahrt' : `Halt ${Math.ceil(ring.sec)} s`) : etaText({ sec: ring.sec, phase: ring.sec < 25 ? 'near' : 'later', dir: -1 });
      rows.splice(1, 0, { gleis: RING_TRACK + 1, code: 'R', color: '#1f9e6a', dest: 'Ringbahn', via: 'über Süd · West · Nord · Ost', text, soon: ring.atHub || ring.sec < 25 });
    }
    return rows.slice(0, 3);
  }

  private draw(b: Board, trains: readonly BoardTrain[], time01: number, ring: RingInfo | null) {
    const rows = this.rows(b, trains, ring), time = formatClock(time01);
    const key = rows.map((r) => `${r.gleis}${r.dest}${r.text}`).join('|') + time;
    if (key === b.last) return;
    b.last = key;
    const c = b.ctx, [W, Hh] = BOARD_PX;
    c.fillStyle = '#0b1c4a'; c.fillRect(0, 0, W, Hh);
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, 54);
    c.textBaseline = 'middle'; c.fillStyle = '#0b1c4a'; c.textAlign = 'left';
    c.font = '700 34px "Segoe UI", Arial, sans-serif'; c.fillText(STATIONS[b.station].name, 24, 29, 520);
    c.font = '600 22px "Segoe UI", Arial, sans-serif'; c.fillText('Abfahrt  ·  Departures', 560, 30, 260);
    c.textAlign = 'right'; c.font = '700 36px "Segoe UI", Arial, sans-serif'; c.fillText(time, W - 24, 29);
    const rh = rows.length > 2 ? 82 : 110;
    rows.forEach((r, i) => {
      const y = 60 + i * rh, m = y + rh / 2;
      if (i % 2) { c.fillStyle = '#12275e'; c.fillRect(0, y, W, rh); }
      c.textAlign = 'center';
      c.fillStyle = '#ffffff'; c.fillRect(24, m - 27, 54, 54); c.fillStyle = '#0b1c4a'; c.font = '800 40px "Segoe UI", Arial, sans-serif'; c.fillText(String(r.gleis), 51, m + 2);
      c.fillStyle = r.color; c.beginPath(); c.roundRect(100, m - 25, 88, 50, 25); c.fill(); c.fillStyle = '#ffffff'; c.font = '800 34px "Segoe UI", Arial, sans-serif'; c.fillText(r.code, 144, m + 2);
      c.textAlign = 'left'; c.font = '700 40px "Segoe UI", Arial, sans-serif'; c.fillText(r.dest, 214, m - 12, 520);
      c.fillStyle = '#a9bbe8'; c.font = '500 22px "Segoe UI", Arial, sans-serif'; c.fillText(r.via, 214, m + 22, 520);
      c.textAlign = 'right'; c.fillStyle = r.soon ? '#ffd23c' : '#ffffff'; c.font = '700 40px "Segoe UI", Arial, sans-serif'; c.fillText(r.text, W - 24, m + 2, 230);
    });
    const soon = rows.find((r) => r.soon);
    c.fillStyle = soon ? '#ffd23c' : '#1d3a86'; c.fillRect(0, Hh - 40, W, 40);
    c.fillStyle = soon ? '#101a36' : '#dfe7fb'; c.textAlign = 'left'; c.font = '600 24px "Segoe UI", Arial, sans-serif';
    c.fillText(soon ? (soon.text === 'Einfahrt' ? `Gleis ${soon.gleis}: ${soon.code} nach ${soon.dest} fährt ein – Vorsicht an der Bahnsteigkante` : `Gleis ${soon.gleis}: ${soon.code} nach ${soon.dest} – bitte einsteigen`) : 'Bitte hinter dem weißen Leitstreifen warten. Rauchen ist im Bahnhof nicht gestattet.', 24, Hh - 19, W - 48);
    b.tex.needsUpdate = true;
  }

  /** Bahnhofsuhr: weißes Blatt, schwarze Striche, Stunden- und Minutenzeiger. */
  private drawClock(time01: number) {
    const t = formatClock(time01);
    if (t === this.clockAt) return;
    this.clockAt = t;
    const c = this.clock.ctx, min = time01 * 1440;
    c.clearRect(0, 0, 128, 128); c.save(); c.translate(64, 64);
    c.fillStyle = '#f3f2ea'; c.beginPath(); c.arc(0, 0, 57, 0, Math.PI * 2); c.fill();
    const hand = (a: number, r0: number, r1: number, w: number) => { c.save(); c.rotate(a); c.fillStyle = '#14171a'; c.fillRect(-w / 2, -r1, w, r1 - r0); c.restore(); };
    for (let k = 0; k < 12; k++) hand((k / 12) * Math.PI * 2, 42, 53, k % 3 ? 4 : 7);
    hand((min / 720) * Math.PI * 2, -9, 32, 8); hand(((min % 60) / 60) * Math.PI * 2, -10, 47, 5);
    c.restore(); this.clock.tex.needsUpdate = true;
  }

  /** Je Bild: Tafeln und Signale etwa zweimal je Sekunde aktualisieren, nur nahe dem Spieler. */
  update(dt: number, px: number, getTrains: () => readonly BoardTrain[], time01: number, getRing: () => RingInfo | null = () => null) {
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.5;
    this.placeMasts(px);
    const trains = getTrains(), ring = getRing();
    for (const b of this.boards) {
      const near = Math.abs(b.sx - px) < REACH;
      for (const m of b.meshes) m.visible = near;
      if (near) this.draw(b, trains, time01, ring);
    }
    this.drawClock(time01);
    const list: SignalTrain[] = trains.map((t, track) => {
      const dir = t.stopAt >= 0 ? nextOnService(SERVICES[track], t.target, t.dir).dir : t.dir;
      return { track, dir, front: t.x + dir * TRAIN_HALF, stopAt: t.stopAt, dwell: t.dwell, target: t.target };
    });
    if (ring?.ground) list.push(ring.ground);
    this.setSignals(list);
  }
}
/** Bis zu diesem Abstand entlang der Strecke (m) stehen die feinen Signalmasten. */
const SIGNAL_NEAR = 70;
/** Halbe Zuglänge (m). */
const TRAIN_HALF = 22.6;

/** Höhen der drei Optiken (rot, grün, gelb) über `RAIL_H`. */
const LENS_Y = [4.5, 4.12, 3.74];
function signalPost(m: Mesher, s: RailSignal) {
  const y = RAIL_H, { x, z, dir } = s, f = -dir; // f = Blickrichtung (x) zum kommenden Zug
  m.box(x, y, z, 0.5, 0.2, 0.5, 0x9a978f, KIND.concrete);
  m.rod([x, y + 0.2, z], [x, y + 4.9, z], 0.075, 0x59616a, 8, 0.06);
  m.box(x + f * 0.07, y + 3.45, z, 0.08, 1.36, 0.5, 0x14171a).box(x + f * 0.065, y + 3.41, z, 0.04, 1.44, 0.58, 0xe9ebec); // Schirm mit hellem Rand
  for (const ly of LENS_Y) for (let k = 0; k < 4; k++) { // Schute
    const a = (k / 4) * Math.PI, b = ((k + 1) / 4) * Math.PI, p = (t: number, d: number): [number, number, number] => [x + f * d, y + ly + Math.sin(t) * 0.14, z + Math.cos(t) * 0.14];
    m.quad(p(a, 0.11), p(b, 0.11), p(b, 0.28), p(a, 0.28), 0x1f2327, 0, true);
  }
  [0xf4f4f0, 0xc4281c, 0xf4f4f0].forEach((c, k) => m.box(x + f * 0.085, y + 2.1 + k * 0.28, z, 0.015, 0.28, 0.2, c)); // Mastschild weiß-rot-weiß
  for (const o of [-0.13, 0.13]) m.rod([x - f * 0.2, y + 0.3, z + o], [x - f * 0.2, y + 4.3, z + o], 0.014, 0x8a9299, 3); // Leiter an der Rückseite
  for (let k = 0; k < 10; k++) m.rod([x - f * 0.2, y + 0.6 + k * 0.38, z - 0.13], [x - f * 0.2, y + 0.6 + k * 0.38, z + 0.13], 0.012, 0x8a9299, 3);
  m.box(x - f * 0.02, y, z + Math.sign(dir) * 0.55, 0.35, 0.8, 0.3, 0x8f969b); // Schaltkasten
}

/** Gleisschild: „Gleis“ klein, Nummer groß. */
function trackTexture(n: number): THREE.CanvasTexture {
  const { tex, ctx: c } = canvasTexture(128, 128);
  c.fillStyle = '#12399b'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.strokeRect(5, 5, 118, 118);
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 22px "Segoe UI", Arial, sans-serif'; c.fillText('Gleis', 64, 25);
  c.font = '800 78px "Segoe UI", Arial, sans-serif'; c.fillText(String(n), 64, 78);
  return tex;
}

/** Stationsschild: weiße Schrift auf farbigem Grund. */
export function nameTexture(name: string, color = '#12399b'): THREE.CanvasTexture {
  const { tex, ctx: c } = canvasTexture(768, 144);
  c.fillStyle = color; c.fillRect(0, 0, 768, 144); c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.strokeRect(9, 9, 750, 126);
  c.fillStyle = '#ffffff'; c.font = '700 84px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 384, 76, 690);
  return tex;
}
