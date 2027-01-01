import { roadConditions } from './vehicle';
import type { DriveInput, Vehicle } from './vehicle';
import { groundKindAt, newSlide, rollAngle, rollLift, stepReal, tripRoll, type GroundKind, type Motion, type Rollover, type Slide } from './handling';

/**
 * Bindet das realistische Fahrverhalten (`handling.ts`) an ein Fahrzeug: Reifen und Untergrund je Bild, Überschlag beim seitlichen
 * Anstoßen und das Aufrichten vom Dach (Lenktaste halten). Nur für den Wagen des Spielers, nachgeladen über `roadFeel.ts`.
 */
export interface RealDriveEnv {
  /** Parkrasen in der Stadt */
  lawn: (x: number, z: number) => boolean;
  /** Der Aufbau schlägt beim Überschlag auf (Blech, Glas, Beben, Schaden) */
  crash: (v: Vehicle, strength: number) => void;
}

/** So lange (s) muss die Lenktaste gehalten werden, bis der Wagen vom Dach wieder auf die Räder kippt. */
export const RIGHT_TIME = 0.8;
interface State { slide: Slide; roll: Rollover | null; prevLs: number; ground: GroundKind; hold: number; hits: number }

/** Höhe des Fahrzeugs grob aus den Maßen (m). */
export const bodyHeight = (s: Vehicle['spec']) => 0.35 + s.bodyH + (s.cabinH || 0.4);
/** Fahrzeuge, die sich überschlagen können: Wagen, keine Panzer und Zweiräder. */
const canRoll = (v: Vehicle) => v.spec.kind !== 'bike' && v.spec.kind !== 'tank' && v.spec.kind !== 'boat';

export function createRealDrive(env: RealDriveEnv) {
  const states = new WeakMap<Vehicle, State>();
  const of = (v: Vehicle) => { let s = states.get(v); if (!s) states.set(v, s = { slide: newSlide(), roll: null, prevLs: 0, ground: 'asphalt', hold: 0, hits: 0 }); return s; };
  const motion: Motion = { fs: 0, ls: 0, heading: 0 };

  function startRoll(v: Vehicle, st: State, side: number, turns: number) {
    const dir = side > 0 ? 1 : -1; // ls > 0: rutscht nach rechts, die linke Seite hebt sich
    st.roll = { dir, t: 0, dur: turns > 0.5 ? 1.5 : 1.05, from: 0, to: dir * turns * Math.PI * 2 };
    st.hits = 0; st.slide = newSlide();
    env.crash(v, 7);
  }
  /** Laufender Überschlag oder Wagen auf dem Dach: rutscht aus, Lenktaste halten richtet ihn auf. */
  function tumble(v: Vehicle, st: State, input: DriveInput, dt: number) {
    const slow = Math.exp(-(v.flipped && !st.roll ? 2.6 : 0.8) * dt), w = v.spec.width, h = bodyHeight(v.spec);
    v.vx *= slow; v.vz *= slow; v.steer *= slow; v.latAcc = 0; v.slip = 0;
    if (!st.roll) {
      st.hold = Math.abs(input.steer) > 0.5 && v.speed < 3 ? st.hold + dt : 0;
      if (st.hold < RIGHT_TIME) return;
      const dir = v.tumble > 0 ? 1 : -1;
      st.hold = 0; st.hits = 1;
      st.roll = { dir, t: 0, dur: 0.9, from: v.tumble, to: dir * Math.PI * 2 };
    }
    const r = st.roll!;
    r.t += dt;
    v.tumble = rollAngle(r); v.tumbleY = Math.max(0, rollLift(v.tumble, w, h));
    const quarter = Math.floor(Math.abs(v.tumble - r.from) / (Math.PI / 2) + 0.15); // Seite, Dach, Seite, Räder
    if (quarter > st.hits) { st.hits = quarter; env.crash(v, 6 + quarter); }
    if (r.t < r.dur) return;
    st.roll = null; st.prevLs = 0;
    v.flipped = Math.abs(r.to) < Math.PI * 1.5;
    v.tumble = v.flipped ? r.to : 0;
    v.tumbleY = v.flipped ? rollLift(r.to, w, h) : 0;
  }

  return {
    /** Der Fahrer ist weg (ausgestiegen, herausgezogen): Ein Wagen mitten im Überschlag kommt auf dem Dach oder auf den Rädern zur Ruhe. */
    settle(v: Vehicle) {
      const st = states.get(v);
      if (!v.tumble || (st && !st.roll)) return;
      if (st) { st.roll = null; st.hold = 0; st.prevLs = 0; }
      if (Math.cos(v.tumble) > 0) v.upright();
      else { v.flipped = true; v.tumble = Math.sign(v.tumble) * Math.PI; v.tumbleY = rollLift(v.tumble, v.spec.width, bodyHeight(v.spec)); }
      v.sync();
    },
    /** Untergrund und Reifenzustand des letzten Schritts (Spuren, Ton). */
    state: (v: Vehicle) => states.get(v),
    /** Ein Bild: setzt Geschwindigkeit und Richtung des Fahrzeugs (Ort und Zusammenstöße rechnet `Vehicle.update`). */
    step(v: Vehicle, input: DriveInput, pull: number, dt: number) {
      const st = of(v), { spec } = v;
      if (st.roll || v.flipped) { tumble(v, st, input, dt); return; }
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      motion.fs = v.vx * s + v.vz * c; motion.ls = v.vx * -c + v.vz * s; motion.heading = v.heading;
      const ground = groundKindAt(v.x, v.z, env.lawn(v.x, v.z), v.group.position.y), loose = ground !== 'asphalt';
      if (canRoll(v) && dt > 0) {
        // Seitlich gegen Bordstein, Pfosten oder Wagen gerutscht (die Quergeschwindigkeit bricht in einem Bild ein) oder quer von der Straße in weichen Boden
        const tripped = Math.abs(st.prevLs) - Math.abs(motion.ls) > Math.abs(st.prevLs) * 0.6 ? st.prevLs : loose && st.ground === 'asphalt' ? motion.ls * 0.85 : 0;
        const roll = tripRoll(tripped, { width: spec.width, height: bodyHeight(spec) });
        if (roll) { startRoll(v, st, tripped, roll.turns); tumble(v, st, input, dt); st.ground = ground; return; }
      }
      st.ground = ground;
      v.steer += (input.steer - v.steer) * Math.min(1, dt * (8 - 3 * Math.min(1, v.speed / 35)));
      const flat = v.flat > 0;
      if (flat) v.flat -= dt;
      stepReal(motion, st.slide, spec, { throttle: input.throttle, steer: v.steer, handbrake: input.handbrake, pull, wet: roadConditions.grip * (flat ? 0.7 : 1), ground }, dt);
      if (flat) { // platter Reifen: langsamer, zieht zur Seite
        const cap = spec.maxSpeed * 0.45;
        if (motion.fs > cap) motion.fs -= (motion.fs - cap) * Math.min(1, dt * 2.5);
        motion.heading += 0.3 * v.flatPull * Math.min(1, Math.abs(motion.fs) / 10) * dt;
      }
      v.heading = motion.heading;
      const s2 = Math.sin(v.heading), c2 = Math.cos(v.heading);
      v.vx = s2 * motion.fs - c2 * motion.ls; v.vz = c2 * motion.fs + s2 * motion.ls;
      v.slip = st.slide.slip; v.latAcc = st.slide.lat;
      st.prevLs = motion.ls;
    },
  };
}
export type RealDriveUnit = ReturnType<typeof createRealDrive>;
