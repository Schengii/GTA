> **Archiv, abgeschlossen.** Dieser Plan ist umgesetzt und nur noch Nachschlagewerk. Die aktuelle Arbeitsgrundlage ist [PLAN.md](../PLAN.md) im Projektroot.

# Plan: Spielwelt, Menüs, Figuren, Fahrzeuge und Gebiete

## Kontext
Das Spiel (Three.js + TypeScript, `src/main.ts` plus reine Module) läuft stabil mit 60 FPS (~540 Draw Calls, ~235k Dreiecke). Die Rückmeldungen betreffen vier Bereiche:
1. **Gameplay und Menüs:** Polizisten sollen auch schlagen (1 Stern nur Nahkampf, ab 2 Sternen zusätzlich Schüsse), Startmenü, Pausenmenü, Todesbildschirm, einmalige Einweisung, große Kartenansicht.
2. **Figuren und Fahrzeuge:** Gesicht, Haare, Schuhe; mehr und unterschiedliche Fahrzeuge.
3. **Stadt:** Alle Straßen sehen gleich aus (immer 4-Wege-Kreuzungen im 62-m-Raster). Gewünscht: Nebenstraßen, Einbahnstraßen, Sackgassen, Straßen-/Orts-/Bereichsnamen, Hausnummern, Plakate, Baustellen, glaubwürdiger Stadteindruck.
4. **Neue Gebiete:** Strand mit Meer, Wüste, Hügelland, Tunnel, Brücken.

**Entschieden (Nutzer):** Raster mit Varianten statt Straßengraph (keine Kurven, Rechtwinkligkeit bleibt) · Stadt in der Mitte, Gebiete in festen Richtungen · echte Geländehöhen mit befahrbaren Brücken und Tunneln · Umsetzung in Etappen, je getestet und committet.

**Erkenntnisse aus der Erkundung (relevant für den Aufbau):**
- Das Raster steckt in `world/city.ts` (`BLOCK=48, ROAD=14, CELL=62`, `generateChunk`, `decorate`), `traffic/trafficAI.ts` (`intersectionCenter`, `laneOffset`, `chooseTurn`, `planWaypoints`), `trafficManager.ts` (Spawn), `npc/pedGraph.ts` (implizites Gehweg-Gitter), `parking.ts`, `ui/minimap.ts` (`roadLines`), `gameplay/missions.ts` (`randomJunction`), `story.ts` (Kapitel in Zellindizes `ci,cj`).
- `ChunkData` ist die stabile Schnittstelle zwischen Generator und `chunkManager.buildChunk`.
- `groundHeight(x,z)` (`city.ts:64`) liefert nur 0,25 (Gehweg) oder 0 (Straße), ist einwertig (keine zwei Ebenen) und hat ca. 15 Aufrufer.
- Es gibt keinen Pause-Zustand; Eingabe wird nur über `shopMenu`/`dialogue` verschluckt. Schleife ist `renderer.setAnimationLoop` in `main.ts`.
- Pro Mensch 6 Meshes (40 Passanten ≈ 240 Draw Calls), pro Auto ~20 Meshes. Das ist der Hauptkostenfaktor, neue Details müssen Meshes sparen statt hinzufügen.

---

## Etappe 1: Polizei-Nahkampf, Menüs, große Karte (erledigt, Commit ca346f2)
**Polizei (Schwierigkeit über Sterne)** – `src/npc/police.ts`
- `officersForStars`: ab 1 Stern Polizisten (1 Stern: 1–2, nur Nahkampf; ab 2 Sternen wie bisher bis 4, zusätzlich Schüsse). Entfernen-Bedingung `stars < 2` in `updateOfficers` auf `stars < 1`.
- Nahkampf: Polizist läuft heran, bei < 1,6 m Schlag (Schaden 6, Abklingzeit 1,2 s, `human.punch`), neuer Callback `onOfficerMelee(dmg)` in `main.ts` (wie `pedestrians.onAttack`). Schießen nur bei `stars >= 2` (`onOfficerFire` aus bisheriger Logik). Funktion `officerMode(stars)` rein und getestet.

