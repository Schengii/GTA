/**
 * Fahrlinie des KI-Verkehrs (rein): Spurmitte auf gerader Strecke, Kreisbögen durch Kreuzungen, Bogen um den Mini-Kreisverkehr.
 * Dazu das Lenkgesetz, das den Wagen genau auf dieser Linie hält.
 *
 * Lage in einer Kreuzung: `lat` = Meter rechts der Straßenmitte (in Fahrtrichtung d), `long` = Meter hinter der Kreuzungsmitte.
 */
export interface Pt { x: number; z: number }
export interface Dir { dx: number; dz: number }

/** Halbe Kreuzungsfläche (m): innerhalb dieses Quadrats ist alles Fahrbahn, an den Ecken beginnt der Gehweg. */
export const BOX = 7;
/** Wagen über dieser Länge (m) gelten als lang: weite Bögen, langsam in Kurven, schlagen beim Rangieren stärker ein. */
export const LONG = 6;
/** Radius der Fahrlinie um die Mittelinsel (Insel 2,7 m) und halbe Länge des Wegs durch die Kreuzung. */
const RING_R = 5.3, GATE = 9;
const STEP_A = Math.PI / 10;

/** Größter Bogen nach rechts (Spuren a → b), bei dem der Wagen die Gehwegecke nicht schneidet. */
export function rightRadius(a: number, b: number, width: number, length: number): number {
  let R = length > LONG ? 12 : 7.5;
  while (R > 6 && Math.hypot(Math.max(0, a + R - BOX), Math.max(0, b + R - BOX)) > R - width / 2 - 0.35) R -= 0.5;
  return R;
}

/** Weg durch die Kreuzung c: Einfahrt auf Spur a in Richtung d, Ausfahrt auf Spur b in Richtung d2. Letzter Punkt liegt hinter der Kreuzung. */
export function junctionPath(c: Pt, d: Dir, d2: Dir, a: number, b: number, width = 1.9, length = 4.4, roundabout = false): Pt[] {
  const P = (lat: number, long: number): Pt => ({ x: c.x + d.dx * long - d.dz * lat, z: c.z + d.dz * long + d.dx * lat });
  const side = -d.dz * d2.dx + d.dx * d2.dz; // 1 rechts, -1 links, 0 geradeaus oder wenden
  const back = side === 0 && d2.dx === -d.dx && d2.dz === -d.dz, long = length > LONG;
  const arc = (lat: number, lon: number, R: number, a0: number, a1: number) => {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / STEP_A));
    return Array.from({ length: n + 1 }, (_, k) => { const t = a0 + ((a1 - a0) * k) / n; return P(lat + Math.cos(t) * R, lon + Math.sin(t) * R); });
  };
  if (roundabout && side !== 1 && (!long || (side === 0 && !back))) { // gegen den Uhrzeigersinn um die Insel; lange Wagen überfahren sie nur beim Linksabbiegen
    if (long) return [P(a, -17), P(5, -2.5), P(5, 2.5), P(b, 17)];
    const end = back ? Math.PI * 1.28 : side === -1 ? Math.PI * 0.78 : Math.PI * 0.28;
    return [P(a, -GATE - 1), ...arc(0, 0, RING_R, -Math.PI * 0.28, end), back ? P(-b, -GATE - 1) : side === -1 ? P(-GATE - 1, b) : P(b, GATE + 1)];
  }
  if (back) return [P(a, -GATE - 1), ...arc(0, 0, RING_R, -0.1, Math.PI + 0.1), P(-b, -GATE - 1)];
  if (side === 1) {
    const R = rightRadius(a, b, width, length), e = a + R;
    return [...arc(e, -b - R, R, Math.PI, Math.PI / 2), P(Math.max(e + 2, GATE), -b)];
  }
  if (side === -1) {
    const R = long ? (roundabout ? 14 : 11) : 9, s = b - R; // im Kreisverkehr am Baum in der Inselmitte vorbei
    return [P(a, Math.min(s - 1, -GATE)), ...arc(a - R, s, R, 0, Math.PI / 2), P(Math.min(a - R - 1, -GATE), b)];
  }
  return [P(a, -GATE), P(b, GATE)];
}

const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Vorausschau (m) des Lenkgesetzes beim Tempo v. */
export const lookahead = (v: number, length: number) => Math.min(13, 2.2 + Math.abs(v) * 0.5 + (length > LONG ? 1 : 0));

/**
 * Lenkeinschlag (Eingabe für `Vehicle.update`), mit dem der Wagen auf einem Kreisbogen durch den Punkt (tx, tz) fährt: Umkehrung der
 * Lenkformel in `Vehicle.update`. KI-Fahrer schlagen beim Rangieren weiter ein als der volle Ausschlag des Spielers: ein Bus hätte
 * sonst einen Wendekreis von 36 m und käme um keine Ecke.
 */
export function steerTo(v: { x: number; z: number; heading: number; spec: { length: number; steerMax: number } }, fs: number, tx: number, tz: number): number {
  const dist = Math.max(0.5, Math.hypot(tx - v.x, tz - v.z)), alpha = angleDelta(v.heading, Math.atan2(tx - v.x, tz - v.z));
  const lock = steerLock(v.spec.length);
  if (Math.abs(alpha) > Math.PI / 2) return Math.sign(alpha) * lock;
  const angle = Math.atan((2 * Math.sin(alpha) / dist) * v.spec.length * 0.6);
  return Math.max(-lock, Math.min(lock, (angle * (1 + Math.abs(fs) / 14)) / v.spec.steerMax));
}
export const steerLock = (length: number) => (length > LONG ? 2.2 : 1.25);

/** Abtastung der Fahrlinie ab dem Wagen: Punkte und Richtung alle `STEP` m. */
export const STEP = 1.2, MAX_SAMPLES = 40;
export class PathSamples {
  n = 0;
  readonly x: Float32Array; readonly z: Float32Array; readonly tx: Float32Array; readonly tz: Float32Array;
  constructor(readonly max = MAX_SAMPLES) { this.x = new Float32Array(max); this.z = new Float32Array(max); this.tx = new Float32Array(max); this.tz = new Float32Array(max); }
  /** Seitlicher Abstand des Wagens von der Linie (rechts positiv). */
  lateral = 0;

  /** Linie prev → queue[0] → … ; hinter dem letzten Punkt geht es geradeaus in Richtung `end` weiter. */
  build(x: number, z: number, prev: Pt, queue: readonly Pt[], end: Dir, n: number) {
    this.n = Math.min(this.max, n);
    let k = 0, ax = prev.x, az = prev.z, bx = 0, bz = 0, ux = 0, uz = 0, len = 0;
    const seg = () => {
      for (;;) {
        if (k < queue.length) { bx = queue[k].x; bz = queue[k].z; len = Math.hypot(bx - ax, bz - az); if (len < 0.05) { k++; continue; } ux = (bx - ax) / len; uz = (bz - az) / len; return; }
        ux = end.dx; uz = end.dz; len = Infinity; return;
      }
    };
    seg();
    let at = Math.max(0, (x - ax) * ux + (z - az) * uz);
    this.lateral = (x - ax) * -uz + (z - az) * ux;
    for (let i = 0; i < this.n; i++) {
      while (at > len) { at -= len; ax = bx; az = bz; k++; seg(); }
      this.x[i] = ax + ux * at; this.z[i] = az + uz * at; this.tx[i] = ux; this.tz[i] = uz;
      at += STEP;
    }
  }
}
