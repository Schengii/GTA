import { BLOCK, CELL, CHUNK_SIZE, ROAD } from '../world/dims';
import { isMainLine, segment } from '../world/network';
import { isCityChunk } from '../world/terrain';
import { money } from '../ui/html';

const ROAD_CENTER = BLOCK + ROAD / 2;

/**
 * Fahrkunst (rein, ohne DOM): Beinahe-Unfälle mit fahrenden Autos und Fahrten auf der Gegenspur bei Tempo
 * bauen eine Kombo auf. Ohne neues Kunststück endet sie nach `COMBO_IDLE` s und wird ausgezahlt; ein Aufprall
 * vernichtet sie.
 */
/** Mindesttempo des Spielers (m/s, rund 45 km/h). */
export const SKILL_MIN_SPEED = 12.5;
/** Seitlicher Abstand der Karosserien (m), bis zu dem ein Vorbeifahren als Beinahe-Unfall zählt. */
export const NEAR_GAP = 1.1;
/** Mindest-Relativtempo (m/s) und Mindesttempo des anderen Autos (parkende zählen nicht). */
const NEAR_REL = 9, OTHER_MIN = 3;
/** Kombo endet nach so vielen Sekunden ohne Kunststück. */
export const COMBO_IDLE = 3;
/** Punkte je Beinahe-Unfall und je Sekunde auf der Gegenspur; Faktor steigt je Beinahe-Unfall bis `MAX_MULT`. */
export const NEAR_POINTS = 25, ONCOMING_PER_S = 8, MAX_MULT = 5;
/** Kleinste Kombo, die ausgezahlt wird; Aufprall ab dieser Stärke (lastImpact) bricht ab. */
export const MIN_PAYOUT = 20, CRASH_IMPACT = 4;

export interface SkillCar { x: number; z: number; heading: number; speed: number; width: number }
export interface SkillOther { x: number; z: number; vx: number; vz: number; heading: number; spec: { width: number; length: number } }
export type LaneState = 'right' | 'oncoming' | 'none';

export type SkillEvent =
  | { type: 'near'; points: number; mult: number }
  | { type: 'payout'; points: number; money: number; near: number; oncoming: number }
  | { type: 'lost'; points: number };

/**
 * Fahrspur an der Stelle: nur in Stadt-Chunks auf Hauptstraßen (Rechtsverkehr, Spur 3,5 m neben der Mitte) und
 * auf Einbahnstraßen (gegen die Fahrtrichtung). In Kreuzungen, Nebenstraßen und im Umland: 'none'.
 */
export function laneStateAt(x: number, z: number, heading: number): LaneState {
  if (!isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE))) return 'none';
  const fi = (x - ROAD_CENTER) / CELL, fj = (z - ROAD_CENTER) / CELL;
  const i = Math.round(fi), j = Math.round(fj);
  const ox = x - (i * CELL + ROAD_CENTER), oz = z - (j * CELL + ROAD_CENTER); // Abstand zur nächsten Straßenmitte
  const sx = Math.sin(heading), cz = Math.cos(heading);
  const onX = Math.abs(oz) < 7 && Math.abs(ox) > 9; // Ost-West-Straße (Linie j), nicht in der Kreuzung
  const onZ = Math.abs(ox) < 7 && Math.abs(oz) > 9; // Nord-Süd-Straße (Linie i)
  if (onX === onZ) return 'none';
  const along = onX ? sx : cz;
  if (Math.abs(along) < 0.7) return 'none'; // quer zur Straße: nicht beurteilbar
  const seg = onX ? segment('x', j, Math.floor(fi)) : segment('z', i, Math.floor(fj));
  const dir = along > 0 ? 1 : -1;
  if (seg.type === 'oneway') return seg.dir === dir ? 'right' : 'oncoming';
  if (seg.type !== 'main' || !isMainLine(onX ? j : i)) return 'none';
  // Rechtsverkehr (laneOffset): Ost-West in +x fährt bei z + 3,5, Nord-Süd in +z bei x − 3,5
  const lat = onX ? oz * dir : -ox * dir;
  if (lat < -0.8) return 'oncoming';
  return lat > 0.8 ? 'right' : 'none';
}

export class DriveSkill {
  points = 0;
  mult = 1;
  near = 0;
  oncoming = 0;
  /** Sekunden seit dem letzten Kunststück. */
  idle = 0;
  private oncomingAcc = 0;
  /** Letzte Längslage der anderen Autos (vor/hinter dem Spieler) und ob schon gezählt. */
  private seen = new WeakMap<object, { along: number; done: boolean }>();

