import type { ShopKind } from './shops';
import { ROOM, backLimit, pushOutOfBoxes } from '../world/interiorLayout';

/**
 * Einbruch bei Nacht (rein, ohne DOM): Schloss knacken (`LockPick`), leise durch den dunklen Raum, Beute einsammeln, Alarm (`Raid`).
 * Büros und Läden haben eine Alarmanlage mit Schaltkasten neben der Tür, im Wohnhaus schläft jemand. Verdrahtung: `burglaryWiring.ts`.
 */
export type RaidKind = 'house' | 'office' | 'jewelry' | 'realtor' | 'dealer' | 'tech';
export interface LootSpot { label: string; /** Lage im Raum (lokal). */ x: number; z: number; /** Sekunden zum Ausräumen. */ time: number; /** Lärm je Sekunde dabei. */ noise: number; value: readonly [number, number] }

/** Stifte im Schloss je Art. */
export const PINS: Record<RaidKind, number> = { house: 2, office: 3, realtor: 3, dealer: 3, jewelry: 4, tech: 3 };
const s = (label: string, x: number, z: number, time: number, noise: number, lo: number, hi: number): LootSpot => ({ label, x, z, time, noise, value: [lo, hi] });
export const LOOT: Record<RaidKind, readonly LootSpot[]> = {
  house: [s('Schmuckkästchen im Regal', -7.5, 1.6, 2.5, 0.05, 160, 380), s('Laptop auf dem Esstisch', 0.5, -0.5, 1.8, 0.05, 140, 260), s('Handtasche auf dem Sofa', -4.5, -2.4, 2, 0.08, 60, 240), s('Armbanduhr am Bett', 5.0, -2.2, 2.5, 0.16, 250, 600)],
  office: [s('Laptop', -5, 0.35, 2, 0.06, 150, 260), s('Laptop', 1.7, 0.35, 2, 0.06, 150, 260), s('Rechner', 5, 0.35, 2.6, 0.12, 200, 340), s('Beamer im Besprechungseck', -3.0, 3.6, 3, 0.14, 260, 480), s('Portokasse', -1.7, 0.35, 3, 0.1, 120, 420)],
  realtor: [s('Geldkassette', 0, -1.9, 3.5, 0.14, 300, 700), s('Laptop', 4.6, 0.4, 2, 0.06, 150, 280), s('Silbernes Hausmodell', -5.2, 0.4, 2.2, 0.08, 180, 420)],
  dealer: [s('Kasse', -1.2, -1.9, 3.5, 0.15, 400, 900), s('Schlüsselkasten', 1.2, -1.9, 3, 0.12, 300, 700), s('Tablet am Konfigurator', -1.7, 4.9, 1.8, 0.05, 120, 220)],
  jewelry: [s('Vitrine: Ringe', -5.2, -0.4, 3.4, 0.24, 450, 900), s('Vitrine: Uhren', -5.2, 1.7, 3.4, 0.24, 500, 1000), s('Vitrine: Ketten', -5.2, 3.8, 3.4, 0.24, 350, 750), s('Vitrine: Armreife', 5.2, -0.4, 3.4, 0.24, 350, 750), s('Vitrine: Broschen', 5.2, 1.7, 3.4, 0.24, 300, 650), s('Vitrine: Diamanten', 5.2, 3.8, 4.2, 0.26, 700, 1500)],
  tech: [s('Kasse', 0, -1.9, 3.5, 0.15, 250, 600), s('Vorführtisch: Handys', -3.9, 0.2, 2.6, 0.12, 320, 700), s('Vorführtisch: Laptops', 3.9, 0.2, 2.6, 0.12, 350, 760), s('Vorführtisch: Kameras', -3.9, 3.2, 2.6, 0.12, 280, 640), s('Vorführtisch: Konsolen', 3.9, 3.2, 3, 0.16, 220, 480)],
};
export const isRaidKind = (k: ShopKind): k is RaidKind => k in LOOT;

