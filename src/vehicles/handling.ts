/**
 * Fahrverhalten „realistisch“ (Einstellung, nachgeladen; das klassische steht in `vehicle.ts`): Die Reifen übertragen nur eine
 * begrenzte Kraft. Wer zu schnell einlenkt, schiebt über die Vorderräder, wer in der Kurve bremst oder Gas gibt, bricht hinten aus,
 * und auf Sand, Gras und bei Nässe geht alles davon früher. Rein, ohne Three.js: gilt nur für das Fahrzeug des Spielers.
 */
import { AIRPORT, BASE, FIELD, PLANT, REST, RUNWAY_EXT, SEA_LEVEL, biomeWeights, distToCity, roadDistance, terrainHeight } from '../world/terrain';
import { bonnBelag, bonnHeight, inBonn } from '../bonn/region';

export type GroundKind = 'asphalt' | 'grass' | 'dirt' | 'sand';
/** Untergrund: Haftung (Faktor), Rollwiderstand (1/s) und Farbe der Spur. */
export const GROUND: Record<GroundKind, { grip: number; drag: number; mark: number }> = {
  asphalt: { grip: 1, drag: 0, mark: 0x0b0b0c },
  dirt: { grip: 0.78, drag: 0.05, mark: 0x3a2c1c },
  grass: { grip: 0.64, drag: 0.1, mark: 0x2c2a14 },
  sand: { grip: 0.55, drag: 0.2, mark: 0x7a6238 },
};
const PAVED = [AIRPORT, RUNWAY_EXT, BASE, FIELD, PLANT, REST];
/** Halbe Breite der Landstraßen samt befestigtem Rand (m). */
const COUNTRY_ROAD = 6;
/** So weit (m) über oder unter dem Gelände fährt ein Wagen auf einer Brücke oder im Tunnel. */
const DECK_AB = 0.9;

/**
 * Untergrund: in der Stadt entscheidet `lawn` (Parkrasen), in Bonn der Belag der Kachel. Wer dort auf einer Brücke oder im Tunnel fährt (Höhe `y`),
 * hat Fahrbahn unter sich, auch wenn darunter oder darüber Wiese liegt.
 */
export function groundKindAt(x: number, z: number, lawn = false, y?: number): GroundKind {
  if (inBonn(x, z)) return bonnBelag(x, z) === 2 && (y === undefined || Math.abs(y - bonnHeight(x, z)) < DECK_AB) ? 'grass' : 'asphalt';
  if (distToCity(x, z) === 0) return lawn ? 'grass' : 'asphalt';
  if (roadDistance(x, z) < COUNTRY_ROAD || PAVED.some((p) => x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1)) return 'asphalt';
  const w = biomeWeights(x, z);
  if (w.desert > w.hills || w.sea > w.hills) return terrainHeight(x, z) < SEA_LEVEL ? 'sand' : w.desert > 0.35 || w.sea > 0.35 ? 'sand' : 'dirt';
  return w.hills > 0.6 ? 'grass' : 'dirt';
}

/** Was die Rechnung vom Fahrzeug braucht (Teil von `VehicleSpec`). */
export interface HandlingSpec { name?: string; accel: number; brake: number; maxSpeed: number; grip: number; steerMax: number; length: number; width: number; kind?: string; style?: string; model?: string }
/** Zustand zwischen den Bildern. */
export interface Slide { /** Drehrate (rad/s) */ yaw: number; /** Schlupf 0..1 (Quietschen, Rauch, Spuren) */ slip: number; /** Räder blockieren oder drehen durch: nur die Hinterräder zeichnen */ rear: boolean; /** Querbeschleunigung (m/s²), für die Neigung des Aufbaus */ lat: number }
export const newSlide = (): Slide => ({ yaw: 0, slip: 0, rear: false, lat: 0 });
export interface HandlingInput { throttle: number; /** geglätteter Lenkausschlag −1..1 */ steer: number; handbrake: boolean; /** Zugkraft 0..1 (Getriebe, Tempo) */ pull: number; /** Nässe (1 = trocken) */ wet: number; ground: GroundKind }
export interface Motion { fs: number; ls: number; heading: number }

