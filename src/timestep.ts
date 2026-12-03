/** Längster Teilschritt der Spiellogik (s) und höchste Zahl Teilschritte je Bild. */
export const STEP_MAX = 0.05, STEPS_MAX = 4;

/**
 * Teilt die Bildzeit in gleich lange Teilschritte von höchstens `step` Sekunden, damit die Spielzeit auch bei
 * wenig Bildern pro Sekunde mit der echten Zeit läuft (keine Zeitlupe unter 20 FPS). Aussetzer über
 * `step * maxSteps` (z. B. Tab im Hintergrund) werden gekappt. Ergebnis: Anzahl `n` und Schrittweite `h`.
 */
export function frameSteps(dt: number, step = STEP_MAX, maxSteps = STEPS_MAX): { n: number; h: number } {
  if (!(dt > 0)) return { n: 0, h: 0 };
  const total = Math.min(dt, step * maxSteps), n = Math.max(1, Math.ceil(total / step - 1e-9));
  return { n, h: total / n };
}
