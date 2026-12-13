/**
 * Erfolge (rein): Ziele aus der Statistik (`ProgressData`), je Erfolg ein Bit in `achMask` (höchstens 30, Zahlengrenze von
 * `parseProgress`). Neue Erfolge zahlen einmal `ACH_REWARD` aus. Anzeige im Handy unter „Erfolge“.
 */
export interface AchState {
  distance: number; kills: number; racesWon: number; dutyJobs: number; pickups: number; holdups: number; heists: number;
  carsSold: number; photoMask: number; stuntMask: number; fishMask: number; achMask: number; fitness: number;
}
export interface AchDef { id: string; name: string; desc: string; test: (s: AchState) => boolean; /** Fortschritt für die Anzeige: [Stand, Ziel] */ progress: (s: AchState) => [number, number] }

const bits = (m: number) => { let n = 0; for (let x = m >>> 0; x; x &= x - 1) n++; return n; };
const atLeast = (get: (s: AchState) => number, goal: number) => ({ test: (s: AchState) => get(s) >= goal, progress: (s: AchState): [number, number] => [Math.min(goal, Math.floor(get(s))), goal] });

export const ACH_REWARD = 250;
export const ACHIEVEMENTS: readonly AchDef[] = [
  { id: 'meile', name: 'Erste Meile', desc: '1 km zurücklegen', ...atLeast((s) => s.distance, 1000) },
  { id: 'welt', name: 'Weltenbummler', desc: '50 km zurücklegen', ...atLeast((s) => s.distance, 50000) },
  { id: 'sammler', name: 'Sammler', desc: '25 Beutestücke aufheben', ...atLeast((s) => s.pickups, 25) },
  { id: 'raser', name: 'Raser', desc: 'Ein Straßenrennen gewinnen', ...atLeast((s) => s.racesWon, 1) },
  { id: 'rennfahrer', name: 'Rennfahrer', desc: '5 Straßenrennen gewinnen', ...atLeast((s) => s.racesWon, 5) },
  { id: 'fotograf', name: 'Fotograf', desc: '5 Tierarten fotografieren', ...atLeast((s) => bits(s.photoMask), 5) },
  { id: 'angler', name: 'Angler', desc: '4 Fischarten fangen', ...atLeast((s) => bits(s.fishMask), 4) },
  { id: 'meisterangler', name: 'Meisterangler', desc: 'Alle 8 Fischarten fangen', ...atLeast((s) => bits(s.fishMask), 8) },
  { id: 'stuntman', name: 'Stuntman', desc: '3 Stunt-Rampen schaffen', ...atLeast((s) => bits(s.stuntMask), 3) },
  { id: 'einsatz', name: 'Einsatzkraft', desc: '5 Einsätze im Dienstwagen', ...atLeast((s) => s.dutyJobs, 5) },
  { id: 'grossauftrag', name: 'Großauftrag', desc: 'Einen Bankraub abschließen', ...atLeast((s) => s.heists, 1) },
  { id: 'meisterdieb', name: 'Meisterdieb', desc: '5 Bankräube abschließen', ...atLeast((s) => s.heists, 5) },
  { id: 'bestform', name: 'Bestform', desc: 'Im Fitnessstudio fünfmal trainieren', ...atLeast((s) => s.fitness, 5) },
];

export const achCount = (mask: number) => bits(mask);
export const achUnlocked = (s: AchState, i: number) => ((s.achMask >> i) & 1) === 1;

/** Neu erfüllte Erfolge freischalten (setzt Bits in `achMask`); liefert die Namen und die Prämie. */
export function unlockAchievements(s: AchState): { names: string[]; reward: number } {
  const names: string[] = [];
  ACHIEVEMENTS.forEach((a, i) => {
    if (!achUnlocked(s, i) && a.test(s)) { s.achMask |= 1 << i; names.push(a.name); }
  });
  return { names, reward: names.length * ACH_REWARD };
}

/** Zeilen für das Handy: Name, Stand und Bedingung. */
export function achRows(s: AchState): { label: string; hint: string }[] {
  return ACHIEVEMENTS.map((a, i) => {
    const [have, goal] = a.progress(s);
    return { label: `${achUnlocked(s, i) ? '✓ ' : ''}${a.name}`, hint: achUnlocked(s, i) ? a.desc : `${a.desc} (${have}/${goal})` };
  });
}
