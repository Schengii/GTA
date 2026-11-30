# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

## Ziel
GTA-inspiriertes Open-World-Spiel im Browser, Low-Poly, Einzelspieler. Start `npm run dev`, Tests `npm test` (235 grün), Build `npm run build`. Repo: github.com/Schengii/GTA (main, lokal weit vor origin, nicht gepusht). Testbericht im Vault: `01 Projects/Eigenes GTA/Testbericht 2026-11-29.md`.

## Erledigt
- Basis: Stadt, Verkehr, Passanten, Wetter, Tag/Nacht, Radio, Story (7 Kapitel), Nebenaufträge, Läden mit Innenräumen, Kampf, Speichern, Wildnis (Strand, Wüste, Hügel, Fluss, Tunnel), Polizei bis 5 Sterne, Immobilien, Überfälle, Parkplätze, Autoankauf.
- Diese Sitzung:
  - Parkhaus mit befahrbarem Dach: Rampe in der Mittelgasse, Brüstungen, Deck-Autos, Stellplatzlinien, Einfahrtsschild (`city.ts`: `groundHeight`, `deckNear`).
  - Strand-Kioske mit Verkäufer (`wild.ts`); Ladenarten je Bezirk (`shopKindFor`).
  - Polizei draußen: Landstraßen (`copHeading`) und Ausweichen vor Wasser/Steilhang (`terrainSteer`) in `police.ts`.
  - Linienbusse mit festen Rundkursen (`chooseBusTurn` in `trafficAI.ts`), Fahrgäste an Haltestellen (`traffic/busPassengers.ts`).
  - Schießen aus dem Auto (G vorn, Z links, C rechts; Pistole/MP) mit Arm im Fenster (`carArm` in `main.ts`).
  - Deckung: C halten = ducken, echte Hocke (`human.ts` `crouch`), Trefferhöhe 1,3 m.
  - Balance: Autoankauf auf 35 % (`SELL_FACTOR` in `shops.ts`); `THREE.Clock` entfernt.
  - Dev-Helfer: `__game.tp(x, z, heading, y?, pitch?)` und `__game.busPassengers`.

- Verbesserungspaket 1-5 (siehe Vault `Verbesserungsvorschlag 2026-11-30`): HUD nur noch "H: Steuerung" mit Hilfefenster (H); Aufprallschaden `impactDamage` (Schwelle 6, max. 45) mit 0,5 s Pause je Fahrzeug; Taxi-Fahrgäste nur nach J (Taxi-Dienst, `taxiDuty`); Einstellungen im Pausenmenü (`ui/settings.ts`: Radio, Effekte, Schatten; Schlüssel `gta-settings-v1`); Props/Felsen heller (`PROP_BOOST` in `chunkManager.ts`).

