/** „Bewegung reduzieren“ (prefers-reduced-motion): Kamerabeben und Rückstoß werden deutlich schwächer. */
export const REDUCED_SHAKE = 0.25;
export const shakeFactor = (reduced: boolean) => (reduced ? REDUCED_SHAKE : 1);

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** Wunsch des Systems; ändert sich zur Laufzeit mit der Einstellung des Betriebssystems. */
export const prefersReducedMotion = () => !!query?.matches;
