# PLAN.md – Verbesserungsplan GTA (Three.js/TypeScript/Vite)

Erstellt am 2026-12-03 aus Spieltest und Code-Durchsicht. **PLAN.md ist die Arbeitsgrundlage für Umsetzung und Tests.** Der vorige Plan (alle Punkte erledigt) liegt in der Git-Historie (`git show 9370749:PLAN.md`). Ausführlicher Bericht mit Bildern im Obsidian-Vault: `01 Projects/Eigenes GTA/Testbericht und Verbesserungsplan 2026-12-03.md`.

## 1. Ist-Zustand (2026-12-03, Branch `feat/design-bahn-bruecken`, Commit 9370749)
- `npm run check` grün (714 Tests in 106 Dateien), `npm run e2e` 36/36 in 3,0 min, im Spieltest 0 Skript- und Konsolenfehler.
- Bundle 600,7 kB (Budget 650 kB, HANDOFF nannte 547 kB). Dreiecke Stadt 467k/510k, Stadtrand 505k/550k, Wüste 99k/110k.
- `npm run test:cov` zeigt 87,4 % Zeilen, aber `main.ts` (3074 Zeilen) fehlt im Bericht (siehe T3).
- Spieltest: Playwright-Skripte (Chrome 1280×720, `?seed&manual`), 22 Bildschirmfotos, Fahrwerte, Fahndung, Orte, Läden, Karte, Neuladen.

## 2. Maßnahmen
Format: Nr | Fund | Priorität | Aufwand (S ≤ 2 h, M ≤ 1 Tag, L mehr) | Fertig wenn

### Phase 0 – Vorarbeit
- [x] V1 | PR #16 (Bahn- und Brückendesign) prüfen und mergen; dieser Branch baut darauf auf | P1 | S | `main` enthält PR #16, Folge-PRs zielen auf `main`
- [x] V2 | HANDOFF und CLAUDE.md nachziehen (gemergter PR als offen genannt, Bundle- und Coverage-Werte) | P3 | S | keine erledigten Schritte als offen, Werte gemessen

### Phase 1 – Spielstand und Regeln absichern
- [x] A1 | Tod per Neuladen umgehbar: Im Todesbildschirm speichert `beforeunload`, Leben wird auf 1 geklemmt (`saveState.ts:21`), Geld bleibt (gemessen $2000 → $2000) | P1 | M | E2E: sterben, neu laden → Geldverlust und volle Gesundheit
- [x] A2 | Fahndung und Haft fehlen im Spielstand: 4 Sterne → Neuladen → 0; Haft endet beim Neuladen | P1 | M | E2E: Sterne und Restzeit der Haft bleiben nach dem Neuladen
- [x] A3 | Umschalt+N (`main.ts:2951`) und „Neues Spiel“ (`menus.ts:164/182`) löschen den einzigen Spielstand ohne Rückfrage, auch im Build; Umschalt ist die Renntaste | P1 | S | Umschalt+N nur im Dev-Modus, Rückfrage im Menü, Kopie vor dem Löschen
- [x] A4 | Entwicklertasten T (Zeit), R (Regen), F4 (Trefferkörper) im Build aktiv (`update()` ohne Dev-Prüfung) | P2 | S | im Build wirkungslos, Hilfe und README aus `keyHelp.ts` neu erzeugt
- [x] A5 | Tastennamen auf QWERTZ vertauscht: Hilfe nennt „Z links schießen“, „Y Zeitraffer“, gemeint sind physische Codes (`keymap.ts:29`) | P2 | S | Anzeige über `navigator.keyboard.getLayoutMap()`, sonst deutsche Belegung; Einheitentest

### Phase 2 – Steuerung und Kamera
- [x] B1 | Keine Zeigersperre: Kamera nur bei gedrückter Maustaste, Schießen mit G | P1 | L | Maus dreht frei, Linksklick schießt, Rechtsklick zielt, G bleibt; Einstellungen Empfindlichkeit und Y-Umkehr
- [x] A7 | Kamera blickt durch Hauswände (Kollision nur gegen Fahrzeuge, `main.ts:1263`) | P1 | M | E2E an einer Hauswand: Kamera bleibt vor der Wand
- [x] B2 | Zielhilfe erfasst nur gehende Passanten und rennende Polizisten (`main.ts:1900`) | P2 | S | auch stehende/schießende Beamte, Wachen, Militär; Test
- [x] A9 | Aussteigen über ca. 22 km/h tut nichts, ohne Hinweis; immer links (`main.ts:1194`) | P3 | S | Hinweis oder Abspringen; freie Seite
- [x] B4 | Unter 20 FPS Zeitlupe (ein `update` je Bild, höchstens 0,05 s) | P2 | M | feste Teilschritte; gleiche Spielzeit bei 15 FPS

