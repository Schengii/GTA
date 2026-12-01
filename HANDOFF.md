# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (Stadt, Wildnis, Fahrzeuge, Polizei, Militär, Story, Zug, Flugzeuge). `npm run dev` (Port 5173). 377 Tests grün (`npm test`), 6 Browser-Szenarien (`npm run e2e`, Playwright mit installiertem Chrome, eigener Server auf Port 5199), Build sauber. Plan und Berichte: Vault `01 Projects/Eigenes GTA/Testbericht und Verbesserungsplan 2026-11-30.md`.

## Erledigt (alle vier Stufen des Plans)
- Stufe 1 und 2: Fehler A1 bis A8, Innenraum-Kamera, Kartenzoom, Militärsperre, Tankstelle, Bank-Innenraum.
- Stufe 3: Einsatzfahrzeuge starten an der nächsten Wache (höchstens 170 m, sonst zufällig 70 bis 100 m), Beamte zielen etwas genauer, Benzinkanister (Kiosk, $25) und Pannenhilfe ($80) auf Taste K, Kanister im Spielstand.
- Stufe 4: Gefängnisaufenthalt (`startJail` in `main.ts`, Zelle, Haftzeit 25 s + 12 s je Stern, F = Ausbruch 30 %), sichtbare Ladentüren (`chunkManager.ts`) mit aufschwingender Tür beim Betreten, Hotels (`HOTEL_LOTS`, Zimmer $60, Suite $150), Feuer- und Rettungswachen (`FIRE_LOTS`, `EMS_LOTS`), Bankraub am Schalter mit Alarm und Wachmann (`updateBankAlarm`), Ton (Sirenen je Fahrzeug `Sfx.setSirens`, Tür, Zapfsäule), Playwright-Szenarien in `e2e/`.
- Testlauf aller Stufen: 8 Fehler behoben (u. a. `wanted.atLeast` erwartet Hitze, nicht Sterne: 3 Sterne = 15, 2 Sterne = 8), Bäume vor Ladentüren entfernt.

## Entscheidungen
- Neue Inhalte auf festen Grundstücken (`BANK_LOTS`, `FUEL_LOTS`, `HOTEL_LOTS`, `FIRE_LOTS`, `EMS_LOTS` in `world/city.ts`), Stadt bleibt gleich. Test `lots.test.ts` prüft, dass alle erzeugt werden (Block 3,-1 liefert keine Grundstücke).
- Straßensperren entstehen nur vor dem fahrenden Spieler, zu Fuß gibt es keine (gewollt).
- Schwere Tat (`Wanted.lethal`): keine Festnahme, scharfe Schüsse; Diebstahl: nur Festnahme mit Kaution.
- Python fehlt; Änderungen per Node-Skript, Dateien teils CRLF. Heredocs mit Sonderzeichen scheitern teils, dann Skript per Write-Tool ablegen. Vite lädt die Seite nach jeder Dateiänderung neu (Test danach neu starten).

## Offene Punkte
- Nicht von Hand gespielt: Balance Fahndung (Beamte), Spritverbrauch, Preise, Level, Fluggefühl, Ton (nur per Test), Optik der Tür-Animation.
- Wachmann ist unverwundbar, Tresor nur Kulisse; Wachen außen nur Kulisse (keine geparkten Fahrzeuge); Kartencluster, Zapfsäulenschlauch, Schalterfenster, Sanitäter-Trage, Wasserschlauch, sichtbarer Patient.
- Wände der Wachen wirken grau, Hotel innen sehr rosa.
- `patrol.test.ts` (Militär) ist zufallsabhängig und schlug einmal im Gesamtlauf fehl.
- `main.ts` hat über 2.300 Zeilen. Mein Browsertest hat den lokalen Spielstand verändert (Umschalt+N setzt zurück).

## Nächster Schritt
Spieltest durch dich (Fahndung, Wachmann, Gefängnis, Ton), danach Feinschliff nach deinen Eindrücken.

## Verbesserungsrunde 2026-12-01
- Erledigt: Polizeischaden 10 (Fahndung tödlich), Speicherleck behoben (`render/autoDispose.ts`: eigene Geometrien mit `ownGeometry` markieren, `scene.remove` gibt sie frei; neue Meshes mit eigener Geometrie ebenso markieren), Waffenmenü und Ortsanzeige aus `main.ts` ausgelagert, defekter Spielstand wird gesichert, fünf Missionsarten, E2E-Szenarien Fahndung, Speicher, Mission, Messung (`e2e/perf.e2e.ts`).
- Offen: `main.ts` hat weiter etwa 2.500 Zeilen (nächste Kandidaten: Gefängnis, Bankalarm, Ladenmenü-Käufe). Geparkte Streifenwagen an Wachen, Kartencluster, Tür-Animation und Ton von Hand prüfen.

## Folgerunde (main.ts, offene Punkte)
- main.ts jetzt etwa 2.400 Zeilen: Gefängnis, Bankalarm, Kaufkontext, Statistikzeilen ausgelagert (siehe CLAUDE.md). Nächste Kandidaten: `saveGame`, Story-Ausführung (`runStory`), Taxi.
- Neu: Kartencluster (`thinGlyphs` in `ui/minimap.ts`), Bereitschaftswagen an Feuer-/Rettungswachen (Streifenwagen standen schon an den Wachen).
- Weiter von Hand prüfen: Ton (Sirenen, Tür, Zapfsäule), Tür-Animation, Spielgefühl der Fahndung.

## Handy (neu)
- Taste P: Notruf (Polizei, Rettungswagen, Feuerwehr), Taxi zur Markierung, Wagen holen, Bank, Navi. Code: `gameplay/phone.ts`, `ui/phone.ts`, `traffic/dispatch.ts`, Verdrahtung in `main.ts` (`phoneEnv`, `dispatch`).
- Ideen für später: Nachrichten und Aufträge per SMS, Kontakte (Taxifahrer, Waffenhändler), Lieferdienst, Wecker, Sprachanruf-Ton.
