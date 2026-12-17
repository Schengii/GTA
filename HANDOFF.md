# Handoff (Stand 2026-12-16)

## Ziel
Browser-Spiel „Mein GTA“ (Vite, TypeScript, Three.js). Branch `feat/hangar-militaer`, Pull Request #152 gegen `main`.

## Erledigt
- Militärbasis außen und innen, Gleiszaun, Bahnsteig-Ausstattung, Fußgängerampel, Andreaskreuz an den Bahnübergängen.
- Hauptbahn: fünf Bahnhöfe, Linien S1/S2/RE3, Tafeln und Signale je Linie, Weichenstraßen. S1 wechselt über Block −7, S2 westwärts über Block 12 und 2 (`laneAt`/`laneTrack` in `src/world/rail.ts`, Plan `docs/WEICHENPLAN.md`).
- Regionallinien R1 bis R5 (Zubringer ab Ostbahnhof Ost und Westend West, Umsteigewege); R3 und R5 starten am Ostbahnhof Ost.
- Figuren (Knöchel, Schuhe, Knien), Leistung (Fernlicht tagsüber aus), Tests stabilisiert (`rescue.test.ts`, `human.test.ts`, `economy.test.ts`).
- Rettungshubschrauber landet mit dem Patienten auf dem Dachlandeplatz des Krankenhauses (`src/traffic/rescueHeli.ts`, Test `rescueHeli.test.ts`).
- Prüfungen: `npm run check` grün (1307 Tests, Start-Bundle 739,5 von 800 kB). E2E in Blöcken (`--workers=1`) grün. Spieltest Missionen, Polizei, Läden ohne Fehler.

## Entscheidungen
- RE3 wechselt kein Gleis: jede Umlenkung führte auf ein Gleis mit Gegenzug, eine Zugfolge-Sicherung gibt es nicht. Linien dürfen sich nie überlappen (Test in `src/trains/services.test.ts`).
- Verbindungsgleise liegen nur in einer Richtung (West `a`, Ost `b`); die Fahrkurve muss dazu passen.
- Neue große Systeme als nachgeladene Module, nur `import type` in `main.ts`.

## Offene Punkte
- GitHub-CI startet nicht: Zahlungsproblem im Konto (Billing & plans), kein Codefehler. PR #152 ist noch nicht gemergt.
- `perf`, `dauerlauf`, `leak`, `fahrzeug-anteil`, `messung-feuerwehr` laufen einzeln grün (2026-12-16). Basis zeigt im Headless-Lauf 35 bis 54 fps bei geringer Last (GPU-seitig, vermutlich Software-Rendering).
- Hubschrauber: Trage rollt am Krankenhaus aus dem Heck (`startUnload`/`moveBed`, zwei Sanitäter schieben sie; 2026-12-17 im Browser geprüft, Patient lag zuerst unter der Matratze, jetzt unter Decke auf `top`); Anflug nur in Test und Browser-Skript geprüft, nicht über einen echten Unfall.
- Zeitablauf einer Mission kostet jetzt 5 % der Prämie (`updateMissions` in `main.ts`, Test `e2e/gefaengnis-bus.e2e.ts`); Tod bricht weiter ohne Strafe ab.
- Ton nie geprüft (braucht echten Tastendruck). Busbahnhof und Gefängnis-Ausbruch haben jetzt einen Browsertest. R3/R5 enden bewusst an Ring Süd/Nord und kommen über den Ring in die Stadt; eine Führung durch Stadtchunks wurde nicht gebaut (Stadt-Dreiecke ~500k von 510k Budget, Stützen räumen dort nicht, siehe `railLines.test.ts`).

- Bahn-Feinschliff umgesetzt (Uhr mit Zifferblatt, kurze Halte fern vom Spieler, Nachtlicht, Fensterblick mit V). Zweiter Zug auf R2/R3/R5 bewusst nicht gebaut: jede Linie hat ein Gleis, zwei Züge führen durch einander. Fensterblick zeigt nur das Fensterband (Innenraum fehlt). Frontlicht-Strahl nachts ist umgesetzt (`trains/headBeam.ts`).

- Fernverkehr fertig (Phase 1 und 2): alle Regionallinien R1 bis R5 fahren direkt ab Hauptbahnhof (Gleis 3, R4 nach Westen) mit gemeinsamer Sperre und Fahrplan (`GroundLock`, siehe CLAUDE.md). Tafeln im Hbf und Schnellreise in Regionalzügen sind fertig. Fotoprüfung der Rampen bei Tag erledigt (2026-12-17, `scripts/region-bilder.mjs … zub`: Weichenfeld, Rampe und Hochbahn sauber, keine Seitenfehler).

- Blocksicherung der Hauptbahn (2026-12-17): `roomAhead`/`safeSpeed` in `train.ts`, Test `train.test.ts`. RE3 mit Überholgleis wäre damit möglich, ist aber nicht gebaut (Linien-Überlappungstest in `services.test.ts` gilt weiter).

- **2026-12-17 auf Wunsch:** Gleis 2 und 3 samt S2, RE3 und allen Regionallinien R1 bis R5 entfernt. Es bleiben Gleis 1 mit S1 über alle fünf Bahnhöfe, die Ringbahn und die Straßenbahn. Die Einträge zu Fernverkehr, Regionallinien und Weichen weiter oben sind damit überholt (siehe CLAUDE.md, Abschnitt Bahn).

## Nächster Schritt
- Billing bei GitHub klären, danach CI auf PR #152 neu starten und Fehler beheben (`.github/`).
- Optional: RE3 mit Überholgleis (`src/world/rail.ts` `CROSSOVERS`, Blocksicherung in `src/trains/train.ts`).
