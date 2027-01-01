/**
 * Wochentag (rein): Das Spiel beginnt am Montag, um Mitternacht wechselt der Tag. Wer schläft oder die Zeit auf eine frühere Uhrzeit stellt, wacht am nächsten Tag auf.
 * In Bonn hängen Wochenmarkt, Schulen, Berufsverkehr, Baustellen, Müllabfuhr und Messwagen daran.
 */
export const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const SAMSTAG = 5, SONNTAG = 6;
/** 0 = Montag bis 6 = Sonntag. */
export const kalender = { tag: 0 };
/** Stellt die Uhr (Tagesanteil 0..1) von `alt` auf `neu`; liegt `neu` davor, ist es der nächste Tag. */
export function stelleUhr(alt: number, neu: number): number { const t = ((neu % 1) + 1) % 1; if (t < alt) kalender.tag = (kalender.tag + 1) % 7; return t; }
/** Montag bis Freitag. */
export const werktags = (tag = kalender.tag) => tag < SAMSTAG;
/** Berufsverkehr 0..1: morgens um acht und am späten Nachmittag, nur montags bis freitags. */
export function berufsverkehr(stunde: number, tag = kalender.tag): number { const s = (c: number, b: number) => Math.exp(-(((stunde - c) / b) ** 2)); return werktags(tag) ? Math.min(1, s(8, 1) + s(17.25, 1.4)) : 0; }
/** Wagen auf den Straßen im Verhältnis zu einem Werktag außerhalb der Spitzen. */
export const verkehrsmenge = (stunde: number, tag = kalender.tag) => (tag === SONNTAG ? 0.65 : tag === SAMSTAG ? 0.85 : 1 + 0.25 * berufsverkehr(stunde, tag));
/** Uhrzeit, die an einem Ort gilt, dessen Zeiten für Montag bis Freitag notiert sind. `woche`: je Tag Stunden, um die er früher schließt, oder `null` (zu: dort bleibt es Nacht). */
export function ortszeit(stunde: number, woche: readonly (number | null)[] | undefined, tag = kalender.tag): number { const k = woche ? woche[tag] : 0; return k === null ? 3 : stunde > 13 ? stunde + k : stunde; }
