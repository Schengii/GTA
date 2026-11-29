# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Befehle
- `npm run dev` startet Vite (Standard-Port 5173), `npm run build` führt `tsc --noEmit` und danach den Vite-Build aus. Ein Typfehler bricht also den Build ab, auch in Testdateien (`tsconfig` umfasst `src`).
- `npm test` (Vitest, einmaliger Lauf), einzelne Datei: `npx vitest run src/gameplay/gameplay.test.ts`, einzelner Test: `npx vitest run -t "Teil des Testnamens"`.
- Es gibt keinen Linter. Tests laufen in Node ohne DOM: Logikmodule dürfen kein `document`/`window` beim Import anfassen (Three.js-Objekte ohne Renderer sind ok, siehe `vehicle.test.ts`).
- Sprache im Projekt: Deutsch (Kommentare, UI-Texte, Commits).

## Architektur
Alles läuft in `src/main.ts`: Es baut Renderer, Szene und Eingabe auf, hält den Spielzustand und ruft pro Frame `update(dt)` auf. Die Module darunter sind weitgehend rein und werden von dort verdrahtet:
- **Welt** (`src/world/`): `decorate()` in `city.ts` (eigener Zufallsstrom) erzeugt Straßenmöbel (`props`, ein Draw-Call) und `busStops`; Busse halten dort (`TrafficAI.dwell`, `TrafficManager.updateBusStop`). Nässe: `wetUniform` in `render/materials.ts`. `city.ts` erzeugt je Chunk deterministische Daten (Seed per `hashCoords`, `generateChunk`), `chunkManager.ts` baut daraus InstancedMeshes, lädt/entlädt Chunks um den Spieler (unbegrenzte Stadt) und liefert Kollision (`pushOutCircle`, `resolveCollisions`) und `shopNear`. Neue optische Details brauchen einen **eigenen Zufallsstrom** (`drng`), sonst ändert sich die bestehende Stadtanordnung. Fassaden, Asphalt usw. sind Shader-Patches auf Lambert-Materialien in `src/render/materials.ts` (Weltkoordinaten, kein Texturmaterial).
- **Menüs/Zustand** (`src/ui/menus.ts`): `state` in `main.ts` (`menu`, `playing`, `paused`, `dead`, `map`); `frozenFrame` zeichnet nur Hintergrund und Karte. Autosave erst nach Spielstart (`saveEnabled`). Einweisung-Flag in eigenem Schlüssel `gta-tutorial-v1`.
- **Kampf** (`src/combat/`): `weapons.ts` (Loadout, Munition, Nahkampf-Kombo), `grenades.ts`, `models.ts` (Waffen in der Hand). `hitbox.ts` (reine Strahltests), `bullets.ts` (Projektile), `debug.ts` (F4). `main.ts`: `traceBullet` bündelt alle Trefferkörper, `onBulletHit` wendet Schaden an, `melee()` Faustschlag. Hindernisse stehen als `colliders` in `ChunkData`.
- **Gelände** (`src/world/terrain.ts`, `wild.ts`): Stadt-Chunks (`isCityChunk`, unregelmäßiger Rand um den Ursprung) sind flach; außerhalb liegen Wildnis-Chunks (`ChunkData.kind === 'wild'`) mit Geländenetz (`buildTerrainMesh` in `chunkManager.ts`, Höhen aus `terrainHeight`). Osten Wüste, Süden Strand/Meer (`SEA_LEVEL`, eine Wasserfläche in `main.ts`), Westen/Norden Hügel; Landstraßen alle 372 m (Shader in `patchTerrainMaterial`). Im Norden Fluss mit Brücken, am Nord-Süd-Weg x=55 ein Tunnel. `groundHeight(x, z, y)` liefert die tragende Fläche (Gelände, Brückendeck, Tunnelboden) – immer die eigene Höhe `y` mitgeben. Verkehr und Fußgänger gibt es nur in Stadt-Chunks. Collider und Gebäude haben optional `y` (Unterkante).
- **Fahrzeuge** (`src/vehicles/vehicle.ts`): eigene Arcade-Physik (kein Rapier).  Spezifikationen: Limousine, Sportwagen, Lieferwagen, Taxi, Motorrad (`kind: 'bike'`, Schräglage), Linienbus (`kind: 'bus'`). Taxi-Fahrten (`gameplay/taxi.ts`) laufen automatisch im Taxi. `roadConditions.grip` ist ein globaler Nässe-Faktor, den `main.ts` aus dem Regen setzt. `lastImpact` wird pro `update` zurückgesetzt und muss vom Spiel in dem Frame verbraucht werden (Schaden, Funken). Schaden/Wrack/Reparatur/Lackfarbe (`paint`, nie `spec` verändern, die Specs sind geteilt).
- **Verkehr und NPCs** (`src/traffic/`, `src/npc/`): KI-Autos folgen Spurwegpunkten und Ampeln (`signals.ts`, zentrale Phasenfunktionen), Fußgänger und Polizisten zu Fuß laufen auf dem Gehwegraster (`pedGraph.ts`), `police.ts` enthält Streifenwagen und Polizisten. Die Fahrzeugliste `vehicles` in `main.ts` ist für alle Fahrzeuge gemeinsam (Spieler, KI, Polizei, Story).
- **Gameplay** (`src/gameplay/`): `progress.ts` (Statistik, Drops mit 33 % Chance, `Pickups`; Statistik im Spielstand und im Menü), `health.ts` (200 Leben) (Gesundheit, Panzerung, Geld), `wanted.ts` (Hitze zu Sternen), `missions.ts` (Zufallsmissionen), `story.ts` (Hauptstory `CHAPTERS` und `SIDE_CHAPTERS`), `shops.ts`, `save.ts`.
- **Story-Engine**: `StoryRunner` ist rein und datengetrieben, sie bekommt einen `StoryCtx` und liefert `Cmd`-Befehle (`say`, `spawn`, `heat`, `money`, ...), die `runStory()` in `main.ts` ausführt. Neue Kapitel und Aufträge sind Dateneinträge, Fahrzeug-Tags müssen eindeutig sein (Nebenaufträge: `side-...`). Hauptstory und Nebenauftrag sperren sich gegenseitig über `dialogueActive`.
- **Läden/Interiors**: Das Autohaus (`dealer`, `gameplay/shops.ts` `DEALER_STOCK`) liefert Käufe an den Bordstein (`world/parking.ts`); `owned` in `main.ts` wird gespeichert. Der Innenraum (`world/interior.ts`) liegt 300 m unter dem Eingang bei gleicher x/z, `main.ts` setzt dafür Bodenhöhe, Kamera und Kollision um (`interior`-Zustand). Der Spielstand speichert dann die Türposition.
- **UI** (`src/ui/minimap.ts`): runde Minikarte unten links (dreht sich mit der Kamera, Straßenraster, Läden, Fahrzeuge, Polizei blinkt, Ziele am Rand angeklemmt, im Laden ausgeblendet).
- **Audio/Effekte**: `src/audio/` (Radio, Motor/Sirene, alles Web Audio, prozedural, braucht eine Nutzergeste), `render/` (Himmel, Tag/Nacht, Wetter, Partikel).

## Testen im Browser
- Im Dev-Modus gibt `main.ts` `window.__game` frei (u. a. `step(dt)`, `setTime`, `weather`, `story`, `side`, `shop`, `police`, `stats`, `wanted`, `info()`). Logik lässt sich mit `__game.step(0.05)` schnell simulieren, ohne auf Frames zu warten.
- Synthetische Tastenevents (`KeyboardEvent`) steuern das Spiel, schalten aber kein Audio frei. Dafür ist ein echter Tastendruck nötig.
- Der Spielstand liegt in localStorage (`gta-save-v1`) und wird per `beforeunload` überschrieben. Zum Zurücksetzen in Tests Umschalt+N (synthetisches Event mit `shiftKey: true`) statt `localStorage.clear()`.
- F3 blendet FPS, Drawcalls und Dreiecke ein.

## Stand
Alle Roadmap-Phasen (`docs/ROADMAP.md`) sind erledigt. Offene Ideen und Test-Hinweise stehen in `HANDOFF.md`.
