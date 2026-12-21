/** Fahrzeugschäden aus Aufprällen, Rauch, Feuer und Explosionen (aus main.ts ausgelagert). */
import { impactDamage, type Vehicle } from './vehicle';
import { groundHeight } from '../world/city';
import type { ChunkManager, Smashed } from '../world/chunkManager';
import type { Particles } from '../render/particles';
import type { Sfx } from '../audio/sfx';
import type { DebrisField } from '../gameplay/debris';
import type { RepairCrew } from '../traffic/repairCrew';
import type { PoliceManager } from '../npc/police';
import type { PedestrianManager } from '../npc/pedestrians';

export interface DamageEnv {
  vehicles: Vehicle[];
  city: ChunkManager;
  particles: Particles;
  sfx: Sfx;
  debris: DebrisField;
  repairCrew: Pick<RepairCrew, 'report'>;
  police: PoliceManager;
  pedestrians: PedestrianManager;
  driving: () => Vehicle | null;
  player: () => { x: number; z: number };
  /** Schaden am Spieler (Anteil `taken` wie `PlayerStats.damage`). */
  hurt: (amount: number, taken?: number) => void;
  /** Explosion im eigenen Wagen: Spieler steht neben dem Wrack, fährt nicht mehr. */
  eject: (x: number, z: number) => void;
  /** Kamerabeben mindestens so stark. */
  shake: (amount: number) => void;
  crime: (points: number) => void;
}

