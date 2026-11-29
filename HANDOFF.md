# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

## Ziel
GTA-inspiriertes Open-World-Spiel im Browser, Low-Poly, Einzelspieler. Start `npm run dev`, Tests `npm test` (223 grün), Build `npm run build`. Repo: github.com/Schengii/GTA (main, lokal weit vor origin).

## Erledigt
- Basis: Stadt, Verkehr, Passanten, Wetter, Tag/Nacht, Radio, Story (7 Kapitel), Nebenaufträge, Läden mit Innenräumen, Kampf und Waffen.
- Plan `docs/PLAN-welt-ausbau.md` komplett (Etappen 1–4): Menüs/große Karte, Figuren/Fahrzeuge, Straßennetz mit Typen, Namen, Schilder, Hausnummern, Plakate, Baustellen, Bezirke; Gelände mit Strand/Meer, Wüste, Hügeln, Fluss mit Brücken, Tunnel, Landstraßen.
- Balance und Systeme: schwächere Polizei, 200 Leben, geringere Todesstrafe, Beute (60 %), Statistik, Schnellreise, Gebiets-Himmel.
- Polizei: Streifenwagen stehlbar, leuchtendes Blaulicht, Landstraßen-Spawn, Straßensperren (ab 3 Sternen), Hubschrauber (ab 4, Beschuss bei 5, Rotorton).
- Landstraßen-Verkehr (`traffic/countryTraffic.ts`): Pickups, SUVs usw. fahren geradeaus auf der Spur, bremsen für Fahrzeuge/Fußgänger, nur in Wildnis-Chunks (nicht im Browser von Hand getestet).
- Wildtiere (`world/wildlife.ts`): Rehe (Hügel), Kojoten (Wüste), kreisende Möwen (Strand); fliehen vor Spieler und schnellen Fahrzeugen, überfahrene Tiere verschwinden. Strand-Kioske (`fillWild`, eigener Zufallsstrom 998) mit Theke, Vordach, Schild und Tischen. Im Browser geprüft (Auto, Kiosk, Möwen, Rehe).
- Pier (`PIER_*` und `pierDeckAt` in `world/terrain.ts`, Bau in `fillWild`): 78 m Holzsteg bei x=980, z=1310 ins Meer mit Endplattform, Geländer (Collider), Laternen, Bank; trägt als eigene Fläche in `terrainSurface`; Schnellreiseziel „Pier“. Im Browser geprüft.
- Testbericht-Fixes: Nebenauftrag-Belohnung höchstens 2x (`StoryRunner.mult`), Raumlicht in Innenräumen und hellere Böden (Waffenladen, Autohaus), Scheinwerfer-Spotlight nachts (`headlight` in `main.ts`), Gebietsname über dem Hinweis, Banner nicht unter dem Menü, Hinweis „im Auto sitzen“, Tunnel-Wandrippen, Angler und Ruderboot am Pier. Bericht im Vault: `01 Projects/Eigenes GTA/Testbericht 2026-11-29.md`.
- Offene Punkte aus dem Testbericht erledigt: Laternen-Lichtpfützen nachts (`lampPool` im Shader, Raster 62 m), Küstenschaum im Terrain-Shader, Schatten unter Tieren, Kioske betretbar (Imbiss-Innenraum über `data.shops`), Pier mit Auto befahrbar bis zum Ende. Finale-Kapitel-7-Fehlschlag war ein Bot-Fehler (eigenes Auto zerstört).
- Schilder und Geschäfte grafisch: `render/labels.ts` hat drei Atlanten (breit, quadratisch, Geschäft) mit Verkehrszeichen (`speed`, `work`, `closed`, `police`, `warn`) und Leuchtschildern je Geschäftsart (`shopfood/gun/garage/dealer`). `decorateShops` in `city.ts` stellt je Art Dinge vor die Tür (Burger und Markise, Sandsäcke und Gitter, Rolltor und Reifen, Glasfront, Wimpel und Ausstellungswagen). Tempo-30/50-Schilder an Stadtblöcken, Tempo 100 an Landstraßen, Tempo 60 und Warnschild vor dem Tunnel, Baustellen mit Absperrschranken, Warnleuchten, Baustellen- und Tempo-30-Schild, gesperrte Straßen und Sackgassen mit gestreifter Schranke und Verbotsschild. Polizei-Sperren (`npc/roadblockDecor.ts`): Absperrgitter, Kegel-Trichter, Fackeln, Stopp-Schilder, Warndreieck. Im Browser geprüft.
- Innenräume passend zur Außenansicht (`world/interior.ts`): Burger-Bude mit Karoboden, Theke, Küche, Menütafeln, Sitzecken; Waffenladen mit Waffenwand, Glastheke, Zielscheiben, Gewehrständer, Neon; Werkstatt mit Hebebühne und Wagen, Werkzeugwand, Reifenregal, Ölfässern, Rolltor; Autohaus mit Schachbrettboden, Pflanzen und Deckenstrahlern. Im Browser geprüft.
- Möbelkollision in Innenräumen: `interiorBoxes(kind)` und `pushOutOfBoxes` in `world/interior.ts` (achsenparallele Körper, vor dem Tresen), in `main.ts` nach `clampToRoom` angewendet; hinter dem Tresen kommt man weiter nicht (Regel `CLERK_Z + 2.4`).
- Karte und Missionen: Minikarte größer (250 px, 170 m Reichweite); bei laufender Mission (Story, Nebenauftrag, Zufallsmission, Taxi) zeigt sie nur deren Ziele (bei Rennen alle noch offenen Checkpoints, `MissionManager.remaining`), keine Läden und keine Startmarker/Story-Zeile anderer Aufträge.
- Überfälle: Passanten (Schusswaffe, G zielen, E; `PedestrianManager.rob`, `muggingLoot`) und Läden (im Laden zielen, H; `robberyLoot`, Kasse 8 min leer, 2 Sterne); Statistik zählt `muggings`/`holdups`.
- Parkplätze und Parkhäuser (`addParkingLot` in `city.ts`, `ChunkData.parking`): abgestellte, unbenutzte Autos (`vehicles/parkedCars.ts`, höchstens 22), werden bei Berührung normale Fahrzeuge. Autoankauf: zwei von drei Werkstätten (`shops[].buys`, Schild „Autoankauf“) kaufen fremde Autos (E im Auto, `carSellValue`; nicht bei Fahndung, nicht eigene oder Story-Wagen), Statistik `carsSold`. Alles im Browser geprüft.
- Balance und Karte nach dem Gesamttest: Spieler nimmt nur 60 % Schaden (`PlayerStats.DAMAGE_TAKEN`) und heilt nach 7 s ohne Treffer 4 Leben/s; Drops von Getöteten 60 % (Geld 20-100 $), bis 40 Drops 90 s lang auf dem Boden; HUD (Missionszeile, Minikarte) hinter Start- und Pausenmenü ausgeblendet (CSS-Regel war defekt); große Karte mit Legende für Parkplätze und Ankauf-Werkstätten (Ring); Hinweis, wenn beim Überfall die Granate gewählt ist.
- Immobilien (`gameplay/home.ts`): Zuhause von Anfang an, Penthouse/Loft/Villa kaufbar, Miete (2 %/Spieltag), eigenes Lager je Immobilie, Respawn-Punkt, Kleiderschrank.