/** Geländegängige Fahrzeuge verlieren abseits der Straße nur halb so viel Haftung und Tempo. */
export const offroad = (s: HandlingSpec) => s.model === 'jeep' || s.model === 'apc' || s.model === 'truck' || s.kind === 'tank' || s.style === 'pickup' || s.name === 'Geländewagen';
/** Größte Querbeschleunigung der Reifen (m/s²) auf trockenem Asphalt. */
export const lateralLimit = (s: HandlingSpec) => Math.min(17, 2.1 * s.grip);
/** Vollbremsung (m/s²): schwächer als im klassischen Verhalten, dafür begrenzt sie die Haftung. */
export const brakeForce = (s: HandlingSpec) => s.brake * 0.62;
const rearDrive = (s: HandlingSpec) => s.kind !== 'bike' && s.maxSpeed > 44;

const STEP = 1 / 90;
/** So weit über der Haftgrenze lenkt voller Einschlag ein: ein leichtes Rutschen, das der Fahrer spürt. */
const OVERSTEER = 1.1;

/** Ein Zeitschritt; ändert `m` und `slide`. */
export function stepReal(m: Motion, slide: Slide, spec: HandlingSpec, i: HandlingInput, dt: number) {
  const g = GROUND[i.ground], soft = offroad(spec) ? 0.5 : 1;
  const grip = i.wet * (1 - (1 - g.grip) * soft), drag = g.drag * soft;
  const aLat = lateralLimit(spec) * grip, brake = brakeForce(spec) * (0.35 + 0.65 * grip);
  const wheelbase = spec.length * 0.6, tau = 0.07 + Math.max(0, spec.length - 4) * 0.022;
  const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n;
  let slipMax = 0;
  for (let k = 0; k < n; k++) {
    let { fs, ls } = m;
    // --- Längs: Gas, Bremse, Handbremse, Rollwiderstand ---
    let long = 0, spin = 0;
    const t = i.throttle;
    if (t > 0 && fs < -0.5) { fs += brake * h; long = brake; }
    else if (t > 0) {
      const want = spec.accel * t * i.pull, can = aLat * 1.3; // auf losem Grund drehen die Räder durch
      if (want > can) spin = Math.min(1, (want - can) / can * 1.5) * Math.max(0, 1 - fs / 14);
      long = Math.min(want, can);
      fs += long * h;
    } else if (t < 0 && fs > 0.5) { fs = Math.max(0, fs - brake * -t * h); long = brake * -t; }
    else if (t < 0) fs += spec.accel * t * h * (1 - Math.max(0, -fs) / (spec.maxSpeed * 0.35));
    else fs -= Math.sign(fs) * Math.min(Math.abs(fs), (0.8 + 0.012 * fs * fs) * (i.handbrake ? 0.5 : 1) * h);
    if (drag) fs -= fs * drag * h;
    const v = Math.abs(fs);
    if (i.handbrake) { fs -= Math.sign(fs) * Math.min(v, brake * 0.25 * h); }
    // --- Quer: Kraftkreis (Bremsen und Gas zehren an der Seitenführung) ---
    const used = Math.min(0.85, (0.55 * long) / Math.max(1, aLat));
    let side = aLat * Math.sqrt(1 - used * used);
    const push = t > 0 && rearDrive(spec) && Math.abs(i.steer) > 0.25 && v > 4 && v < 26 ? t * i.pull : 0;
    const beta0 = Math.abs(Math.atan2(ls, v + 0.5));
    side *= 1 - (beta0 > 0.12 ? 0.5 : 0.3) * push; // rutscht er erst einmal, hält Gas den Drift
    const hand = i.handbrake && v > 3;
    if (hand) side *= 0.32;
    // --- Lenken: Drehrate höchstens so groß, wie die Vorderräder tragen ---
    const angle = i.steer * spec.steerMax / (1 + v / 16);
    let rate = (fs * Math.tan(angle)) / wheelbase;
    const cap = (aLat * (hand ? 2.7 : OVERSTEER + 0.25 * push)) / Math.max(v, 4);
    const over = Math.abs(rate) / cap; // mehr Einschlag, als die Vorderräder tragen: sie schieben und quietschen
    rate = Math.max(-cap, Math.min(cap, rate));
    // Der Wagen richtet sich zur Fahrtrichtung aus; quer rutschend trägt die Front weniger
    const speed = Math.hypot(fs, ls);
    if (speed > 2) {
      const beta = Math.atan2(ls, Math.abs(fs) + 0.5) * Math.sign(fs || 1);
      rate = rate * (1 - Math.min(0.55, Math.abs(beta) * 0.5)) - beta * (hand ? 0.35 : beta0 > 0.2 ? 1.4 : 2.6) * Math.min(1, speed / 10);
    }
    slide.yaw += (rate - slide.yaw) * (1 - Math.exp(-h / tau));
    const turn = slide.yaw * h;
    m.heading += turn;
    // Geschwindigkeit bleibt in der Welt stehen, der Wagen dreht sich darunter weg
    const c = Math.cos(turn), s = Math.sin(turn), nf = fs * c - ls * s, nl = fs * s + ls * c;
    const fix = Math.sign(nl) * Math.min(Math.abs(nl) * (1 - Math.exp(-14 * h)) + 0.02 * h, Math.abs(nl), side * h);
    m.fs = nf; m.ls = nl - fix;
    slide.lat += (-fix / h - slide.lat) * Math.min(1, h * 10);
    const lock = i.throttle < -0.9 && fs > 7 && used > 0.5 ? 0.45 : 0;
    const edge = v > 8 ? Math.max(Math.abs(fix) > side * h * 0.93 ? 0.2 : 0, Math.min(0.4, (over - 1.1) * 0.16)) : 0; // an der Haftgrenze: die Reifen singen
    slipMax = Math.max(slipMax, edge, Math.min(1, Math.max(0, Math.abs(m.ls) - 0.9) / 4), hand && v > 4 ? 0.8 : 0, spin, lock);
    slide.rear = hand || (spin > 0 && Math.abs(m.ls) < 1);
  }
  slide.slip = slipMax;
}