### Phase 3 – Kleine Fehler und Oberfläche
- [x] A6 | Schwimmhaltung bleibt im Laden/nach Teleport (`swimming` nur in `footWorld`, `main.ts:1015`) | P2 | S | Zurücksetzen in `enterShop`, `tp`, Respawn, Reise
- [x] A8 | Doppelte Straßennamen (Bismarckstraße, Sonnenallee, Stadionallee je waagerecht und senkrecht; `names.ts:32`) | P2 | S | Test: kein Name in beiden Achsen
- [x] A10 | Startpunkt (55, 55) auf den Straßenbahngleisen | P3 | S | Start auf dem Gehweg
- [x] A11 | Ortsanzeige im Laden, Einsteige-Hinweis im Todesbildschirm | P3 | S | ausgeblendet
- [x] A12 | „E: Laden verlassen“ auch in Bank, Krankenhaus, Wache | P3 | S | Text je Art
- [x] A13 | Kunde in der Bank steht schräg | P3 | S | Ursache geklärt
- [x] C3 | Karte: Legende läuft bei 720p aus dem Bild, „S“ dreifach, Straßenbahn und Mission gleich gelb | P2 | M | Legende passt, Symbole eindeutig
- [x] B5 | Jeder Schuss gibt Fahndung, auch ohne Zeugen in der Wüste | P3 | S | nur mit Zeugen oder in der Stadt

### Phase 4 – Grafik
- [x] C1 | Nachts flächig beige ausgeleuchteter Asphalt | P2 | M | Laternenkegel, Budgets in `e2e/perf.e2e.ts` eingehalten
- [x] C2 | Innenräume: Deckenlicht überstrahlt, Bank leer, Schild verdeckt | P3 | M | Vorher/nachher-Bilder

### Phase 5 – Balance (braucht Handtest)
- [x] D1 | Tod kostet höchstens $300, Waffen bleiben | P2 | M | Wirtschaftstabelle, neue Staffel, Waffen bei Festnahme einziehen
- [x] D2 | Fahndung 4–5 Sterne: Entkommen möglich? | P2 | S | Handtest dokumentiert, Werte angepasst
  - D1 umgesetzt: Tod 10 %, Festnahme 15 % über $150, Obergrenze `penaltyCap(level)` ($300 auf Stufe 1, +$150 je Stufe, höchstens $2000, Festnahme ×1,5); Festnahme zieht Waffen ein (`Loadout.confiscate`, auch beim Neuladen). Wirtschaftstabelle im Vault.
  - D2 gemessen (Fahrt auf gerader Landstraße): Hubschrauber mit 30 m/s holte bei 4 Sternen jedes Auto unter ~110 km/h ein. Jetzt bei 4 Sternen 24 m/s (`heliSpeedFor`): Entkommen mit 108 km/h nach 68 s, 5 Sterne unverändert (ab ~125 km/h oder Versteck). Spielgefühl im Handtest prüfen.

### Phase 6 – Technik
- [x] T3 | Coverage zählt ungeladene Dateien nicht (main.ts fehlt), Schwelle 69 % greift nicht | P2 | S | Bericht enthält main.ts, Schwelle neu gesetzt
  - Ursache war nicht Vitest, sondern `ui/escaping.test.ts`: `import.meta.glob('?raw')` lud alle Quellen als Modul, damit galten sie als getestet und zählten mit 0 Zeilen (lokal und in der CI). Jetzt über `node:fs`; ehrlicher Wert 71,8 % (vorher scheinbar 87,5 %), Schwelle 70 %.
- [x] T1 | Bundle +54 kB auf dem Branch | P3 | M | Innenräume/Story nachladen, unter 560 kB
  - Verworfen (2026-12-03): Three.js liegt schon in einem eigenen Chunk, die 613,6 kB sind reiner Spielcode. Größte Module (esbuild): `main.ts` 69 kB, `vehicle.ts` 36, `city.ts` 31, `police.ts` 23, `chunkManager.ts` 22, `interior.ts` 22, `story.ts` 19. Nachladen von Innenraum und Story spart ca. 41 kB, Ziel 560 kB bleibt verfehlt; Ladenbetreten würde asynchron (viele E2E-Szenarien betroffen), beim Spielstart lädt der Rest ohnehin sofort. Stattdessen CI-Budget von 650 auf 630 kB gesenkt, damit weiteres Wachstum auffällt.
