# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (Stadt, Wildnis, Fahrzeuge, Polizei, Militär, Story, Zug, Flugzeuge, Boote). `npm run dev` (Port 5173, oder 5174 bei laufendem Server). 354 Tests grün, Build sauber, alles gepusht bis `fe04cd3`.

## Erledigt
- Alle 11 Punkte aus "GTA Spielverbesserungen.txt", Landebahn auf 665 m (`world/airport.ts`, `world/terrain.ts` RUNWAY_EXT).
- Immobilien: 8 Stück mit eigenem Lager, Aufwertungen (Garage, Waffenschrank, Aufstockung, Einrichtung) in `gameplay/home.ts`, Wohnraum-Schmuck `homeDecor` in `world/interior.ts`, Menü in `ui/homeMenu.ts`.
- Werkstatt-Tuning (`gameplay/tuning.ts`), Fuhrpark aus Hangar: Flugzeuge, Hubschrauber, Boot (`gameplay/fleet.ts`, Position im Spielstand).
- Spieler-Level mit XP, Rabatt, Stufen-Vorteile (`gameplay/level.ts`, HUD in `index.html`).
- 13 Nebenaufträge, darunter Immobilien- und Boots-Auftrag (`gameplay/story.ts`).
- Optimierung: Chunk-Meshes verschmolzen, Nebelgrenze und Kleinteil-Stufe (`world/chunkManager.ts`), Bus-Fahrgäste ein Mesh (`vehicles/vehicle.ts`).

## Entscheidungen
- Neue Inhalte nutzen eigene Zufallsströme oder Koordinaten-Hashes, die Stadt bleibt gleich.
- Tuning ändert nur die eigene Spezifikation gekaufter Autos, nie geteilte Specs; Spielstand speichert "sport:2:1:1".
- Level-Rabatt gilt für Läden, Tuning, Fuhrpark, Aufwertungen, nicht für den Immobilienkaufpreis.
- Verschmolzene Chunk-Meshes sind nicht per Sichtfeld aussortiert (`frustumCulled = false`), dafür Distanzstufen.
- Python fehlt; Dateiänderungen per Node-Skript, Dateien teils CRLF. Der Shell-Check blockt manche Heredocs, dann Skript per Write-Tool ablegen.

## Offene Punkte
- Nicht von Hand gespielt: Fluggefühl, Militär-Balance, Level-Balance, Optik der Aufstockung von außen.
- Kleinteile jetzt bis 230 m (`DETAIL_REACH`); bei Rucklern auf 200 senken.
- Figuren-LOD: ab 40 m ein verschmolzenes Mesh (`Human.setFar`, steif, ohne Gesicht); Motorrad noch einzelne Meshes. Polizei parkt nach Fahndung an der Wache (`pickHome`/`parkCop`), Polizisten überfahrbar (`onRunOver`) – beides nicht von Hand getestet.
- Feuerwehr/Abschleppdienst (`traffic/rescue.ts`): Wracks in der Stadt brennen bis die Feuerwehr löscht, danach schleppt ein Abschleppwagen ab; Polizeiklau, Polizistenmord/-überfahren und Mord vor Polizei lösen sofort Fahndung aus (`Wanted.atLeast`).
- Tatort (`npc/investigation.ts`): Mord, Passanten- und Laden-Überfall melden `police.report`; Streifenwagen fährt mit Blaulicht hin, zwei Beamte ermitteln 25 s, dann Rückfahrt zur Wache. Zwischenanimationen (`startCine` in main.ts): Einsteigen (zur Fahrertür, hineinbeugen), Laden betreten/verlassen mit Überblendung.
- `main.ts` hat ca. 2030 Zeilen, weitere Aufteilung braucht einen gemeinsamen Spielzustand.
- Mein Browsertest hat den lokalen Spielstand verändert (Level 3, Fuhrpark, Aufwertungen); Umschalt+N setzt zurück.
- "GTA Spielverbesserungen.txt" ist unversioniert.

## Nächster Schritt
Durchspielen und Werte anpassen in `src/gameplay/level.ts`, `src/vehicles/aircraft.ts`, `src/npc/police.ts`; danach Figuren-Instancing in `src/npc/human.ts` oder `main.ts` aufteilen.

## Punkte 12 bis 18 (30.11.26, alle umgesetzt, im Browser per Skript getestet)
- 12 Karte: `ui/mapSymbols.ts` (Buchstaben-Abzeichen P, ✚, PH, G, S, M, ✈, B, $, €, T), Legende mit Symbolen. Hotels gibt es im Spiel nicht, deshalb kein H.
- 13 Streifen und Schweregrad: Streifenwagen im Verkehr (`isPatrol`, mehr an Banken/Wachen), `Wanted.lethal` (Mord, Schüsse auf Menschen, Angriff auf Polizisten) = scharfe Schüsse, sonst nur Festnahme mit Kaution (`menus.showBusted`) oder Gefängnis.
- 14 Rettungsdienst (`traffic/medics.ts`): Schwerverletzte (`Ped.injured`, meist durch Autos) bleiben liegen, Rettungswagen holt sie, Patient im Krankenhaus nur gegen Bestechung (Geld oder Munition) mitnehmbar, 300 m fahren = Trinkgeld. Einsatzfahrzeuge fahren über das Straßenraster (`traffic/autodrive.ts` driveRoute).
- 15 Reaktionen: `PedestrianManager.alarm` (Flucht), Helfer und Anrufer bei Opfern (`onWitness` -> `police.report`), `TrafficAI.yieldT` (Vorfahrt für Blaulicht), Brandherde als Hindernisse.
- 16 Banken (`BANK_LOTS`, vier feste Grundstücke), Geldautomaten (`ChunkData.atms`), `stats.bank` im Spielstand, Geldtransporter (`BANKVAN_SPEC`, Streife fährt hinterher, nach Beschuss ausraubbar).
- 17 Tankstellen (`FUEL_LOTS`, Kiosk `kind: 'kiosk'`, Zapfsäulen `pumps`), `Vehicle.fuel`, Tankbetrug beim Wegfahren ohne Zahlung. Eine der sechs Tankstellen (3,-1) wird nicht erzeugt (Grundstück belegt).
- 18 Militär ab 4 Sternen (gepanzerte SUVs, Infanterie, Militärsperren, Soldaten schießen härter), Verstecken (Tunnel, Parkhaus, Gebäude: `police.playerHidden`) lässt Hubschrauber und Fahndung schneller nachlassen.
- Nicht von Hand getestet: Optik von Bank, Tankstelle, Militärsperren, Balance der Fahndung, Spritverbrauch.
