import { BRIDGE, FREIGHTER, ISLAND, LEAF_MAX, harborBridge } from './harborSpot';

/** Betrieb des Hafens (rein, testbar): Ablauf der Klappbrücke, Rundkurs des Schleppers, Wege der Stapler und Takt der Kräne. */
export type BridgePhase = 'zu' | 'warnen' | 'auf' | 'offen' | 'schliessen';
/** Vorwarnung mit Blinklicht und Schranken (s), Drehgeschwindigkeit der Klappen (rad/s), Mindestdauer offen (s). */
export const WARN_TIME = 8, LEAF_SPEED = 0.1, OPEN_MIN = 5;

export class Drawbridge {
  phase: BridgePhase = 'zu';
  angle = 0;
  private t = 0;
  /** `want`: ein Schiff wartet oder fährt durch; `busy`: Fahrzeug oder Person auf den Klappen (dann bewegt sich nichts nach oben). */
  update(dt: number, want: boolean, busy: boolean) {
    this.t += dt;
    const go = (p: BridgePhase) => { this.phase = p; this.t = 0; };
    if (this.phase === 'zu') { if (want) go('warnen'); }
    else if (this.phase === 'warnen') { if (!want) go('zu'); else if (this.t > WARN_TIME && !busy) go('auf'); }
    else if (this.phase === 'auf') { if (!busy) this.angle = Math.min(LEAF_MAX, this.angle + LEAF_SPEED * dt); if (this.angle >= LEAF_MAX) go('offen'); }
    else if (this.phase === 'offen') { if (!want && this.t > OPEN_MIN) go('schliessen'); }
    else if (want) go('auf');
    else { this.angle = Math.max(0, this.angle - LEAF_SPEED * dt); if (this.angle <= 0) go('zu'); }
    harborBridge.angle = this.angle; harborBridge.shut = this.phase !== 'zu';
  }
  get shut() { return this.phase !== 'zu'; }
}

/** Geschlossener Kurs aus einem Rechteck mit runden Ecken, im Uhrzeigersinn von oben gesehen (Osten, Süden, Westen, Norden). */
export interface Loop { x0: number; x1: number; z0: number; z1: number; r: number }
export const loopLength = (l: Loop) => 2 * (l.x1 - l.x0 + l.z1 - l.z0) - 8 * l.r + 2 * Math.PI * l.r;
/** Ort und Kurs (0 = +z, wie `Vehicle.heading`) nach `s` Metern; beginnt an der Nordwestecke. */
export function loopAt(l: Loop, s: number): { x: number; z: number; heading: number } {
  const len = loopLength(l), a = l.x1 - l.x0 - 2 * l.r, b = l.z1 - l.z0 - 2 * l.r, q = (Math.PI / 2) * l.r;
  s = ((s % len) + len) % len;
  const arc = (cx: number, cz: number, from: number, d: number) => { const t = d / l.r; return { x: cx + Math.sin(from + t) * l.r, z: cz - Math.cos(from + t) * l.r, heading: Math.PI / 2 - from - t }; };
  if (s < a) return { x: l.x0 + l.r + s, z: l.z0, heading: Math.PI / 2 };
  if ((s -= a) < q) return arc(l.x1 - l.r, l.z0 + l.r, 0, s);
  if ((s -= q) < b) return { x: l.x1, z: l.z0 + l.r + s, heading: 0 };
  if ((s -= b) < q) return arc(l.x1 - l.r, l.z1 - l.r, Math.PI / 2, s);
  if ((s -= q) < a) return { x: l.x1 - l.r - s, z: l.z1, heading: -Math.PI / 2 };
  if ((s -= a) < q) return arc(l.x0 + l.r, l.z1 - l.r, Math.PI, s);
  if ((s -= q) < b) return { x: l.x0, z: l.z1 - l.r - s, heading: Math.PI };
  return arc(l.x0 + l.r, l.z0 + l.r, Math.PI * 1.5, s - b);
}

/** Schlepper: durch das Becken (unter der Brücke hindurch) und südlich um Insel und Frachter zurück. */
export const TUG_LOOP: Loop = { x0: 104, x1: 419, z0: 946, z1: FREIGHTER.z + FREIGHTER.hb + 11, r: 24 };
export const TUG_SPEED = 3.6, TUG_LEN = 15;
/** Haltepunkt vor der Brücke, Anmeldung und Freigabe (Meter entlang des Kurses, gemessen an der Schiffsmitte). */
const PASS = BRIDGE.x - TUG_LOOP.x0 - TUG_LOOP.r;
export const TUG_HOLD = PASS - 26, TUG_CALL = PASS - 92, TUG_CLEAR = PASS + 17;
export class Tug {
  s = PASS + 60;
  speed = TUG_SPEED;
  /** Meldet sich an der Brücke an bzw. liegt noch darunter. */
  get wants() { return this.s > TUG_CALL && this.s < TUG_CLEAR; }
  update(dt: number, open: boolean, blocked: boolean) {
    const hold = !open && this.s <= TUG_HOLD && this.s > TUG_CALL - 40, room = TUG_HOLD - this.s;
    const target = blocked ? 0 : hold ? Math.min(TUG_SPEED, Math.sqrt(2 * 0.12 * Math.max(0, room))) : TUG_SPEED;
    this.speed += Math.max(-0.6 * dt, Math.min(0.25 * dt, target - this.speed));
    if (hold && room < 0.05) this.speed = 0;
    this.s = (this.s + Math.max(0, this.speed) * dt) % loopLength(TUG_LOOP);
  }
}

/** Rundwege der Gabelstapler auf den Kais. */
export const FORK_LOOPS: readonly Loop[] = [
  { x0: 164, x1: 219, z0: 899.8, z1: 909, r: 3 }, { x0: 254, x1: 390, z0: 848.6, z1: 855.4, r: 3 }, { x0: ISLAND.x0 + 14, x1: 382, z0: 1004.4, z1: 1010.6, r: 3 },
];
export const FORK_SPEED = 3.2;

/** Takt eines Krans: Lage der Katze (0 = Schiff/Gleis, 1 = Kai), Seillänge (0 oben, 1 unten) und ob die Last am Haken hängt. */
export const CRANE_CYCLE = 64;
export function craneCycle(t: number): { along: number; drop: number; hooked: boolean; at: 0 | 1 } {
  const half = CRANE_CYCLE / 2, back = Math.floor(t / half) % 2 === 1, u = (t % half) / half; // hin mit Last, zurück mit Last
  const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
  const along = ease((u - 0.3) / 0.4), drop = u < 0.3 ? 1 - ease(u / 0.26) : ease((u - 0.72) / 0.26);
  return { along: back ? 1 - along : along, drop, hooked: u > 0.015 && u < 0.985, at: (back ? along < 0.5 : along >= 0.5) ? 1 : 0 };
}
