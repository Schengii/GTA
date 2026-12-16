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
- Nicht gelaufen: `dauerlauf`, `messung-feuerwehr`, `fahrzeug-anteil`, `leak`, `perf` (E2E-Lauf auf einmal bricht bei wenig Arbeitsspeicher ab).
- Hubschrauber: Trage rollt am Krankenhaus jetzt aus dem Heck (`startUnload`/`moveBed`, nur Typen und Test geprüft, nicht im Browser angesehen; Medics fehlen noch); Anflug nur in Test und Browser-Skript geprüft, nicht über einen echten Unfall.
- Zeitablauf einer Mission kostet jetzt 5 % der Prämie (`updateMissions` in `main.ts`, Test `e2e/gefaengnis-bus.e2e.ts`); Tod bricht weiter ohne Strafe ab.
- Ton nie geprüft (braucht echten Tastendruck). Busbahnhof und Gefängnis-Ausbruch haben jetzt einen Browsertest. R3/R5 enden bewusst an Ring Süd/Nord und kommen über den Ring in die Stadt; eine Führung durch Stadtchunks wurde nicht gebaut (Stadt-Dreiecke ~500k von 510k Budget, Stützen räumen dort nicht, siehe `railLines.test.ts`).

## Nächster Schritt
- Billing bei GitHub klären, danach CI auf PR #152 neu starten und Fehler beheben (`.github/`).
- `perf.e2e.ts` und `dauerlauf.e2e.ts` einzeln laufen lassen (`e2e/`), Budgets bei Bedarf nachziehen.
- Optional: RE3 mit Überholgleis (`src/world/rail.ts` `CROSSOVERS`, Blocksicherung in `src/trains/train.ts`).
