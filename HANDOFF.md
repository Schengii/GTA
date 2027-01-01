# HANDOFF (Stand 2027-01-01)

## Ziel
Bonn zu einem realistischeren „GTA in Deutschland“ ausbauen. Reihenfolge: Restmängel, Verkehrsrecht und Ordnungsamt, Passanten mit Stimme, Winterdienst, Feste im Jahreslauf, Fahrkartenkontrolle; weitere Ideen: Radwege und E-Scooter, Autobahn, Elektroautos.

## Erledigt
- In `main`: Restmängel (Renngegner, A 59, drei Brückenköpfe), Punkte in Flensburg, Unfallflucht, Ordnungsamt, Verwahrplatz.
- Ebenfalls in `main`: Passanten mit Stimme (`src/bonn/stimmen.ts`, `sprueche.ts`) und Winterdienst (`src/bonn/winterdienst.ts`, `raeumkarte.ts`, Wagen in `scripts/blender/bonn_einsatz.py`).
- `npm run check` grün (2506 Tests, Start 825,5 von 900 kB), betroffene Bonner Browsertests grün; die ganze E2E-Reihe lief lokal nicht.
- Obsidian-Ablage für alle Etappen nachgetragen.

## Entscheidungen
- Rotlicht zählt nur vor einer Streife: Für Bonn ist kein fester Rotlichtblitzer belegt.
- Passanten sprechen rheinische Umgangssprache, kein Bönnsch (keine lesbare Quelle); bei laufendem Radio nur Text.
- Räumstufen nach bonnorange; Farbe und Aufbau des Räumfahrzeugs, Abschleppkosten und genaue Lage des Verwahrplatzes sind angenommen.

## Offene Punkte
- CI auf `main` war zuletzt rot durch `e2e/bonntreiben.e2e.ts` (Zeuge ruft beim Einbruch die Polizei); Korrektur `a28c9c90` ist mitgemergt, Ergebnis prüfen. `e2e/bonnwerktag.e2e.ts:12` bestand dort erst im zweiten Versuch, Ursache offen.
- Klang der Passantenstimmen nicht angehört; Abschleppen ist nicht zu sehen; A 59 mit leichten dunklen Flecken; Krankenhauszufahrten und einzelne Buslinien ohne eigene Räumstufe.
- `AGENTS.md` (Codex-Fassung von `CLAUDE.md`) um die neuen Module ergänzen.
- Ältere offene Punkte: `docs/VERBESSERUNGEN-BONN.md`; Nagelband (Streifenwagen erscheint ohne Anfahrt, Wurf beim Abbiegen daneben) in `src/npc/spikeCrew.ts`.

## Nächster Schritt
CI-Lauf auf `main` prüfen. Dann auf neuem Branch die Feste im Jahreslauf: Termine belegen, Aufbau nach dem Muster von `src/bonn/weihnachtsplan.ts` und `src/bonn/alltag.ts`.
