/**
 * Spieler-Level mit Erfahrungspunkten (XP). Das Level folgt allein aus den gesammelten XP (stehen in `ProgressData.xp` und im Spielstand).
 * Jede Stufe bringt mehr Lebenspunkte und eine Prämie.
 */
export const MAX_LEVEL = 30;

/** Gesamt-XP, die für den Beginn von `level` nötig sind (Stufe 1 = 0, Stufe 2 = 100, Stufe 3 = 300, Stufe 4 = 600 ...). */
export const xpTo = (level: number) => 50 * level * (level - 1);

export function levelOf(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpTo(l + 1)) l++;
  return l;
}

export interface LevelInfo { level: number; /** XP innerhalb der Stufe */ into: number; /** XP bis zur nächsten Stufe (0 auf der Höchststufe) */ need: number; /** 0..1 */ fraction: number }
export function levelInfo(xp: number): LevelInfo {
  const level = levelOf(xp);
  if (level >= MAX_LEVEL) return { level, into: xp - xpTo(level), need: 0, fraction: 1 };
  const base = xpTo(level), need = xpTo(level + 1) - base, into = xp - base;
  return { level, into, need, fraction: Math.max(0, Math.min(1, into / need)) };
}

/** Höchstleben je Stufe: 200 plus 4 pro Stufe. */
export const maxHealthFor = (level: number) => 200 + 4 * (level - 1);
/** Prämie beim Erreichen einer Stufe. */
export const levelReward = (level: number) => 250 * level;

/** Treuerabatt in den Läden: 0,5 % je Stufe über 1, höchstens 14,5 % (Faktor für den Preis). */
export const priceFactor = (level: number) => 1 - 0.005 * (Math.min(MAX_LEVEL, Math.max(1, level)) - 1);

/** Stufen-Vorteile: mehr Parkplätze für eigene Autos (ab Stufe 10 und 20) und ein größerer Fuhrpark (ab 15 und 25). */
export const ownedCapFor = (level: number) => 5 + (level >= 10 ? 1 : 0) + (level >= 20 ? 1 : 0);
export const fleetCapFor = (level: number) => 4 + (level >= 15 ? 1 : 0) + (level >= 25 ? 1 : 0);
/** Hinweistext, wenn auf dieser Stufe ein Vorteil dazukommt, sonst leer. */
export function perkText(level: number): string {
  if (level === 10 || level === 20) return `  · Platz für ${ownedCapFor(level)} eigene Autos`;
  if (level === 15 || level === 25) return `  · Fuhrpark für ${fleetCapFor(level)} Maschinen`;
  return '';
}

/** XP-Quellen. */
export const XP = {
  kill: 10, copKill: 25, mugging: 8, holdup: 25, burglary: 35, carSold: 20,
  property: 100, upgrade: 40, tune: 25, fleet: 60,
} as const;
/** XP für einen Auftrag nach Belohnung. */
export const xpForReward = (reward: number) => Math.max(10, Math.round(reward / 15));

/** Neue XP gutschreiben; liefert die erreichten neuen Stufen (leer, wenn keine). */
export function addXp(data: { xp: number }, amount: number): number[] {
  if (!(amount > 0)) return [];
  const before = levelOf(data.xp);
  data.xp += Math.floor(amount);
  const after = levelOf(data.xp);
  const ups: number[] = [];
  for (let l = before + 1; l <= after; l++) ups.push(l);
  return ups;
}