**Menüs und Spielzustand** – neu `src/ui/menus.ts`, Anpassungen `main.ts`, `index.html`
- Zustand `'menu' | 'playing' | 'paused' | 'dead'`. Pause = `update(dt)` im Animation-Loop überspringen, `renderer.render` weiter; `keys/pressed.clear()`, Eingabe-Handler (Waffenwahl, Mausrad, Radio-Q, `mousemove`, Shift+N, F3/F4) mit `if (state !== 'playing') return`. Audio bei Pause `sfx` (Master-Gain/`ctx.suspend`) und `radio.setActive(false)`.
- **Startmenü** (Overlay, `pointer-events:auto`, `z-index`): Weiter (nur wenn `loadSave()`), Neues Spiel (`clearSave()` + `sessionStorage`-Flag + Reload, wie Shift+N), Anleitung, Steuerung. Klick entsperrt Audio (`sfx.unlock()`). Autosave (`setInterval`, `beforeunload`) bleibt bis Spielstart ausgesetzt.
- **Pausenmenü** (Esc, nicht wenn `shopMenu`/`dialogue` offen; dort schließt Esc zuerst das Menü): Weiter, Karte, Anleitung, Speichern, Hauptmenü, Neues Spiel.
- **Todesbildschirm:** statt sofortigem `respawnPlayer` (Aufrufer: `stats.dead` und `police.onBusted`) Zustand `dead`, Overlay mit Titel (GESTORBEN/FESTGENOMMEN), Verlustbetrag (`stats.penalty` weiterhin gedeckelt), Knopf Weiter ruft `respawnPlayer`.
- **Einweisung beim ersten Start:** separater Schlüssel `gta-tutorial-v1` in localStorage (bleibt bei „Neues Spiel“ erhalten). Mehrseitiges Overlay (Bewegen, Fahren, Kämpfen, Läden, Wanted, Karte), jederzeit über Menü erneut aufrufbar.

**Große Karte** – `src/ui/minimap.ts` erweitern (zweite Instanz oder `MapView`): Taste M, Vollbild-Overlay, Norden oben, Reichweite ~900 m, Zoom per Mausrad, Läden und Ziele mit Legende (`SHOP_COLORS`), Spielerpfeil. Im Pausemodus selbst neu zeichnen. Straßen über `roadLines`, später über die Straßentypen aus Etappe 3.

**Tests:** `officerMode`, Zustandsmaschine (reine Funktion `nextState`), Tutorial-Flag. **Prüfen im Browser:** 1 Stern → nur Schläge, 2 Sterne → Schüsse; Menüführung, Pause friert Verkehr/Zeit ein, Tod → Overlay → Respawn, M öffnet Karte.

---

## Etappe 2: Figuren und Fahrzeuge (erledigt)
**Figuren** – `src/npc/human.ts`
- `HumanOpts` erweitern (`hair`, `hairStyle`, `shoes`, `outfit`) mit Standardwerten, damit Spieler, Polizei, Verkäufer, Passanten weiter funktionieren. `randomLook()` mit mehr Varianten (Frisuren, Haarfarben, Jacke/Hemd/Kleid, Hosenlängen, Schuhe, Mützen).
- Gesicht prozedural: Shader-Patch (`patch()` aus `render/materials.ts`) auf dem Kopfmaterial (Augen, Brauen, Mund auf der +z-Fläche, Nase als Schatten). Kein zusätzlicher Draw Call.
- Haare, Schuhe, Gürtel, Kragen: gemergte Geometrie (`mergeGeometries`, Muster aus `chunkManager.ts`) mit Vertexfarben, pro Look-Typ gecacht. Ziel: nicht mehr als die heutigen 6 Meshes pro Mensch, Schatten nur für Torso.
- Hitbox (`combat/hitbox.ts` `HUMAN`) bleibt, neue Teile liegen innerhalb.

