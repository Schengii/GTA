/** Regeln des Polizeihubschraubers (klein, im Start-Bundle; das Modell in `helicopter.ts` wird nachgeladen). */
/** Hubschrauber ab 4 Sternen, Beschuss bei 5. */
export const heliForStars = (stars: number) => stars >= 4;
export const HELI_FIRE_RANGE = 70;
/**
 * Höchsttempo bei der Verfolgung (m/s): 4 Sterne 65 km/h, 5 Sterne 76 km/h. Wer im Zickzack durch die Stadt flieht, kommt netto
 * auf rund 18 bis 23 m/s: bei 4 Sternen reicht das knapp, bei 5 Sternen braucht es schnelle gerade Strecken oder Deckung
 * (Tunnel, Überführung, Parkhaus). Vorher 30 m/s: der Hubschrauber blieb dauerhaft über dem Spieler.
 */
export const heliSpeedFor = (stars: number) => (stars >= 5 ? 21 : 18);
/** Bis zu dieser Entfernung (m) hält der Scheinwerfer die Fahndung am Laufen. */
export const HELI_HOLD = 100;
/** Sichtweite des Suchscheinwerfers (m). */
export const HELI_SIGHT = 200;
export const HELI_DAMAGE = 2.5;
