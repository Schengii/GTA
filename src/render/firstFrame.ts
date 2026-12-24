import type { WebGLRenderer } from 'three';

/**
 * Startbildschirm und erstes Bild. Beim ersten Besuch kennt der Grafiktreiber noch keinen Shader; wer sofort zeichnet, übersetzt rund 120
 * Programme nacheinander und die Seite steht über zehn Sekunden still. Deshalb wird erst gezeichnet, wenn alle Programme fertig sind: Der
 * Treiber übersetzt sie gleichzeitig, Menü und Seite bleiben bedienbar. Bis dahin steht das Stadtbild aus `index.html` (`#boot`) da.
 */

/** Anteil des Balkens, den die Übersetzung füllt (davor läuft er per CSS bis zu diesem Punkt, siehe `@keyframes boot`). */
const FROM = 0.55;
const wait = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });
type Program = { isReady?: () => boolean; getUniforms?: () => unknown; getAttributes?: () => unknown };

/** Wartet, bis der Treiber alle angelegten Programme übersetzt hat (höchstens `limit` ms), und meldet den Fortschritt 0..1. */
export async function programsReady(programs: () => readonly Program[], report: (k: number) => void, limit = 30000, step = 40) {
  for (let t = 0; t < limit; t += step) {
    const list = programs(), done = list.filter((p) => p.isReady?.() !== false).length;
    report(list.length ? done / list.length : 1);
    if (done === list.length) return;
    await wait(step);
  }
}
/** Fragt je Programm einmal Uniforms und Attribute ab. Three.js täte das erst bei der ersten Benutzung und wartet dabei auf die Grafikkarte (unterwegs bis 200 ms). */
export const touchPrograms = (programs: readonly Program[]) => { for (const p of programs) if (p.isReady?.() !== false) { p.getUniforms?.(); p.getAttributes?.(); } };
export const programsOf = (r: WebGLRenderer) => () => (r.info.programs ?? []) as unknown as readonly Program[];

/** Wartet auf alle (auch gescheiterte) Startteile, aber nicht länger als `limit` ms: Eine langsame Leitung soll das erste Bild nicht aufhalten. */
export const settled = (parts: readonly unknown[], limit: number) => Promise.race([Promise.allSettled(parts), wait(limit)]);

/** Startbildschirm: Fortschritt anzeigen, auf das erste Bild warten lassen, ausblenden. */
export function createBoot() {
  const el = document.getElementById('boot'), fill = document.getElementById('bootfill');
  let ready = false, then: (() => void) | null = null;
  // Anzeigen des Spiels einmal verdeckt hinter dem Startbildschirm zeichnen (index.html): Der Browser baut für jede neue Strichart eine
  // Zeichenkette auf, das hielt sonst das Bild beim Losgehen 0,3 s und beim ersten Einsteigen (Tacho) 0,2 s an
  document.body.classList.add('warm');
  return {
    get ready() { return ready; },
    report(k: number) { if (fill) { fill.style.animation = 'none'; fill.style.transform = `scaleX(${(FROM + (1 - FROM) * k).toFixed(3)})`; } },
    /** Führt `fn` aus, sobald gezeichnet wird; bis dahin steht der Startbildschirm mit Balken im Vordergrund. */
    after(fn: () => void) { if (ready) fn(); else { then = fn; document.body.classList.add('boot-wait'); } },
    /** Erstes Bild steht: Panorama ausblenden, Wartendes ausführen. */
    done() {
      if (ready) return;
      ready = true;
      document.body.classList.remove('boot-wait', 'booting', 'warm');
      if (el) { el.classList.add('off'); setTimeout(() => el.remove(), 900); }
      then?.(); then = null;
    },
  };
}
