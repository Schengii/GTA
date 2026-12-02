# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02: 584 Einheitstests (`npm test`), 30 Browser-Szenarien (`npm run e2e`), Typcheck sauber. Wunschliste `docs/GTA Spielverbesserungen.txt` (Punkte 1 bis 33) ist umgesetzt.

## Erledigt
- Überfälle als Abläufe (`gameplay/holdup.ts`): Laden (Hände hoch, Kasse leeren, stiller Alarm), Marktstand, Geld-/Schmucktransporter (Besatzung steigt aus, Heck aufbrechen, 7 Beutesäcke, Wachmann schießt sichtbar).
- Polizeiwache begehbar (`kind: 'police'`): Menü Verwarngeld, Sich stellen, Weste; ab 4 Sternen gesperrt; Waffe ziehen löst Alarm aus, Beamter schießt (`gameplay/lockups.ts`).
- Marktstände mit Händlern und Kunden; Garage und eigenes Zuhause als Versteck bis 4 Sterne (`canHideIn` in `main.ts`).
- Bautrupp (`traffic/repairCrew.ts`) richtet umgefahrene Laternen/Ampeln auf; gelbe Warnleuchten am Abschleppwagen (`addAmber`).
- Festnahme am Steuer zieht den Fahrer heraus; Streifenwagen je Stern gesenkt (`COPS_BY_STARS` in `npc/police.ts`).
- Einsatzfahrten (`traffic/autodrive.ts`, `rescue.ts`): Wagen drehen beim Start, fahren Zwischenpunkte durch, festgefahrene werden versetzt; Feuerwehr 13 bis 55 s statt 30 bis 97 s.
- Neue Browsertests `e2e/ueberfaelle.e2e.ts`; Ton für Abschleppen und Löschstrahl (`audio/sfx.ts`); Scheinwerferkegel nachts am Spielerauto.

## Entscheidungen
- Beute Transporter: 40 % sofort, 60 % in den Säcken; Überfall bricht über 70 m Abstand ab.
- Wachmann im Geldtransporter schießt (55 % Treffer, 12 Schaden), Schmucktransporter ohne Wachmann.
- Polizeiwache bei 1 bis 3 Sternen offen (zum Stellen), bei 4 und mehr gesperrt.
- `dynamic import` einer Spezifikation im Browsertest liefert eine andere Modulinstanz: Specs über `__game` (`BANKVAN_SPEC`, `JEWELVAN_SPEC`) nutzen.
- Änderungen per Node-Skript in der Scratchpad-Datei, nicht per Shell-Heredoc mit Backticks.

## Offene Punkte
- Ton nur von Hand prüfbar (Sirenen, Türen, Winde, Löschstrahl, Hammerschläge).
- Leistung auf schwacher Hardware ungetestet (Stand 2026-12-02: Zentrum 238k, Stadtrand 325k, Wüste 86k Dreiecke).
- Feuerwehr: Median 16 bis 17 s, höchstens 42 s, aber in 8 % der Läufe Sprung (Ziel 3 % nicht erreicht, Versuche in `PLAN.md`, „N5 Nacharbeit“).
- Zeugen und Beamte reagieren auf Transporter- und Stand-Überfälle (Stand 2026-12-02), beim Laden-Überfall im Innenraum nur der stille Alarm; Tür der Polizeiwache nur flüchtig von außen gesehen.

## Nächster Schritt
Stand vom 2026-12-02 ist über PR #3 in `main` (dazu die Update-PRs #1 und #2). Controller-Steuerung ist ebenfalls in `main`, aber mit keinem echten Controller geprüft; neue Arbeit auf einem eigenen Branch. Spieltest durch dich (Zeugenanruf, 2 Sterne beim Transporter, Aufploppen beim schnellen Drehen, Ton), danach Kandidaten: Tastenbelegung in Hilfe und Startmenü, Folgen draußen nach dem Ladenüberfall.
