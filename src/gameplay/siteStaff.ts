/**
 * Leute an den Orten im Umland und im Hafen (nachgeladen): Hafenarbeiter, Dorfbewohner, Bauern, Camper, Säger. Sie gehen kurze
 * Wege oder stehen, ducken sich bei Schüssen, lassen sich treffen und überfahren. Es gibt sie nur, solange der Spieler nahe ist.
 */
import * as THREE from 'three';
import { createHuman, randomLook, type Human, type HumanOpts } from '../npc/human';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from '../npc/underWheels';
import type { Vehicle } from '../vehicles/vehicle';
import type { Foe } from './businessWiring';

export interface Stop { x: number; z: number; /** Blickrichtung während der Pause */ look: number; pause?: number }
export interface Role { route: readonly Stop[]; look?: Partial<HumanOpts>; /** Haltung in der Pause */ pose?: 'sit' | 'phone' | 'grip' | 'wave' }
export interface Crew { id: string; x: number; z: number; y: number; roles: readonly Role[] }
export interface CrewEnv {
  scene: THREE.Scene;
  vehicles: readonly Vehicle[];
  isPlayerCar: (v: Vehicle) => boolean;
  ranOver: (x: number, y: number, z: number, v: Vehicle) => void;
  /** Der Spieler hat jemanden getötet. */
  killed: (x: number, z: number) => void;
}
interface Person { h: Human; role: Role; x: number; z: number; hp: number; i: number; wait: number; down: number; stun: number }

const WALK = 1.25, HP = 60;
/** Auftauchen und Verschwinden (m um die Ortsmitte), Dauer des Duckens (s). */
export const CREW_NEAR = 170, CREW_FAR = 230, SCARED = 9;

export class SiteStaff {
  private live = new Map<string, { crew: Crew; people: Person[]; scared: number }>();
  constructor(private env: CrewEnv, readonly crews: readonly Crew[]) {}

  people(id: string) { return this.live.get(id)?.people ?? []; }

  private spawn(crew: Crew) {
    const people = crew.roles.map((role, k): Person => {
      const h = createHuman({ ...randomLook(), ...role.look }), s = role.route[0];
      h.group.position.set(s.x, crew.y, s.z); h.group.rotation.y = s.look; this.env.scene.add(h.group);
      return { h, role, x: s.x, z: s.z, hp: HP, i: 0, wait: (s.pause ?? 5) * (0.3 + 0.2 * (k % 4)), down: 0, stun: 0 };
    });
    this.live.set(crew.id, { crew, people, scared: 0 });
  }
  private wound(p: Person, dmg: number, mine = true): 'hit' | 'killed' {
    if (p.hp <= 0) return 'killed';
    p.hp -= dmg; p.down = 0;
    if (p.hp > 0) return 'hit';
    if (mine) this.env.killed(p.x, p.z);
    return 'killed';
  }
  /** Schuss oder Knall bei (x, z): Wer nahe ist, geht in Deckung. */
  alarm(x: number, z: number) { for (const l of this.live.values()) if (l.people.some((p) => Math.hypot(p.x - x, p.z - z) < 60)) l.scared = SCARED; }

  update(dt: number, px: number, pz: number) {
    for (const crew of this.crews) {
      const d = Math.hypot(crew.x - px, crew.z - pz), l = this.live.get(crew.id);
      if (!l && d < CREW_NEAR) this.spawn(crew);
      else if (l && d > CREW_FAR) { for (const p of l.people) this.env.scene.remove(p.h.group); this.live.delete(crew.id); }
    }
    for (const { crew, people, scared } of this.live.values()) {
      const l = this.live.get(crew.id)!;
      l.scared = Math.max(0, scared - dt);
      for (const p of people) this.step(p, crew.y, l.scared > 0, dt, px, pz);
    }
  }
  private step(p: Person, y: number, scared: boolean, dt: number, px: number, pz: number) {
    const g = p.h.group, stop = p.role.route[p.i], pose = p.role.pose;
    p.h.setFar(Math.hypot(p.x - px, p.z - pz) > 45);
    if (p.hp > 0 && !p.stun) {
      const v = underWheels(this.env.vehicles, p.x, y, p.z);
      if (v) { const t = thrown(v); this.env.ranOver(p.x, y, p.z, v); p.x += t.x; p.z += t.z; p.stun = KNOCK_TIME; this.wound(p, Math.abs(v.speed) * RUN_OVER_DAMAGE, this.env.isPlayerCar(v)); }
    }
    g.position.set(p.x, y, p.z);
    if (p.hp <= 0 || p.stun) {
      p.down += dt; p.h.sit(0); p.h.fall(Math.min(1, p.down / 0.35)); p.h.animate(0, dt);
      if (p.hp > 0 && (p.stun -= dt) <= 0) { p.stun = 0; p.down = 0; p.h.fall(0); }
      return;
    }
    p.h.crouch(scared && pose !== 'sit' ? 1 : 0);
    if (scared) { p.h.phone(false); p.h.grip(0); p.h.wave(false); p.h.animate(0, dt); return; }
    const dx = stop.x - p.x, dz = stop.z - p.z, d = Math.hypot(dx, dz), there = d < 0.15;
    if (pose === 'sit') p.h.sit(there ? 1 : 0); else if (pose === 'phone') p.h.phone(there); else if (pose === 'grip') p.h.grip(there ? 1 : 0); else if (pose === 'wave') p.h.wave(there && Math.hypot(p.x - px, p.z - pz) < 14);
    if (there) {
      g.rotation.y = stop.look; p.h.animate(0, dt);
      if (p.role.route.length > 1 && (p.wait -= dt) <= 0) { p.i = (p.i + 1) % p.role.route.length; p.wait = p.role.route[p.i].pause ?? 5; }
      return;
    }
    const st = Math.min(d, WALK * p.h.pace * dt);
    p.x += (dx / d) * st; p.z += (dz / d) * st; g.rotation.y = Math.atan2(dx, dz); p.h.animate(WALK * p.h.pace, dt);
  }

  foes(): Foe[] {
    const out: Foe[] = [];
    for (const l of this.live.values()) for (const p of l.people) if (p.hp > 0) out.push({ x: p.x, z: p.z, feetY: l.crew.y, threat: false, hit: (dmg: number) => { l.scared = SCARED; return this.wound(p, dmg); } });
    return out;
  }
}
