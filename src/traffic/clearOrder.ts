/**
 * Räumreihenfolge bei Massenunfällen (rein): Der Abschleppdienst nimmt zuerst die Wracks weg, die den Einsatzkräften den Weg
 * versperren, statt sie der Reihe nach abzuarbeiten. Ein Wrack auf der Fahrbahn zählt mehr als eines daneben, auf der Kreuzung
 * mehr als auf freier Strecke; Wracks in der Nähe anderer Wracks und stehende, festgefahrene Einsatzwagen daneben erhöhen den Wert.
 * Verdrahtung in `rescue.ts` (`towReady`, `isNextToClear`, `shuttle`).
 */
export interface Pt { x: number; z: number }

/** Wert eines Wracks auf freier Strecke, auf der Kreuzung (Fahrbahn gilt als `ROAD`), je Nachbar-Wrack und je festgefahrenem Einsatzwagen. */
export const SCORE_ROAD = 40, SCORE_NODE = 60, SCORE_PER_NEIGHBOUR = 6, SCORE_PER_STUCK = 12;
/** Umkreis (m) für Nachbar-Wracks und festgefahrene Einsatzwagen. */
export const NEIGHBOUR_R = 14, STUCK_R = 25;
/** Ab diesem Wert versperrt das Wrack den Weg: Es wird nach `BLOCK_WAIT` s abgeschleppt, auch wenn die Versorgung noch läuft. */
export const BLOCK_MIN = 40, BLOCK_WAIT = 45;
/** Der vorzeitige Abschleppwagen fährt erst los, wenn weniger als so viele Einsatzwagen am Ort anfahren (sonst stehen sie sich im Weg). */
export const EARLY_TOW_MAX_DRIVING = 3;

export type RoadKind = 'node' | 'seg' | null;

/** Wie sehr behindert ein Wrack? `road`: liegt es auf Fahrbahn bzw. Kreuzung, `others`: übrige liegende Wracks, `stuck`: stehende Einsatzwagen. */
export function blockScore(w: Pt, road: RoadKind, others: readonly Pt[], stuck: readonly Pt[]): number {
  if (!road) return 0; // neben der Fahrbahn: stört nur den Verkehr nicht
  const near = others.filter((o) => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < NEIGHBOUR_R).length;
  const jam = stuck.filter((s) => Math.hypot(s.x - w.x, s.z - w.z) < STUCK_R).length;
  return (road === 'node' ? SCORE_NODE : SCORE_ROAD) + near * SCORE_PER_NEIGHBOUR + jam * SCORE_PER_STUCK;
}

/** Bester Kandidat: höchster Wert, bei Gleichstand der nächste. Gibt den Index zurück, -1 ohne Kandidaten. */
export function pickClearFirst(c: readonly { score: number; d: number }[]): number {
  let best = -1;
  c.forEach((q, i) => { if (best < 0 || q.score > c[best].score || (q.score === c[best].score && q.d < c[best].d)) best = i; });
  return best;
}