/** Fehlversuche, bis der Dietrich bricht. */
export const MAX_MISS = 3;
/** Schloss knacken: Ein Zeiger pendelt über der Leiste; ein Druck im grünen Feld setzt einen Stift, daneben fällt der letzte zurück. */
export class LockPick {
  set = 0; misses = 0;
  /** Zeiger und Mitte des grünen Felds, 0..1. */
  pos = 0; zone = 0.5;
  private t = 0;
  constructor(readonly pins: number, private rnd: () => number) { this.move(); }
  /** Breite des grünen Felds; jeder Stift ist enger. */
  get width() { return Math.max(0.13, 0.26 - 0.035 * this.set); }
  get open() { return this.set >= this.pins; }
  get broken() { return this.misses >= MAX_MISS; }
  private move() { const w = this.width / 2; this.zone = w + this.rnd() * (1 - 2 * w); }
  update(dt: number) { this.t += dt * (0.6 + 0.12 * this.set); const u = this.t % 2; this.pos = u < 1 ? u : 2 - u; }
  press(): 'set' | 'miss' | 'open' | 'broken' {
    if (Math.abs(this.pos - this.zone) <= this.width / 2) { this.set++; if (this.open) return 'open'; this.move(); return 'set'; }
    this.misses++; this.set = Math.max(0, this.set - 1); this.move();
    return this.broken ? 'broken' : 'miss';
  }
}

/** Sekunden bis zum Auslösen der Anlage, zum Abschalten am Kasten, bis die Polizei nach dem Alarm da ist, und bis sie Verstärkung holt. */
export const ARM_TIME = 20, DISARM_TIME = 2.5, RESPONSE = 16, BACKUP = 40;
/** So lange (s) telefoniert ein aufgewachter Bewohner, bevor die Polizei Bescheid weiß; Waffe auf ihn (bis `THREAT_REACH` m) hält ihn davon ab. */
export const CALL_TIME = 5, THREAT_REACH = 8;
/** Schaltkasten der Alarmanlage: an der Türwand. Griffweite zu Kasten und Beute (m). */
export const PANEL = { x: 2.4, z: 4.9 } as const, REACH = 1.7;
/** Bett des Schläfers; in seiner Nähe zählt Lärm stärker. */
export const BED = { x: 5.2, z: -3.2, near: 5, loud: 1.5 } as const;
/** Lärm je Sekunde beim Rennen und Gehen (ducken und stehen: still) und Abklingen. */
export const RUN_NOISE = 0.55, WALK_NOISE = 0.2, NOISE_FADE = 0.12;

/** Freier Platz vor einer Beute (Ring am Boden), möglichst zur Raummitte hin; null: nicht erreichbar. */
export function standPoint(kind: RaidKind, l: { x: number; z: number }): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, bs = Infinity;
  for (let x = -ROOM.hx + 0.6; x <= ROOM.hx - 0.6; x += 0.2) for (let z = backLimit(kind, x); z <= ROOM.hz - 0.6; z += 0.2) {
    const d = Math.hypot(x - l.x, z - l.z), score = d + 0.15 * Math.hypot(x, z - 1);
    if (d > REACH - 0.2 || score >= bs) continue;
    const p = pushOutOfBoxes(x, z, 0, 0, kind);
    if (Math.hypot(p.x - x, p.z - z) < 0.01) { bs = score; best = { x, z }; }
  }
  return best;
}

export type RaidEvent = 'beep' | 'disarmed' | 'found' | 'woke' | 'cowed' | 'alarm' | 'police' | 'backup';
export interface RaidInput { x: number; z: number; /** Tempo (m/s). */ speed: number; /** E gehalten. */ hold: boolean; /** Waffe im Anschlag. */ threat: boolean }

export class Raid {
  readonly spots: (LootSpot & { k: number; worth: number })[];
  bag = 0;
  noise = 0;
  /** Restzeit der scharfen Anlage; null: aus oder keine da. */
  arm: number | null;
  disarm = 0;
  sleeper: 'none' | 'asleep' | 'calling' | 'cowed' | 'called';
  /** Sekunden seit dem Alarm; null: kein Alarm. */
  alarmT: number | null = null;
  /** Woran gerade gearbeitet wird. */
  at: 'panel' | number | null = null;
  private callT = 0;

  /** `loud`: Tür eingetreten, alle sind wach. */
  constructor(readonly kind: RaidKind, rnd: () => number, private loud = false) {
    this.spots = LOOT[kind].map((l) => ({ ...l, k: 0, worth: Math.round((l.value[0] + rnd() * (l.value[1] - l.value[0])) / 10) * 10 }));
    this.arm = kind === 'house' ? null : ARM_TIME;
    this.sleeper = kind === 'house' ? 'asleep' : 'none';
  }
  get alarmed() { return this.alarmT !== null; }
  get left() { return this.spots.filter((l) => l.k < 1).length; }

  private ring(out: RaidEvent[]) { if (this.alarmed) return; this.alarmT = 0; this.arm = null; if (this.sleeper !== 'none') this.sleeper = 'called'; out.push('alarm'); }
  private startle(out: RaidEvent[]) { if (this.sleeper === 'asleep') { this.sleeper = 'calling'; this.callT = 0; out.push('woke'); } else if (this.sleeper === 'none') this.ring(out); }

