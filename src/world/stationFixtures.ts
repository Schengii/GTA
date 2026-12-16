import * as THREE from 'three';
import { merge, vbox, vcyl } from '../render/vcGeo';
import { RAIL_H, RAIL_Z, RAIL2_DZ, SERVICES, STATIONS, TRACK_ZS, laneTrack, nextOnService, platformZ, stationX } from './rail';
import { formatClock } from '../render/daynight';
import { HUB } from './rail';

/**
 * Bahnhofsausstattung (nachgeladen): Abfahrtstafeln an den Mittelbahnsteigen mit berechneten Ankunftszeiten und der Spielzeit,
 * Ausfahrsignale an beiden Bahnsteigenden jedes Gleises (rot, solange der Zug hält, grün kurz vor der Abfahrt).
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

/** Zeilen je Mittelbahnsteig: Gleisnummern der Züge, die dort halten (Gleis 1 und 2 am ersten, Gleis 2 und 3 am zweiten). */
const PLATFORMS: { z: number; rows: number[] }[] = [
  { z: RAIL_Z + RAIL2_DZ / 2, rows: [0, 1] },
  { z: platformZ(2), rows: [1, 2] },
];
const BOARD_DX = [-15, 3.5];
const SIGNAL_DX = 26;

/** Regionalzug für die Tafel im Hauptbahnhof (Gleis 3). */
export interface RegionBoardRow { code: string; dest: string; sec: number; halt: boolean; /** Abfahrtsrichtung (+1 Osten, -1 Westen) */ dir: 1 | -1 }
interface Board { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D; station: number; platform: number; sx: number; last: string }
interface Signal { station: number; track: number; side: 1 | -1; x: number; z: number; red: number; green: number }