export function createVehicleDamage(env: DamageEnv) {
  const { vehicles, city, particles, sfx, debris, police, pedestrians } = env;
  let clock = 0;
  const lastHitAt = new WeakMap<Vehicle, number>();
  const fireTick = new WeakMap<Vehicle, number>();
  const near = (v: Vehicle, r: number) => { const p = env.player(); return Math.hypot(v.x - p.x, v.z - p.z) < r; };

  function explode(v: Vehicle) {
    pedestrians.alarm(v.x, v.z, 70, 8);
    sfx.crash(30);
    sfx.shot('boom');
    particles.sparks(v.x, 1, v.z, 24);
    particles.fireball(v.x, 0.4, v.z, v.spec.length > 6 ? 1.6 : 1);
    particles.debris(v.x, 0.4, v.z, v.paint, 10);
    particles.debris(v.x, 1.0, v.z, 0xcfe3ee, 8); // Glassplitter der geplatzten Scheiben
    const p = env.player();
    env.shake(0.5 * Math.max(0, 1 - Math.hypot(p.x - v.x, p.z - v.z) / 45));
    const killed = pedestrians.blast(v.x, v.z, 7);
    if (v === env.driving()) {
      // Explosion im eigenen Wagen: Spieler wird herausgeschleudert
      const s = Math.sin(v.heading), c = Math.cos(v.heading);
      env.eject(v.x + c * 3, v.z - s * 3);
      env.hurt(35);
    } else if (Math.hypot(v.x - p.x, v.z - p.z) < 6) env.hurt(45);
    if (killed > 0) env.crime(killed * 1.5);
    for (const o of vehicles) { // Druckwelle schiebt Nachbarn und beschädigt sie
      if (o === v) continue;
      const d = Math.hypot(o.x - v.x, o.z - v.z);
      if (d < 7) { o.vx += ((o.x - v.x) / (d || 1)) * 6; o.vz += ((o.z - v.z) / (d || 1)) * 6; o.damage(25); }
    }
  }

  /** Trümmer eines zerschlagenen Straßenmöbels: Mast kippt, Leitkegel fliegt, Schild kippt mit Tafel, sonst Stücke. */
  function scatter(s: Smashed, v: Vehicle, power: number) {
    const gy = groundHeight(s.x, s.z);
    if (s.pole) {
      if (s.restore) env.repairCrew.report(s.x, s.z, s.restore);
      debris.topple(s.x, s.z, s.h, s.color, v.x, v.z, gy, s.pole === 'lamp');
      particles.sparks(s.x, 1.2, s.z);
    } else if (s.soft === 'cone') debris.fling(s.x, s.z, s.h, s.color, v.x, v.z, power, gy);
    else if (s.soft === 'sign') { debris.topple(s.x, s.z, s.h, s.color, v.x, v.z, gy, s.plate ?? [0xe9ecef, 0.5, 0.5]); particles.sparks(s.x, 0.6, s.z); }
    else { debris.burst(s.x, s.z, s.h, s.color, v.x, v.z, Math.abs(power) + 4, gy); particles.sparks(s.x, 0.5, s.z); }
    sfx.crash(s.soft === 'cone' ? 1.5 : Math.min(6, power));
  }

  /** Je Bild: Aufpralle verbrauchen (`lastImpact`), Straßenmöbel zerschlagen, Brand und Rauch. */
  function update(dt: number) {
    clock += dt;
    for (const v of vehicles) {
      if (v.softHits.size) { // durchfahrene Leitkegel und Schildermasten umwerfen (Fahrzeug bremst kaum, siehe SOFT_DRAG)
        const speed = Math.hypot(v.vx, v.vz);
        if (near(v, 90)) for (const o of v.softHits) for (const s of city.smashProps(o.x, o.z, 0.05, 0)) scatter(s, v, speed);
        v.softHits.clear();
      }
      if (v.lastImpact > 0) {
        const cool = clock - (lastHitAt.get(v) ?? -9) < 0.5; // Schleifen an der Wand zählt nicht Bild für Bild
        const dmg = cool ? 0 : impactDamage(v.lastImpact) * (v.spec.fragile ?? 1);
        if (dmg > 0) lastHitAt.set(v, clock);
        // Motorradfahrer spüren harte Stürze am eigenen Körper
        if (v === env.driving() && v.spec.kind === 'bike' && v.lastImpact > 10) env.hurt(Math.min(30, (v.lastImpact - 10) * 1.2), 1.0);
        if (v.lastImpact > 2.5 && near(v, 90)) { // Straßenmöbel zerschlagen
          const fx = v.x + Math.sin(v.heading) * v.spec.length * 0.5 * Math.sign(v.speed || 1), fz = v.z + Math.cos(v.heading) * v.spec.length * 0.5 * Math.sign(v.speed || 1);
          for (const s of city.smashProps(fx, fz, 1.6, v.lastImpact)) scatter(s, v, v.lastImpact);
        }
        v.lastImpact = 0; // verbraucht, sonst würden stehende Wracks jedes Bild erneut Schaden nehmen
        const wrecked = v.damage(dmg);
        if (wrecked) explode(v);
        if (!wrecked && dmg >= 20 && v.spec.style !== 'police' && near(v, 160)) police.report(v.x, v.z, true); // Unfall: Streife sichert die Stelle ab
      }
      const burning = v.wrecked ? v.burn > 0 : v.hp < 40;
      if (v.wrecked && v.burn > 0) v.burn -= dt;
      if (v.wrecked && v.burn > 0 && near(v, 120) && (clock % 1.5) < dt) pedestrians.alarm(v.x, v.z, 26, 3.5); // Feuer: Abstand halten
      if (burning && near(v, 120)) {
        const t = (fireTick.get(v) ?? 0) - dt;
        if (t <= 0) {
          const dark = v.wrecked || v.hp < 20;
          if (v.wrecked && !v.site) particles.flames(v.x, 0.9, v.z, v.burn > 10 ? Math.min(1, v.burn / 600) : v.burn / 10); // Flammen schwinden beim Löschen
          else particles.smoke(v.x + Math.sin(v.heading) * 1.4, v.z + Math.cos(v.heading) * 1.4, 1.0, dark ? 0x222222 : 0xbbbbbb);
          fireTick.set(v, 0.08);
        } else fireTick.set(v, t);
      }
    }
  }

  return { update, explode };
}
