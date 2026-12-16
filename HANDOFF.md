# HANDOFF (Stand 2026-12-15, Branch `feat/bahn-realismus`, PR #145)

## Ziel
Spiel „Mein GTA“ realistischer machen: Bahn/Bus/Tram, Einsatzdienste, Haltestellen, Fahrzeuge, Gefängnis.

## Erledigt
- Bahn/Bus/Tram: Ton, Bewegung, Türen, Tafeln, Signale, Blinker; KI-Figuren nutzen ÖPNV und Taxi.
- Feuerwehr: Löschtrupp mit Schlauch (`traffic/fireCrew.ts`), Fuhrpark (`vehicles/fireFleet.ts`, Leiter hebt sich), Einsatzleitwagen/Rüstwagen als Zweitfahrzeug.
- Rettungshubschrauber (`traffic/rescueHeli.ts`, Einbau in `traffic/rescue.ts`): ab 3 Verletzten (Großlage 2), Landeplatz wird abgesperrt, Trage, Abflug.
- Gebäudebrände/Tankstellen-Explosion (`gameplay/buildingFire.ts`), Abschlepper je Wrackart, Absperrung +15 s, Sonderkommando-SUV gepanzert.
- Haltestellen/Bahnsteige als Lazy-Modul `world/stopDecor.ts` mit Kollision (`ChunkManager.extraColliders`).
- Fahrzeugdetails in `vehicles/vehicle.ts` (Pkw, LKW, Roller, Motorrad, Boot, Wohnmobil), Nicken/Wanken in `sync()`.
- Gefängnis neu: Außen `addPrison` in `world/civic.ts`, innen `addPrisonRoom` in `world/interior.ts`, Boxen in `world/interiorLayout.ts`.
- Startbudget 800 kB (`scripts/bundle-size.mjs`), aktuell 702,3 kB.

## Entscheidungen
- Neue große Features als nachgeladene Module, nur `import type` in `main.ts`.
- Abfahrtszeiten an Haltestellen sind ein Takt nach Spielzeit, kein echter Fahrplan.
- Polizeiwache teilt Zellencode nicht mehr mit dem Gefängnis (eigener Zweig `prison`).

## Offene Punkte
- Nicht geprüft: Ton hörbar, Nicken/Wanken in Fahrt, Haltestellen am Busbahnhof, Gefängnis nachts und Ausbruch im Spielfluss.
- Hubschrauber liefert den Patienten jetzt auf dem Dachlandeplatz des Krankenhauses ab (`traffic/rescueHeli.ts`: `hover`, `pad`, `unload`, `rise`, `leave`; Patient wird nicht sichtbar getragen, 9 s Übergabe).
- `perf.e2e.ts` schlug einmal fehl, Wiederholung grün (Ursache offen). `human.test.ts` „Schrittlänge“ wackelt unter Last.
- Wachen neu (2026-12-16): Polizei außen (Portal, Flaggen, Sockelstreifen, Dach, Hubschrauberplatz bei der großen) und innen (`addPoliceRoom`); Feuerwache außen (Lamellentore, Schlauchturm, Mannschaftstür) und neu begehbar (`kind: 'fire'`, `addFireRoom`, Menü Erste Hilfe/Schutzanzug/Spende). Nicht geprüft: Rettungswache ohne Innenraum, Nachtansicht, Spielfluss mit Fahndung an der Feuerwachentür.
- Dev-Server (Port 5173) läuft noch; PR #145 nicht gemergt.

## Nächster Schritt
Offen: Rettungswache begehbar machen (analog `fire`), Ausstattung der Wachen nachts prüfen; Fotos mit `scripts/wachen-bilder.mjs <Ordner> <Port>`.
