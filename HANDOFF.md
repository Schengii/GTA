# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (Stadt, Wildnis, Fahrzeuge, Polizei, Militär, Story, Zug, Flugzeuge). Lokal committet (Stand `340c2f8`), nichts gepusht. `npm run dev` (Port 5173, bei laufender Instanz 5174).

## Erledigt
Alle neun Punkte aus "GTA Spielverbesserungen.txt", 270 Tests grün, Build sauber:
- Zuhause: Leuchtmast und Haus-Symbol auf der Karte (`ui/minimap.ts`). Waffenmenü Tab, Schuss auf das Fadenkreuz (`main.ts`).
- Autobahn A1, z = 241, 6 km je Richtung (`world/terrain.ts` HW_*, `world/highway.ts`, `traffic/countryTraffic.ts`).
- Überführungen an ca. 9 % der Kreuzungen (`world/overpass.ts`, `addOverpass` in `world/civic.ts`, `npc/bridgeWalkers.ts`).
- Polizeiwachen mit parkenden Streifenwagen (`city.ts`, `npc/police.ts`). Wandgleiten (`vehicles/vehicle.ts`).
- Krankenhaus, Gefängnis, Schulen, Büroparks, Märkte, Gärten, Mini-Kreisverkehre (`world/civic.ts`).
- Flughafen mit flugfähigen Maschinen und Kulissenverkehr (`world/airport.ts`, `vehicles/aircraft.ts`, `traffic/airTraffic.ts`).
- Militärbasis mit Wachen, ab 5 Sternen Panzer, Infanterie, Hubschrauber (`world/military.ts`, `npc/police.ts`).
- Betretbar: Krankenhaus, Gefängnis, Kommando, Terminal (`gameplay/shops.ts` SERVICE_KINDS, `world/interior.ts`).

- Punkt 10: Immobilienmakler (`addRealtor` in `world/civic.ts`, fester Platz `REALTOR_LOT` bei Block 2/1, dazu zufällig; Shop `realtor` in `gameplay/shops.ts`, `REALTOR_STOCK`). Kauf auch weiter an der Haustür.
- Punkt 11: Stadtfluss (`world/river.ts`, Blockspalte 6, j -9..9): flaches Wasser zwischen Kaimauern (Hindernisse), Querstraßen = Brücken, Bahn quert auf dem Damm, Karte zeigt ihn blau. Einstiege (Stufen) in der Kaimauer je Ufer; im Fluss wird geschwommen (langsam, nach 30 s ans Ufer gespült), Fahrzeuge sinken.

- Flughafen: Tower (Wetter, Tageszeit) und Hangar (Maschinen zurückholen) betretbar (`tower`/`hangar` in `gameplay/shops.ts`, Türen in `world/airport.ts`). Landebahn bleibt 332 m: das Gelände liegt zwischen vier Landstraßen, Verlängern hieße Gelände und Straßen verlegen.

- Passanten auf Überführungen: `npc/pedBridge.ts` (Plan, Position) + `pedestrians.ts` (Ped.bridge): am Rampenende steigen Fußgänger mit 50 % auf, überqueren die Brücke und gehen im Raster weiter. Die Kulissen-Brückengänger (`bridgeWalkers.ts`) laufen zusätzlich.
- Kaserne (mittleres Gebäude der Basis): betretbar auch bei Fahndung, Kantine, Pritsche (Morgen, volle Gesundheit), Dienstbefehl (-1 Stern). Kaserne 1 = Waffenkammer (`armory`), 3 = Lazarett (`infirmary`), beide wie Kaserne 2 auch bei Fahndung offen.

- Story: Hauptgeschichte hat jetzt 12 Kapitel (8 Maklerin, 9 Fluss, 10 Abflug, 11 Kaserne, 12 Fracht); ENDE-Text steht im letzten Kapitel. Neue Zieltypen `enter` (Ladenart), `fly`, `altitude`, `goto` mit `flying`; Ziele dürfen Weltpunkte `{x,z}` sein (`Pt`). Ladentüren der enter-Ziele prüft `storyPlaces.test.ts`.

