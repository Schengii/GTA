# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-03: `main` enthält PR #1 bis #25, alle Phasen aus `PLAN.md` außer dem Handtest (M1). 760 Einheitstests, Browsertests in `e2e/` (CI grün).

## Erledigt (zuletzt)
- Kopfgeld mit Sonderkommission und Kopfgeldbüro (siehe CLAUDE.md). Offen: Das Büro ist ein Außenschalter ohne Innenraum; Startpaket bei 697 von 700 kB, das Handy wird inzwischen nachgeladen (687 kB), nächster Kandidat wären die Unternehmen.
- Einsätze im Umland (`traffic/wildAccess.ts`): Notruf, Unfallermittlung und Wrack-Einsatz auch außerhalb der Stadt, Test `e2e/umland-einsatz.e2e.ts`.
- PR #16 bis #21: Bahn- und Brückendesign, Spielstand absichern, Maus und Kamera, Oberfläche, Grafik (Laternenkegel, Bank, Raumlicht), Balance.
- PR #22 bis #24: Coverage ehrlich mit `main.ts`, `main.ts` zerlegt (Wiring-Module), Ruheposen, Zug-Schnellreise.
- PR #25: Waffendesign, bewaffnete Polizei, Kampfpanzer für den Spieler (kaufen in der Basis $75.000, klauen, Kanone), neue Flugzeug-, Hubschrauber- und Panzermodelle, Ausstattung von Flughafen und Basis (`world/siteDecor.ts`, nachgeladen), Zielen am Fadenkreuz, Polizei ohne Gummiband-Effekt.
- `feat/technik-aufraeumen`: Kamera nicht mehr in Baumkronen, Schießen (`combat/playerFire.ts`) und Sprit/Tankstelle (`gameplay/fuel.ts`) aus `main.ts` ausgelagert, Doku nachgezogen.