## Entscheidungen
- Raster mit Straßentypen statt Kurven; Stadt-Chunks flach, Wildnis-Chunks mit Geländenetz (`world/terrain.ts`, `wild.ts`).
- `groundHeight(x, z, y)` immer mit eigener Höhe aufrufen (Brücke/Tunnel); `__game.player` ist ein Getter (Figur austauschbar).
- Tests im Browser über `window.__game` (nur DEV). Eigene Dev-Server auf freiem Port mit `--bypass-lock` starten; alte Server auf 5173/5174 laufen noch und liefern teils veraltete Dateien.
- Skripte mit mehrzeiligem Python per Write-Tool anlegen, nicht per Heredoc (Quoting-Probleme).

## Offene Punkte
- Nicht von Hand getestet: Audio, Fahrgefühl am Hang, Balance (Polizeitempo, Strafen, Beute, Mieten, Hubschrauber).
- Tunnelboden hat feine Linien zwischen den Abschnitten; Himmel je Gebiet nur dezent.
- Bezirke ändern keine Läden/Möbel; Polizei folgt außerhalb der Stadt keinen Straßen.
- Ideen: Deckung, Schießen aus dem Auto, Buslinien, Rapier-Physik, Pier.

## Nächster Schritt
Spiel durchspielen und Balance nachjustieren (`src/npc/police.ts`, `src/npc/helicopter.ts`, `src/gameplay/home.ts`); danach Wildnis weiter beleben (Pier, mehr Tierarten).
