# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (Stadt, Wildnis, Fahrzeuge, Polizei, Story, Zug, Flugzeuge). `npm run dev` (Port 5173). Stand: 404 Einheitentests (`npm test`), 16 Browser-Szenarien (`npm run e2e`, Playwright, Port 5199), Build sauber. Letzter Commit `838e68b`. Plan und Berichte im Vault: `01 Projects/Eigenes GTA/Testbericht und Verbesserungsplan 2026-11-30.md`.

## Erledigt
- Balance: Polizeischaden 10 (Fahndung bei schwerer Tat tödlich, Tod nach 40 bis 65 s).
- Speicherleck behoben (`render/autoDispose.ts`: `ownGeometry()` markieren, `scene.remove` gibt frei). Fehler behoben: eigener Wagen verschwand nach 350 m (`boardVehicle` in `main.ts`).
- `main.ts` aufgeteilt (etwa 2.400 Zeilen): `ui/weaponMenu.ts`, `ui/placeLabel.ts`, `ui/shopContext.ts`, `ui/statRows.ts`, `gameplay/lockups.ts` (Gefängnis, Bankalarm).
- Fünf Missionsarten (`gameplay/missions.ts`), Kartencluster (`thinGlyphs` in `ui/minimap.ts`), Bereitschaftswagen an Feuer- und Rettungswachen, defekter Spielstand wird gesichert (`gta-save-v1-defekt`).
- Handy (Taste P): `gameplay/phone.ts`, `ui/phone.ts`, `traffic/dispatch.ts`, Verdrahtung `phoneEnv` und `dispatch` in `main.ts`. Notruf (Streife, Rettungswagen 75 $, Feuerwehr), Taxi-Schnellreise, Wagen holen 50 $, Bank, Navi. Im Gefängnis einkassiert.

## Entscheidungen
- Einsatzwagen nur in Stadt-Chunks (`dispatchableAt`), robust (`MIN_HP`), Notbremse bis 3 mal (`relocate`), warten 45 s auf den Spieler.
- Eigene Wagen nie `disposable`. Wachmann bleibt per V ausschaltbar (Schießen in Innenräumen gesperrt).
- Python fehlt; Änderungen per Node-Skript, Dateien teils CRLF. In Skripten `String.replace` mit Funktion nutzen (`$'` im Text).
- Beobachtungsskripte ohne Prüfung: `e2e/perf.e2e.ts`, `e2e/leak.e2e.ts`, `e2e/handy-beobachtung.e2e.ts`.

## Offene Punkte
- Von Hand prüfen: Ton (Sirenen, Tür, Zapfsäule), Tür-Animation, Spielgefühl von Fahndung und Handy.
- Selbstheilung (etwa 4 Leben/s) macht den Rettungswagen billig; Gebühr oder Heilrate ggf. anpassen.
- Feuerwehr braucht 40 bis 90 s; keine Sanitäter-Figuren am Rettungswagen.
- Weiter verkleinern: `saveGame`, Story-Ausführung (`runStory`), Taxi in `main.ts`.

## Nächster Schritt
Spieltest durch dich (Handy, Fahndung, Notruf), danach Feinschliff. Ideen: SMS-Aufträge und Kontakte in `gameplay/phone.ts`, Sanitäter-Figuren in `traffic/dispatch.ts`.
