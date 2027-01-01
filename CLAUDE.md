# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Befehle
- `npm run dev` startet Vite (Standard-Port 5173), `npm run build` führt `tsc --noEmit` und danach den Vite-Build aus. Ein Typfehler bricht also den Build ab, auch in Testdateien (`tsconfig` umfasst `src`).
- `npm run check` prüft alles (Typen für `src` und `e2e`, Tests, Build, Bundle-Budget); CI ruft genau das auf. `npm run size` (`scripts/bundle-size.mjs`): Bytes, die beim Start geladen werden (`index` und alle statisch eingebundenen Chunks, ohne Three.js), Budget 900 kB (2026-12-17 von 800 kB angehoben, Stand 2027-01-01: 824 kB, `src/playKit.ts` bündelt Nachgeladenes, Stadtbau in `world/cityBuild.ts`; größte Startmodule: `node scripts/startmodule.mjs`). Nur `index-*.js` zu messen täuscht, weil Rolldown gemeinsame Module je nach Importen abspaltet.
- `npm test` (Vitest, einmaliger Lauf), einzelne Datei: `npx vitest run src/gameplay/gameplay.test.ts`, einzelner Test: `npx vitest run -t "Teil des Testnamens"`.
- Weitere Skripte: `npm run typecheck` (nur Typen, `src` und `e2e`), `npm run test:cov` (Coverage mit Mindestwert 75 % Zeilen, auch in der CI; Stand 2026-12-20: 77,2 % mit `main.ts`. Quellen in Tests nie per `import.meta.glob('?raw')` laden, sonst zählen sie mit 0 Zeilen, siehe `ui/escaping.test.ts`), `npm run docs:keys` (Tastenliste neu in README und Hilfe schreiben), `npm run measure:dispatch` (Feuerwehr-Messlauf, 192 Anfahrten, rund 6 Minuten, kein Test; Vergleichswerte in `e2e/messung-feuerwehr.e2e.ts`), `npm run e2e` (Playwright, braucht Chrome; startet immer einen eigenen Server auf 5199, einen laufenden nur mit `E2E_REUSE=1`; die CI meldet wackelige Szenarien aus `test-results/results.json`).
- Es gibt keinen ESLint; die Prüfung übernimmt `tsc` mit `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` (ein ungenutzter Import bricht den Build). Node ab 22.12 (`.nvmrc`, `engines`). Tests laufen in Node ohne DOM: Logikmodule dürfen kein `document`/`window` beim Import anfassen (Three.js-Objekte ohne Renderer sind ok, siehe `vehicle.test.ts`).
- Plugin `glsl` in `vite.config.ts` entfernt im Build Kommentare, Einrückung, Leerzeichen, überflüssige Nullen und Umbrüche aus Shader-Vorlagen (`shrinkGlsl.test.ts` vergleicht alle Vorlagen vorher und nachher Baustein für Baustein) (`/* glsl */` oder `.replace('#include <…>', `…`)`); ein Kommentar mit `'` oder `}` bleibt stehen.
- Der Produktions-Build setzt eine Content-Security-Policy (Plugin `csp` in `vite.config.ts`, nur `vite build`; `style-src 'unsafe-inline'` wegen der Inline-Styles). Externe Quellen brauchen dort eine Ausnahme.
- Sprache im Projekt: Deutsch (Kommentare, UI-Texte, Commits).


Ausführliche Beschreibung jedes Punkts: `docs/ARCHITEKTUR.md` (gleiche Überschriften). **Vor Änderungen an einem Bereich dort den passenden Absatz lesen** (Fallstricke: gemeinsame Shader-Zahlen, eigene Zufallsströme, Budgets, nachgeladene Module mit `import type`).

## Architektur

