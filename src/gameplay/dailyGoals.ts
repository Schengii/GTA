/**
 * Tagesziele (rein): Jeden Spieltag (600 s Spielzeit) gibt es drei Ziele aus einem Pool, gemessen als Zuwachs
 * der Statistik seit Tagesbeginn. Erfüllte Ziele zahlen automatisch aus. Zustand liegt in `ProgressData`
 * (`goalDay`, `goalClaim`, `goalBase0..2`), damit ein Neuladen nichts zurücksetzt.
 */
export const GAME_DAY = 600;

export type GoalMetric = 'distance' | 'kills' | 'racesWon' | 'dutyJobs' | 'pickups' | 'holdups' | 'stunts' | 'photos';
export interface GoalDef { metric: GoalMetric; target: number; reward: number; text: string }
export const GOAL_POOL: readonly GoalDef[] = [
  { metric: 'distance', target: 3000, reward: 300, text: 'Fahre oder laufe 3 km' },
  { metric: 'distance', target: 8000, reward: 700, text: 'Lege 8 km zurück' },
  { metric: 'kills', target: 6, reward: 400, text: 'Besiege 6 Gegner' },
  { metric: 'racesWon', target: 1, reward: 600, text: 'Gewinne ein Straßenrennen' },
  { metric: 'dutyJobs', target: 2, reward: 500, text: 'Erledige 2 Einsätze im Dienstwagen' },
  { metric: 'pickups', target: 5, reward: 250, text: 'Sammle 5 Beutestücke auf' },
  { metric: 'holdups', target: 1, reward: 450, text: 'Führe einen Überfall durch' },
  { metric: 'photos', target: 1, reward: 200, text: 'Fotografiere ein neues Tier' },
];

/** Das, was die Ziele lesen und schreiben (Teil von ProgressData). */
export interface GoalState {
  playSeconds: number;
  goalDay: number; goalClaim: number; goalBase0: number; goalBase1: number; goalBase2: number;
  distance: number; kills: number; racesWon: number; dutyJobs: number; pickups: number; holdups: number;
  photoMask: number; stuntMask: number;
}
const bits = (m: number) => { let n = 0; for (let x = m >>> 0; x; x &= x - 1) n++; return n; };
export const metricValue = (s: GoalState, m: GoalMetric): number =>
  m === 'photos' ? bits(s.photoMask) : m === 'stunts' ? bits(s.stuntMask) : (s[m] as number);

export const dayOf = (playSeconds: number) => Math.floor(playSeconds / GAME_DAY) + 1;
const hash = (a: number, b: number) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };

/** Drei verschiedene Ziele für den Tag (je ein anderer Messwert), stabil für dieselbe Tageszahl. */
export function goalsForDay(day: number): GoalDef[] {
  const out: GoalDef[] = [];
  for (let k = 0; out.length < 3 && k < 40; k++) {
    const g = GOAL_POOL[Math.floor(hash(day, k) * GOAL_POOL.length)];
    if (!out.some((o) => o.metric === g.metric)) out.push(g);
  }
  return out;
}

const base = (s: GoalState, i: number) => [s.goalBase0, s.goalBase1, s.goalBase2][i];
const setBase = (s: GoalState, i: number, v: number) => { if (i === 0) s.goalBase0 = v; else if (i === 1) s.goalBase1 = v; else s.goalBase2 = v; };

export interface GoalView { def: GoalDef; have: number; done: boolean; claimed: boolean }

/** Neuer Tag: Basiswerte setzen, Belohnungen zurücksetzen. Gibt true zurück, wenn ein neuer Tag begonnen hat. */
export function rollDay(s: GoalState): boolean {
  const day = dayOf(s.playSeconds);
  if (s.goalDay === day) return false;
  s.goalDay = day; s.goalClaim = 0;
  goalsForDay(day).forEach((g, i) => setBase(s, i, metricValue(s, g.metric)));
  return true;
}

export function goalViews(s: GoalState): GoalView[] {
  return goalsForDay(s.goalDay || dayOf(s.playSeconds)).map((def, i) => {
    const have = Math.max(0, metricValue(s, def.metric) - base(s, i));
    return { def, have, done: have >= def.target, claimed: !!((s.goalClaim >> i) & 1) };
  });
}

/** Erfüllte, noch nicht ausgezahlte Ziele auszahlen; liefert die Summe und die Texte. */
export function claimGoals(s: GoalState): { total: number; texts: string[] } {
  rollDay(s);
  let total = 0; const texts: string[] = [];
  goalViews(s).forEach((v, i) => {
    if (v.done && !v.claimed) { s.goalClaim |= 1 << i; total += v.def.reward; texts.push(v.def.text); }
  });
  return { total, texts };
}
