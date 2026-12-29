import type { Human } from './human';
import { groundHeight } from '../world/city';
import type { CordonWalker, WalkFn } from '../traffic/cordon';

/**
 * Erste Hilfe durch Polizisten: Der Beamte geht zum nächsten Verletzten, kniet sich neben ihn und leistet Herzdruckmassage (Blöcke
 * mit kurzer Kontrolle dazwischen), bis die Sanitäter wirklich neben ihm stehen (`taken`, `relieved`). Solange geholfen wird, stirbt niemand am Warten.
 * Genutzt von der Tatortarbeit (`investigation.ts`) und vom Wrack-Einsatz (`traffic/rescue.ts`). Rein, ohne DOM.
 */
export interface Casualty { x: number; z: number; human: Human; taken?: boolean; /** Sanitäter sind zugeteilt, aber noch mit der Trage unterwegs (`false`): Der Helfer macht so lange weiter. */ relieved?: boolean; /** Sekunden am Boden; wird beim Helfen angehalten. */ downT?: number }

/** So weit (m) vom Einsatzort gehen Beamte zu einem Verletzten; Sekunden je Block Herzdruckmassage und Kontrolle. */
export const AID_REACH = 32, /** Lauftempo zum Verletzten (m/s). */ AID_SPEED = 3.6, PRESS_TIME = 11, CHECK_TIME = 3;
/** Brust des Liegenden ab den Füßen, Abstand des Knienden zur Körpermitte, längste angerechnete Liegezeit. */
const CHEST = 1.28, KNEEL = 0.46, HOLD_DOWN = 100;
/** Liegt das Opfer an einer Wand, ist der Platz nicht ganz erreichbar: so nah (m) genügt, wenn der Helfer so lange (s) nicht mehr näher kommt. */
const CLOSE = 1.2, STALL_TIME = 0.6;
/** Wem schon jemand hilft (ein Helfer je Verletztem). */
const helped = new WeakMap<Casualty, FirstAid>();
/** Haben Sanitäter den Verletzten übernommen? */
export const handedOver = (c: { taken?: boolean; relieved?: boolean }) => !!c.taken && c.relieved !== false;
const ease = (k: number) => k * k * (3 - 2 * k);
const turnTo = (h: Human, want: number, step: number) => { const r = h.group.rotation, d = Math.atan2(Math.sin(want - r.y), Math.cos(want - r.y)); r.y += Math.sign(d) * Math.min(Math.abs(d), step); return Math.abs(d); };

export class FirstAid {
  target: Casualty | null = null;
  private k = 0; private t = 0; private here = false; private walkT = 0; private near = Infinity; private stall = 0;
  private spot = { x: 0, z: 0, face: 0 };
  /** Kniet gerade beim Verletzten. */
  get active() { return this.here && !!this.target; }

  private choose(o: CordonWalker, list: readonly Casualty[]) {
    let best: Casualty | null = null, bd = Infinity;
    for (const c of list) {
      const by = helped.get(c), d = Math.hypot(c.x - o.x, c.z - o.z) + (c.taken ? AID_REACH : 0); // zugeteilte Sanitäter sind oft noch lange unterwegs: Bis sie da sind, hilft ein freier Beamter, zuerst aber denen, zu denen niemand kommt
      if (handedOver(c) || (by && by !== this && by.target === c) || d >= bd) continue;
      best = c; bd = d;
    }
    if (!best) return;
    const r = best.human.group.rotation.y, hx = -Math.sin(r), hz = -Math.cos(r), cx = best.x + hx * CHEST, cz = best.z + hz * CHEST;
    const side = (o.x - cx) * hz - (o.z - cz) * hx > 0 ? 1 : -1; // die Seite, von der er kommt
    this.spot = { x: cx + hz * side * KNEEL, z: cz - hx * side * KNEEL, face: Math.atan2(-hz * side, hx * side) };
    this.target = best; this.here = false; this.walkT = 0; this.t = 0; this.near = Infinity; this.stall = 0;
    helped.set(best, this);
  }

  /** Ein Schritt; true, solange der Beamte hilft oder gerade wieder aufsteht. `list`: Verletzte am Ort, um die sich noch kein Sanitäter kümmert. */
  drive(o: CordonWalker, dt: number, walk: WalkFn, list: readonly Casualty[]): boolean {
    const h = o.human;
    if (this.target && (handedOver(this.target) || !list.includes(this.target))) this.release();
    if (!this.target) {
      if (this.k > 0) { this.k = Math.max(0, this.k - dt * 1.9); h.aid(ease(this.k)); h.animate(0, dt); return true; } // aufstehen
      this.choose(o, list);
      if (!this.target) return false;
    }
    const c = this.target!, s = this.spot;
    h.crouch(0);
    if (!this.here) {
      this.walkT += dt;
      const there = walk(o, s.x, s.z, dt), d = Math.hypot(s.x - o.x, s.z - o.z);
      if (d < this.near - 0.03) { this.near = d; this.stall = 0; } else this.stall += dt;
      if (!there && this.walkT < 25 && !(d < CLOSE && this.stall > STALL_TIME)) return true;
      if (d > CLOSE) { this.release(); return false; } // kommt nicht heran
      this.here = true;
    }
    o.x += (s.x - o.x) * Math.min(1, dt * 5); o.z += (s.z - o.z) * Math.min(1, dt * 5);
    h.group.position.set(o.x, groundHeight(o.x, o.z), o.z);
    if (turnTo(h, s.face, 5 * dt) < 0.4) this.k = Math.min(1, this.k + dt * 1.9);
    this.t += dt;
    const block = this.t % (PRESS_TIME + CHECK_TIME);
    h.aid(ease(this.k), this.k >= 1 && block < PRESS_TIME ? 0.5 + 0.5 * Math.sin(this.t * 11.5) : -1);
    h.animate(0, dt);
    if (c.downT !== undefined) c.downT = Math.min(c.downT, HOLD_DOWN);
    return true;
  }
  private release() { if (this.target && helped.get(this.target) === this) helped.delete(this.target); this.target = null; this.here = false; }
  /** Sofort aufhören (Beamter fällt aus oder rückt ab). */
  stop(o?: { human: Human }) { this.release(); this.k = 0; o?.human.aid(0); }
}