Alles läuft in `src/main.ts`: Es baut Renderer, Szene und Eingabe auf, hält den Spielzustand und ruft pro Frame `update(dt)` auf. Die Module darunter sind we…
- **Welt** – `city.ts`, `render/materials.ts`
- **Shader-Vorbereitung** – `main.ts`, `chunkManager.ts`
- **Shader auf verschiedenen Grafikkarten** – Werte, die je Instanz gleich sind, immer als `flat varying` übergeben (`vBC`, `vBS`), sonst springt `floor()` je Pixel; Tiefe nur in Pixelmitten abfragen. Shader immer über `warmShaders` vorbereiten, nie direkt `compileAsync`: Mit Nachbearbeitung gelten andere Programme.
- **Himmel und Spiegelungen** – `render/sky.ts`, `render/materials.ts`
- **Licht und Farben** – `render/daynight.ts`, `render/toneCurve.ts`
- **Fenster und Anbauten** – `scripts/fps-messung.mjs`
- **Wahrzeichen** – `world/landmarkSpots.ts`, `world/landmarks.ts`
- **Wahrzeichen aus Blender** – `world/landmarks.ts`, `scripts/blender/wahrzeichen.py`
- **Umland** – `world/umlandSpots.ts`, `world/umland.ts`
- **Hauptstadt Bonn** – `src/bonn/` (`gebiet.ts`, `region.ts`, `gate.ts`, `town.ts`, `materials.ts`, `landmarks.ts`, `park.ts`, `friesdorf.ts`, `hausteile.ts` (rechnet das Fensterraster des Fassaden-Shaders nach), `auwiese.ts`, `rhein.ts`, `tunnel.ts`, `fern.ts`, `traffic.ts`, `trafficNet.ts`, `crossings.ts`, `parkedFar.ts`, `walkNet.ts`, `walkers.ts`, `fassaden.ts`, `wohnhaus.ts`, `laden.ts`, `ladenfront.ts`, `fassadenScene.ts`, `leuchten.ts`, `zeichen.ts`, `bodenzeichen.ts`, `strassenteile.ts`, `strassenbild.ts` (Schutzplanken, Schranken, Sperren), `gartendinge.ts`, `gartenbau.ts`, `halte.ts`, `ubahn.ts`, `unterwege.ts`, `bahnsteig.ts`, `strom.ts`, `faehren.ts`, `bushof.ts`, `steg.ts`, `stadion.ts`, `grossbau.ts`, `bauten.ts`, `freizeit.ts`, `friedhof.ts`, `parkbauten.ts`, `garagenplan.ts`, `garage.ts`, `muensterplan.ts`, `muenster.ts`, `muensterbild.ts` (Münster begehbar), `raumplan.ts`, `innenbau.ts`, `raumleute.ts` (Gerüst begehbarer Bauten), `hallenplan.ts`, `bahnhofshalle.ts`, `hallenbild.ts` (Empfangshalle im Hauptbahnhof), `hdgplan.ts`, `hdg.ts`, `hdgbild.ts` (Haus der Geschichte), `bahnNetz.ts`, `bahnWagen.ts`, `bahnModell.ts`, `bahnen.ts`, `bahnPax.ts` (Fahrgäste an Bahnsteigen), `roehre.ts`, `stationsplan.ts`, `station.ts`, `uebergang.ts`, `busNetz.ts`, `busse.ts`, `linienfahrt.ts` (Linie selbst fahren), `rennen.ts` (Rundkurse der Straßenrennen), `raub.ts` (Bankraub), `brand.ts` (Gebäudebrände), `bonnKapitel.ts`, `auftrag.ts` (Bonner Geschichte und Verfolgungen), `radfahrer.ts`, `radModell.ts` (Radfahrer), `pakete.ts` (Päckchen), `parken.ts` (Parkscheine, Regeln in `gameplay/parkschein.ts`), `wohnungen.ts` (kaufbare Wohnungen, Daten in `gameplay/home.ts`), `einsatz.ts`, `einsatzfahrt.ts` (Einsatzwagen auf der Fahrspur), `behoerden.ts`, `zugriff.ts`, `abseilen.ts`, `sperre.ts` (BKA, LKA, SEK, GSG 9 statt FBI, Haken `npc/ortsKraefte.ts`), `funk.ts`, `funkverkehr.ts`, `funksprache.ts`, `funkanzeige.ts`, `lagebild.ts` (Funk der Einsatzkräfte, Einsatzstellen auf Karte und Handy), `raeumdienst.ts` (Stadt reinigt die Unfallstelle), `stau.ts` (Staus, Rettungsgasse), `blitzerplan.ts`, `blitzer.ts` (Blitzer), `kontrollplan.ts`, `kontrolle.ts`, `beamter.ts`, `kontrollStart.ts` (Verkehrskontrollen, Bußgelder in `gameplay/bussgeld.ts`), `raeumkarte.ts`, `winterdienst.ts` (Räumfahrzeuge, geräumte Straßen), `stimmen.ts`, `sprueche.ts` (Passanten reden), `verkehrsrecht.ts` (Rotlicht, Unfallflucht, Ordnungsamt, Verwahrplatz; Punkte und Fahrverbot in `gameplay/fahreignung.ts`), `dienstOrte.ts`, `aufwachen.ts`, `schicht.ts` (Einsatzorte der Schichten), `durchsicht.ts`, `alltagsplan.ts` und `alltag.ts` (Wochenmarkt, Biergärten, Hofgarten, Schulen nach Uhrzeit), `weihnachtsplan.ts` (Weihnachtsmarkt im Winter), `hochwasser.ts` (Rhein über die Ufer), `werktagplan.ts`, `werktag.ts`, `werkzeug.ts`, `stadtreinigung.ts`, `werktagStart.ts` (Baustellen, Müllabfuhr, Kehrmaschinen); Jahreszeiten und Schneedecke für alle Karten in `world/jahreszeit.ts`, Wochentage in `world/wochentag.ts`), begehbare Läden `gameplay/bonnShops.ts`, `world/bonnShopLayout.ts`, `world/bonnRooms.ts`, `scripts/bonn/kacheln.mjs`, `scripts/bonn/baujahre.mjs`, `scripts/bonn/gaerten.mjs`, `scripts/blender/bonn_*.py`, Vorlagen `docs/BONN-VORLAGEN.md`: Kacheln immer mit `node --no-warnings scripts/bonn/bauen.mjs <Datenordner> --port=<Dev-Server> [Ausschnitt]` bauen: Das Skript kennt die Reihenfolge aller Nacharbeiten (`fahrbahnglatt`, `durchlass`, `wegluecken`, `anschluss`, `bahnbruecken`, `orte`, `garagen`, `sperren`, Karte, `stellfrei`, `busse`, `dienst`, `fern`) und lässt unveränderte Dateien, wie sie in Git liegen; Dateien in `public/bonn/` lesen und schreiben Skripte nur über `scripts/bonn/datei.mjs`, Tests über `bonnDatei` (`src/bonn/testdaten.ts`), weil alte Stände gepackt und neue ungepackt sind, Berichtigungen nur in `scripts/bonn/korrektur.mjs` (nach Änderungen an Brückenhöhen den Zwischenspeicher `deck.v8` löschen), Wegweiserziele nur in `scripts/bonn/vorwegweiser.mjs`, neue Tunnel nur in `tunnel.mjs`, Kacheln in `public/bonn/` nie von Hand ändern, Straßen dort nur über `bonnTown`, Läden und Firmen erfunden, Quellenangabe OpenStreetMap stehen lassen
- **Umland aus Blender** – `world/country.ts`, `world/specialScene.ts`, `scripts/blender/umland.py`
- **Schiffe aus Blender** – `world/umland.ts`, `scripts/blender/schiffe.py`
- **Autobahn aus Blender** – `world/highway.ts`, `world/rampMesh.ts`, `scripts/blender/autobahn.py`
- **Raststätte aus Blender** – `world/restStop.ts`, `scripts/blender/raststaette.py`
- **Flugsicht und Fernstadt** – `world/farCity.ts`, `render/atmosphere.ts`
- **Stadtteile aus dem Hintergrund** – `world/chunkFeed.ts`, `world/chunk.worker.ts`: Was `generateChunk` aus dem Spielstand liest oder nebenbei einträgt, muss über `FeedOrder` und `adoptChunk`.
- **Vorbauen im Leerlauf** – `render/prebuild.ts`
- **Ruckler suchen** – siehe `docs/ARCHITEKTUR.md`
- **Nebel und Sandsturm** – `main.ts`, `render/sandstorm.ts`
- **Öffnungszeiten** – `chunkManager.ts`
- **Stadtleben** – `gameplay/crowd.ts`, `e2e/rettung.e2e.ts`
- **Grafikstufe** – `ui/settings.ts`, `main.ts`
- **Menüs/Zustand** – `src/ui/menus.ts`, `main.ts`
- **Kampf** – `weapons.ts`, `grenades.ts`
- **Gelände** – `src/world/terrain.ts`, `wild.ts`
- **Fahrzeuge** – `src/vehicles/vehicle.ts`, `vehicles/carBody.ts`
- **Blinker des eigenen Wagens** – `vehicles/autoBlinker.ts`, `main.ts`
- **Bauteile und sichtbarer Schaden** – `vehicles/bodyShell.ts`, `vehicles/bodyDamage.ts`, `vehicles/looseParts.ts`
- **Fahrerplatz in der Ego-Ansicht** – `vehicles/cockpit.ts`, `vehicles/cockpitPlan.ts`, `vehicles/cockpitAnzeige.ts`, `render/cockpitMat.ts`, `scripts/blender/cockpits.py` (je Typ eine Datei in `vehicles/cockpit/`)
- **Fahr-KI** – `traffic/pathDriver.ts` (Basis, auch für Bonn), `traffic/trafficAI.ts`, `traffic/lanePath.ts`
- **Zweirad-Sturz** – `vehicles/bikeFall.ts`, `main.ts`
- **Verkehr und NPCs** – `signals.ts`, `pedGraph.ts`
- **Immobilien** – `gameplay/home.ts`, `interior.ts`
- **Fortschritt** – `gameplay/completion.ts`, `main.ts`
- **Gameplay** – `progress.ts`, `health.ts`
- **Bankraub** – `gameplay/bankHeist.ts`, `main.ts`
- **Waffengefühl** – `combat/recoil.ts`, `combat/mods.ts`
- **Fahrgefühl** – `vehicles/handling.ts`, `vehicles/realDrive.ts`
- **Story-Engine** – `gameplay/quests.ts`, `gameplay/storyActors.ts`
- **Läden/Interiors** – `gameplay/shops.ts`, `world/parking.ts`
- **Große Karte** – `ui/bigMap.ts`, `gameplay/shopBuy.ts`
- **UI** – `src/ui/minimap.ts`
- **Radio** – `audio/radio.ts`, `audio/sendung.ts`, `audio/musik.ts`, `audio/klang.ts` (im Worker), `audio/redaktion.ts` (Meldungen), `audio/radioLage.ts`, `audio/stimme.ts` (nur lokale Stimmen)
- **Audio/Effekte**
- **Dachabschlüsse** – `world/crowns.ts`
- **Brücken** – `world/overpassScene.ts`, `world/civic.ts`, `scripts/blender/bruecken.py`
- **Rampen sind massiv** – `world/rampSolid.ts`, `city.ts`
- **Ladenzeile** – `render/shopNames.ts`, `chunkManager.ts`, Auslagen `render/wares.ts`, `scripts/blender/auslagen.py`
- **Zielmarker** – `render/markerBeam.ts`
- **Ladenlicht**
- **Straßenbahn-Strecke** – `trains/tramTrack.ts`, `world/tramRoute.ts`
- **Parkhaus und Fußgängerbrücke** – `world/deckDetail.ts`, `city.ts`
- **Dächer und Sondergrundstücke** – `world/lotScene.ts`, `world/roofDetail.ts`
- **Stadtfluss** – `world/river.ts`, `world/riverScene.ts`
- **Landschaft** – `world/fields.ts`, `wild.ts`
- **Props-Material**
- **Strand** – `world/beach.ts`, `world/withModel.ts`, `world/beachLife.ts`, `scripts/blender/strand.py`
- **Strandweg** – `world/beachPath.ts`
- **Stunt-Rampen** – `world/ramps.ts`, `gameplay/stunts.ts`
- **Kopfgeld** – `gameplay/bounty.ts`, `gameplay/bountyWiring.ts`
- **Flieger abschießen** – `combat/airTarget.ts`, `main.ts`
- **Treffbare Figuren** – `main.ts`, `npc/underWheels.ts`
- **Flugzeug-Einsätze** – `gameplay/airMissions.ts`, `gameplay/airMissionWiring.ts`
- **Straßenrennen** – `gameplay/race.ts`
- **Schießstand** – `gameplay/shootingRange.ts`, `main.ts`
- **Innenraum-Licht und Kundschaft** – `render/sceneSetup.ts`, `world/interiorLayout.ts`: Die Zahl der Lichter in der Szene darf sich nie ändern (sonst übersetzt Three.js alle Shader neu).
- **Leben im Raum** – `interiorPlan.ts`
- **Innenraum-Ablauf** – `gameplay/interiorActions.ts`, `main.ts`
- **Zufallsereignisse** – `gameplay/streetEvents.ts`, `main.ts`
- **Fahrkunst** – `gameplay/driveSkill.ts`, `main.ts`
- **Einsatzfahrten** – `gameplay/duty.ts`, `main.ts`
- **Päckchen** – `world/collectibles.ts`, `world/collectibleMesh.ts`
- **Ringbahn** – `world/ringLine.ts`, `trains/ringTrain.ts`
- **Buslinien und Fahrplan** – `traffic/busLines.ts`, `traffic/busService.ts`
- **Busbahnhof in Betrieb** – `traffic/zobTerminal.ts`, `traffic/zobPaths.ts`
- **Bahn** – `src/world/rail.ts`, `src/trains/train.ts`
- **Ring-Abstecher zum Hauptbahnhof** – `world/ringSpur.ts`, `trains/ringTrain.ts`
- **Bahn-Grafik** – `render/mesher.ts`, `world/railGeo.ts`
- **Hinderniserkennung der Züge** – `trains/obstacles.ts`, `main.ts`
- **E-Werk aus Blender** – `gameplay/powerPlantMesh.ts`, `scripts/blender/kraftwerk.py`
- **E-Werk** – `world/powerPlant.ts`, `terrain.ts`