- [x] T4 | `main.ts` wächst (2851 → 3074 Zeilen) | P3 | L | Tod/Respawn, Fahren, Karte ausgelagert, unter 2600 Zeilen
  - 3074 → 2555 Zeilen. Ausgelagert: Einsatzfahrten (`gameplay/dutyWiring.ts`), Szenenaufbau und Scheinwerfer (`render/sceneSetup.ts`), Fahrzeugschaden (`vehicles/damageWiring.ts`), Handy-Aktionen (`gameplay/phoneWiring.ts`), Kartenpunkte (`ui/mapDots.ts`), Kamera (`render/cameraRig.ts`), Geschosse/Treffer/Explosion/Feindfeuer (`combat/bulletWiring.ts`), Mitfahrt (`gameplay/ridingWiring.ts`). Abweichung: Tod/Respawn und Fahren bleiben in `main.ts`, beide greifen auf sehr viel Spielzustand zu (Cines, Fahndung, Spielstand); die Karte ist ausgelagert.
- [x] T5 | Vitest-Isolation kostet ca. 8,6 s | P3 | S | `isolate: false` stabil oder verworfen
  - Verworfen: ohne Isolation 6,7 s statt 12,7 s, aber in gemischter Dateireihenfolge schlug `vehicle.test.ts` („lenkt nach links“) einmal fehl, ein anderer Test hinterlässt globalen Zustand. Ursache nicht gesucht.

### Phase 7 – Handtest (braucht einen Menschen)
- [ ] M1 | Ton, Controller, schwacher Grafikchip, Spielgefühl nach `docs/SPIELTEST.md` | P2 | S | Protokoll eingetragen

## 3. Vorgehen
- Je Phase ein Branch `feat/<phase>` und ein PR, gemergt nur nach Freigabe. Jede Maßnahme ein eigener Commit, Rückgängig per `git revert`.
- Nach jeder Phase `npm run check` und `npm run e2e`; Grafik zusätzlich Bilder mit `?manual` und `__game.look`, Leistung mit `e2e/perf.e2e.ts`.
- Abweichungen vom Kriterium unter „Neu gefunden“ notieren.

