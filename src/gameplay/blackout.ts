/**
 * Stromausfall (rein): Zufällig, frühestens nach `FIRST_MIN` s Spielzeit, fällt für 60 bis 90 s der Strom aus
 * (`grid.out`, siehe traffic/signals.ts): Ampeln dunkel, Verkehr fährt vorsichtig durch. Danach Pause von 8 bis 15 Minuten.
 */
export const FIRST_MIN = 420;
export const OUTAGE_MIN = 60, OUTAGE_MAX = 90;
export const GAP_MIN = 480, GAP_MAX = 900;

export interface Blackout { out: boolean; /** Sekunden bis zum nächsten Wechsel */ left: number }

/** Eigener Zufallsstrom (kein `Math.random`): Der Ausfall darf die Zufallsfolge von Verkehr und Tests nicht verschieben. */
export function seededRng(seed = 20261209): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createBlackout(rng: () => number = seededRng(), grid: { out: boolean } = { out: false }) {
  const st: Blackout = { out: false, left: FIRST_MIN + rng() * (GAP_MAX - GAP_MIN) };
  grid.out = false;
  let sabotaged = false;
  return {
    get sabotaged() { return sabotaged; },
    /** Manipulation am E-Werk: Strom weg, bis `repair` ihn wieder einschaltet. */
    sabotage() { sabotaged = true; st.out = true; grid.out = true; },
    repair() { if (!sabotaged) return; sabotaged = false; st.out = false; grid.out = false; st.left = GAP_MIN + rng() * (GAP_MAX - GAP_MIN); },
    get out() { return st.out; },
    get left() { return st.left; },
    /** Liefert eine Meldung beim Wechsel. */
    update(dt: number): string | null {
      if (sabotaged) return null; // bis zur Reparatur
      st.left -= dt;
      if (st.left > 0) return null;
      st.out = !st.out;
      grid.out = st.out;
      if (st.out) { st.left = OUTAGE_MIN + rng() * (OUTAGE_MAX - OUTAGE_MIN); return 'STROMAUSFALL: AMPELN AUSGEFALLEN'; }
      st.left = GAP_MIN + rng() * (GAP_MAX - GAP_MIN);
      return 'STROM WIEDER DA';
    },
    /** Sofort beenden (Neustart, Spielstandwechsel). */
    reset() { sabotaged = false; st.out = false; grid.out = false; st.left = GAP_MIN + rng() * (GAP_MAX - GAP_MIN); },
    /** Für Tests und Debug: Ausfall jetzt auslösen. */
    force(on: boolean) { sabotaged = false; st.out = on; grid.out = on; st.left = on ? OUTAGE_MIN : GAP_MIN; },
  };
}
export type BlackoutState = ReturnType<typeof createBlackout>;