export class StationFixtures {
  readonly group = new THREE.Group();
  private boards: Board[] = [];
  private signals: Signal[] = [];
  private lamps: THREE.InstancedMesh;
  private xs = STATIONS.map((s) => stationX(s));
  private tick = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'stationFixtures';
    const solid: THREE.BufferGeometry[] = [];
    // Tafeln
    STATIONS.forEach((_, si) => PLATFORMS.forEach((pl, pi) => {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 200;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      this.boards.push({ tex, ctx: canvas.getContext('2d')!, station: si, platform: pi, sx: this.xs[si], last: '' });
      for (const dx of BOARD_DX) {
        const x = this.xs[si] + dx, y = RAIL_H + 2.85;
        for (const f of [1, -1]) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), mat);
          m.position.set(x + f * 0.07, y, pl.z); m.rotation.y = f * Math.PI / 2; this.group.add(m);
        }
        solid.push(vbox(2.7, 1.1, 0.1, x, y, pl.z, 0x15181c)); // Gehäuse (schmal, die Flächen liegen davor)
        for (const dz of [-1.0, 1.0]) solid.push(vbox(0.05, 0.5, 0.05, x, RAIL_H + 3.2, pl.z + dz, 0x40454c)); // Aufhängung am Dach
      }
    }));
    // Signale: Mast, Kopf; die Lampen sind ein InstancedMesh mit Farbe je Instanz
    STATIONS.forEach((_, si) => TRACK_ZS.forEach((tz, ti) => ([1, -1] as const).forEach((side) => {
      const x = this.xs[si] + side * SIGNAL_DX, z = tz + 2.9;
      solid.push(vcyl(0.07, 0.09, 3.4, x, RAIL_H, z, 0x30343a, 6));
      solid.push(vbox(0.3, 0.9, 0.3, x, RAIL_H + 3.3, z, 0x1b1e22));
      solid.push(vbox(0.05, 0.05, 0.05, x, RAIL_H + 3.9, z, 0xe8e8e0)); // weiße Kappe
      this.signals.push({ station: si, track: ti, side, x, z, red: this.signals.length * 2, green: this.signals.length * 2 + 1 });
    })));
    const solidMesh = new THREE.Mesh(merge(solid), new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.group.add(solidMesh);
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.signals.length * 2);
    const m4 = new THREE.Matrix4();
    for (const s of this.signals) {
      const fx = -s.side * 0.17; // Lampen zeigen zum Bahnsteig (zum Zug, der dort steht): Ostsignal nach Westen
      m4.compose(new THREE.Vector3(s.x + fx, RAIL_H + 3.55, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
      this.lamps.setMatrixAt(s.red, m4);
      m4.setPosition(s.x + fx, RAIL_H + 3.12, s.z);
      this.lamps.setMatrixAt(s.green, m4);
    }
    this.lamps.instanceMatrix.needsUpdate = true;
    this.lamps.computeBoundingSphere();
    this.lamps.setColorAt(0, new THREE.Color(0)); // legt instanceColor an
    this.group.add(this.lamps);
    scene.add(this.group);
    this.setSignals(() => ({ stopped: false, ready: false, dir: 1 }));
  }

  private setSignals(state: (s: Signal) => { stopped: boolean; ready: boolean; dir: 1 | -1 }) {
    const c = new THREE.Color();
    for (const s of this.signals) {
      const st = state(s);
      // rot: Zug steht und darf in diese Richtung (noch) nicht; grün: kein Zug am Bahnhof oder Abfahrt in diese Richtung steht an
      const go = !st.stopped || (st.ready && st.dir === s.side);
      this.lamps.setColorAt(s.red, c.setHex(go ? 0x2a0806 : 0xff2a1a));
      this.lamps.setColorAt(s.green, c.setHex(go ? 0x30ff60 : 0x082410));
    }
    this.lamps.instanceColor!.needsUpdate = true;
  }

  private draw(b: Board, trains: readonly BoardTrain[], time01: number, region: readonly RegionBoardRow[]) {
    const local3 = b.station === HUB && b.platform === 1; // am Hauptbahnhof gehört Gleis 3 den Regionallinien: die nächsten beiden Abfahrten
    const rows = PLATFORMS[b.platform].rows.filter((ti) => !(local3 && ti === 2)).map((ti) => {
      const t = trains[ti];
      if (!t) return { gleis: ti + 1, ziel: '', text: '' };
      const sv = SERVICES[ti], stops = sv.stops, k = stops.indexOf(b.station);
      // Fahrplan der Linie: nur ihre Halte zählen; Stationen ohne Halt zeigt die Tafel als Durchfahrt
      const local: BoardTrain = { ...t, target: Math.max(0, stops.indexOf(t.target)), stopAt: stops.indexOf(t.stopAt) };
      const e = etaTo(local, Math.max(0, k), stops.map((q) => this.xs[q]));
      const dest = `${sv.code} ${STATIONS[stops[e.dir > 0 ? stops.length - 1 : 0]].name}`;
      // Gleis, auf dem der Zug hier hält: S1 wechselt über die Weichen (ostwärts Gleis 1, westwärts Gleis 2); haltend gilt die Ankunftsrichtung
      const gleis = laneTrack(ti, this.xs[b.station], e.phase === 'halt' ? t.dir : e.dir) + 1;
      return { gleis, ziel: dest, text: k < 0 ? 'fährt durch' : etaText(e) };
    });
    if (local3) {
      for (const r of [...region].sort((a, c) => a.sec - c.sec).slice(0, 2)) {
        rows.push({ gleis: 3, ziel: `${r.code} ${r.dest}`, text: r.halt ? (r.sec > 2 ? `Halt ${Math.ceil(r.sec)} s` : 'Abfahrt') : etaText({ sec: r.sec, phase: 'later', dir: 1 }) });
      }
    }
    const key = rows.map((r) => `${r.gleis}${r.ziel}${r.text}`).join('|') + formatClock(time01);
    if (key === b.last) return;
    b.last = key;
    const c = b.ctx;
    c.fillStyle = '#0a1226'; c.fillRect(0, 0, 512, 200);
    c.fillStyle = '#1f3c78'; c.fillRect(0, 0, 512, 44);
    c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.font = '700 26px sans-serif'; c.textAlign = 'left';
    c.fillText(STATIONS[b.station].name.toUpperCase(), 14, 23, 330);
    c.textAlign = 'right'; c.font = '700 30px monospace'; c.fillText(formatClock(time01), 498, 23);
    const gap = rows.length > 2 ? 46 : 62;
    rows.forEach((r, i) => {
      const y = (rows.length > 2 ? 62 : 70) + i * gap;
      c.textAlign = 'left'; c.fillStyle = '#ffd24a'; c.font = '800 44px sans-serif'; c.fillText(String(r.gleis), 16, y + 18);
      c.font = '600 28px sans-serif'; c.fillStyle = '#f2f4f8'; c.fillText(r.ziel, 70, y + 18, 270);
      c.textAlign = 'right'; c.fillStyle = r.text === 'Einfahrt' || r.text.startsWith('Halt') || r.text === 'Abfahrt' ? '#5be37c' : '#ffd24a';
      c.font = '700 30px sans-serif'; c.fillText(r.text, 498, y + 18, 150);
    });
    b.tex.needsUpdate = true;
  }

  /** Je Bild: Tafeln und Signale etwa einmal je Sekunde aktualisieren, nur nahe dem Spieler. */
  update(dt: number, px: number, getTrains: () => readonly BoardTrain[], time01: number, getRegion: () => readonly RegionBoardRow[] = () => []) {
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 1;
    const trains = getTrains(), region = getRegion();
    for (const b of this.boards) if (Math.abs(b.sx - px) < 220) this.draw(b, trains, time01, region);
    this.setSignals((s) => {
      if (s.track === 2) { // Gleis 3 gehört den Regionallinien: rot, solange dort einer hält und noch nicht abfahrbereit ist
        const at = s.station === HUB ? region.find((r) => r.halt) : undefined;
        return at ? { stopped: true, ready: at.sec < 4, dir: at.dir } : { stopped: false, ready: false, dir: 1 };
      }
      // der Zug, der an diesem Bahnhof auf genau diesem Gleis steht (S1 steht je nach Richtung auf Gleis 1 oder 2)
      const home = trains.findIndex((q, h) => q && q.stopAt === s.station && laneTrack(h, this.xs[s.station], q.dir) === s.track);
      if (home < 0) return { stopped: false, ready: false, dir: 1 };
      const t = trains[home];
      return { stopped: true, ready: t.dwell < 4, dir: nextOnService(SERVICES[home], t.target, t.dir).dir };
    });
  }
}
