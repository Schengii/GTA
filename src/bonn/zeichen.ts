/**
 * Verkehrszeichen am Mast (`ThingKind.zeichen`): Der Text nennt die Tafeln von oben nach unten, `art` oder `art:Aufschrift`, getrennt durch `|`. Gesetzt von
 * `scripts/bonn/zeichen.mjs`, gezeichnet in `src/render/tafelArt.ts`. Rein und ohne Abhängigkeiten.
 */
/** Breite und Höhe der Tafeln (m), in der Größe für Straßen bis 80 km/h; nicht genannte sind 0,6 × 0,6. */
const MASS: Record<string, readonly [number, number]> = {
  yield: [0.86, 0.86], stop: [0.8, 0.8], children: [0.86, 0.86], warn: [0.86, 0.86], living: [0.96, 0.64], livingend: [0.96, 0.64], oneway: [0.8, 0.3], town: [1.0, 0.66], townend: [1.0, 0.66],
  plus: [0.46, 0.24], bake: [0.25, 1], keepright: [0.6, 0.6], halt: [0.54, 0.74], andreas: [0.9, 0.9],
};
export const tafelMass = (art: string): readonly [number, number] => MASS[art] ?? [0.6, 0.6];
/** Unterkante der untersten Tafel über dem Gehweg und Luft zwischen zwei Tafeln (m). */
const UNTEN = 2.15, LUFT = 0.025, /** Leitbake auf der Verkehrsinsel */ BAKE = 0.25;
/** Tafeln eines Masts: Beschriftung, Mitte über dem Boden, Maße; dazu die Höhe des Masts. */
export function tafeln(text: string): { tafeln: { art: string; text: string; y: number; w: number; h: number }[]; mast: number } {
  const l = text.split('|').map((t) => { const art = t.split(':')[0], [w, h] = tafelMass(art); return { art, text: t, y: 0, w, h }; }); let y = l.at(-1)!.art === 'bake' ? BAKE : UNTEN;
  for (const t of [...l].reverse()) { t.y = y + t.h / 2; y += t.h + LUFT; }
  return { tafeln: l, mast: y + 0.03 };
}
