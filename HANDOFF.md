# HANDOFF (Stand 2026-12-17, Branch feat/zug-ansagen)

## Ziel
Bahnnetz ausbauen und realistischer machen: ein Gleis für die S1, Ringbahn mit Abstecher in den Hauptbahnhof, bessere Grafik und Sicherheit.

## Erledigt
- Gleis 2/3, S2, RE3, R1–R5 entfernt; übrig: S1 (Gleis 1, fünf Bahnhöfe), Ringbahn, Straßenbahn.
- Ring-Abstecher: Rampe ab Ringbahn Ost auf Gleis 2 zum Hbf, Spitzkehre, Rückfahrt auf den Ring (`world/ringSpur.ts`, `trains/ringTrain.ts`, `clearRingSpur` in `wild.ts`).
- Karten: Abstecher orange in Minikarte und großer Karte, Legende ergänzt (`ui/minimap.ts`, `main.ts`).
- Schnellreise: „Hauptbahnhof Gleis 2 (Ringbahn)“, „Ringbahn Ost (Abzweig)“ (`world/travelSpots.ts`).
- Hbf: Gleis-2-Zeile auf der Tafel, Signale für Gleis 2 nur im Hbf, Mittelbahnsteig nur im Hbf (`world/stationFixtures.ts`, `world/rail.ts`).
- Hinderniserkennung: Züge bremsen vor Autos/Spieler im Fahrschlauch (`trains/obstacles.ts`, `watch` in `train.ts`/`ringTrain.ts`).
- Gleise frei von Bäumen/Möbeln (`carveRail`, `clearRailTrees`), Prellbock mit Warnlicht, Bettung/Bewuchs/Hektometersteine.
- `npm run check`, e2e `hauptbahnhof` und `bahnuebergang` grün. Letzter Commit `814ee4a`.

## Entscheidungen
- Gleis 2 existiert nur ab dem Hbf nach Osten und gehört allein der Ringbahn; im Westen bleibt ein Gleis.
- Der erste Ringzug fährt den Abstecher-Kurs, der Zwilling den reinen Ring und hält nie im Hbf.
- Details nur mit billigen Props (Dreiecksbudget der Stadt ist knapp, aktuell ca. 377k von 510k).

## Offene Punkte
- Gleisbett zwischen Ostbahnhof und Rampenfuß (x ca. 916–990) nicht auf Lücken geprüft.
- Nicht im Spiel angesehen: Signale nachts, Rampen, Ringbahnhof Ost mit Abzweig, Schnellreise-Landung.
- `bahnuebergang`: längste Schrankensperre 33 s statt 16 s (vermutlich wartende Züge vor Hindernissen), Grenze 90 s hält.
- Hinderniserkennung nur per Unit-Test und Browsertests mit Verkehr geprüft.
- Haltelinie vor dem Westübergang des Hbf liegt 9 m weiter zurück (rechnet mit zwei Gleisen).

## Nächster Schritt
Weitere Bahn-Optik: Signale und Schranken (`world/rail.ts`, `world/stationFixtures.ts`), Zugmodelle (`trains/train.ts`), Bahnhofsgrafiken. Danach `npm run check` und `npx playwright test e2e/hauptbahnhof.e2e.ts e2e/bahnuebergang.e2e.ts`.
