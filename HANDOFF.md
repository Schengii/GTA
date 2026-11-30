# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (Stadt, Wildnis, Fahrzeuge, Polizei, Militär, Story, Zug, Flugzeuge). Alles lokal committet (letzter Stand `1f2bcc5`), nichts gepusht. Dev-Server: `npm run dev` (Port 5173, bei laufender Instanz 5174).

## Erledigt (Liste "GTA Spielverbesserungen.txt", alle neun Punkte)
- **1 Zuhause:** grüner Leuchtmast auf dem Dach, Haus-Symbol auf Minikarte und großer Karte (`ui/minimap.ts`, `MapDot.icon`).
- **2 Waffen:** Waffenmenü mit Tab (`#wmenu` in `index.html`, `main.ts`), zu Fuß schießt man auf den Kamerastrahl (Fadenkreuz), weniger Streuung und größerer Zielassistent beim Zielen.
- **3 Autobahn A1** (`world/terrain.ts` HW_*, `world/highway.ts`, Shader in `render/materials.ts`, Verkehr in `traffic/countryTraffic.ts`): Ost-West z = 241, 6 km je Richtung, zwei Spuren je Richtung, Leitplanken mit Kollision, Schilderbrücken, Anschlussstellen als Einmündungen an den Landstraßen.
- **4 Brücken** (`world/overpass.ts`, `addOverpass` in `world/civic.ts`, `groundHeight` in `city.ts`): an ca. 9 % der Kreuzungen steigt eine Hauptstraße über die Nebenstraße (nie j 2-6, nie in der Mitte). KI-Verkehr fährt darüber, Fußgänger-Kulisse (`npc/bridgeWalkers.ts`).
- **5 Polizeiwachen** (`addPoliceStation` in `city.ts`): Hauptpräsidium Block (2, -2), kleine Wachen auf 4 % der Grundstücke; Streifenwagen parken dort (3 bzw. 1) und rücken zuerst aus (`PoliceManager.updateIdle/takeIdle`).
- **6 Einrichtungen** (`world/civic.ts`): Krankenhaus (-3,-2), Gefängnis (4,-5), Schulen, Kindergärten, Büroparks, Märkte, Gärten mit Zäunen, Mini-Kreisverkehre (überfahrbar, ohne Kollision).
- **7 Autos hängen:** Wandgleiten in `Vehicle.collideWorld`, kleinere Kollisionskreise.
- **8 Flughafen** (`world/airport.ts`, `traffic/airTraffic.ts`, `vehicles/aircraft.ts`): Landebahn 332 m, Terminal, Tower, Hallen, Zaun mit Toren; landende und startende Kulissenflugzeuge; flugfähig mit F: Propellermaschine, Kleinjet, Hubschrauber (Arcade-Flugmodell, Absturz bei Gebäuden, `ChunkManager.solidAt`).
- **9 Militärbasis** (`world/military.ts`, Polizeilogik in `npc/police.ts`): Mauer mit zwei Toren, Hallen, Kaserne, Kommando; sechs Wachsoldaten schießen auf Eindringlinge; ab 5 Sternen rücken Panzer (bis 3), Infanterie und ein Militärhubschrauber an.
- **Betretbar** (`gameplay/shops.ts` `SERVICE_KINDS`, `world/interior.ts` `addServiceRoom`): Krankenhaus (Heilung), Gefängnis (Anwalt/Kaution), Kommando (Ausrüstung), Flughafen-Terminal (Schnellflug). Gefängnis und Kommando bleiben bei Fahndung offen.
- 270 Tests grün, `npm run build` sauber.

## Entscheidungen
- Eigene Zufallsströme beziehungsweise rein koordinatenbasierte Hashes für neue Inhalte, damit die bestehende Stadt gleich bleibt.
- Terrain-Einebnungen (Autobahn, Basis, Flughafen) in `terrainHeight`; Streuobjekte in `wild.ts` halten Abstand über den lokalen `roadDistance`-Wrapper.
- Überführung und Autobahn wirken über `groundHeight`/`terrainHeight`, nicht über eigene Physik.
- Browsertests über `window.__game` (nur DEV; neu: `airTraffic`, `aircraft`, `getFlying`, `bridgeWalkers`), `__game.ui.start()` im selben Aufruf mitschicken.
- Mehrzeiliges Python/Heredocs per Datei statt Shell-Heredoc; Dateien haben CRLF.

## Offene Punkte
- Von Hand testen: Fluggefühl (Start/Landung, Hubschrauber), Balance Militär (Wachen töten schnell), Autobahn-Westabschnitt im Hügelland, Fahrgefühl auf Überführungen.
- Landebahn nur 332 m (passt zwischen vier Landstraßen); Flugzeuge der Kulisse haben keine Kollision.
- Keine eigenen Fußgängerbrücken mit Treppen; Passanten-NPCs nutzen die Überführungen nicht (nur Kulissen-Fußgänger).
- Hallen, Kasernen, Hangars und Tower ohne Zugang; Innenräume sind Ladengröße.
- Alt: Sperren ohne Wegfindung, Fußgänger laufen durch stehende Züge, Ton-Mixer, neue Story-Kapitel.

## Nächster Schritt
Spiel von Hand durchspielen (Flug, Verfolgung mit Militär, Überführungen), Werte nachjustieren in `src/vehicles/aircraft.ts`, `src/npc/police.ts`, `src/gameplay/shops.ts`; danach `main.ts` in Module aufteilen und `git push`.
