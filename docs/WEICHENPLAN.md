# Plan: Gleiswechsel für S2 (zwei neue Weichenstraßen)

Stand 2026-12-16. Ausgangslage: S1 nutzt die Weiche im Block −7 (`laneAt` in `world/rail.ts`). Jede Linie hat genau einen Zug, Gleis 1 = S1, Gleis 2 = S2, Gleis 3 = RE3. Ein Verbindungsgleis (`CROSSOVERS`) liegt nur in einer Richtung (Westende `a`, Ostende `b`); die Fahrkurve muss dazu passen.

## Ergebnis der Untersuchung
- Zwei Linien konkurrieren nur, wenn ihre Gleise sich überlappen. Ohne Überlappung braucht es **keine Blocksicherung**, nur einen Test, dass die Gleisbereiche der Linien disjunkt sind.
- RE3 kann nicht sinnvoll wechseln: Gleis 3 ist ihr einziges Gleis ohne Gegenzug (Gleis 2 trägt S2 in beide Richtungen, Gleis 1 im Westen die S1). Jeder Wechsel führt auf ein belegtes Gleis. RE3 bleibt auf Gleis 3.
- S2 kann wechseln, weil Gleis 1 östlich des Hauptbahnhofs frei ist (S1 fährt dort nie).

## Betrieb (Rechtsverkehr für S2)
- Ostwärts: Hauptbahnhof (Gleis 2) → Messe (Gleis 2) → Ostbahnhof (Gleis 2), ohne Wechsel.
- Westwärts: Ostbahnhof (Gleis 2) → Weiche **N1** auf Gleis 1 → Messe auf Gleis 1 (anderer Bahnsteigrand) → Weiche **N2** zurück auf Gleis 2 → Hauptbahnhof (Gleis 2).
- Bahnsteige: Mittelbahnsteig Gleis 1 und 2 bedient beide Gleise, Wartende stehen dort schon heute.

## Neue Weichenstraßen (`CROSSOVERS` in `world/rail.ts`)
| Name | Block | a (West) | b (Ost) | t0..t1 | Zweck |
|---|---|---|---|---|---|
| N1 | 12 | 0 | 1 | 4..28 | westwärts Gleis 2 → Gleis 1 (x 748 bis 772), zwischen Messe und Ostbahnhof |
| N2 | 2 | 1 | 0 | 4..28 | westwärts Gleis 1 → Gleis 2 (x 128 bis 152), zwischen Hauptbahnhof und Messe |

Beide Blöcke haben keinen Bahnhof und noch keine Weichenstraße. Die Bahnsteig-Blöcke bleiben frei, Haltepunkte der Züge liegen außerhalb der Weichenbereiche (Messe x 458, Ostbahnhof x 892, Hauptbahnhof x −38; Zuglänge 45 m).
Hinweis zu den Gleisnummern im Code: Index 0 = Gleis 1, 1 = Gleis 2, 2 = Gleis 3.

## Umsetzung
1. `CROSSOVERS`: N1 und N2 eintragen. Der Bau (`carveRail`) zeichnet Gleisstück, Antrieb und Signal schon allgemein; Mastplätze bei t = 8/32 und 20/44 prüfen.
2. `laneAt(track, x, dir)`: für `track === 1` nur `dir < 0` über N1 und N2 (Kette: Ostbahnhof Gleis 2 → N1 → Gleis 1 → N2 → Gleis 2). `dir` ist `routeDir` aus `TrainSystem` (wechselt erst, wenn der Zug rollt). Die Kurve muss die Orientierung der Verbindungsgleise einhalten (Westende `a`, Ostende `b`).
3. `laneTrack` ist schon richtungsabhängig; Tafeln und Signale (`stationFixtures.ts`) folgen automatisch. Prüfen, dass die Zeile von S2 „Gleis 1“ bzw. „Gleis 2“ je Richtung zeigt.
4. Fahrgäste (`trains/passengers.ts`) und Ein-/Aussteigen (`ridingWiring.ts`: `platformZ(car.track)`): Mittelbahnsteig, keine Änderung erwartet; im Browser prüfen.
5. Tests: (a) Gleisbereiche aller drei Linien über alle x disjunkt außer am gleichen Bahnhofsgleis, (b) Stetigkeit der Kurve (max. Seitenversatz je 0,5 m), (c) Kurve liegt auf den Schienen von N1/N2 (Westende `a`, Ostende `b`), (d) Haltepunkte außerhalb der Weichenbereiche.
6. Browser: 30 000 Schritte Simulation (Seitenversatz je Schritt, keine Seitenfehler), Fotos von N1 und N2 mit Zug darauf, Mitfahrt S2 westwärts mit Aussteigen in Messe.
7. `CLAUDE.md` (Abschnitt „Linien der Hauptbahn“) ergänzen.

## Risiken
- Die Gleisbereiche der Linien sind sonst frei; Einsatzfahrzeuge und Bahnübergänge nutzen `railState.parts[track]` mit den Wagenpositionen, das stimmt auch bei wechselndem z.
- Spieler im Zugführer-Modus (`manual`): fährt S2 selbst; er muss die Lage ebenfalls aus `laneAt` bekommen (gleiche Routine in `placeCars`, sollte automatisch passen).
- Optional später: RE3 mit Überholgleis, falls zusätzliche Weichenstraßen und eine Blocksicherung gewünscht sind (nicht Teil dieses Plans).