- **Schilder-Atlas** – `render/atlasCells.ts`, `render/labels.ts`
- **Regen unter Dächern** – `render/rainCover.ts`, `render/weather.ts`
- **Fahrbahnpfeile am Stadtrand** – `world/roadMarks.ts`
- **Nachgeladene Teile des Starts (D1)** – `src/playKit.ts`, `render/labelArt.ts`, `world/wild.ts` (`setWildFill`), `world/cityBuild.ts` (`setCityFill`), `world/*Build.ts`, `ui/navRoute.ts`, `gameplay/driveSkill.ts`
- **Startbildschirm und erstes Bild** – `render/firstFrame.ts`, `render/lateShaders.ts` (Materialien, die erst im Spiel auftauchen, dort eintragen), `main.ts`, `index.html`
- **Modelldateien laden** – `src/binFile.ts`, `src/modelsLoad.ts`, `scripts/startzeit.mjs`
- **Skripte und CI** – `scripts/lib/browser.mjs`, `.github/workflows/ci.yml`
## Einsätze, Wracks, Zerstörung

- **Aus- und Einrücken** – `traffic/stationRuns.ts`
- **Sichtbarkeit der zusammengelegten Meshes** – `main.ts`
- **Rechenzeit beim Zeichnen** – `render/drawCost.ts`
- **Großschadenslage** – `traffic/majorIncident.ts`, `traffic/closureDecor.ts`
- **Großer Abschleppwagen** – `traffic/flatbedModel.ts`, `flatbedDims.ts`
- **Abschlepptechnik aus Blender** – `traffic/towGear.ts`, `towLoad.ts`, `towAnim.ts`, `towDuty.ts`, `scripts/blender/abschleppen.py`: Teile und Bewegungsabläufe kommen aus dem Skript, Zeiten nur dort ändern
- **Rettungsdienst** – `traffic/medics.ts`, `traffic/stretcher.ts`, `scripts/blender/rettung.py`
- **Wrack-Einsatz** – `traffic/rescue.ts`, `main.ts`
- **Rettungshubschrauber** – `traffic/rescueHeli.ts`, `scripts/blender/rettungsheli.py`
- **Unfälle** – `npc/investigation.ts`, `npc/pedestrians.ts`
- **Schaulustige** – `main.ts`
- **Unfallort mit mehreren Opfern** – `e2e/unfallort.e2e.ts`
- **Notruf-Wagen** – `traffic/dispatch.ts`, `traffic/autodrive.ts`, `traffic/kerbPark.ts`
- **Straßencharakter** – `city.ts`, `world/roadMarks.ts`
- **Straßenmöbel-Formen** – `world/propShapes.ts`, `render/materials.ts`
- **Parkmöbel und Spielgeräte aus Blender** – `world/playground.ts`, `scripts/blender/park.py`
- **Schnellreise** – `world/travelSpots.ts`, `ui/menus.ts`
- **Gehwege aus Blender** – `world/walkways.ts`, `scripts/blender/gehweg.py`
- **Stadttechnik aus Blender** – `world/cameraMesh.ts`, `scripts/blender/stadttechnik.py`
- **Müllabfuhr** – `traffic/refuse.ts`, `gameplay/dutyWiring.ts`
- **Zerbrechliches Straßenmöbel** – `gameplay/debris.ts`, `world/propFilter.ts`
- **Autoklau und -verkauf** – `gameplay/ejected.ts`, `gameplay/carSale.ts`
- **Begehbare Gebäude** – `gameplay/shops.ts`, `gameplay/floors.ts`
- **Navi** – `ui/navRoute.ts`, `ui/minimap.ts`
- **Eisenbahn** – `trains/train.ts`, `main.ts`
- **Tatortarbeit, Erste Hilfe und Sperren-Deko** – `npc/investigation.ts`, `npc/firstAid.ts`
- **Nachgeladene Nebensysteme** – `npc/helicopter.ts`, `npc/heliRules.ts`
- **Nachgeladen** – `ui/gamepadDom.ts`, `traffic/dispatch.ts`
- **Feuerwache begehbar** – `world/interior.ts`, `shopBuy.ts`
- **Rettungswache begehbar** – `world/interior.ts`, `interiorPlan.ts`
- **Bahnhofshalle begehbar** – `world/rail.ts`, `world/interior.ts`
- **Krankenhaus** – `world/civic.ts`, `world/interior.ts`
- **Flughafen** – `world/interior.ts`, `interiorPlan.ts`
- **Läden Details** – `world/interior.ts`, `interiorPlan.ts`
- **Gefängnis** – `world/prisonLayout.ts`, `gameplay/custody.ts`, `scripts/blender/gefaengnis.py`
- **Studio, Bibliothek, Kirche** – `gameplay/wellness.ts`
- **Friseur** – `gameplay/barber.ts`, `gameplay/playerLook.ts`, `scripts/blender/friseur.py`
- **Juwelier** – `gameplay/hiding.ts`, `gameplay/phone.ts`
- **Figuren-Körper** – `npc/humanBody.ts`, `npc/umbrellas.ts`
- **Frisuren und Bärte** – `npc/humanBody.ts`, `scripts/blender/haare.py`
- **Figuren-Posen** – `npc/human.ts`, `main.ts`
- **Militärfahrzeuge, Zweiräder, Boote** – `vehicles/militaryModel.ts`, `vehicles/riderModel.ts`
- **Propellermaschinen** – `airport.ts`, `airfield.ts`
- **Einrichtung aus Blender** – `world/furnishing.ts`, `scripts/blender/einrichtung.py`
- **Ladeneinrichtung aus Blender** – `world/furnishing.ts`, `world/armsRack.ts`, `scripts/blender/laden.py`
- **Diensträume aus Blender** – `world/furnishing.ts`, `scripts/blender/wachen.py`
- **Übrige Räume aus Blender** – `world/furnishing.ts`, `scripts/blender/raeume.py`
- **Raumhülle aus Blender** – `world/roomShell.ts`, `world/roomTextures.ts`, `scripts/blender/raumhuelle.py`, `scripts/blender/nutzraum.py`
- **Innenraum-Details** – `world/interiorDetails.ts`
- **Bodenbeschriftung**
- **Boden und Bäume** – `world/treeLook.ts`
- **Straßenoptik** – `world/parkDesign.ts`, `civic.ts`
- **Nachtlicht** – `world/nightSpots.ts`, `world/nightScene.ts`
- **Innenhöfe** – `world/courtyards.ts`, `world/yardDetail.ts`
- **Schilder und Absperrungen** – `render/trafficSigns.ts`, `render/labels.ts`
- **Fassaden aus Blender** – `world/facade.ts`, `world/facadeScene.ts`, `world/partField.ts`, `scripts/blender/fassaden.py`
- **Sonderbauten aus Blender** – `world/specials.ts`, `world/specialScene.ts`, `scripts/blender/sonderbau.py`, `verkehrsbau.py`
- **Eingänge** – `world/turnLot.ts`, `world/doors.test.ts`
- **Hochhausfassaden** – `scripts/grafik-bilder.mjs`
- **HUD** – `ui/hud.ts`, `main.ts`
- **Bildrate vergleichen** – `node scripts/fps-vergleich.mjs <Port alt> <Port neu>`

