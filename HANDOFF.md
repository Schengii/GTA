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
- Hubschrauber: Trage rollt am Krankenhaus jetzt aus dem Heck (`startUnload`/`moveBed`, zwei Sanitäter schieben sie; nur Typen und Test geprüft, nicht im Browser angesehen); Anflug nur in Test und Browser-Skript geprüft, nicht über einen echten Unfall.
- Zeitablauf einer Mission kostet jetzt 5 % der Prämie (`updateMissions` in `main.ts`, Test `e2e/gefaengnis-bus.e2e.ts`); Tod bricht weiter ohne Strafe ab.
- Ton nie geprüft (braucht echten Tastendruck). Busbahnhof und Gefängnis-Ausbruch haben jetzt einen Browsertest. R3/R5 enden bewusst an Ring Süd/Nord und kommen über den Ring in die Stadt; eine Führung durch Stadtchunks wurde nicht gebaut (Stadt-Dreiecke ~500k von 510k Budget, Stützen räumen dort nicht, siehe `railLines.test.ts`).

- Bahn-Feinschliff umgesetzt (Uhr mit Zifferblatt, kurze Halte fern vom Spieler, Nachtlicht, Fensterblick mit V). Zweiter Zug auf R2/R3/R5 bewusst nicht gebaut: jede Linie hat ein Gleis, zwei Züge führen durch einander. Fensterblick zeigt nur das Fensterband (Innenraum fehlt), Frontlicht-Strahl nachts nicht umgesetzt.

- Fernverkehr Phase 1 fertig: R1 fährt ab Hauptbahnhof (Gleis 3) über Messe und Ostbahnhof direkt zum Flughafen; RE3 ist entfallen. Phase 2 offen: R2 (Militärbasis, Dünen), R3 (Strand), R5 (Nordberge) und R4 (Stadtflughafen, Westen) ebenfalls ab Hbf. Hürde: mehrere Linien auf Gleis 3 (Blockstellen oder zweites Gleis für die Gegenrichtung, Gleis 1 ist durch S2 westwärts belegt). Abfahrtstafeln im Hbf zeigen R1 noch nicht.

## Nächster Schritt
- Billing bei GitHub klären, danach CI auf PR #152 neu starten und Fehler beheben (`.github/`).
- Optional: RE3 mit Überholgleis (`src/world/rail.ts` `CROSSOVERS`, Blocksicherung in `src/trains/train.ts`).
