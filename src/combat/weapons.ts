/** Waffen, Munition und Nahkampf-Kombos (rein, ohne Three.js). */
import { MOD_FIT, magWith, type ModId } from './mods';

export type WeaponId = 'pistol' | 'revolver' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'grenade' | 'autoshot' | 'dmr' | 'lmg' | 'rpg';
/** Reihenfolge = Zifferntasten 1 bis 9 und 0 sowie Mausrad (die neueren Waffen hängen hinten, damit die alten Tasten bleiben). */
export const WEAPON_IDS: WeaponId[] = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'grenade', 'autoshot', 'dmr', 'lmg', 'rpg'];
/** Schusswaffen ohne Granate, beste zuerst (für Rückfall nach leeren Granaten oder abgegebener Waffe). */
const GUN_PREFERENCE: WeaponId[] = ['pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'autoshot', 'dmr', 'lmg'];
/** Einhändige Waffen, die aus dem Autofenster gehen, in der Reihenfolge, in der sie beim Zielen im Auto gewählt werden. */
export const CAR_WEAPONS: WeaponId[] = ['smg', 'revolver', 'pistol'];
export const canDriveBy = (id: WeaponId) => CAR_WEAPONS.includes(id);

export type ShotSound = 'pistol' | 'magnum' | 'smg' | 'shotgun' | 'autoshot' | 'rifle' | 'dmr' | 'lmg' | 'sniper' | 'rocket' | 'silenced' | 'boom';

export interface WeaponSpec {
  name: string;
  /** Schaden pro Geschoss (Schrot: pro Kugel). */
  damage: number;
  /** Sekunden zwischen zwei Schüssen. */
  cooldown: number;
  /** Streuung in Radiant (Halbwinkel). */
  spread: number;
  speed: number;
  /** Flugzeit in Sekunden, bestimmt die Reichweite. */
  life: number;
  pellets: number;
  /** Magazingröße (Granate: nicht genutzt). */
  mag: number;
  reload: number;
  /** Höchstvorrat inklusive Magazin. */
  maxTotal: number;
  sound: ShotSound;
  /** Zusätzlicher Zoom beim Zielen (Grad Blickwinkel), z. B. Zielfernrohr. */
  scope?: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pistol: { name: 'Pistole', damage: 25, cooldown: 0.35, spread: 0.02, speed: 95, life: 1.2, pellets: 1, mag: 12, reload: 1.1, maxTotal: 120, sound: 'pistol' },
  revolver: { name: 'Revolver', damage: 62, cooldown: 0.62, spread: 0.012, speed: 115, life: 1.4, pellets: 1, mag: 6, reload: 1.9, maxTotal: 60, sound: 'magnum' },
  smg: { name: 'Maschinenpistole', damage: 14, cooldown: 0.075, spread: 0.05, speed: 100, life: 0.9, pellets: 1, mag: 30, reload: 1.5, maxTotal: 240, sound: 'smg' },
  shotgun: { name: 'Schrotflinte', damage: 12, cooldown: 0.85, spread: 0.09, speed: 85, life: 0.4, pellets: 8, mag: 6, reload: 2.2, maxTotal: 48, sound: 'shotgun' },
  rifle: { name: 'Sturmgewehr', damage: 34, cooldown: 0.12, spread: 0.015, speed: 130, life: 1.6, pellets: 1, mag: 30, reload: 1.8, maxTotal: 180, sound: 'rifle' },
  sniper: { name: 'Scharfschützengewehr', damage: 130, cooldown: 1.3, spread: 0.0015, speed: 230, life: 1.6, pellets: 1, mag: 5, reload: 2.6, maxTotal: 40, sound: 'sniper', scope: 30 },
  grenade: { name: 'Granate', damage: 120, cooldown: 0.9, spread: 0, speed: 0, life: 0, pellets: 1, mag: 1, reload: 0, maxTotal: 15, sound: 'boom' },
  autoshot: { name: 'Kampfschrotflinte', damage: 11, cooldown: 0.34, spread: 0.085, speed: 85, life: 0.4, pellets: 8, mag: 10, reload: 2.8, maxTotal: 60, sound: 'autoshot' },
  dmr: { name: 'Selbstladegewehr', damage: 70, cooldown: 0.42, spread: 0.004, speed: 190, life: 1.6, pellets: 1, mag: 10, reload: 2.2, maxTotal: 80, sound: 'dmr', scope: 14 },
  rpg: { name: 'Raketenwerfer', damage: 300, cooldown: 1.4, spread: 0, speed: 60, life: 4, pellets: 1, mag: 1, reload: 2.6, maxTotal: 7, sound: 'rocket' },
  lmg: { name: 'Leichtes MG', damage: 26, cooldown: 0.08, spread: 0.035, speed: 125, life: 1.5, pellets: 1, mag: 75, reload: 3.6, maxTotal: 375, sound: 'lmg' },
};

/** Kugeln im Munitionspaket je Waffe (Taste "Munition" im Waffenladen). */
export const AMMO_PACK: Record<WeaponId, number> = { pistol: 36, revolver: 18, smg: 90, shotgun: 16, rifle: 60, sniper: 10, grenade: 0, autoshot: 20, dmr: 20, lmg: 150, rpg: 2 };

export interface Ammo { mag: number; reserve: number }
export interface WeaponSave { owned: WeaponId[]; ammo: Partial<Record<WeaponId, [number, number]>>; bat: boolean; /** Aufsätze je Waffe (fehlt in alten Spielständen). */ mods?: Partial<Record<WeaponId, ModId[]>> }

/** Ergebnis eines Abzugs. */
export type Shot = { id: WeaponId; spec: WeaponSpec } | { empty: true };

export class Loadout {
  owned = new Set<WeaponId>(['pistol']);
  ammo: Record<WeaponId, Ammo> = {
    pistol: { mag: 12, reserve: 36 }, revolver: { mag: 0, reserve: 0 }, smg: { mag: 0, reserve: 0 }, shotgun: { mag: 0, reserve: 0 }, rifle: { mag: 0, reserve: 0 }, sniper: { mag: 0, reserve: 0 }, grenade: { mag: 0, reserve: 0 }, autoshot: { mag: 0, reserve: 0 }, dmr: { mag: 0, reserve: 0 }, rpg: { mag: 0, reserve: 0 }, lmg: { mag: 0, reserve: 0 },
  };
  current: WeaponId = 'pistol';
  /** Baseballschläger im Besitz: Nahkampf (V) macht damit mehr Schaden. */
  bat = false;
  cooldown = 0;
  reloadT = 0;
  /** Gekaufte Aufsätze je Waffe; sie bleiben an der Waffe, auch wenn sie im Lager liegt. */
  mods: Partial<Record<WeaponId, ModId[]>> = {};

  hasMod(id: WeaponId, mod: ModId) { return !!this.mods[id]?.includes(mod); }
  /** Aufsatz montieren; false, wenn er nicht passt oder schon dran ist. */
  addMod(id: WeaponId, mod: ModId): boolean {
    if (!MOD_FIT[id].includes(mod) || this.hasMod(id, mod)) return false;
    (this.mods[id] ??= []).push(mod);
    return true;
  }
  /** Schuss je Magazin mit Aufsatz. */
  magSize(id: WeaponId = this.current) { return magWith(id, this.hasMod(id, 'mag')); }

  get spec() { return WEAPONS[this.current]; }
  get reloading() { return this.reloadT > 0; }

  /** Gesamtvorrat der aktuellen Waffe (Magazin + Reserve; Granate = Stückzahl). */
  total(id: WeaponId = this.current) { return id === 'grenade' ? this.ammo.grenade.reserve : this.ammo[id].mag + this.ammo[id].reserve; }

  select(id: WeaponId): boolean {
    if (!this.owned.has(id)) return false;
    if (id !== this.current) { this.current = id; this.reloadT = 0; this.cooldown = Math.max(this.cooldown, 0.2); }
    return true;
  }

  /** Nächste/vorherige besessene Waffe (Mausrad). */
  cycle(dir: 1 | -1) {
    const list = WEAPON_IDS.filter((w) => this.owned.has(w));
    const i = list.indexOf(this.current);
    this.select(list[(i + dir + list.length) % list.length]);
  }

  /** Waffe erhalten (Kauf) mit vollem Magazin und Starterreserve; bei Granaten stückweise. */
  give(id: WeaponId, count = 0) {
    this.owned.add(id);
    const s = WEAPONS[id];
    if (id === 'grenade') { this.ammo.grenade.reserve = Math.min(s.maxTotal, this.ammo.grenade.reserve + count); return; }
    const a = this.ammo[id];
    const size = this.magSize(id);
    if (a.mag === 0 && a.reserve === 0) { a.mag = size; a.reserve = Math.min(s.maxTotal - size, count || AMMO_PACK[id]); }
  }

  /** Munition auffüllen; false, wenn nichts mehr hineinpasst. */
  addAmmo(id: WeaponId, amount: number): boolean {
    if (!this.owned.has(id) || id === 'grenade') return false;
    const room = WEAPONS[id].maxTotal - this.total(id);
    if (room <= 0) return false;
    this.ammo[id].reserve += Math.min(room, amount);
    return true;
  }

  /** Waffe abgeben (Lager); die aktuelle Waffe wechselt auf eine andere besessene. */
  remove(id: WeaponId): boolean {
    if (!this.owned.has(id) || this.owned.size <= 1) return false;
    this.owned.delete(id);
    this.ammo[id] = { mag: 0, reserve: 0 };
    if (this.current === id) { this.reloadT = 0; this.current = WEAPON_IDS.find((w) => this.owned.has(w)) ?? 'pistol'; }
    return true;
  }

  /** Alle besessenen Waffen mit einem Paket versorgen; false, wenn alles voll war. */
  addAmmoAll(): boolean {
    let any = false;
    for (const id of WEAPON_IDS) if (this.owned.has(id) && id !== 'grenade' && this.addAmmo(id, AMMO_PACK[id])) any = true;
    return any;
  }

  /** Magazin wechseln (X oder automatisch bei leerem Magazin). */
  reload(): boolean {
    const id = this.current, a = this.ammo[id], s = WEAPONS[id];
    if (id === 'grenade' || this.reloadT > 0 || a.mag >= this.magSize(id) || a.reserve <= 0) return false;
    this.reloadT = s.reload;
    return true;
  }

  /** Abzug: verbraucht Munition und startet bei leerem Magazin das Nachladen. null = noch nicht bereit. */
  trigger(rapid = false): Shot | null {
    if (this.cooldown > 0 || this.reloadT > 0) return null;
    const id = this.current, a = this.ammo[id], s = WEAPONS[id];
    if (id === 'grenade') {
      if (a.reserve <= 0) return { empty: true };
      a.reserve--;
      this.cooldown = s.cooldown;
      if (a.reserve === 0) this.autoSwitch();
      return { id, spec: s };
    }
    if (a.mag <= 0) {
      if (!this.reload()) return { empty: true };
      return null;
    }
    a.mag--;
    this.cooldown = id === 'pistol' && rapid ? 0.18 : s.cooldown;
    if (a.mag === 0) this.reload();
    return { id, spec: s };
  }

  /** Leere Granaten: zurück zur besten Schusswaffe. */
  private autoSwitch() {
    for (const w of GUN_PREFERENCE) if (this.owned.has(w)) { this.current = w; return; }
  }

  update(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloadT <= 0) return;
    this.reloadT -= dt;
    if (this.reloadT <= 0) {
      this.reloadT = 0;
      const a = this.ammo[this.current];
      const take = Math.min(this.magSize() - a.mag, a.reserve);
      a.mag += take; a.reserve -= take;
    }
  }

  /** Anzeigetext für das HUD, z. B. "Pistole 12 / 36". */
  hud(): string {
    const s = this.spec;
    if (this.current === 'grenade') return `${s.name} x${this.ammo.grenade.reserve}`;
    const a = this.ammo[this.current];
    return `${s.name} ${this.reloading ? 'lädt …' : `${a.mag} / ${a.reserve}`}`;
  }

  /** Festnahme: Die Polizei zieht alle Waffen ein, es bleibt die Pistole mit einem Magazin (Schläger bleibt). Gibt die Zahl der eingezogenen Waffen zurück. */
  confiscate(): number {
    let n = 0;
    for (const id of WEAPON_IDS) if (id !== 'pistol' && this.owned.has(id)) { this.owned.delete(id); this.ammo[id] = { mag: 0, reserve: 0 }; delete this.mods[id]; n++; }
    this.owned.add('pistol');
    this.ammo.pistol = { mag: WEAPONS.pistol.mag, reserve: 0 };
    this.current = 'pistol'; this.reloadT = 0;
    return n;
  }

  toJSON(): WeaponSave {
    const ammo: WeaponSave['ammo'] = {};
    for (const id of WEAPON_IDS) if (this.owned.has(id)) ammo[id] = [this.ammo[id].mag, this.ammo[id].reserve];
    return { owned: [...this.owned], ammo, bat: this.bat, ...(Object.keys(this.mods).length ? { mods: this.mods } : {}) };
  }

  /** Lädt gespeicherte Daten; ungültige Einträge werden ignoriert, die Pistole bleibt immer im Besitz. */
  static fromJSON(d: unknown): Loadout {
    const l = new Loadout();
    const o = (d ?? {}) as Partial<WeaponSave>;
    if (Array.isArray(o.owned)) for (const id of o.owned) if (WEAPON_IDS.includes(id)) l.owned.add(id);
    if (o.mods && typeof o.mods === 'object') for (const id of WEAPON_IDS) { const m = o.mods[id]; if (Array.isArray(m)) for (const k of m) l.addMod(id, k); } // vor der Munition: das Magazin bestimmt die Grenze
    for (const id of WEAPON_IDS) {
      const e = o.ammo?.[id];
      if (!e || !Array.isArray(e) || !l.owned.has(id)) continue;
      const mag = Number(e[0]), reserve = Number(e[1]);
      if (!Number.isFinite(mag) || !Number.isFinite(reserve)) continue;
      const s = WEAPONS[id];
      l.ammo[id] = { mag: Math.max(0, Math.min(l.magSize(id), Math.floor(mag))), reserve: Math.max(0, Math.min(s.maxTotal, Math.floor(reserve))) };
    }
    l.bat = o.bat === true;
    return l;
  }
}