**Fahrzeuge** – `src/vehicles/vehicle.ts`, `traffic/trafficManager.ts`, `npc/police.ts`, `gameplay/shops.ts`
- Neue Karosserien über Spec-Felder und `buildCar`-Extras: Kleinwagen, Kombi, SUV, Pickup (Ladefläche), Kleinbus, Krankenwagen (Blaulicht, Kreuz), Müllwagen und Lkw (`kind: 'truck'`, Zweig in `vehicleTop`), Polizei mit Lichtbalken und Türstreifen (`POLICE_SPEC` bekommt eigene Karosserie), Roller als Motorrad-Variante (`buildBike`-Parameter).
- Statische Teile eines Fahrzeugs zu einem Mesh pro Fahrzeug mergen (Vertexfarben), nur Räder und Lichter getrennt: ~20 → ~6 Meshes. Damit bleibt das Budget bei mehr Verkehr (`TrafficManager` `target` 14 → ~24).
- `SPECS`-Mix gewichtet erweitern, `fixedColor` für Flottenfahrzeuge. `DEALER_STOCK`, Showroom (`interior.ts`, mehr Platz oder Rotation) und `save.ts` (`OWNABLE`) um neue Schlüssel ergänzen.

**Tests:** Specs sanity, `vehicleTop` je `kind`, Look-Zufall (Gültigkeit der Optionen). **Prüfen:** Screenshots Nahaufnahme Figuren (Gesicht, Haare, Schuhe), alle neuen Fahrzeuge einzeln, Verkehr mit 24 Fahrzeugen ≥ 55 FPS, Draw Calls im Rahmen (F3).

---

## Etappe 3: Stadt glaubwürdiger (Raster mit Varianten) (erledigt)
**Straßennetz** – neu `src/world/network.ts` (rein, deterministisch per `hashCoords`)
- Pro Abschnitt zwischen zwei Kreuzungen ein Typ: `main` (14 m, wie heute, jede 3. Linie immer, sorgt für Zusammenhang), `side` (schmal, ca. 9 m, optisch durch Randstreifen), `oneway±` (Richtung), `deadend` (Abschnitt endet vor der Kreuzung mit Wendehammer und Poller), `closed` (zugebaut/Park), `plaza` (Platz statt Block, z. B. Brunnen). Knotentypen: signalisierte 4-Wege-Kreuzung (nur Hauptstraßen), T-Einmündung, Vorfahrt ohne Ampel, Kreisverkehr (dekorativer Ring, KI fährt wie Einmündung).
- Regeln: Kreuzungen (Zellindizes) bleiben alle bestehen, damit `story.ts`, `missions.ts`, `taxi.ts`, Parken weiter gültig sind; Zielknoten der Story liegen immer an Hauptstraßen.
- Anbindung an Bestehendes:
  - `trafficAI.chooseTurn`/`planWaypoints`/Spawn (`trafficManager.spawn`): nur vorhandene Ausfahrten, Einbahnrichtung, Spurversatz je Abschnittsbreite; Ampeln nur an Hauptknoten, sonst Vorfahrtsbremsen; `signals.ts` bleibt global.
  - `npc/pedGraph.ts`: Überwege nur, wo die Straße existiert; Gehwege an geschlossenen Abschnitten durchgehend.
  - `city.ts`: `generateChunk`/`decorate` nach Abschnittstyp (Randstreifen als Sockel-Instanzen, `closed`/`deadend` als niedrige Absperrungen in `data.buildings`, damit Kollision und `rayHit` greifen, Zebrastreifen/Mittellinien/Ampelmasten nur wo passend).
  - `ui/minimap.ts` und große Karte: Straßen nach Typ zeichnen (Breite, Pfeile bei Einbahn).
  - `parking.ts`: Kante und Breite aus `network.ts`.

**Namen und Bereiche** – neu `src/world/names.ts`
- Straßennamen pro Linie (deutsche Wortlisten: Hauptstraße, Hafenweg, Goethestraße, Am Markt …), Ortsname der Stadt, Stadtbezirke `districtAt(x,z)` (Zentrum, Altstadt, Hafenviertel, Wohnviertel, Industrie, Park/Uni) beeinflussen Gebäudehöhen/-farben, Läden, Möbel (`generateChunk` über eigenen Zufallsstrom `drng`/`prng`, damit die bestehende Anordnung stabil bleibt).
- HUD-Anzeige (Straße und Bezirk, kurz beim Wechsel eingeblendet), Beschriftung auf der großen Karte. 3D-Straßenschilder als Platten an Ecken.
- **Hausnummern:** Shader-Patch mit 7-Segment-Ziffern, Nummer in der Instanzfarbe kodiert (ein Draw Call), an Türen/Fassaden; Nummern aus Position entlang der Straße (gerade/ungerade Seiten).