## Neu gefunden (während der Umsetzung)
- A1/A2: Fahndung (`heat`, `lethal`) und Haft (`jail`, Restsekunden) sind optionale Felder im Spielstand wie `bank`; alte Stände bleiben lesbar, daher kein `SAVE_VERSION`-Sprung. Ein offener Tod oder eine offene Festnahme (Todesbildschirm, Sturz- oder Festnahme-Animation) wird beim Speichern abgerechnet (`settlePendingDeath` in `gameplay/saveState.ts`): Geldverlust, volle Gesundheit, Aufwachpunkt bzw. Gefängnis mit Haftzeit. Ein Beleg dafür ist `e2e/spielstand.e2e.ts`. Die Kaution bietet ein neu geladener Stand nicht mehr an (es gilt der Weg ins Gefängnis).
- A3: Rückfrage als eigener Menübildschirm (Abbrechen vorausgewählt), Kopie in `gta-save-v1-geloescht` (`DELETED_KEY`). Umschalt+N bleibt im Dev-Modus für die Browsertests.
- A4: Im Build gegengeprüft: `KeyN`, `KeyT`, `KeyR` und `TREFFERKÖRPER` kommen im Bundle nicht mehr vor.
- A5: Ohne `getLayoutMap` (Firefox, Safari) gilt die deutsche Belegung; wer dort eine US-Tastatur nutzt, sieht Y und Z vertauscht. Hinweis „Y halten: Zeitraffer“ heißt jetzt „Y: Zeitraffer (halten)“, damit `localizeKeys` ihn erfasst.
- Phase 1 abgeschlossen (2026-12-03): `npm run check` 723/723, `npm run e2e` 38/38, Bundle 604,9 kB (+4,2 kB).
- B1: Zeigersperre nur per Klick auf die Spielfläche (nicht über Menüknöpfe), Esc gibt den Zeiger frei und pausiert; dasselbe Esc setzt das Spiel nicht gleich fort (`lockLostAt`). Ohne Sperre dreht Ziehen wie bisher. Linksklick = G (zielen und schießen), Rechtsklick nur zielen (`gunDown`/`triggerDown` in `main.ts`). Einstellungen `mouse` (25 bis 300 %) und `invertY`.
- A7: `keepCameraOutOfWalls` (Strahl Kopf bzw. Fahrzeug → Kamera gegen Gebäude, sofort heran, weich zurück mit 8 m/s). Prüfung in `e2e/steuerung.e2e.ts`.
- B2: Der Befund stimmte nicht: Beamte, Wachen und Soldaten kennen nur `run`/`down`, Passanten `walk`/`down`; erfasst waren also alle lebenden Ziele. Echter Fehler: Zielhilfe rastete auf Ziele hinter Wänden ein. Neu `pickAimTarget` (`combat/hitbox.ts`): Sichtlinie, Bedrohungen (Fahndung, Soldat, Wache) mit 1,5-fachem Kegel und Vorrang.
- A9: Über `EXIT_SPEED` (6 m/s) bremst F den Wagen ab und steigt dann aus (erneut F fährt weiter); links blockiert → rechts aussteigen.
- B4: `frameSteps` (`src/timestep.ts`): Teilschritte bis 0,05 s, höchstens 4 je Bild (unter 5 FPS weiter Zeitlupe, gewollt gegen Aufschaukeln). `pressed` wird am Ende jedes `update` geleert, ein Tastendruck zählt also nur im ersten Teilschritt.
- A6: Keine hängende Schwimmhaltung: Das Bild zeigte die Ruhepose „Hände an der Hüfte“, deren Ellbogen nach vorn statt nach innen knickte. Oberarme haben jetzt die Euler-Reihenfolge XZY und eine Drehung um die eigene Achse (Pose-Wert 11). Ebenso korrigiert: „Blick auf die Uhr“ (Hand war über dem Kopf). `swimming` wird weiter nur zu Fuß gesetzt, das ist harmlos.
- A8: Eigene Namenslisten je Achse (23 Haupt-, 41 Nebenstraßen); Nebenstraßen fortlaufend gezählt. Ortsnamen im Spiel ändern sich dadurch.
- A10: `PLAYER_START` (Gehweg östlich der Startkreuzung) für Start und Schnellreise „Stadtmitte“; Fahrzeuge und Missionsangebot bleiben an `START_X/Z`.
- A13: Kein Fehler: Wachmann am Bildrand, Verzerrung durch die Weitwinkelkamera im Innenraum (80°, nach unten geneigt); der Geldautomat daneben kippt genauso.
- C3: Legende im Querformat ab 1000 px zweispaltig neben der Karte; Schrottplatz X, Stunt-Rampe ↗ (`STUNT_SYMBOL`), Straßenbahn türkis.
- B5: `shotHeard` in `main.ts`: Stadt immer, im Umland nur mit Zeugen (Passanten 60 m, Beamte 90 m, KI-Fahrer 50 m).
- C1: Ursache war die Form der Lichtpfütze (`lampPool` in `render/materials.ts`, Radius etwa 5 m): Die vier Ecken einer Kreuzung überlappten zu einer beigen Fläche. Jetzt heller Kern `exp(-r²/14)` plus schwacher Saum, Farbe etwas weißer. Nur Shader, keine Dreiecke.
- C2: Bank mit niedrigerem Tresor (Schild frei), Beratungstisch, Absperrpfosten, Pflanzen und Bildern (Kollision in `interiorBoxes`). Raumlichter 32/25 statt 45/35 und 1,1 m unter der Decke statt 0,5 m.
- Nebenbei: `human.test.ts` „bleibt im Stand nicht starr“ war wackelig (zufällige Ruhepose fehlte in rund 3 % der Läufe), jetzt 200 s Spielzeit.
- Geprüft (2026-12-04, war offen): Straßenbahn neben der Fahrspur. Die Bahn ist nur ±1,15 m breit (Gleiskörper ±1,45 m), Fahrzeuge fahren 3,5 m neben der Mitte; geschoben wird erst unter 2,0 m (Pkw) bzw. 2,3 m (Bus), die Bahn bremst erst für Hindernisse unter 2,05 m. Fahrzeuge auf der Spur bleiben also unberührt (Test in `trains/tram.test.ts`). Der damalige Ausfall im Einsatzdienst-Test kam nicht von der Bahn.