## Entscheidungen
- Raster mit Straßentypen; Stadt-Chunks flach, Wildnis mit Gelände; `groundHeight(x, z, y)` immer mit eigener Höhe.
- Neue Optik mit eigenem Zufallsstrom bzw. deterministisch, damit die Stadtanordnung bleibt.
- Rapier-Physik bewusst nicht: die Arcade-Fahrphysik passt, der Umbau wäre teuer.
- Verbesserungspaket 6-10: Wildnis (`wild.ts`, eigener Strom 996: Rastplätze, Dünen, Dörfer, Wild-/Hitze-Schilder; `wildlife.ts`: Wanderer `hiker`, 14 Tiere; Landstraßenverkehr 9); Nacht/Regen (Laternenlicht und Pfützenglanz in `materials.ts`, dichterer Regen); Bus: Haltestellenanzeige im Bus, Zeitraffer endet 45 m vor der Haltestelle, Haltestellen auf beiden Karten; Karte: Klick setzt Markierung mit Luftlinie, Legende filtert (`BigMap.hidden`, `MapDot.kind`); Laden: Menü rechts, Kamera 6,4 m, Straßenname aus.
- Polizei abhängen: Fahndung sieht nur mit freier Sichtlinie (`PoliceManager.sees`, `city.rayHit(..., 'building')`), kühlt bei >120 m Abstand doppelt so schnell ab (`Wanted.update(dt, near, farAway)`); Straßensperren haben eine Lücke (zwei Wagen, `gap` in `roadblockDecor.ts`). Straßenbild: `varyStreets` in `city.ts` (eigener Strom: Flicken, Risse, Kanaldeckel, Alleen, Radstreifen, Baustellen, fünf Park-Varianten).
- Fahndung/Polizei/Fahrzeuge/Zug: Sterne ab Hitze 3/8/15/25/38 (`wanted.ts`, Story-Hitze x3, Alarm 8,5); Scheinwerfer nur bei 4-5 Sternen und freier Sicht (`PoliceManager.heliLit`/`heliSight`); `copKindFor` (4 Sterne: 2 gepanzerte SUVs, 5: 3 SUVs + 1 Panzer, `tough` in `VehicleSpec`); neue Fahrzeuge Muscle Car, Cabrio, Stretchlimousine, LKW, Feuerwehr, Wohnmobil (im Verkehr und geparkt, Muscle Car im Autohaus); Zug: Blockreihe `RAIL_J` = 4 mit Gleisen (`world/rail.ts`, `carveRail`), `trains/train.ts` (3 Wagen, Bahnhöfe Westend/Hauptbahnhof/Ostbahnhof, Schranken, Verkehr hält über `railStopDistance` in `trafficAI.ts`, Mitfahren mit B für $6, Y Zeitraffer, Hupe `sfx.horn`). Nicht von Hand geprüft: Ton der Hupe, Panzer im Gelände, Fußgänger auf den Gleisen (laufen noch hindurch).
- Paket 1-5 (Zug/Polizei): Fußgänger warten vor geschlossenen Bahnübergängen und werden vom fahrenden Zug erfasst (`railState.cars`); Panzer dreht den Turm und schießt bei 5 Sternen Granaten (`onTankFire`, Einschlag nach Flugzeit, Ausweichen möglich); Polizei: Nagelband vor 60 % der Sperren (`Vehicle.flat`), Sperren mit Lücke, Suche am letzten bekannten Ort (`lastSeen`, Hubschrauber kreist dort), Verstärkung zu 60 % von vorn/seitlich; nach 6 s ohne Sicht durch Streifenwagen oder Hubschrauber kommen keine frischen Wagen, Sperren oder Polizisten (`lostT`/`engaged`); Zug: Bahnsteig-Fahrgäste (`passengers.ts`), Fahrgäste an den Fenstern, Durchsagen, Schnellreise 1-3 ($10), Zugführer-Modus (F am Bahnsteig, W/S, E Richtung). Fluchtsimulation (gerade Flucht, Auto ohne Kollisionen): 2 Sterne ~19 s, 3 Sterne ~25 s, 5 Sterne ~35-40 s bis 0 Sterne.
- Browsertests über `window.__game` (nur DEV); im Browser fällt das Spiel zwischen Aufrufen ins Menü, daher `__game.ui.start()` im selben Aufruf mitschicken. Dev-Server mit `--bypass-lock`; mehrzeiliges Python per Datei statt Heredoc.

## Offene Punkte
- Von Hand testen: Ton, Fahrgefühl am Hang und auf der Parkhaus-Rampe, Balance (Schaden, Beute, Mieten); Duck-Pose und Bus-Fahrgäste (nur mit simuliertem Bus geprüft); Bus-Rundkurse nie beobachtet.
- Polizei außerhalb der Stadt: Umweg per A* (`pathfind.ts`), sonst werden hängende Wagen abgezogen (`trackProgress`).
- Mitfahren im Bus (B an haltendem Bus, B zum Aussteigen, `riding` in `main.ts`) nur per Typecheck geprüft, nicht im Browser; Fahrschein $3 (`BUS_FARE`).
- Parkhaus hat drei Ebenen (Boden, Ebene 1 auf 3 m, Dach auf 6 m; `DECK_LEVELS`, `DECK_GAP` in `city.ts`): Auffahrt per Skript geprüft, Fahrgefühl auf der steileren Rampe (~0,35) von Hand testen. Rampenkörper hat keine Kollision (Bodenautos fahren hindurch).
- Bus: Fahrgäste als Silhouetten in den Fenstern (`buildBus`), Y im Bus = Zeitraffer (5 Schritte je Bild, `FAST_RIDE`).
- Polizei im Gelände: A*-Umweg (`npc/pathfind.ts`, Raster 24 m) wenn ein Wagen 2 s ohne Fortschritt ist; Test an drei Geländepunkten: Wagen erreichen den Spieler. Hängende Wagen ohne Weg werden weiter nach 8 s ersetzt.

## Nächster Schritt
Spiel von Hand durchspielen und Balance nachjustieren (`src/gameplay/health.ts`, `shops.ts`, `progress.ts`); danach optional grobe Polizei-Wegfindung über das Landstraßennetz (`src/npc/police.ts`) und `git push`.
