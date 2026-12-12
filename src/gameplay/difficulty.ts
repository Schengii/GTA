/** Schwierigkeitsgrad (Einstellung): Faktoren auf den bisherigen Werten, „normal“ ändert nichts. */
export type Difficulty = 0 | 1 | 2;

export interface DifficultyProfile {
  name: string;
  /** Schaden an der Figur und Beschuss des eigenen Wagens. */
  damage: number;
  /** Tempo, mit dem die Fahndung abkühlt. */
  cooling: number;
  /** Geldverlust bei Tod oder Festnahme. */
  loss: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyProfile> = {
  0: { name: 'leicht', damage: 0.6, cooling: 1.6, loss: 0.5 },
  1: { name: 'normal', damage: 1, cooling: 1, loss: 1 },
  2: { name: 'schwer', damage: 1.35, cooling: 0.75, loss: 1.5 },
};