- `feat/naechste-verbesserungen` (auf #41): Fahrkunst-Bonus (`gameplay/driveSkill.ts`, Beinahe-Unfälle und Gegenspur, `e2e/fahrkunst.e2e.ts`), Türregel `gameplay/doorAccess.ts`, Straßenbahn-Abstand zur Fahrspur geprüft (kein Fehler).
- `feat/innenraum-ablauf` (auf #42): Straßenrennen mit zwei Gegnern und Prämie nach Platz (`gameplay/race.ts`, `e2e/rennen.e2e.ts`, 11 Seeds geprüft: erster Gegner nach 46 bis 84 s im Ziel, immer vor dem Zeitlimit), Innenraum-Ablauf `interiorStep`.
- `feat/runde-drei` (auf #43): Passanten springen vor Autos zur Seite (`dodgeFor`), Abschleppwagen mit Last höchstens 50 km/h (`HAUL_SPEED`, behebt wackeligen `rettung`-Test), `exitSpot`. Volle Browsertest-Suite (60) grün.

- `perf/nacht-regen` (2026-12-07): Figuren-Vorlagen, Tiere als ein Mesh, Umland-Aufträge (Wüstenrennen/Stadtlieferung), Sterne bei Regen aus, Foto-Reichweite ab Figur, `durchlauf`-Test ans Waffenmenü (Klick daneben schließt) angepasst. Perf 2026-12-07: Stadt 497k, Rand 505k, Wüste 95k Dreiecke. Browsertest im Chrome-Fenster des Nutzers: Chrome drosselt dort auf 1,5 FPS (auch leere Seiten), FPS also nur über Playwright messen.
- `feat/runde-vier` (PR #53 auf #52): Kiosk und Juwelier mit eigener Einrichtung (zeigten das Autohaus), Privaträume, Makler und Hotel ausgestattet. Achtung: `vcyl` in `render/vcGeo.ts` setzt die Unterkante, `vbox` die Mitte.
- `feat/runde-fuenf` (auf #53): Haltestellennamen mit Querstraße, Spielstand gegen NaN abgesichert, Spieltest-Punkte FPS je Grafikstufe (Adreno X1-45: überall 60) und Stufenwechsel abgehakt. Gemessen ohne Befund: Verkehr (12 min, 1 Wagen 8 s ohne Grund), Rettung Verletzter (61 s bis Abtransport), Ladentüren.
- `fix/panzer-jet-unfallort` (2026-12-07): Panzer in der Stadt erst nach 60 s auf 5 Sternen (mit Warnung), Strommast auf der Landebahn entfernt (jeder Start stürzte dort ab), Rollhilfe und Startbahn-Hinweis, Flugzeugkamera. Leistung: Meshes ohne Schatten nur für Chunks im Blick (`viewOrder`), Stadt 497k auf 379k, Abendsonne 582k auf 393k. Ursache der 550k am Unfallort war die tiefe Sonne, nicht die Absperrung.
- `feat/unternehmen` (2026-12-07): fünf Unternehmen mit Kasse, Vorteilen, Ausbau, Lieferengpass und Überfall (Entwurf im Vault: Entwurf Unternehmen 2026-12-07). Kauf direkt im Laden statt beim Makler (Makler zeigt die Übersicht). Hauptbundle danach 649,6 kB, das Budget von 650 kB ist damit ausgeschöpft.
- `feat/karte-umland` (auf #56): große Karte mit Flughafen- und Basisfläche, festen Symbolen und Gebietsnamen des Umlands. Landstraßen ohne Stadtnamen, Autobahn als „A1“ beschriftet.
- `feat/robustheit` (PR #79, 2026-12-08): Absicherung gegen Absturz, Grafikverlust und Tabwechsel (`src/faultGuard.ts`, `e2e/absicherung.e2e.ts`), Kapitel und Straßenbahn laden bei Netzfehlern neu. Darauf gestapelt: PR #80 (`feat/spielstaende`, drei Speicherplätze, Export/Import, Seite nachgeladen) und PR #81 (`feat/fortschritt`, Gesamtfortschritt in %). Start-Bundle danach 647,5 von 650 kB: Neue Funktionen nur noch nachgeladen oder Budget anheben. Danach PR `feat/bankraub` (auf #81): Bankraub mit Crew als Endspiel, nachgeladen. Start-Bundle 649,8 von 650 kB: Das Budget ist voll; weitere Funktionen nur nachgeladen und ohne statische Importe aus Hauptbundle-Modulen (über Env hereinreichen), oder Budget anheben.

## Entscheidungen
- Entschieden 2026-12-08: `main.ts` wird nicht weiter zerlegt (kein Nutzen im Spiel); Notruf-Einzelsprung bei `FINAL_LIMIT` (2,1 %) bleibt; Unternehmen-Rendite (25 bis 30 Spieltage) bleibt.
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom. Rampen nur im Umland, abseits der Straßen (kein KI-Verkehr hinein).
- Leistungsbudget 510k/550k/110k Dreiecke (`e2e/perf.e2e.ts`, misst auch Flughafen, Basis, Abendsonne und Unfallort); zuletzt (2026-12-07, nach `viewOrder`) Stadt 379k, Stadtrand 441k, Abendsonne 393k, Unfallort 476k, Wüste 92k. In der Stadt ist wieder Luft für Details.
- Grafikstufe spart Pixel, nicht CPU. Bundle-Budget 650 kB (2026-12-03 von 630 kB angehoben; zuletzt 621,1 kB, Three.js eigener Chunk; nachgeladen werden Flughafen-/Basis-Deko `world/siteDecor.ts` und die Innenräume `world/interior.ts`).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; eigene Dev-Server beenden.
- Browsertests mit `?seed` hängen vom Zufallsstrom ab: eine Änderung an der Zahl der `Math.random`-Aufrufe kann Szenarien verschieben. Prüfungen daher über Zeitfenster (Höchstwerte), nicht über Einzelwerte. Auch Three.js zieht für jedes neue Mesh, Material und jede Geometrie eine UUID aus `Math.random`: Wer Meshes später baut (Nachladen), verschiebt den Strom für alles danach (2026-12-08 beim Nachladen der Straßenbahn: `einsatzdienst` und `unfallort` liefen danach anders ab und deckten zwei echte Fehler auf).

## Offene Punkte
- Handtest fehlt (M1): Controller, Ton, schwacher Grafikchip, Spielgefühl von Sprüngen, Einsatzfahrten, Zielen, Fluchten und Panzer (Checkliste `docs/SPIELTEST.md`).
- Notruf: 2,1 % der Anfahrten mit Einzelsprung bei `FINAL_LIMIT` (Rauschgrenze). Verworfen: Ziel `roadSpotNear` statt Spieler (5,2 %), langsamere Kurven für lange Wagen (2,6 %).
- Wüstenrennen-Balance (gemessen 2026-12-08, drei Seeds): schnellster Gegner bis 190 km/h, im Ziel nach 39 bis 56 s (Strecke 1,35 bis 1,5 km); Spieler im Sportwagen ~30 bis 33 s (klarer Sieg), in der Limousine ~41 bis 46 s (knapp). Keine Änderung nötig; der Unterschied nach Fahrzeug ist gewollt.
- Bundle 634,5 von 650 kB (2026-12-08, `perf/tram-nachladen`: Straßenbahn nachgeladen; davor Rennen, Einsatzdienst, Bautrupp). Achtung: Rolldown fasst Chunks je nach Importgraph neu zusammen (`siteLayout` steckt seitdem im Hauptbundle, `vcGeo` ist ein eigener Chunk). Zum Vergleich immer alle Chunks ansehen, die beim Start laden. Weiterer Kandidat: Unternehmen (~9 kB, hängt aber an Spielstand und Ladenpreisen).
- Unternehmen-Balance im Handtest: Rendite nach 25 bis 30 Spieltagen (4 bis 5 Stunden Spielzeit), Überfallrate (`RAID_EVERY`) und Lieferengpass (`SUPPLY_EVERY`) prüfen.
- Ideen: weitere selten genutzte Teile nachladen (Wrack-Einsatz seit 2026-12-03 nachgeladen; `cordon.ts` bleibt wegen der Unfallermittlung im Hauptbundle).

- `e2e/unfallort.e2e.ts` wieder grün (2026-12-08, `fix/unfallort`): Einsatzwagen bremsen vor stehenden Wagen vor der Front (`noseBlocked`), Abrücken gestaffelt (`sceneBusy`) und langsam vom Wrack weg; pushes 20 → 0. Verworfen: Notweg `turnaroundLegs` mit Fahrzeugprüfung (Winde reißt das Wrack im Rettungstest 27-mal herum). Danach (`perf/tram-nachladen`): Ermittlungsstreife hält bei einem Wrack 16 m vor dem Unfallpunkt (`WRECK_STOP`), damit der Abschleppwagen rangieren kann, und fährt beim Abrücken selbst weg (Überlappung 258 → 15). Der Notweg prüft weiterhin keine Fahrzeuge.
- CI läuft nicht (2026-12-08): GitHub startet keine Jobs, weil eine Zahlung fehlgeschlagen ist oder das Ausgabenlimit erreicht ist (Billing & plans). PR #59 ist deshalb ungeprüft; bis dahin lokal `npm run check` und `npm run e2e`.

## Nächster Schritt
1. Handtest nach `docs/SPIELTEST.md`, Ergebnis dort eintragen; daraus Balance-Punkte ableiten.
2. Danach eine der Ideen oben; `main.ts` weiter verkleinern (Kandidaten: `updateDriving`, Laden-/Innenraum-Ablauf, `updateOnFoot`).
3. Notruf weiter nur mit `npm run measure:dispatch` (Vergleich `e2e/messung-feuerwehr.e2e.ts`).

- Fahrgefühl (entschieden 2026-12-08: bleibt so, arcadehaft): Bei hohem Tempo lenken Autos ohne Rutschen sehr eng (Sportwagen 20 m Kreis bei 155 km/h, Messwerte in `docs/SPIELTEST.md`). Wer mehr Untersteuern möchte, ändert den Nenner in `steerAngle` (`vehicle.ts`); vorher Rennen, Verfolgung und Einsatzfahrten (`e2e`) prüfen, weil die KI dieselbe Physik nutzt.
- Bundle-Budget misst seit 2026-12-08 die Start-Chunks (`npm run size`, 639,8 kB von 650 kB). Versuch, die Unternehmen-Verdrahtung nachzuladen: spart nur 0,6 kB, weil Rolldown dafür `human`, `vehicle` und `trafficAI` abspaltet (verworfen). Lohnend wären nur große, abgegrenzte Teile ohne gemeinsame Module mit dem Start.
- `perf.e2e.ts` Basis: Die Schwankung (45 bis 157 Draw-Calls) kam von der Fahndung, die nach dem Teleport ins Sperrgebiet in 12 s auf 5 Sterne stieg; der Test lässt sie jetzt ruhen (52 bis 77).

- Bundle-Budget auf 700 kB angehoben (2026-12-09, Start-Chunks 649,8 kB): Nachladen spart wenig, weil Rolldown gemeinsame Module abspaltet; Gzip des Starts liegt bei rund 242 kB.

- Raubziel Geldtransporter-Konvoi (2026-12-09, PR #83): kein Gebäude, Transporter (Spec van) nehmen, ins Versteck, abschütteln; Beute 70 %. Noch nicht gemessen: Spielgefühl und Balance im Handtest.

- Angeln (2026-12-09, PR #83): Handy > Angeln am Wasser (gameplay/fishing.ts, rein), E beim Biss (1,2 s), 8 Arten als Bits in ProgressData.fishMask. Fotofilter entfiel: die Kamera zaehlt nur Tierfotos, es gibt kein Bild zu filtern. Balance der Fangwerte nicht im Handtest geprueft.

- Sichtbares Tuning (2026-12-09, PR #83): vehicles/tuneLook.ts haengt je Stufe Teile an (Motor: Auspuff, Lufthutze, Fluegel; Panzerung: Schweller, Rammbuegel; Reifen: Streifen, Unterbodenlicht), ueber Vehicle.setTune. Optik nur per Unit-Test geprueft, nicht im Bild.

- Tagesziele (2026-12-09, PR #83): gameplay/dailyGoals.ts, drei Ziele je Spieltag (600 s), Zuwachs seit Tagesbeginn, automatische Auszahlung (updateCompletion), Handy > Tagesziele. Zustand in ProgressData goalDay/goalClaim/goalBase0..2. Belohnungshoehen nicht im Handtest geprueft.

- Achtung (2026-12-09): Module mit THREE-Materialien auf Modulebene (Import) verschieben den Zufallsstrom (UUIDs) und kippten e2e/unfallort; Materialien lazy anlegen (siehe vehicles/tuneLook.ts).

- Stromausfall (2026-12-09, PR #83): gameplay/blackout.ts + traffic/signals.ts grid.out. Zufaellig ab 7 Minuten Spielzeit, 60 bis 90 s, Ampeln dunkel (Linsenzustand off), KI faehrt mit 5 m/s durch, Strassenbahn haelt nicht. Eigener Zufallsstrom (seededRng, Date.now), kein Math.random. Handtest: Verkehrsfluss und Haeufigkeit pruefen; Strassenlaternen bleiben an.

- KI-Unfaelle (2026-12-09, PR #83): gameplay/ambientCrash.ts, alle 5 bis 10 Minuten verungluckt ein KI-Wagen in 50 bis 180 m Abstand, Nachbar wird mitgerissen; Aufprall ueber lastImpact, Aufruf unmittelbar vor vehicleDamage.update (Vehicle.update setzt lastImpact zurueck). Eigener Zufallsstrom. Handtest: Haeufigkeit und Wirkung auf Verkehr pruefen.

- Kirche (2026-12-09, PR #83): neue begehbare Gebaeudeart church (civicLot v 40 bis 42, vorher leer, daher bleibt die uebrige Stadt gleich), world/civic.ts addChurch, Innenraum mit Baenken und Altar in world/interior.ts. Eingang im Turm. Weitere begehbare Gebaeude gehen nach demselben Muster (siehe CLAUDE.md: Neue Ladenart).

- Bibliothek (2026-12-09, PR #83): zweite neue begehbare Gebaeudeart nach dem Kirchen-Muster (civicLot v 43 bis 45), Innenraum mit Regalen, Lesetischen und Tresen. Optik nicht im Bild geprueft.

- Angeln-Balance (2026-12-09): Fangwerte halbiert (Erwartungswert 19 statt 38 $ je Fang, etwa 6.800 $/h bei 10 s je Wurf), damit es nicht die fruehe Wirtschaft entwertet. Im Handtest gegenpruefen.

- Ereignis-Schalter (2026-12-09, PR #83): Einstellungen > Zufaellige Unfaelle im Verkehr / Zufaellige Stromausfaelle (Settings.crashes, Settings.blackouts, Standard an). Ausschalten beendet einen laufenden Stromausfall sofort.

- Stromausfall dunkelt nachts auch Laternenkoepfe (setStreetPower) und Fassadenfenster (powerUniform) ab; im Bild geprueft (2026-12-09). Die Lichtkegel der Laternen auf der Fahrbahn bleiben.

- KI-Unfaelle in drei Arten (pair, solo, pileup; 25/15/60 Prozent, Karambolage braucht zwei Nachbarn). Schaulustige am Unfallort bisher nicht umgesetzt.

- Cafe und Fitnessstudio (2026-12-09, PR #83): weitere begehbare Gebaeude nach dem Kirchen-Muster (civicLot v 46 bis 51). Cafe im Bild geprueft, Fitnessstudio und Bibliothek nur teilweise (Kamerawinkel).

- Fotomodus (2026-12-09, PR #83): Handy > Foto speichern (PNG-Download, Aufnahme unmittelbar nach renderer.render) und Fotofilter wechseln (ui/photoFilter.ts: Normal, Sepia, Schwarzweiss, Retro, Kuehl). Im Browsertest mit Rendering geprueft (e2e/fotomodus.e2e.ts). Optik der Filter nicht von Hand angesehen.

- Cafe ist jetzt ein Laden (2026-12-09, PR #83): Barista hinter dem Tresen, Kaffee +40 fuer 6 Dollar, Kuchen +90 fuer 18 Dollar (heilt, nur wenn verletzt). Nicht ausraubbar (SERVICE_KINDS). Preise im Handtest pruefen.

- Erfolge (2026-12-09, PR #83): gameplay/achievements.ts, 12 Erfolge als Bits in ProgressData.achMask, 250 Dollar je Erfolg, Handy > Erfolge, Meldung beim Freischalten (updateCompletion). Aeltere Staende schalten bereits Erfuellte beim ersten Laden gesammelt frei (und zahlen aus). Hoehe der Praemie im Handtest pruefen.

- Berliner Allee (2026-12-09, PR #83): Ueberfuehrung (i=-2, j=-9) lag auf der Straßenbahnstrecke, Rampen kreuzten das Rasengleis. overpassAxis schliesst jetzt die Strecke aus (onTramRing), Test in overpass.test.ts. Nur per Code und Minikarte geprueft, nicht im Spiel angesehen; im Handtest die Berliner Allee abfahren. Die Stadt veraendert sich dort lokal (dort keine Ueberfuehrung mehr).

- Neue Waffen und Militaer (2026-12-09, PR #83): Waffen `autoshot` (Kampfschrotflinte), `dmr` (Selbstladegewehr mit Zielfernrohr), `lmg` (Leichtes MG) hinten an `WEAPON_IDS` angehaengt (Tasten 8, 9, 0; alte Tasten bleiben). Waffenladen Artikel 11 und 12, Kommando Artikel 7 bis 11: Leichtes MG, Militaerjeep (`jeep`), Radpanzer (`apc`), Kampfhubschrauber (`mheli`), Militaerjet (`mjet`, Flottenarten in `gameplay/fleet.ts` `MIL_FLEET`, `Aircraft` `speed`-Faktor). Kaeufer-Stellplaetze `BASE_BUY_SPOTS` (drei gelbe Felder). Ladenmenues mit mehr als 10 Posten: Umschalt + Ziffer waehlt Posten 11 bis 20 (`shopKey` in main.ts). Jeep und Radpanzer werden gespeichert (`OWNABLE` in save.ts). **Auffaellig:** der gekaufte Kampfpanzer steht nicht in `OWNABLE`, ist also nach Neuladen weg (bestehendes Verhalten, nicht angefasst). Preise und Werte der neuen Waffen sind geschaetzt, nicht im Spiel abgestimmt; Modelle von Selbstladegewehr, MG, Schrotflinte und die beiden Militaermaschinen nicht im Bild geprueft.

- KI-Verkehr haengt weniger fest (2026-12-09, PR #83): Messlauf (8 Orte, je 240 s) 490 auf rund 230 Festfahr-Ereignisse. Hauptursache: trafficAI/autodrive riefen pushOutCircle ohne Hoehe auf, Bruestungen der Ueberfuehrungen (Collider mit y = Deckhoehe) galten als Hindernis auf der Strasse darunter. Dazu: Ausweich-Korridor waechst mit der Wagenlaenge (Mittelstreifen-Masten hinter dem Hindernis), waehrend des Ausweichens wird weiter nach vorn gescannt, lange Wagen (ueber 6 m) fahren Kurven mit 4,2 statt 6,5 m/s. Uebrig bleiben vor allem Kurven an Kreuzungen (Eckschneiden, Streifenwagen mitten auf der Kreuzung).

- Stadt ein Drittel kleiner (2026-12-09): terrain.ts CITY_SCALE = 0.7 skaliert cityRadius; Steg (PIER_Z 1070), Strand-Beschriftung und Bahn (RAIL_I0/I1 = -15/15, Bahnhoefe Westend i=-14, Ostbahnhof i=14) wanderten mit. Story liegt in der Wueste und blieb. rettung.e2e wartet jetzt 2 s Spielzeit vorab (Verkehrszufall).

- Stadtflugplatz (2026-12-09): world/airfield.ts, Flaeche FIELD in terrain.ts (West, x -1415..-1080, z -300..40, eingeebnet auf fieldY()), Piste 300 m, Hangar, Mini-Tower, Hubschrauberplatz, Sportflugzeug und Hubschrauber (FIELD_FLYABLES, in main.ts an aircraft angehaengt). Navi/Taxi-Ziel Stadtflugplatz, Kartensymbol, e2e/flugplatz.e2e.ts. Noch nicht von Hand angesehen (Optik).

- Innenstadt abwechslungsreicher (2026-12-09): city.ts Wahrzeichen-Hochhaeuser im Zentrum (14 % der Grundstuecke, 56 bis 120 m, Glasfarben GLASS_COLORS, nur Positions-Hashes 5001/5002/5004, hBase haelt Zufallsstroeme gleich) und Plaetze mit Brunnen und Baenken in 70 % der Parkbloecke (Hash 5003). Perf: Stadt 394k Dreiecke.

- Hauptbahnhof erweitert (2026-12-10, PR #83): drei Gleise mit drei Zügen, Busbahnhof (world/busStation.ts) auf Block (-1, 5), acht Taxis, vier Buslinien. Bundle 692 von 700 kB: Das Budget ist fast voll. Im Handtest prüfen: Bahnübergänge mit drei Gleisen (Haltelinie von Süden liegt direkt an der Kreuzung), Busverkehr um den Bahnhof.

- Offen (2026-12-10): Wer im stehenden Auto auf Beamte wartet, wird in etwa 2 von 10 Startwerten auch nach 120 s nicht festgenommen (auf main vor den Bahnhofsänderungen genauso). Der Leistungstest Stadtrand schwankt je nach Verkehr zwischen 231 und 365 Draw-Calls (Grenze 340).

- Stadtflughafen ausgebaut (2026-12-10, Branch feat/stadtflughafen): world/airfield.ts (Anlage), Lagelisten FIELD_* in world/siteLayout.ts, Detailmodelle und Bodenlicht in world/siteDecor.ts (nachgeladen). Bundle 698 von 700 kB: Vor dem nächsten Ausbau Code nachladen oder das Budget anheben.

- Militärflugplatz (2026-12-10, Branch fix/umland-funde): BASE ist jetzt x 3052..3292, z 60..190; der alte Kasernenteil hängt an BASE_CORE (siteLayout.ts). Militärmaschinen: BASE_FLYABLES, `Aircraft.armor`. Flugzeugmodelle über vehicles/modelLoader.ts nachgeladen. Offen (Entscheidung des Nutzers): Panzer hält bei 5 Sternen nur rund 25 s; Bahnsteige nachts unbeleuchtet; Bewaffnet seit feat/bordwaffen (combat/airWeapons.ts, nachgeladen).
- Startbundle (2026-12-10): `traffic/cordon.ts` (über `cordonReady` in npc/investigation.ts), `ui/homeMenu.ts` (mit den Innenräumen geladen), Bordwaffen und Flugzeugmodelle werden nachgeladen; 691 von 700 kB. Nächste Kandidaten: Handy (phone/phoneWiring) und Unternehmen (business).

- Gekaufter Kampfpanzer wird jetzt gespeichert (2026-12-10, Branch fix/festnahme-und-panzer).
- Geklärt (2026-12-10): "Keine Festnahme im stehenden Auto" ist kein Festnahmefehler. Bei 1 Stern (leichte Tat) und Streife über 120 m verfällt die Fahndung nach rund 5 s, bevor jemand da ist (12 Startwerte: Ausreißer nur bei leichter Tat, immer mit 0 Sternen; schwere Tat 12/12 festgenommen). Umgesetzt (2026-12-10): `FIRST_STAR_GRACE` 20 s in gameplay/wanted.ts; im selben Szenario 12/12 festgenommen (15 bis 21 s), volle Browsersuite (123) grün. Im Handtest prüfen, ob sich das Entkommen bei 1 Stern noch gut anfühlt.

- Schaulustige (2026-12-10, Branch feat/stromausfall-und-schaulustige): `PedestrianManager.gather`, höchstens 4 je Wrack, erst wenn das Feuer aus ist (brennende Wracks alarmieren im 26-m-Umkreis), im Bild geprüft. Der frühere Hinweis, die Laternen-Lichtkegel blieben beim Stromausfall an, war veraltet (im Bild geprüft: sie gehen aus).

- Startpaket (2026-12-10, Branch perf/startbundle-3): große Karte und Kauflogik nachgeladen, 691,1 → 674,5 kB. Nächste Kandidaten (je nur wenige kB): Notruf (`traffic/dispatch.ts`), Überfälle (`gameplay/holdupWiring.ts`), Controller (`ui/gamepad*.ts`).
