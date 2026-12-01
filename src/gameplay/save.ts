import { baseKey } from './tuning';
import { parseFleet } from './fleet';

/** Spielstand in localStorage (Version 1). */
export interface SaveData {
  v: 1;
  money: number;
  /** Bankguthaben */
  bank?: number;
  health: number;
  timeOfDay: number;
  missionsCompleted: number;
  x: number;
  z: number;
  /** Abgeschlossene Story-Kapitel. */
  story: number;
  armor: number;
  rapid: boolean;
  /** Fortschritt der Nebenmissionen (inkl. Durchläufe). */
  side: number;
  /** Besessene Fahrzeuge (Schlüssel aus VEHICLE_SPECS), höchstens MAX_OWNED. */
  owned: string[];
  /** Waffen, Munition, Schläger (siehe combat/weapons.ts); fehlt in alten Spielständen. */
  weapons?: unknown;
  /** Spielstatistik (siehe progress.ts); fehlt in alten Spielständen. */
  progress?: unknown;
  /** Immobilien, Lager, Garage, Kleidung (siehe home.ts). */
  home?: unknown;
  /** Insgesamt eingenommenes Geld. */
  earned?: number;
  /** Eigene Flugzeuge und Boote mit Abstellposition (siehe fleet.ts). */
  fleet?: unknown;
  /** Benzinkanister in der Tasche (0 bis 3). */
  canisters?: number;
}

const KEY = 'gta-save-v1';
/** Kopie des letzten unlesbaren Spielstands (z. B. nach Formatänderung), zur manuellen Rettung. */
export const BACKUP_KEY = 'gta-save-v1-defekt';
const OWNABLE = ['bike', 'taxi', 'sedan', 'sport', 'scooter', 'hatch', 'suv', 'pickup', 'muscle'];
const MAX_OWNED = 7; // Obergrenze; erlaubt sind je nach Level 5 bis 7 (level.ts ownedCapFor)

const num = (x: unknown, lo: number, hi: number): number | null =>
  typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null;

/** Prüft rohe Daten streng; ungültige oder manipulierte Spielstände werden verworfen. */
export function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (o.v !== 1) return null;
    const money = num(o.money, 0, 1e9), health = num(o.health, 1, 1000), t = num(o.timeOfDay, 0, 1);
    const story = o.story === undefined ? 0 : num(o.story, 0, 1000);
    const armor = o.armor === undefined ? 0 : num(o.armor, 0, 100);
    const side = o.side === undefined ? 0 : num(o.side, 0, 100000);
    const owned = Array.isArray(o.owned) ? o.owned.filter((k): k is string => typeof k === 'string' && OWNABLE.includes(baseKey(k)) && /^[a-z]+(:\d){0,3}$/.test(k)).slice(0, MAX_OWNED) : [];
    const mc = num(o.missionsCompleted, 0, 1e6), x = num(o.x, -1e6, 1e6), z = num(o.z, -1e6, 1e6);
    if (money === null || health === null || t === null || mc === null || x === null || z === null || story === null || armor === null || side === null) return null;
    return { v: 1, money: Math.floor(money), ...((num(o.bank, 0, 1e9) ?? 0) > 0 ? { bank: Math.floor(num(o.bank, 0, 1e9)!) } : {}), health, timeOfDay: t, missionsCompleted: Math.floor(mc), x, z, story: Math.floor(story), armor, rapid: o.rapid === true, side: Math.floor(side), owned, weapons: o.weapons, progress: o.progress, home: o.home, earned: num(o.earned, 0, 1e12) ?? 0, fleet: parseFleet(o.fleet), ...((num(o.canisters, 0, 3) ?? 0) > 0 ? { canisters: Math.floor(num(o.canisters, 0, 3)!) } : {}) };
  } catch {
    return null;
  }
}

export function serializeSave(d: Omit<SaveData, 'v'>): string {
  return JSON.stringify({ v: 1, ...d });
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY), d = parseSave(raw);
    if (raw && !d) localStorage.setItem(BACKUP_KEY, raw); // unlesbarer Stand: Kopie sichern, bevor Autosave ihn überschreibt
    return d;
  } catch { return null; }
}

export function writeSave(d: Omit<SaveData, 'v'>) {
  try { localStorage.setItem(KEY, serializeSave(d)); } catch { /* Speicher voll oder gesperrt */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignorieren */ }
}