  update(dt: number, p: RaidInput): RaidEvent[] {
    const out: RaidEvent[] = [];
    if (this.loud) { this.loud = false; this.startle(out); }
    // Woran steht er? Der Kasten geht vor, sonst die nächste volle Stelle
    this.at = null;
    let bd = REACH;
    if (this.arm !== null && Math.hypot(p.x - PANEL.x, p.z - PANEL.z) < REACH) this.at = 'panel';
    else this.spots.forEach((l, i) => { const d = Math.hypot(p.x - l.x, p.z - l.z); if (l.k < 1 && d < bd) { bd = d; this.at = i; } });
    const near = this.sleeper === 'asleep' && Math.hypot(p.x - BED.x, p.z - BED.z) < BED.near ? BED.loud : 1;
    let din = p.speed > 6 ? RUN_NOISE : p.speed > 2.6 ? WALK_NOISE : 0;
    if (p.hold && this.at === 'panel') {
      this.disarm += dt;
      if (this.disarm >= DISARM_TIME) { this.arm = null; out.push('disarmed'); }
    } else {
      this.disarm = 0;
      if (p.hold && typeof this.at === 'number') {
        const l = this.spots[this.at]; din += l.noise; l.k = Math.min(1, l.k + dt / l.time);
        if (l.k >= 1) { this.bag += l.worth; out.push('found'); }
      }
    }
    this.noise = Math.max(0, Math.min(1, this.noise + (din * near - NOISE_FADE) * dt));
    if (this.noise >= 1 && !this.alarmed) { this.noise = 0.7; this.startle(out); }
    if (this.arm !== null) {
      const b = Math.ceil(this.arm); this.arm -= dt;
      if (Math.ceil(this.arm) !== b) out.push('beep');
      if (this.arm <= 0) this.ring(out);
    }
    if (this.sleeper === 'calling') {
      if (p.threat && Math.hypot(p.x - BED.x, p.z - BED.z) < THREAT_REACH) { this.sleeper = 'cowed'; out.push('cowed'); }
      else if ((this.callT += dt) >= CALL_TIME) this.ring(out);
    }
    if (this.alarmT !== null) {
      const a = this.alarmT; this.alarmT += dt;
      if (a < RESPONSE && this.alarmT >= RESPONSE) out.push('police');
      if (a < BACKUP && this.alarmT >= BACKUP) out.push('backup');
    }
    return out;
  }
}

/** Beute ist erst Geld, wenn niemand mehr sucht: so weit weg (m) und so lange (s) ohne Sterne, dann zahlt der Hehler. */
export const FENCE_DIST = 90, FENCE_TIME = 5;
export class HotGoods {
  worth = 0; private x = 0; private z = 0; private t = 0;
  add(worth: number, x: number, z: number) { this.worth += worth; this.x = x; this.z = z; this.t = 0; }
  /** Liefert den Betrag, sobald der Hehler zahlt, sonst 0. */
  update(dt: number, stars: number, x: number, z: number): number {
    if (!this.worth) return 0;
    this.t = stars > 0 || Math.hypot(x - this.x, z - this.z) < FENCE_DIST ? 0 : this.t + dt;
    if (this.t < FENCE_TIME) return 0;
    const w = this.worth; this.clear(); return w;
  }
  clear() { this.worth = 0; this.t = 0; }
  toJSON(): GoodsSave | undefined { return this.worth ? { worth: this.worth, x: Math.round(this.x), z: Math.round(this.z) } : undefined; }
}

/** Beute, die der Hehler noch nicht bezahlt hat, und ausgeräumte Gebäude (Tür → Spielzeit) im Spielstand. */
export interface GoodsSave { worth: number; x: number; z: number }
export interface LootSave { goods?: GoodsSave; empty?: [string, number][] }
const sane = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** Gespeicherten Stand prüfen; Unsinn fällt einzeln heraus. */
export function parseLoot(raw: unknown): LootSave {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, g = (o.goods && typeof o.goods === 'object' ? o.goods : {}) as Record<string, unknown>;
  const empty = (Array.isArray(o.empty) ? o.empty : []).filter((e): e is [string, number] => Array.isArray(e) && typeof e[0] === 'string' && /^-?\d+,-?\d+$/.test(e[0]) && sane(e[1], 0, 1e10)).slice(-40);
  return { ...(sane(g.worth, 1, 1e5) && sane(g.x, -1e6, 1e6) && sane(g.z, -1e6, 1e6) ? { goods: { worth: Math.floor(g.worth), x: g.x, z: g.z } } : {}), ...(empty.length ? { empty } : {}) };
}