/** Ein Schlag der Faustkombination. */
export interface Strike {
  variant: 0 | 1 | 2; // 0 rechte Gerade, 1 linke Gerade, 2 Tritt
  damage: number;
  /** Sekunden, die ein getroffener Gegner am Boden liegt (0 = nur Taumeln). */
  stun: number;
  reach: number;
  cooldown: number;
  knock: number;
}

const FISTS: Strike[] = [
  { variant: 0, damage: 12, stun: 0, reach: 1.7, cooldown: 0.3, knock: 1 },
  { variant: 1, damage: 14, stun: 0, reach: 1.7, cooldown: 0.3, knock: 1.5 },
  { variant: 2, damage: 24, stun: 2.4, reach: 1.9, cooldown: 0.5, knock: 4 },
];
const BAT: Strike = { variant: 0, damage: 38, stun: 1.6, reach: 2.1, cooldown: 0.6, knock: 3.5 };

/** Dreierkombination (Gerade, Gerade, Tritt); die Serie reißt ab, wenn man zu lange wartet. */
export class MeleeCombo {
  private idx = 0;
  private last = -Infinity;
  /** Zeit, in der der nächste Schlag die Serie fortsetzt. */
  static WINDOW = 0.9;

  /** Nächster Schlag zur Zeit `now` (Sekunden); mit Schläger immer derselbe harte Schlag. */
  next(now: number, bat = false): Strike {
    if (bat) { this.idx = 0; this.last = now; return BAT; }
    if (now - this.last > MeleeCombo.WINDOW) this.idx = 0;
    const s = FISTS[this.idx];
    this.idx = (this.idx + 1) % FISTS.length;
    this.last = now;
    return s;
  }