**Stadteindruck** (alles über `ChunkData`-Listen und eigene Zufallsströme)
- Bezirkstypische Skyline (Hochhäuser im Zentrum, flache Wohnhäuser mit Giebeln und Zäunen, Lagerhallen, Container und Kräne im Hafenviertel), geparkte Autos am Bordstein (instanzierte Quader als Dekor), Verkehrsschilder, Mülltonnen, Vordächer.
- **Plakate:** neuer `patchPosterMaterial` (wie `patchBuildingMaterial`), Streifen/Kreise/Blockschrift prozedural, Instanzfarbe als Grundton, Leuchtschrift nachts über `gGlow * uNight`; neue Liste `posters` (Wandplakate, Dachtafeln, Litfaßsäulen).
- **Baustellen:** Liste `sites` mit Absperrgittern, Containern, Kran, Warnstreifen-Shader (diagonal Gelb/Schwarz), Leitkegel; als Colliders/Boxen, einzelne Straßenabschnitte teilweise gesperrt.

**Tests:** `network.ts` (Zusammenhang von Hauptstraßen, Determinismus, Einbahn-Gültigkeit, Story-Knoten erreichbar), `names.ts` (Determinismus, Eindeutigkeit je Linie), `chooseTurn` mit Netz, Hausnummern-Kodierung. **Prüfen:** Verkehr fährt Einbahnstraßen richtig, hält an Sackgassen/Vorfahrt, Fußgänger laufen, Karte stimmt, alle 7 Story-Kapitel per Skript (wie bisher) und Nebenaufträge weiterhin lösbar, 60 FPS.

---

## Etappe 4: Gelände, Strand, Wüste, Hügel, Tunnel, Brücken (erledigt)
**Welt und Höhen** – neu `src/world/terrain.ts`, `src/world/biome.ts`
- `biomeAt(x,z)`: Stadt im Kern, Übergangszone ab ca. 1,5–2 km (Rauschen für natürliche Ränder), Meer und Strand im Süden, Wüste im Osten, Hügelland im Norden/Westen. `terrainHeight(x,z)`: Stadt flach, Hügel (fbm-Rauschen), Dünen (flach), Strand fällt zum Meeresspiegel (−1,5 m).
- `groundHeight` wird zum einzigen Zugang: `groundHeight(x, z, y = Infinity)` liefert die höchste tragende Fläche ≤ y + 1,5 (Terrain, Gehweg, Brücken-/Tunnelboden). Alle ~15 Aufrufer geben ihre eigene Höhe mit (Spieler, Fahrzeug, Passanten, Polizei, Granate, Ziel-Höhe); Konstanten `SIDEWALK_H` in Instanzmatrizen und `rayHit`/`resolveCollisions` werden um die Geländehöhe am Fuß erweitert; Kugel-Bodentest (`traceBullet`, `main.ts:504`) nutzt `groundHeight`.
- Boden: außerhalb der Stadt gekachelte Geländenetze pro Chunk (z. B. 16×16 Gitter je 248 m) mit Vertexfarben nach Biome/Neigung, in der Stadt bleibt die Ebene. Shader-Patch mischt Sand/Gras/Fels/Asphalt über `vWPos`.
- Meer: große Wasserfläche, die dem Spieler folgt (Wellen-Shader, Farbe nach Tageszeit). Zustände: Spieler schwimmt langsam (und ertrinkt nach einiger Zeit nicht, sondern wird am Strand abgesetzt), Fahrzeuge im Wasser sinken und gelten nach wenigen Sekunden als Wrack.
- Fahrzeuge: Neigung (Pitch/Roll) aus Höhen unter den Radecken, leichte Bremswirkung bergauf; Kamera mit Boden-Klemme; Partikel mit Bodenabfrage.
- Himmel/Nebel pro Biome (`applyAtmosphere`): Wüste warm und weit, Strand hell, Hügel kühl.

**Landstraßen:** Die Hauptlinien des Rasters setzen sich außerhalb der Stadt als schmalere Landstraßen fort (Gelände wird entlang der Straße geglättet, damit sie befahrbar bleiben). Spärlicher Verkehr, keine Fußgänger/Ampeln außerhalb; `TrafficManager` und `PedestrianManager` spawnen nur in Stadtchunks beziehungsweise auf Landstraßen. Minikarte/große Karte zeigen Gelände- und Wasserfarben als Hintergrund.

