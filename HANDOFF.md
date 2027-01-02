# HANDOFF (Stand 2027-01-02)

## Ziel
Bonn zu einem realistischeren „GTA in Deutschland“ ausbauen. Reihenfolge: Restmängel, Verkehrsrecht und Ordnungsamt, Passanten mit Stimme, Winterdienst, Feste im Jahreslauf, Fahrkartenkontrolle; weitere Ideen: Radwege und E-Scooter, Autobahn, Elektroautos.

## Erledigt
- In `main`: Restmängel (Renngegner, A 59, drei Brückenköpfe), Punkte in Flensburg, Unfallflucht, Ordnungsamt, Verwahrplatz.
- Ebenfalls in `main`: Passanten mit Stimme (`src/bonn/stimmen.ts`, `sprueche.ts`) und Winterdienst (`src/bonn/winterdienst.ts`, `raeumkarte.ts`, Wagen in `scripts/blender/bonn_einsatz.py`).
- Typen, 2512 Tests und Build grün (Start 825,8 von 900 kB), 46 von 47 Bonner Browserszenarien grün; die Szenarien außerhalb Bonns liefen nicht.
- Obsidian-Ablage für alle Etappen nachgetragen.
- In `main`: ebene Wege am Rhein, erweiterter Funk (`src/bonn/funklage.ts`) mit Stimme.
- In `main`: Euro statt Dollar, Bonner Ziele in Navi und Taxi, Kartenlegende je Stadt (`src/ui/mapLegend.ts`).
- In `main`: Deckung, Klettern, Sichtlinie und Schüsse der Polizei auf Bonner Bodenhöhe.
- In `main`: Polizei und Missionsgegner klettern und gehen in Deckung.
- Branch `feat/fahrkarten` (nicht in `main`): Fahrkartenkontrolle in Bus und Bahn.

## Entscheidungen
- 60 € und 63 € (Deutschlandticket) nach Stand 2026 aus dem Gedächtnis, nicht nachgeschlagen; Geldstrafe (300 €), Häufigkeit (16 % je Abfahrt) und Gültigkeit der Fahrscheine sind angenommen.
- Rotlicht zählt nur vor einer Streife: Für Bonn ist kein fester Rotlichtblitzer belegt.
- Passanten sprechen rheinische Umgangssprache, kein Bönnsch (keine lesbare Quelle); bei laufendem Radio nur Text.
- Räumstufen nach bonnorange; Farbe und Aufbau des Räumfahrzeugs, Abschleppkosten und genaue Lage des Verwahrplatzes sind angenommen.

## Offene Punkte
- Kopfgeld-Ziele, das FBI der alten Stadt und die Gegner der Zufallsereignisse nutzen Deckung und Klettern noch nicht. Gegner decken sich nur hinter Niedrigem, nicht an Hausecken. An Nischen in der Fassade endet das Entlanggehen.
- CI auf `main` war zuletzt rot durch `e2e/bonntreiben.e2e.ts` (Zeuge ruft beim Einbruch die Polizei); Korrektur `a28c9c90` ist mitgemergt, Ergebnis prüfen. `e2e/bonnwerktag.e2e.ts:12` bestand dort erst im zweiten Versuch, Ursache offen.
- Klang von Passanten- und Funkstimmen nicht angehört; am Rhein noch 150 Stellen über 30 % quer (`scripts/bonn/ufermessen.mjs`); Abschleppen ist nicht zu sehen; A 59 mit leichten dunklen Flecken; Krankenhauszufahrten und einzelne Buslinien ohne eigene Räumstufe.
- `AGENTS.md` (Codex-Fassung von `CLAUDE.md`) um die neuen Module ergänzen.
- Die Spurprüfung (`sperren.mjs`) meldet drei alte Hindernisse (Rampen A 562 und Nordbrücke: Schutzplanke in der Spur, Am Boeselagerhof: Hauskante). Sperren an diesen Stellen trennen das Netz zu stark (`traffic.test.ts`), deshalb nicht übernommen.
- Ältere offene Punkte: `docs/VERBESSERUNGEN-BONN.md`; Nagelband (Streifenwagen erscheint ohne Anfahrt, Wurf beim Abbiegen daneben) in `src/npc/spikeCrew.ts`.

## Nächster Schritt
CI-Lauf auf `main` prüfen. Dann auf neuem Branch die Feste im Jahreslauf: Termine belegen, Aufbau nach dem Muster von `src/bonn/weihnachtsplan.ts` und `src/bonn/alltag.ts`.