## Ausgelagerte Teile von main.ts

`gameplay/saveState.ts` (Zustand ↔ Spielstand, `snapshotToSave`/`saveToState`, mit Rundlauf-Test; Formatänderung: `SAVE_VERSION` in `gameplay/save.ts` erhöhe…
Weitere Wiring-Module (Fabrik mit Env-Objekt aus Gettern/Rückrufen): `gameplay/dutyWiring.ts` (Einsatzfahrten), `vehicles/damageWiring.ts` (Fahrzeugschaden, …
`gameplay/policeEvents.ts` (`createPoliceEvents`: Panzerbeschuss, Überfahren, Festnahme am Steuer und zu Fuß, `PoliceEventsEnv`), `gameplay/contacts.ts` (`co…
**Controller:** `ui/gamepad.ts` (rein: `PAD_MAP` je Lage, `createPadDriver` löst dieselben logischen Tasten aus wie die Tastatur, `padAnalog`), `ui/gamepadDo…
**Handy (Taste P):** `gameplay/phone.ts` (Seiten, `PhoneMenu`, `PhoneEnv`, rein und testbar; Startseite höchstens neun Einträge, nur Ziffern 1 bis 9), `ui/ph…
Notruf-Details: Einsatzwagen kommen überall an Land hin (`dispatchableAt`; im Umland Start und Route aus `traffic/wildAccess.ts`), sind im Dienst robust (`MI…
- **Überfälle** – `gameplay/holdup.ts`, `main.ts`
- **Einbruch bei Nacht** – `gameplay/burglary.ts`, `gameplay/burglaryWiring.ts`
- **Fahndung nach dem Kennzeichen** – `gameplay/plateWatch.ts`, `gameplay/plateWiring.ts`
- **Zeugen** – `main.ts`
- **Polizeiwache begehbar** – `gameplay/doorAccess.ts`
- **Wochenmarkt aus Blender** – `world/civic.ts`, `scripts/blender/markt.py`
- **Marktstände** – `e2e/perf.e2e.ts`
- **Laden-Überfall draußen** – `gameplay/robberyAftermath.ts`
- **Stand-Überfall**
- **Einsatzfahrten** – `traffic/netRoute.ts`, `world/network.ts`
- **Dev-Schalter für Tests** – `src/devFlags.ts`
- **E2E-Dateien** – `playwright.config.ts`
- **Story-Durchlauf** – `e2e/story.e2e.ts`, `e2e/missionen.e2e.ts`
- **E2E für neue Funktionen** – `e2e/ueberfaelle.e2e.ts`
- **Bautrupp** – `traffic/repairCrew.ts`
- **Militär bei 5 Sternen** – `gameplay/flightWiring.ts`
- **Panzer des Spielers** – `vehicles/tankModel.ts`, `combat/playerFire.ts`
- **Unternehmen** – `gameplay/business.ts`, `gameplay/businessWiring.ts`
- **Weitere Wiring-Module** – `combat/playerFire.ts`, `gameplay/flightWiring.ts`
- **Parkhaus und Ringbahnhof aus Blender** – `world/deckModels.ts`, `scripts/blender/parkhaus.py`
- **Gegenstände aus Blender, Angel** – `traffic/gearModels.ts`, `gameplay/fishingGear.ts`, `scripts/blender/gegenstaende.py`
- **Tatortarbeit des FBI** – `npc/sceneWork.ts`, `npc/pose.ts`, `scripts/blender/spurensicherung.py`
- **Einsatzmittel aus Blender** – `traffic/gearModels.ts`, `scripts/blender/einsatz.py`
- **Fluss und Bahnübergang aus Blender** – `world/riverScene.ts`, `trains/crossing.ts`, `scripts/blender/ufer.py`
- **Baustellen und Schrottplätze aus Blender** – `world/siteDetail.ts`, `scripts/blender/baustelle.py`
- **Haltestellen und Bahnsteige aus Blender** – `world/stopModels.ts`, `scripts/blender/halte.py`
- **Höfe und Dächer aus Blender** – `world/nearSwap.ts`, `scripts/blender/hof.py`
- **Vorfeld und Basis aus Blender** – `world/gear.ts`, `scripts/blender/vorfeld.py`
- **Militärbasis-Ausstattung** – `world/military.ts`, `world/siteDecor.ts`
- **Gleiszaun und Bahnsteig-Ausstattung** – `world/railGeo.ts`, `trains/crossing.ts`
- **Bahn-Feinschliff** – `train.ts`, `ringTrain.ts`

## Testen im Browser
- Im Dev-Modus gibt `main.ts` `window.__game` frei (u. a. `step(dt)`, `setTime`, `weather`, `story`, `side`, `shop`, `police`, `stats`, `wanted`, `info()`, `playerHuman` für Posen der Spielerfigur). Logik lässt sich mit `__game.step(0.05)` schnell simulieren, ohne auf Frames zu warten.
- Synthetische Tastenevents (`KeyboardEvent`) steuern das Spiel, schalten aber kein Audio frei. Dafür ist ein echter Tastendruck nötig.
- Der Spielstand liegt in localStorage (`gta-save-v1`) und wird per `beforeunload` überschrieben. Zum Zurücksetzen in Tests Umschalt+N (synthetisches Event mit `shiftKey: true`) statt `localStorage.clear()`.
- F3 blendet FPS, Drawcalls und Dreiecke ein.
- Bildschirmfotos: mit `?manual` setzt `__game.look(cx, cy, cz, tx, ty, tz)` die Kamera frei (nach dem letzten `step` aufrufen, `step` setzt sie zurück), `setTime(0.5)` = Mittag.

## Stand
Der frühere Umsetzungsplan `PLAN.md` liegt nur noch im Git-Verlauf (`git show 2fb27f3~1:PLAN.md`). Spieltest: `docs/SPIELTEST.md`, Änderungen: `CHANGELOG.md`.
Alle Roadmap-Phasen (`docs/ROADMAP.md`) sind erledigt, ebenso die Wunschliste `docs/GTA Spielverbesserungen.txt` bis auf die in `HANDOFF.md` genannten Lücken. Offene Ideen und Test-Hinweise stehen in `HANDOFF.md`.