// ---- Überschlag ----
/** Gesamthöhe grob aus den Maßen; hohe, schmale Wagen kippen leichter. */
export const tipSpeed = (s: { width: number; height: number }) => 7.5 * Math.sqrt(s.width / Math.max(0.8, s.height));
export interface Rollover { /** Drehrichtung um die Längsachse */ dir: 1 | -1; t: number; dur: number; from: number; to: number }
/** Kippt der Wagen? `side`: Quergeschwindigkeit beim Anstoßen (m/s). Eine halbe Umdrehung endet auf dem Dach, eine ganze auf den Rädern. */
export function tripRoll(side: number, s: { width: number; height: number }): { turns: number } | null {
  const lim = tipSpeed(s), v = Math.abs(side);
  if (v < lim) return null;
  return { turns: v > lim * 1.55 ? 1 : 0.5 };
}
/** Winkel der laufenden Rolle: schneller Anlauf, weiches Ende. */
export const rollAngle = (r: Rollover) => { const k = Math.max(0, Math.min(1, r.t / r.dur)); return r.from + (r.to - r.from) * (1 - (1 - k) * (1 - k)); };
/** So hoch muss der Aufbau (Breite w, Höhe h) bei Rollwinkel a angehoben werden, damit keine Ecke im Boden steckt. */
export function rollLift(a: number, w: number, h: number): number {
  const s = Math.sin(a), c = Math.cos(a);
  let low = Infinity;
  for (const x of [-w / 2, w / 2]) for (const y of [0, h]) low = Math.min(low, x * s + y * c);
  return -low;
}
