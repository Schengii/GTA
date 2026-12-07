import { baseKey } from './tuning';
import { parseFleet } from './fleet';

/** Aktuelle Version des Speicherformats. Bei einer Formatänderung erhöhen und in MIGRATIONS einen Schritt ergänzen. */
export const SAVE_VERSION = 1;

/** Spielstand in localStorage (Version SAVE_VERSION). */
export interface SaveData {
  v: number;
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
  /** Unternehmen (siehe business.ts), fehlt ohne Unternehmen und in alten Spielständen. */
  business?: unknown;
  /** Insgesamt eingenommenes Geld. */
  earned?: number;
  /** Eigene Flugzeuge und Boote mit Abstellposition (siehe fleet.ts). */
  fleet?: unknown;
  /** Benzinkanister in der Tasche (0 bis 3). */
  canisters?: number;
  /** Fahndungshitze (siehe wanted.ts); fehlt, wenn nicht gesucht. */
  heat?: number;
  /** Die Fahndung gilt einer schweren Tat (Polizei schießt statt festzunehmen). */
  lethal?: boolean;
  /** Restliche Haft in Sekunden; fehlt, wenn nicht im Gefängnis. */
  jail?: number;
}

const KEY = 'gta-save-v1';
/** Kopie des letzten unlesbaren Spielstands (z. B. nach Formatänderung), zur manuellen Rettung. */
export const BACKUP_KEY = 'gta-save-v1-defekt';
/** Kopie des Rohstands vor einer Migration auf eine neuere Version (Rückweg, falls die Migration fehlerhaft ist). */
export const PRE_MIGRATION_KEY = 'gta-save-v1-vor-migration';
/** Kopie des zuletzt gelöschten Spielstands (Neues Spiel), zur manuellen Rettung. */
export const DELETED_KEY = 'gta-save-v1-geloescht';

/** Ein Migrationsschritt hebt rohe Spielstanddaten von Version n auf n + 1 (das Feld `v` setzt `migrate`). */
export type Migration = (o: Record<string, unknown>) => Record<string, unknown>;
/** MIGRATIONS[n]: Schritt von Version n auf n + 1. Noch leer, weil es bisher nur Version 1 gibt. */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

/** Hebt rohe Daten schrittweise auf `target`. Null bei fehlender/ungültiger Version, neuerer Version als `target` oder fehlendem Schritt. */
export function migrate(o: Record<string, unknown>, migrations: Readonly<Record<number, Migration>> = MIGRATIONS, target = SAVE_VERSION): Record<string, unknown> | null {
  let v = o.v;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > target) return null;
  let cur = o;
  while (v < target) {
    const step = migrations[v];
    if (!step) return null;
    cur = { ...step(cur), v: v + 1 };
    v++;
  }
  return cur;
}

/** Version eines Rohstands, ohne ihn zu prüfen (null, wenn unlesbar). */
function rawVersion(raw: string): number | null {
  try { const v = (JSON.parse(raw) as Record<string, unknown>).v; return typeof v === 'number' ? v : null; } catch { return null; }
}
const OWNABLE = ['bike', 'taxi', 'sedan', 'sport', 'scooter', 'hatch', 'suv', 'pickup', 'muscle'];
const MAX_OWNED = 7; // Obergrenze; erlaubt sind je nach Level 5 bis 7 (level.ts ownedCapFor)

const num = (x: unknown, lo: number, hi: number): number | null =>
  typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null;

/** Fahndung und Haft: nur gültige, positive Werte; `lethal` nur zusammen mit einer Fahndung. */
function optionalCrime(o: Record<string, unknown>): Pick<SaveData, 'heat' | 'lethal' | 'jail'> {
  const heat = num(o.heat, 0, 1000) ?? 0, jail = num(o.jail, 0, 3600) ?? 0;
  return { ...(heat > 0 ? { heat } : {}), ...(heat > 0 && o.lethal === true ? { lethal: true } : {}), ...(jail > 0 ? { jail } : {}) };
}

/** Prüft rohe Daten streng, ältere Versionen werden vorher migriert; ungültige oder manipulierte Spielstände werden verworfen. */
export function parseSave(raw: string | null, migrations: Readonly<Record<number, Migration>> = MIGRATIONS, target = SAVE_VERSION): SaveData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const o = migrate(parsed as Record<string, unknown>, migrations, target);
    if (!o) return null;
    const money = num(o.money, 0, 1e9), health = num(o.health, 1, 1000), t = num(o.timeOfDay, 0, 1);
    const story = o.story === undefined ? 0 : num(o.story, 0, 1000);
    const armor = o.armor === undefined ? 0 : num(o.armor, 0, 100);
    const side = o.side === undefined ? 0 : num(o.side, 0, 100000);
    const owned = Array.isArray(o.owned) ? o.owned.filter((k): k is string => typeof k === 'string' && OWNABLE.includes(baseKey(k)) && /^[a-z]+(:\d){0,3}$/.test(k)).slice(0, MAX_OWNED) : [];
    const mc = num(o.missionsCompleted, 0, 1e6), x = num(o.x, -1e6, 1e6), z = num(o.z, -1e6, 1e6);
    if (money === null || health === null || t === null || mc === null || x === null || z === null || story === null || armor === null || side === null) return null;
    return { v: target, money: Math.floor(money), ...((num(o.bank, 0, 1e9) ?? 0) > 0 ? { bank: Math.floor(num(o.bank, 0, 1e9)!) } : {}), health, timeOfDay: t, missionsCompleted: Math.floor(mc), x, z, story: Math.floor(story), armor, rapid: o.rapid === true, side: Math.floor(side), owned, weapons: o.weapons, progress: o.progress, home: o.home, earned: num(o.earned, 0, 1e12) ?? 0, fleet: parseFleet(o.fleet), ...((num(o.canisters, 0, 3) ?? 0) > 0 ? { canisters: Math.floor(num(o.canisters, 0, 3)!) } : {}),
      ...optionalCrime(o), ...(o.business !== undefined ? { business: o.business } : {}) };
  } catch {
    return null;
  }
}

export function serializeSave(d: Omit<SaveData, 'v'>): string {
  return JSON.stringify({ v: SAVE_VERSION, ...d });
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY), d = parseSave(raw);
    if (raw && !d) localStorage.setItem(BACKUP_KEY, raw); // unlesbarer Stand: Kopie sichern, bevor Autosave ihn überschreibt
    else if (raw && d && (rawVersion(raw) ?? SAVE_VERSION) < SAVE_VERSION) localStorage.setItem(PRE_MIGRATION_KEY, raw); // migriert: alten Stand aufheben
    return d;
  } catch { return null; }
}

export function writeSave(d: Omit<SaveData, 'v'>) {
  try { localStorage.setItem(KEY, serializeSave(d)); } catch { /* Speicher voll oder gesperrt */ }
}

/** Spielstand löschen („Neues Spiel“); der letzte Stand bleibt als Kopie in `DELETED_KEY`, falls das Löschen ein Versehen war. */
export function clearSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) localStorage.setItem(DELETED_KEY, raw);
    localStorage.removeItem(KEY);
  } catch { /* ignorieren */ }
}
