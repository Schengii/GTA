# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02: 587 Einheitstests, 30 Browser-Szenarien, Build grün. Aktuell: echtere Grafik (PR #5, Branch `feat/grafik`).

## Erledigt
- Autos mit Seitenlinie, Felgen, Glanzlack (`src/vehicles/carBody.ts`, `buildProfiledCar` in `vehicle.ts`).
- Figuren als SkinnedMesh mit Skelett, Gesicht, Frisuren, Knie/Ellbogen (`src/npc/humanBody.ts`, `human.ts`); Skelett-Freigabe in `render/autoDispose.ts`.
- Straßenmöbel-Formen, Laternen, Ampeln, Bäume (`src/world/propShapes.ts`, `Prop.shape`, `userData.slots` in `chunkManager.ts`).
- Fassadenstil je Gebäude aus der Instanzmatrix (`patchBuildingMaterial`, `vBC`/`vBS` in `render/materials.ts`).
- Straßencharakter: Mittelstreifen, Busspur, Pflaster, Spielstraßen, Parkbuchten (`characterStreets` in `world/city.ts`, `ChunkData.pavings`, `patchPavingMaterial`).
- Wettlauf in `e2e/durchlauf.e2e.ts` behoben (Commit `99eae8b`). PR #1 bis #4 sind in `main`.

## Entscheidungen
- Straßenraster bleibt (Verkehr, Fußgänger, Routen, Tests hängen daran); echte Kurven verworfen.
- Leistungsbudget `e2e/perf.e2e.ts` auf 510k/550k Dreiecke angehoben; Stadt zuletzt 472k (knapp).
- Pkw-Karosserien über `profiledCar`, Nutzfahrzeuge über `buildCabOver`/`buildVan`/`buildBus`. Limousine höchstens 14 Meshes.
- Neue Optik nur mit eigenem Zufallsstrom; Sonderbauten (Brücken, Bahn, Fluss) aussparen.
- Änderungen per Node-Skript im Scratchpad; selbst gestartete Dev-Server wieder beenden.

## Offene Punkte
- PR #5: CI-Ergebnis abwarten, Merge durch den Nutzer.
- Nicht von Hand geprüft: schwache Hardware, echter Controller, Ton. Sterbe-/Festnahme-Szenen per Bildfolge geprüft und korrigiert.
- Figuren mit Fingern, Kleidungsmustern; Nutzfahrzeuge im neuen Stil.
- Feuerwehr: 2,8 % Läufe mit Sprung (640 Anfahrten, Ziel 3 % erreicht, `PLAN.md` N8); die übrigen Sprünge sind Wagen, die nach 36 s noch unterwegs sind. Laden-Überfall hat Folgen draußen (Farbbeutel, Absperrung, Radiomeldung).

## Nächster Schritt
1. CI von PR #5 prüfen (`gh pr checks 5`), Fehler auf `feat/grafik` beheben.
2. Dreiecke entlasten, bevor neue Details kommen: Bäume in der Ferne vereinfachen (`src/world/chunkManager.ts`, `src/world/propShapes.ts`).
3. Nutzfahrzeuge erledigt. Danach: Kleidungsdetails (`src/npc/humanBody.ts`).
