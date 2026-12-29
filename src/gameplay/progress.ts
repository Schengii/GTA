import type { WeaponId } from '../combat/weapons';

/** Spielstatistik (rein, wird mit dem Spielstand gespeichert). */
export interface ProgressData {
  kills: number;
  copKills: number;
  /** Überfälle auf Passanten und Läden, verkaufte Autos. */
  muggings: number;
  holdups: number;
  /** Verkaufte Beuten aus Einbrüchen (gameplay/burglary.ts). */
  burglaries: number;
  carsSold: number;
  deaths: number;
  busted: number;
  shots: number;
  /** Zurückgelegte Strecke in Metern (zu Fuß und im Fahrzeug). */
  distance: number;
  /** Spielzeit in Sekunden. */
  playSeconds: number;
  pickups: number;
  /** Erfahrungspunkte (siehe level.ts). */
  xp: number;
  /** Geschaffte Stunt-Rampen als Bitmaske (Bit = Rampen-Nummer, siehe gameplay/stunts.ts) und weitester Sprung in Metern. */
  stuntMask: number;
  bestJump: number;
  /** Gefundene Päckchen als zwei Bitmasken (0–24, 25–49), siehe world/collectibles.ts. */
  pkgA: number;
  pkgB: number;
  /** Gefundene Päckchen in Bonn (`bonn/pakete.ts`). */
  pkgC: number;
  /** Erledigte Einsätze im Dienstwagen (gameplay/duty.ts). */
  dutyJobs: number;
  /** Höchste ausgezahlte Fahrkunst-Kombo (gameplay/driveSkill.ts). */
  bestSkill: number;
  /** Gewonnene Straßenrennen (1. Platz gegen die Gegner, gameplay/race.ts). */
  racesWon: number;
  /** Rekord am Schießstand (Treffer in einer Runde). */
  rangeBest: number;
  /** Tierfotos: eine Art je Bit (gameplay/photo.ts). */
  photoMask: number;
  /** Abgeschlossene Bankraube (Endspiel, gameplay/bankHeist.ts). */
  heists: number;
  /** Spielzeit (playSeconds), ab der der nächste Bankraub angeboten wird. */
  heistAt: number;
  /** Gefangene Fischarten: eine Art je Bit (gameplay/fishing.ts). */
  fishMask: number;
  /** Tagesziele (gameplay/dailyGoals.ts): Tageszahl, ausgezahlte Ziele (Bits), Basiswerte der drei Ziele. */
  goalDay: number;
  goalClaim: number;
  goalBase0: number;
  goalBase1: number;
  goalBase2: number;
  /** Freigeschaltete Erfolge: je Erfolg ein Bit (gameplay/achievements.ts). */
  achMask: number;
  /** Studio, Bibliothek, Kirche (gameplay/wellness.ts): Trainingsstufen, Spielzeit bis zum nächsten Training bzw. Lesen, Segen (0/1). */
  fitness: number;
  gymAt: number;
  readAt: number;
  blessed: number;
}

export const emptyProgress = (): ProgressData => ({ kills: 0, copKills: 0, muggings: 0, holdups: 0, burglaries: 0, carsSold: 0, deaths: 0, busted: 0, shots: 0, distance: 0, playSeconds: 0, pickups: 0, xp: 0, stuntMask: 0, bestJump: 0, pkgA: 0, pkgB: 0, pkgC: 0, dutyJobs: 0, bestSkill: 0, racesWon: 0, rangeBest: 0, photoMask: 0, heists: 0, heistAt: 0, fishMask: 0, goalDay: 0, goalClaim: 0, goalBase0: 0, goalBase1: 0, goalBase2: 0, achMask: 0, fitness: 0, gymAt: 0, readAt: 0, blessed: 0 });

/** Liest gespeicherte Statistik streng; fehlende oder ungültige Felder werden 0. */
export function parseProgress(raw: unknown): ProgressData {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  for (const k of Object.keys(out) as (keyof ProgressData)[]) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e10) out[k] = k === 'playSeconds' || k === 'distance' ? v : Math.floor(v);
  }
  return out;
}

/** Spielzeit als "1 Std. 05 Min." bzw. "12 Min. 03 Sek.". */
export function formatDuration(sec: number): string {
  const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p2 = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h} Std. ${p2(m)} Min.` : `${m} Min. ${p2(r)} Sek.`;
}

export function formatDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`;
}

/** Was ein Getöteter fallen lässt. */
export type Drop =
  | { kind: 'money'; amount: number }
  | { kind: 'ammo'; weapon: Exclude<WeaponId, 'grenade'>; amount: number }
  | { kind: 'weapon'; weapon: WeaponId };

export const DROP_CHANCE = 0.6;

/** Würfelt einen Drop: mit 60 % etwas, meist Geld, seltener Munition, selten eine Waffe. `r` liefert Zufall in [0,1). */
export function rollDrop(r: () => number = Math.random): Drop | null {
  if (r() >= DROP_CHANCE) return null;
  const t = r();
  if (t < 0.7) return { kind: 'money', amount: 20 + Math.floor(r() * 9) * 10 };
  if (t < 0.92) {
    const w = r();
    const weapon = w < 0.55 ? 'pistol' : w < 0.8 ? 'smg' : w < 0.93 ? 'shotgun' : 'rifle';
    const mag = { pistol: 12, smg: 30, shotgun: 6, rifle: 30 } as const;
    return { kind: 'ammo', weapon, amount: mag[weapon] };
  }
  const w = r();
  return { kind: 'weapon', weapon: w < 0.6 ? 'pistol' : w < 0.85 ? 'smg' : w < 0.95 ? 'shotgun' : 'grenade' };
}

export interface Pickup { id: number; x: number; z: number; drop: Drop; age: number }
export const PICKUP_LIFETIME = 90;
export const PICKUP_RADIUS = 1.6;
const MAX_PICKUPS = 40;

/** Aufsammelbare Drops auf dem Boden. */
export class Pickups {
  readonly items: Pickup[] = [];
  private nextId = 1;
  /** Wird für jeden entfernten Eintrag aufgerufen (Aufräumen der Darstellung). */
  onRemove: Array<(p: Pickup) => void> = [];

  add(x: number, z: number, drop: Drop): Pickup {
    if (this.items.length >= MAX_PICKUPS) this.removeAt(0);
    const p = { id: this.nextId++, x, z, drop, age: 0 };
    this.items.push(p);
    return p;
  }

  private removeAt(i: number) {
    const [p] = this.items.splice(i, 1);
    this.onRemove.forEach((f) => f(p));
  }

  /** Alterung und Einsammeln: gibt die eingesammelten Drops zurück (Spieler bei px, pz). */
  update(dt: number, px: number, pz: number, canCollect = true): Pickup[] {
    const got: Pickup[] = [];
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.age += dt;
      if (p.age > PICKUP_LIFETIME) { this.removeAt(i); continue; }
      if (canCollect && Math.hypot(p.x - px, p.z - pz) < PICKUP_RADIUS) { got.push(p); this.removeAt(i); }
    }
    return got;
  }

  clear() { while (this.items.length) this.removeAt(this.items.length - 1); }
}
