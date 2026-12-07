/**
 * Zielzeilen oben im Bild (rein): Läuft ein Story- oder Nebenauftrag, steht nur dessen Ziel da; das Angebot einer
 * Zufallsmission (gelber Marker) erscheint dann erst in der Nähe. Ohne Auftrag bleibt das Angebot immer sichtbar.
 * Die Minikarte zeigt den gelben Marker unabhängig davon.
 */

/** Ab dieser Entfernung (m) tritt das Missionsangebot hinter das Story-Ziel zurück. */
export const OFFER_HUD_NEAR = 250;

export function showOfferLine(storyGoalShown: boolean, offerDist: number): boolean {
  return !storyGoalShown || offerDist <= OFFER_HUD_NEAR;
}