**Inhalte pro Gebiet** (eigener Chunk-Generator `generateWild`, instanziert wie `decorate`): Strand (Sonnenschirme, Liegen, Rettungsturm, Seebrücke, Palmen), Wüste (Kakteen, Felsen, Tankstelle, Ruinen, Strommasten), Hügelland (Kiefern/Laubbäume, Felder, Zäune, Scheunen, Bauernhäuser, Windräder). Neue Baumarten als gemergte Geometrien mit Instanzfarben (Muster `crown`/`roundCrown` in `chunkManager.ts`).

**Brücken und Tunnel**
- Mehrebenen-Boden über eine Liste `structures` im Chunk (Rechteck + Höhenprofil: Rampe – Deck – Rampe) und `groundHeight(x,z,y)`. **Brücke** über eine Wasserrinne (Fluss/Kanal Richtung Strand) auf einer Hauptlinie: Fahrbahn, Geländer, Pfeiler; darunter Wasser/Ufer. **Tunnel** durch einen Hügelkamm auf einer Landstraße: Boden auf Straßenniveau (Gelände dort abgeflacht), Dach und Seitenwände als Boxen, Erdhaube darüber, Portale. Kollision über bestehende Boxen/`pushOutCircle`; Kamera im Tunnel mit Obergrenze (Muster `interior`-Klemmung).
- Verkehr folgt dem Höhenprofil über `groundHeight(…, y)`; Minikarte zeichnet Brücken als Linie, Tunnel gestrichelt.

**Tests:** `terrain.ts`/`biome.ts` (Determinismus, Stetigkeit der Ränder, Stadt bleibt flach, Meeresspiegel), `groundHeight` mit mehreren Ebenen (Brücke vs. Boden), Rampensteigung ≤ Grenzwert, Fahrzeug-Neigung aus Eckhöhen. **Prüfen:** Fahrt durch alle Gebiete per Skript (Stadt → Strand → Wüste → Hügel), Tunnel und Brücke befahren und unterqueren, Wasser-Verhalten, Kollision an Hängen, Draw Calls/FPS in jedem Gebiet (Ziel ≥ 55 FPS), Story weiterhin durchspielbar.

---

## Übergreifend (jede Etappe)
- Reihenfolge: Pure Module mit Tests zuerst, dann Verdrahtung in `main.ts`; `npx tsc --noEmit`, `npm test`, `npm run build`; Browser-Test mit `window.__game` (Teleport, `step`, Screenshots); danach Commit (Etappe = ein Commit, Dokumentation in `CLAUDE.md`, `HANDOFF.md`, `README.md` angepasst) und Spielstand mit Umschalt+N zurücksetzen.
- Aufräumen: Auto-Save nie vor Spielstart; Spielstand-Format abwärtskompatibel (neue Felder optional, `parseSave` mit Standardwerten).
- Leistungsbudget: F3-Messung vor und nach jeder Etappe (Ausgangswert ~540 Calls, ~235k Dreiecke, 60 FPS); Mesh-Merging bei Figuren und Fahrzeugen schafft Reserve für mehr Verkehr und Details.

## Risiken
- **Etappe 3** ändert KI, Gehweggraph und Generator gleichzeitig; Gegenmaßnahme: kleine reine Netzfunktion, `chooseTurn`-Tests, Story-Durchlauf als Regressionstest. Kurven bleiben bewusst draußen (gewählte Variante „Raster mit Varianten“); der Eindruck bleibt daher rechtwinklig, nur reicher an Typen und Bezirken.
- **Etappe 4** ist der größte Eingriff (Höhe überall, Mehrebenen-Boden, Wasser). Gegenmaßnahme: `groundHeight` bleibt Einstiegspunkt, schrittweise Einführung (zuerst Höhe ohne Brücken, dann Brücken/Tunnel), Test mit flachem Terrain als Gegenprobe.
- Gesicht/Haare/Fahrzeug-Details können Draw Calls erhöhen; Gegenmaßnahme: Mesh-Merging und Schatten nur für große Teile.
- Umfang: Etappen 3 und 4 sind jeweils mehrere Arbeitsschritte; ich melde nach jeder Etappe Stand und offene Punkte.