  get step() { return this.idx; }
}

/** Halber Trefferwinkel im Nahkampf als Kosinus: 0,5 = ±60° vor der Figur. */
export const MELEE_ARC = 0.5;

/**
 * Nahkampf-Ziel: der nächste Kandidat in Reichweite und im Halbkreis vor der Figur (Blickrichtung `heading`).
 * Rein und generisch, damit Passanten und Polizisten in einer Liste geprüft werden.
 */
export function pickMeleeTarget<T extends { x: number; z: number }>(px: number, pz: number, heading: number, reach: number, cands: Iterable<T>): T | null {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let best: T | null = null, bestD = Infinity;
  for (const c of cands) {
    const dx = c.x - px, dz = c.z - pz, d = Math.hypot(dx, dz);
    if (d > reach || d < 1e-3 || d >= bestD || (dx * fx + dz * fz) / d <= MELEE_ARC) continue;
    best = c; bestD = d;
  }
  return best;
}

/**
 * Waffenwechsel im Auto: Aus dem Fenster gehen nur einhändige Waffen. Zielt oder schießt der Spieler im Auto mit einer
 * Langwaffe, wird die beste einhändige mit Munition gewählt (sonst die Pistole); die alte merkt sich `back` und kommt zu Fuß
 * zurück. Gibt das neue `back` zurück.
 */
export function carWeaponSwap(lo: Loadout, wantsCarGun: boolean, back: WeaponId | null): WeaponId | null {
  if (wantsCarGun) {
    if (canDriveBy(lo.current)) return back;
    const pick = CAR_WEAPONS.find((w) => lo.owned.has(w) && lo.total(w) > 0) ?? CAR_WEAPONS.find((w) => lo.owned.has(w));
    if (!pick) return back;
    const prev = lo.current;
    lo.select(pick);
    return back ?? prev;
  }
  return back;
}

/** Zu Fuß: die vor dem Einsteigen gewählte Langwaffe wieder in die Hand. */
export function restoreCarSwap(lo: Loadout, back: WeaponId | null): null {
  if (back && lo.owned.has(back)) lo.select(back);
  return null;
}
