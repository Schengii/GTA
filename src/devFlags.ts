/**
 * Schalter für Tests, nur im Dev-Modus und nur über die Adresse (im Produktions-Build wirkungslos, wird mit entfernt):
 *  - `?seed=N`   fester Zufallsstrom (`Math.random`), damit Browsertests weniger streuen
 *  - `?manual`   die Spielzeit läuft nur über `__game.step(dt)`, nicht nebenher mit den Bildern (macht Szenarien reproduzierbar)
 *  - `?norender` zeichnet keine Bilder (Logik läuft weiter); für Szenarien ohne Bildprüfung, spart in der CI viel Zeit
 * Muss als erster Import in `main.ts` stehen, damit der Zufallsstrom vor allem anderen ersetzt wird.
 */
const params = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;

/** Linearer Kongruenzgenerator (wie in den Einheitentests), Ergebnis in [0, 1). */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const seed = params?.get('seed');
if (seed !== null && seed !== undefined && seed !== '') Math.random = seededRandom(Number(seed) || 1);

export const noRender = params?.has('norender') ?? false;
export const manualTime = params?.has('manual') ?? false;
