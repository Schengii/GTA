import type * as THREE from 'three';
import { groundHeight } from '../world/city';
import type { Particles } from '../render/particles';
import { SkidMarks } from '../render/skidMarks';
import { TireSound, gravel, screech } from '../audio/tireSound';
import { GROUND, groundKindAt } from './handling';
import { createRealDrive, type RealDriveEnv } from './realDrive';
import { roadConditions, type DriveInput, type Vehicle } from './vehicle';

/**
 * Fahrgefühl des Spielerwagens (nachgeladen): Reifenspuren, Qualm und Staub, Reifenton in beiden Fahrverhalten,
 * dazu das realistische Fahrverhalten (`realDrive.ts`), das `main.ts` nur bei der Einstellung „realistisch“ übergibt.
 */
export interface RoadFeelEnv extends RealDriveEnv { scene: THREE.Scene; particles: Particles; audio: () => { ctx: AudioContext; out: AudioNode } | null }

/** Schlupf 0..1 im klassischen Fahrverhalten (dort gibt es keine Reifenrechnung): Handbremse, seitliches Rutschen, Vollbremsung. */
export function classicSlip(fs: number, ls: number, input: Pick<DriveInput, 'throttle' | 'handbrake'>): number {
  const v = Math.abs(fs), side = Math.max(0, Math.min(1, (Math.abs(ls) - 1.2) / 5));
  if (input.handbrake && v > 5) return Math.max(0.6, side);
  if (input.throttle < 0 && fs > 9) return Math.max(0.4, side);
  return side;
}

/** Deckkraft der Spur je Untergrund: Gummi auf Asphalt nur bei Schlupf, in weichem Boden drückt sich jedes Rad ein. */
export const markStrength = (loose: boolean, slip: number, speed: number, wet: number) =>
  loose ? (speed > 1.5 ? 0.3 + 0.35 * slip : 0) : slip > 0.12 ? Math.min(0.75, slip * 0.8) * (wet > 0.9 ? 1 : 0.35) : 0;

export function createRoadFeel(env: RoadFeelEnv) {
  const marks = new SkidMarks(env.scene), real = createRealDrive(env);
  let sound: TireSound | null = null, last: Vehicle | null = null, puff = 0;
  return {
    marks, real,
    /** Schlupf des letzten Bilds (Vibration des Controllers). */
    slip: 0,
    /** Nach dem Fahren je Bild; `v` null: niemand fährt. */
    update(dt: number, v: Vehicle | null, input: DriveInput | null) {
      const o = sound ? null : env.audio();
      if (o) sound = new TireSound(o.ctx, o.out);
      if (v !== last) { marks.lift(); if (last) real.settle(last); last = v; }
      const kind = v?.spec.kind;
      if (!v || !input || v.airborne || v.wrecked || v.flipped || v.tumble || kind === 'boat' || kind === 'tank') { marks.lift(); sound?.set(0, 0, 0); this.slip = 0; return; }
      const s = Math.sin(v.heading), c = Math.cos(v.heading), fs = v.forwardSpeed, ls = v.vx * -c + v.vz * s;
      const slip = this.slip = input.real ? v.slip : classicSlip(fs, ls, input);
      const ground = groundKindAt(v.x, v.z, env.lawn(v.x, v.z), v.group.position.y), loose = ground !== 'asphalt', wet = roadConditions.grip, speed = v.speed;
      sound?.set(loose || speed < 2 ? 0 : screech(slip, wet), loose ? gravel(speed, slip) : 0, speed);
      const k = markStrength(loose, slip, speed, wet), rearOnly = input.handbrake || (input.throttle > 0 && speed < 8 && !loose);
      const L = v.spec.length * 0.32, W = kind === 'bike' ? 0 : v.spec.width * 0.42, sides = W ? [-1, 1] : [0];
      const dx = speed > 0.5 ? v.vx : s, dz = speed > 0.5 ? v.vz : c, w = kind === 'bike' ? 0.13 : v.spec.length > 6 ? 0.32 : 0.21;
      let id = 0;
      for (const e of [-1, 1]) for (const q of sides) {
        const x = v.x + s * L * e + c * W * q, z = v.z + c * L * e - s * W * q;
        marks.wheel(id++, x, groundHeight(x, z, v.group.position.y + 0.4) + (loose ? 0.05 : 0.03), z, dx, dz, w, e > 0 && rearOnly ? 0 : k, GROUND[ground].mark);
      }
      // Qualm auf trockenem Asphalt, Staub auf losem Boden (rund 25 Wolken je Sekunde bei vollem Schlupf)
      const rate = loose ? (ground === 'grass' ? slip * 8 : Math.min(1, speed / 18) * 9 + slip * 14) : wet > 0.9 && slip > 0.35 && speed > 3 ? slip * 26 : 0;
      puff += rate * dt;
      while (puff >= 1) {
        puff -= 1;
        const q = Math.random() < 0.5 ? -1 : 1, x = v.x - s * L + c * W * q, z = v.z - c * L - s * W * q, y = groundHeight(x, z, v.group.position.y + 0.4) + 0.25;
        env.particles.smoke(x, z, y, loose ? (ground === 'sand' ? 0xcbb88c : ground === 'dirt' ? 0x9b8465 : 0x7c7a55) : 0xdcdcdc);
      }
    },
  };
}
export type RoadFeel = ReturnType<typeof createRoadFeel>;
