/**
 * Unfälle zwischen KI-Autos (rein; drei Arten, siehe `CrashKind`): Alle 5 bis 10 Minuten Spielzeit (erster nach 5 Minuten) verunglückt in Sichtnähe
 * ein Wagen; ein Wagen in der Nähe wird mitgerissen. Der Schaden läuft über `lastImpact`, damit Explosion, Streife,
 * Wrack-Einsatz (Rettung, Feuerwehr, Abschleppwagen) und Medien wie bei jedem anderen Unfall greifen.
 */
export const FIRST_CRASH = 300;
export const CRASH_GAP_MIN = 300, CRASH_GAP_MAX = 600;
export const CRASH_NEAR = 50, CRASH_FAR = 180;
export const PARTNER_R = 20;

export interface CrashCar {
  x: number; z: number; heading: number; vx: number; vz: number; hp: number; wrecked: boolean; lastImpact: number;
  damage(amount: number): boolean;
  spec: { style?: string; kind?: string };
}

/** Wagen, die nicht verunglücken: Einsatzwagen, Busse, Zweiräder, Wracks. */
export const crashEligible = (v: CrashCar) => !v.wrecked && !['police', 'ambulance', 'fire', 'armored', 'hearse'].includes(v.spec.style ?? '') && v.spec.kind !== 'bus' && v.spec.kind !== 'bike';

/** Unfallart: Zusammenstoß zweier Wagen, Alleinunfall (Wagen kommt ab) oder Massenkarambolage (bis zu drei Mitgerissene). */
export type CrashKind = 'pair' | 'solo' | 'pileup';
export const PILEUP_MAX = 3;

/** Verunglückt `a` (Totalschaden) und reißt die Mitgerissenen mit (Beschädigung, je weiter hinten desto weniger). Alle stehen danach. */
export function stageCrash(a: CrashCar, others: CrashCar | readonly CrashCar[] = []) {
  const list = Array.isArray(others) ? others : [others as CrashCar];
  a.damage(75); // knapp unter Totalschaden: der Aufprall gibt den Rest und löst die Explosion aus
  a.lastImpact = 30;
  a.vx = a.vz = 0; a.heading += 0.6;
  list.slice(0, PILEUP_MAX).forEach((b, i) => { b.lastImpact = 22 - i * 3; b.vx = b.vz = 0; b.heading -= 0.35 + i * 0.2; });
}

export function createAmbientCrash(rng: () => number) {
  let left = FIRST_CRASH + rng() * (CRASH_GAP_MAX - CRASH_GAP_MIN);
  return {
    get left() { return left; },
    /** Für Tests: Der nächste `update` löst den Unfall aus (sofern ein passender Wagen da ist). */
    force() { left = 0; },
    /** Liefert die verunglückten Wagen oder null; `cars` sind die KI-Wagen, (px, pz) der Spieler. */
    update(dt: number, cars: readonly CrashCar[], px: number, pz: number): { a: CrashCar; b?: CrashCar; others: CrashCar[]; kind: CrashKind } | null {
      left -= dt;
      if (left > 0) return null;
      const pool = cars.filter((v) => crashEligible(v) && Math.hypot(v.x - px, v.z - pz) >= CRASH_NEAR && Math.hypot(v.x - px, v.z - pz) <= CRASH_FAR);
      if (!pool.length) { left = 20; return null; } // später noch einmal versuchen
      left = CRASH_GAP_MIN + rng() * (CRASH_GAP_MAX - CRASH_GAP_MIN);
      const a = pool[Math.floor(rng() * pool.length) % pool.length];
      const near = cars.filter((v) => v !== a && crashEligible(v) && Math.hypot(v.x - a.x, v.z - a.z) < PARTNER_R);
      const r = rng();
      const kind: CrashKind = r < 0.25 || !near.length ? 'solo' : r < 0.4 && near.length >= 2 ? 'pileup' : 'pair';
      const others = kind === 'solo' ? [] : kind === 'pair' ? near.slice(0, 1) : near.slice(0, PILEUP_MAX);
      stageCrash(a, others);
      return { a, b: others[0], others, kind };
    },
  };
}
export type AmbientCrash = ReturnType<typeof createAmbientCrash>;