- Fußgängerbrücken mit Treppen (`world/footbridge.ts`, ca. 6 % der Straßen, Blockspalte-links): Höhe über `footbridgeHeight` in `groundHeight`, Passanten steigen über `pedBridge.ts` (kind 'foot') auf. Verkehrsflugzeuge (`airTraffic.hit/groundHazard`) prallen mit dem Spieler-Flugzeug zusammen und erfassen Fußgänger/Fahrzeuge auf der Piste. Streifenwagen weichen in der Stadt Häusern und Sperrwagen mit Vorausschau aus (`pickHeading` mit Prüfpunkten, `nearCars`).

- Fluggefühl (`vehicles/aircraft.ts`): Start ca. 80 m statt 59, Gas 0,4/s, Beschleunigung 6 m/s², Steigen kostet Fahrt (Zielfahrt minus sin(Nase)·38) und Sturzflug bringt Fahrt, max. Steigen ca. 16 m/s, Segelflug ohne Gas sinkt ca. 7 m/s. Militär: Armee-Hubschrauber `ARMY_HELI_CD`/`ARMY_HELI_DAMAGE` (1,0 bis 1,9 s, 1,4-facher Schaden), Panzer `TANK_CD` (4,5 bis 6,5 s). Nicht von Hand durchgespielt, nur Simulation und Messläufe mit hoher Streuung.

- Optimierungen: Kollisionsraster in `chunkManager.ts` (`collidersAround`, 16-m-Zellen; pushOutCircle von 0,115 auf 0,0004 ms), ein Chunk pro Frame nächster zuerst, `distToCity`/`isCityChunk` gecacht (`terrain.ts`, terrainHeight 10 auf 1,3 µs). Spielschritt in der Stadt ca. 5,4 auf 1,3 ms. Zum Messen: Unterobjekte in `__game` (traffic, police, ...) von außen mit `performance.now()` umhüllen.

- Zeichenlast: Fahrzeuge fassen feste Karosserieteile pro Material zu einem Mesh zusammen (`mergeStatic` in `vehicle.ts`, Geometrie je Fahrzeugart gecacht), Reifen und Nabe sind ein Mesh (`wheelWithHub`). Pro Auto ca. 12 statt 24 Draw-Calls (Szene mit 42 Fahrzeugen: 1046 auf 753 Calls). Messen im Browser: `__game.camera` und `renderer.render(scene, camera)` plus `gl.finish()`. Bike und Bus-Fahrgäste sind noch einzelne Meshes.

- Boote: `VEHICLE_SPECS.boat` (kind 'boat', `updateBoat` und Schaukeln in `sync` in `vehicle.ts`, `Vehicle.waterAt` = Gelände unter SEA_LEVEL-0,25 und kein Steg). Zwei Motorboote liegen am Pier (`main.ts` beim Fahrzeug-Start), Einsteigen mit F. Prüfpunkte nur Mitte und Bug in Fahrtrichtung. Der Stadtfluss ist wegen der Kaimauern nicht befahrbar.

## Entscheidungen
- Neue Inhalte nutzen koordinatenbasierte Hashes oder eigene Zufallsströme, die Stadt bleibt gleich.
- Autobahn, Basis, Flughafen ebnen das Gelände in `terrainHeight` ein; Brücken wirken über `groundHeight`.
- Browsertests über `window.__game` (nur DEV), `__game.ui.start()` im selben Aufruf. Python per Datei statt Heredoc, Dateien haben CRLF.

## Offene Punkte
- Von Hand testen: Fluggefühl, Militär-Balance, Autobahn im Hügelland (Westen), Überführungen.
- Landebahn nur 332 m; Kulissenflugzeuge ohne Kollision.
- Keine Treppen-Fußgängerbrücken, Passanten nutzen Überführungen nicht. Hallen, Kasernen und Tower ohne Zugang.
- Alt: (nichts Offenes aus der alten Liste).

## Nächster Schritt
Durchspielen und Werte anpassen in `src/vehicles/aircraft.ts`, `src/npc/police.ts`, `src/gameplay/shops.ts`; dann `src/main.ts` in Module aufteilen und `git push`.