  get active() { return this.points > 0; }

  reset() { this.points = 0; this.mult = 1; this.near = 0; this.oncoming = 0; this.idle = 0; this.oncomingAcc = 0; }

  /** Ein Schritt. `impact` = lastImpact des Spielerwagens in diesem Bild. */
  update(dt: number, car: SkillCar, others: readonly SkillOther[], lane: LaneState, impact: number): SkillEvent[] {
    const out: SkillEvent[] = [];
    if (impact >= CRASH_IMPACT) {
      if (this.points > 0) out.push({ type: 'lost', points: Math.round(this.points) });
      this.reset();
      return out;
    }
    const fast = Math.abs(car.speed) >= SKILL_MIN_SPEED;
    const s = Math.sin(car.heading), c = Math.cos(car.heading);
    const vx = s * car.speed, vz = c * car.speed;
    this.idle += dt;
    for (const o of others) {
      const dx = o.x - car.x, dz = o.z - car.z;
      if (Math.abs(dx) > 14 || Math.abs(dz) > 14) { this.seen.delete(o); continue; }
      const along = dx * s + dz * c, lat = dx * c - dz * s;
      const prev = this.seen.get(o);
      const rec = prev ?? { along, done: false };
      if (prev && !prev.done && fast && Math.sign(prev.along) !== Math.sign(along)) { // eben auf gleicher Höhe vorbei
        // seitlicher Abstand der Karosserien: Breite des anderen quer zum Spieler (bei schräger Lage etwas mehr)
        const rel = o.heading - car.heading, half = (Math.abs(Math.cos(rel)) * o.spec.width + Math.abs(Math.sin(rel)) * o.spec.length) / 2;
        const gap = Math.abs(lat) - car.width / 2 - half;
        const ospd = Math.hypot(o.vx, o.vz), rspd = Math.hypot(o.vx - vx, o.vz - vz);
        if (gap > -0.1 && gap < NEAR_GAP && ospd >= OTHER_MIN && rspd >= NEAR_REL) {
          rec.done = true;
          const pts = NEAR_POINTS * this.mult;
          this.points += pts; this.near++; this.idle = 0;
          out.push({ type: 'near', points: pts, mult: this.mult });
          this.mult = Math.min(MAX_MULT, this.mult + 1);
        }
      }
      rec.along = along;
      this.seen.set(o, rec);
    }
    if (fast && lane === 'oncoming') {
      this.oncomingAcc += dt; this.oncoming += dt; this.idle = 0;
      while (this.oncomingAcc >= 1) { this.oncomingAcc -= 1; this.points += ONCOMING_PER_S * this.mult; }
    } else this.oncomingAcc = 0;
    if (this.points > 0 && this.idle >= COMBO_IDLE) out.push(...this.cashOut());
    else if (this.points === 0) this.idle = 0;
    return out;
  }

  /** Kombo sofort beenden und auszahlen (Ende der Pause, Aussteigen). */
  cashOut(): SkillEvent[] {
    const pts = Math.round(this.points), ev: SkillEvent[] = [];
    if (pts >= MIN_PAYOUT) ev.push({ type: 'payout', points: pts, money: pts, near: this.near, oncoming: Math.round(this.oncoming) });
    this.reset();
    return ev;
  }
}

/** Kurze Anzeige der laufenden Kombo (für die Hinweiszeile). */
export function comboLabel(sk: DriveSkill): string {
  if (!sk.active) return '';
  const parts: string[] = [];
  if (sk.near) parts.push(`${sk.near}× knapp`);
  if (sk.oncoming >= 1) parts.push(`Gegenspur ${Math.floor(sk.oncoming)} s`);
  return `FAHRKUNST ${Math.round(sk.points)}  ×${sk.mult}${parts.length ? '  ·  ' + parts.join(' · ') : ''}`;
}

export function payoutMessage(e: Extract<SkillEvent, { type: 'payout' }>): string {
  const parts: string[] = [];
  if (e.near) parts.push(`${e.near}× BEINAHE-UNFALL`);
  if (e.oncoming) parts.push(`${e.oncoming} S GEGENSPUR`);
  return `FAHRKUNST  +${money(e.money)}${parts.length ? '  ·  ' + parts.join('  ·  ') : ''}`;
}
