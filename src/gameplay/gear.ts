/**
 * Ausrüstung aus dem Kommando (rein, ohne DOM): Nachtsichtgerät (Taste N), Sprengladungen (U legen, O zünden) und
 * Rauchgranaten (L werfen). Verdrahtung und Anzeige in `main.ts` (Explosion über `explodeGrenade`, Rauch über `Particles`).
 * Der Zustand steht im Spielstand (`SaveData.gear`); Ladungen am Boden und Rauchwolken gehen beim Neuladen verloren.
 */
export interface Pos { x: number; y: number; z: number }

/** Höchstens so viele Sprengladungen und Rauchgranaten in der Tasche, höchstens so viele Ladungen gleichzeitig am Boden. */
export const MAX_CHARGES = 6, MAX_SMOKES = 8, MAX_PLACED = 4;
/** Rauchwolke: Dauer (s) und Radius (m); wer darin steht, ist für Polizeihubschrauber und Streifen verdeckt. */
export const SMOKE_LIFE = 16, SMOKE_R = 8;
/** Abstand (m), ab dem die Fernzündung nicht mehr reicht. */
export const DETONATE_RANGE = 120;
/** Sekunden, bis eine Ladung nach dem Legen scharf ist (Zünden vorher wirkt nicht). */
export const ARM_TIME = 1.2;
/** Preise der Kommando-Ausrüstung. */
export const NVG_PRICE = 3800, CHARGES_PRICE = 1400, SMOKES_PRICE = 360;
/** So viele Stück je Kauf. */
export const CHARGES_PACK = 2, SMOKES_PACK = 3;

export interface GearSave { nvg?: boolean; charges?: number; smokes?: number }

export class Gear {
  nvg = false;
  /** Nachtsicht eingeschaltet (nur mit Gerät). */
  nvgOn = false;
  charges = 0;
  smokes = 0;
  /** Gelegte Ladungen (`age` s seit dem Legen). */
  readonly placed: (Pos & { age: number })[] = [];
  /** Rauchwolken (`t` verbleibende Sekunden). */
  readonly clouds: (Pos & { t: number })[] = [];

  /** Nachtsicht umschalten; false, wenn man kein Gerät hat. */
  toggleNvg(): boolean {
    if (!this.nvg) return false;
    this.nvgOn = !this.nvgOn;
    return true;
  }

  giveCharges(n: number): boolean {
    if (this.charges >= MAX_CHARGES) return false;
    this.charges = Math.min(MAX_CHARGES, this.charges + n);
    return true;
  }

  giveSmokes(n: number): boolean {
    if (this.smokes >= MAX_SMOKES) return false;
    this.smokes = Math.min(MAX_SMOKES, this.smokes + n);
    return true;
  }

  /** Ladung an der Stelle legen; false ohne Vorrat oder wenn schon `MAX_PLACED` liegen. */
  place(at: Pos): boolean {
    if (this.charges <= 0 || this.placed.length >= MAX_PLACED) return false;
    this.charges--;
    this.placed.push({ ...at, age: 0 });
    return true;
  }

  /** Scharfe Ladungen in Reichweite von (x, z) zünden; liefert ihre Orte (sie sind dann verbraucht). */
  detonate(x: number, z: number): Pos[] {
    const hit: Pos[] = [];
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const c = this.placed[i];
      if (c.age < ARM_TIME || Math.hypot(c.x - x, c.z - z) > DETONATE_RANGE) continue;
      hit.unshift({ x: c.x, y: c.y, z: c.z });
      this.placed.splice(i, 1);
    }
    return hit;
  }

  /** Rauchgranate werfen: Wolke am Zielpunkt; false ohne Vorrat. */
  throwSmoke(at: Pos): boolean {
    if (this.smokes <= 0) return false;
    this.smokes--;
    this.clouds.push({ ...at, t: SMOKE_LIFE });
    return true;
  }

  /** Wolke ohne eigenen Vorrat (Rauch der Crew beim Bankraub). */
  nebel(at: Pos) { this.clouds.push({ ...at, t: SMOKE_LIFE }); }

  /** Steht (x, z) in einer Rauchwolke? */
  inSmoke(x: number, z: number): boolean {
    return this.clouds.some((c) => Math.hypot(c.x - x, c.z - z) < SMOKE_R);
  }

  update(dt: number) {
    for (const c of this.placed) c.age += dt;
    for (let i = this.clouds.length - 1; i >= 0; i--) if ((this.clouds[i].t -= dt) <= 0) this.clouds.splice(i, 1);
  }

  /** Aufräumen bei neuem Spiel oder Laden. */
  clearWorld() { this.placed.length = 0; this.clouds.length = 0; }

  toJSON(): GearSave {
    return { ...(this.nvg ? { nvg: true } : {}), ...(this.charges ? { charges: this.charges } : {}), ...(this.smokes ? { smokes: this.smokes } : {}) };
  }

  static fromJSON(d: unknown): Gear {
    const g = new Gear(), o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
    const n = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
    g.nvg = o.nvg === true;
    g.charges = n(o.charges, MAX_CHARGES);
    g.smokes = n(o.smokes, MAX_SMOKES);
    return g;
  }
}
