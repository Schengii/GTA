# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02: 600 Einheitstests, 31 Browser-Szenarien, Build grün. PR #1 bis #12 sind in `main`.

## Erledigt
- Autos mit Seitenlinie, Felgen, Glanzlack (`src/vehicles/carBody.ts`, `buildProfiledCar` in `vehicle.ts`).
- Figuren als SkinnedMesh mit Skelett, Gesicht, Frisuren, Knie/Ellbogen (`src/npc/humanBody.ts`, `human.ts`); Skelett-Freigabe in `render/autoDispose.ts`.
- Straßenmöbel-Formen, Laternen, Ampeln, Bäume (`src/world/propShapes.ts`, `Prop.shape`, `userData.slots` in `chunkManager.ts`).
- Fassadenstil je Gebäude aus der Instanzmatrix (`patchBuildingMaterial`, `vBC`/`vBS` in `render/materials.ts`).
- Straßencharakter: Mittelstreifen, Busspur, Pflaster, Spielstraßen, Parkbuchten (`characterStreets` in `world/city.ts`, `ChunkData.pavings`, `patchPavingMaterial`).
- Baum-Fernstufe, Nutzfahrzeuge im neuen Stil, Kleidungsmuster, Finger, Sterbe-/Festnahme-Szene, Laden-Überfall mit Folgen draußen, Feuerwehr-Start nie in Sackgassen (PR #6 bis #12).
- Grafikstufe niedrig/mittel/hoch (Branch `feat/grafikstufe`).

## Entscheidungen
- Straßenraster bleibt (Verkehr, Fußgänger, Routen, Tests hängen daran); echte Kurven verworfen.
- Leistungsbudget `e2e/perf.e2e.ts` auf 510k/550k Dreiecke angehoben; Stadt zuletzt 472k (knapp).
- Pkw-Karosserien über `profiledCar`, Nutzfahrzeuge über `buildCabOver`/`buildVan`/`buildBus`. Limousine höchstens 14 Meshes.
- Neue Optik nur mit eigenem Zufallsstrom; Sonderbauten (Brücken, Bahn, Fluss) aussparen.
- Änderungen per Node-Skript im Scratchpad; selbst gestartete Dev-Server wieder beenden.

## Offene Punkte
- Nicht von Hand geprüft: schwache Hardware (die Grafikstufe ist da, aber nicht auf einem echten schwachen Gerät gemessen), echter Controller, Ton.
- Feuerwehr: 2,8 % Läufe mit Sprung (PLAN.md N8); Rest sind Wagen, die nach 36 s noch unterwegs sind und dann zweimal springen (umsetzen bei 36 s, harter Sprung bei 38 s).
- Erhobene Hände der Spielfigur lassen sich im Browsertest nicht direkt setzen (`playerHuman` fehlt in `__game`).
- Dreiecke: Stadt 404k, Stadtrand 439k (Budget 510k/550k); größte Posten Quader-Instanzen und Autos/Figuren in der Nähe, Schattendurchgang 50 bis 65k.

## Nächster Schritt
1. Feuerwehr: doppelten Sprung vermeiden (kein Umsetzen kurz vor `FINAL_LIMIT`, `traffic/dispatch.ts`).
2. Versionierter Spielstand mit Migration (`gameplay/save.ts` kennt nur `v: 1`).
3. Flaky-Verdacht `src/world/wildlife.test.ts` mit `seedRandom` absichern (PLAN.md Optional).