## Eigener Spieltest nach Phase 6 (2026-12-03)
Geprüft mit Skript und Bildern (Seed 11, `?manual`): Start auf dem Gehweg, Kamera an der Hauswand, Treffer, Granate, Polizeifeuer, Tod (Verlust $185 von $2000) und Festnahme (Verlust $427, Waffen eingezogen, Haft läuft), Straßenbahn, Zug (Zugführer, Schnellreise), Bus (Haltestellenansage, Aussteigen), Scheinwerfer nachts, Aussteigen bei 119 km/h (Bremsen, nach 0,85 s draußen), Einsatzdienst Rettungswagen, große Karte, Handy, Schuss in der Wüste ohne Zeugen (keine Fahndung), Bank bei Nacht. Keine Skript- oder Konsolenfehler.
- [x] Ruhepose „Arme verschränkt“ hob beide Hände vors Gesicht (wirkte wie „Hände hoch“, auch bei allen Passanten). Jetzt mit Drehung um die Oberarmachse wie die Hüft-Pose; Test in `human.test.ts` prüft, dass keine Ruhepose die Hände über die Brust hebt.
- [x] Schnellreise im Zug zum Bahnhof, an dem der Zug gerade steht, kostete $10 ohne Wirkung. Jetzt Hinweis statt Abbuchung (`ridingWiring.test.ts`).
- [x] Granate in der Stadt ohne Opfer gibt 2 Hitze, also noch keinen Stern (Schwelle 3), obwohl ein Auto dabei auf 20 % Zustand fällt. Vorschlag: Explosion in der Stadt mindestens 1 Stern.
- [x] Minikarte: an Kreuzungen überlappen Straßennamen („WilhelmGartenstraße“).
- [x] Kamera dicht an der Hauswand (Abstand 0,9 m): die Figur füllt das halbe Bild. Vorschlag: Kamera dort etwas anheben oder Figur halb durchsichtig.
  - Umgesetzt: Explosion in der Stadt oder vor Zeugen mindestens 1 Stern (`STAR_THRESHOLDS[0]`); Panzergranaten der Armee (`byPlayer` false) geben weder Fahndung noch Belohnung. Minikarte: `placeLabel` lässt überlappende Namen aus. Kamera: unter 2,6 m waagerechtem Abstand hebt sie sich um 0,5 m je m (`CAM_LIFT`), an der Wand also rund 0,9 m höher und blickt über den Kopf.
- [x] Neu: Die Kamera zu Fuß kann in einer Baumkrone stehen (Kollision nur mit Gebäuden), dann ist das Bild grün verdeckt. Erledigt 2026-12-03: `pullOutOfCrowns` in `render/cameraClip.ts` rückt die Kamera vor die Krone (`ChunkManager.crownsNear`).
- Bremsen zum Aussteigen wirkt mit bis zu 30 m/s² (Sportwagen) sehr abrupt, ist aber die normale Bremskraft der Arcade-Physik.

## Waffendesign (2026-12-03)
- [x] Neue Waffenmodelle (Pistole mit Schlitten, Kimme/Korn und Griffschalen; Maschinenpistole mit Klappschaft; Pumpgun mit Holzschaft und Rillen; Sturmgewehr mit Rotpunktvisier, gebogenem Magazin, Mündungsbremse; Granate mit Rillen, Bügel und Ring; Baseballschläger als Drehkörper mit Griffband). Je Waffe ein Mesh mit Vertexfarben statt zwei bis vier grauer Kästen.
- [x] Beidhändiger Anschlag für Maschinenpistole, Pumpgun und Sturmgewehr: Schaft an der rechten Schulter, Lauf waagerecht, linke Hand am Vorderschaft, Oberkörper eingedreht (`AIM_POSES`, Löser auf den Maßen aus `humanBody.ts`). Test: Lauf zeigt waagerecht nach vorn.
- [x] Polizisten tragen ab `officerMode` „armed“ eine Pistole und zielen im Stand, Wachen beim Schießen; Soldaten tragen immer ein Sturmgewehr und zielen beidhändig (vorher zielten alle mit leerer Hand).
- [x] Der Arm aus dem Autofenster hält das echte Waffenmodell; Waffenmenü (Tab) und Anzeige oben rechts zeigen ein Waffensymbol (SVG).
- Bundle 619,6 kB (+6 kB, Budget 630 kB).
