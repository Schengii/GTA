# Changelog

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionen folgen `package.json`.

## [Unreleased]

### Hinzugefügt
- Tierfotos: Handy > Kamera fotografiert das nächste Tier im Bild (bis 70 m). Neue Art $250 und Eintrag im Album (Statistik), weitere Tiere $30 von der Zeitung.
- Wüstenrennen: In der Wüste bieten Zufallsmissionen ein Rennen über fünf große Checkpoints quer durchs Gelände an, die Gegner fahren ohne Straßen direkt.
- Licht der KI-Fahrzeuge bei Nacht: warmer Scheinwerferschein vor und roter Schein hinter jedem fahrenden KI-Wagen (beim Bremsen heller, bei Regen stärker), als additive Flecken auf der Fahrbahn in einem InstancedMesh (ein Zeichenaufruf, höchstens 48 Wagen im Umkreis von 170 m). Geparkte Autos und Wracks bleiben dunkel. `render/carLights.ts` mit Test.

### Geändert
- Aufträge im Umland: Außerhalb der Stadt gibt es nur noch Wüstenrennen (Wüste) und die neue „Stadtlieferung“ (Ware draußen abholen, in die Stadt bringen, `cityDropoff`). Vorher kamen dort auch Straßenrennen, Kurier- und Botenfahrten mit Zielen auf einem gedachten Straßenraster mitten im Gelände. Der Startmarker liegt im Umland auf festem Boden, vom Meer aus (Boot) am nächsten Land Richtung Stadt.
- Sterne am Nachthimmel verschwinden bei Regen (Wolkendecke) und werden ohne Sichtbarkeit nicht gezeichnet.
- Tierfotos: Die Reichweite von 70 m gilt ab der Figur, nicht ab der Kamera dahinter.
- Figuren entstehen aus einer Vorlage je Form (Frisur, Ärmel, Hosenlänge) und werden nur umgefärbt (rund 0,3 statt 6 ms je Figur), mit fester Hüllkugel. Tiere bestehen aus einem Mesh mit Vertexfarben plus Beinen bzw. Flügeln. `e2e/perf.e2e.ts` wartet auf stabile Draw-Calls und nimmt den Median.
- Hauptbundle 641 → 626 kB: Kapitel und Nebenaufträge liegen in einem nachgeladenen Chunk (`gameplay/chapters.ts`), die Story startet, sobald er da ist.
- Neue Zufallsmission „Landlieferung“: Ware in der Stadt abholen und 250 bis 600 m hinter dem Stadtrand abliefern (Hof, Wüste, Küste; `wildDropoff` in `gameplay/missions.ts`). Missionsmarker sitzen im Umland jetzt auf dem Gelände statt darunter.
- Umland: Felsen in Hügelland und Wüste sind unregelmäßige Brocken statt Quader (Form `rock` in `world/propShapes.ts`, 20 Dreiecke, Lage und Zufallsstrom unverändert).
- Gefängnis-Ausbruch als Aufgabe statt Würfelwurf: F halten sägt am Gitter (7 s). Der Wärter macht seine Runde, kündigt sich mit Schritten an und schaut dann am Gitter in die Zelle. Wer dabei sägt, wird erwischt (+10 s, Fortschritt schrumpft, Wachen schießen). Unbemerkt durch: draußen, gesucht (`createJail` in `gameplay/lockups.ts`, `jailGuardWalk` in `main.ts`).
- Schießstand im Waffenladen: E vor den Zielscheiben an der linken Wand ($50) startet eine 30-s-Runde; je eine Scheibe leuchtet, Treffer bringen $12, ein neuer Rekord das Doppelte und XP. Strahltest in Raumkoordinaten (`gameplay/shootingRange.ts`), keine echten Kugeln, also keine Fahndung. Rekord in der Statistik (`ProgressData.rangeBest`).
- Gischt: Auf nasser Straße werfen die Hinterräder fahrender Autos ab 6 m/s feinen Sprühnebel, stärker mit Tempo (`render/spray.ts`, ein InstancedMesh, nur im Umkreis von 70 m).
- Große Karte: Bezirksnamen (Zentrum, Altstadt, Hafenviertel …) groß und halbdurchsichtig, ohne Überlappung (`districtLabels`); Legende ergänzt um Markt, Wohnhaus, Büro, Kindergarten und Polizei im Einsatz.
- Zielanzeige: Läuft ein Story- oder Nebenauftrag, erscheint das Angebot einer Zufallsmission („Gelber Marker“) erst ab 250 m Nähe (`ui/hudGoals.ts`); die Minikarte zeigt den Marker weiter.
- Schwimmen: Die Figur krault beim Vorankommen waagerecht (Arme kreisen gegengleich, Beine schlagen, Kopf dreht zum Atmen) und tritt im Stand aufrecht Wasser, bis zur Brust eingetaucht (`Human.swim`). Im Wasser keine Waffe in der Hand und kein Schießen.
- Regen sichtbar: nasser Asphalt glänzt im flachen Blick (Horizontfarbe, entsättigt), Pfützen spiegeln stärker, in der Nähe Tropfenringe; nasse Gehwegplatten glänzen leicht, Laternenlicht auf nassem Gehweg heller. Auch am Tag (`gWet` in `render/materials.ts`, nicht mit der Nacht gewichtet). Dev: `__game.wet` setzt die Nässe direkt.
- Einsteigen: Reichweite gemessen vom Fahrzeugrand statt von der Mitte (`gameplay/boarding.ts`, `ENTER_REACH` 2,2 m), damit Bus und Panzer auch an Bug und Heck erreichbar sind. F ohne erreichbaren Wagen zeigt „Zu weit weg zum Einsteigen (Taxi): noch 5 m näher“.
- Nachts leuchten Fenster unterschiedlich: warmes Glühlicht, kaltweiße LED, bläulicher Fernseher, Helligkeit je Fenster gestreut (Shader `patchBuildingMaterial`); Schaufenster bleiben einheitlich.
- Große Karte: Straßennamen höchstens alle 330 Pixel und je Straße versetzt statt über jedem Block (fest je Block, springen nicht beim Verschieben).
- Wohnhaus, Büro und Schule: statt geparkter Autos im Raum jetzt Sessel, Teppich, Bücherregale, Schuhschrank, Besprechungstisch, Wasserspender, Globus.
- Suchscheinwerfer des Hubschraubers nur in der Dämmerung und nachts (`searchlightGlow`), am Tag kein grauer Fleck mehr.
- Zeugen bleiben am Ort: Wer einen Verletzten oder Toten findet und anruft oder einen Überfall bzw. eine Tat meldet, stellt sich danach in einigen Metern Abstand auf und wartet bis zu 150 s auf die Polizei (`help.mode = 'witness'`, vorbeifahrender Verkehr schreckt ihn nicht). Sobald die Absperrung steht, geht der zweite Beamte zu jedem Zeugen und befragt ihn rund 7 s (Zeuge gestikuliert, `QUESTION_TIME` in `npc/investigation.ts`); die Streife fährt erst danach. Browsertest `e2e/befragung.e2e.ts`.
- Zeugenaussage: Wer eine Tat des Spielers gemeldet hat (`help.culprit`), liefert nach vollständiger Befragung eine Täterbeschreibung (`onTestimony`); eine abgekühlte Fahndung flammt dann mit einem Stern wieder auf („EIN ZEUGE HAT DICH BESCHRIEBEN“). Zielt der Spieler aus bis 14 m auf einen wartenden Zeugen, hebt dieser die Hände und flieht ohne Aussage (`pedestrians.intimidate`). Wird der Einsatz vorher abgebrochen, gibt es keine Aussage.
- Leichenwagen abgeschaltet: Gefundene Tote und Wracks mit totem Fahrer holt wieder der Rettungswagen (ohne Blaulicht, nach der Polizei, Sanitäter decken den Toten zu, kein Krankenhaus). `traffic/hearse.ts` bleibt im Code, wird aber nicht geladen. Browsertest jetzt `e2e/rettungsdienst.e2e.ts`.

### Behoben
- Ladenschilder nachts: Das Leuchtbild nutzte den ganzen Schilder-Atlas statt des eigenen Ausschnitts, über „Zuhause (Garage)“ und anderen Schildern lag ein bunter Streifen (`render/labels.ts`).
- Waffenmenü (Tab) zeigt den aktuellen Munitionsstand und schließt beim Ziehen (G) oder einem Klick daneben.
- Esc bei offenem Handy schließt nur das Handy, nicht zusätzlich das Spiel (auch bei gefangenem Mauszeiger). Das Handy bleibt unter der Anzeige oben rechts.
- Innenraum-Kamera: rückt auf der Linie zur Figur heran und weicht an Seitenwänden zur Raummitte aus, statt halb in der Wand zu stehen (`roomRayLimit`, `wallSideOffset` in `render/cameraRig.ts`).
- Keine Bäume mehr direkt vor Ladentüren und dem Zuhause (Freiraum 2,6 → 4,5 m); nach dem Tod hat die Pistole mindestens 24 Schuss Reserve.
- Fertige Absperrungen schieben den Spieler zu Fuß sanft hinaus, statt das Band durch ihn zu spannen (`cordonPushOut` in `traffic/cordon.ts`).
- Geparkte Autos auf dem Straßenbahngleis: Bordsteinparkplätze (`CURB_OFFSET`, Autohaus-Lieferung, „Wagen holen“, Wachen ohne Stellplätze) lagen 5,5 m von der Blockkante und damit 1,5 m neben der Straßenmitte. Jetzt 1,15 m vom Bordstein, und Plätze in Baustellen (Leitkegel am Rand) oder an anderen Hindernissen werden übersprungen (`curbClear`). Die sechs Startfahrzeuge standen in der Fahrspur der Straßenbahnstraße; sie stehen jetzt am Bordstein in Fahrtrichtung, der Bus mit der Flanke am Bordstein.
- Geparkte Autos rutschten nach einem Rempler meterweit zur Seite: Unbesetzte Wagen stehen mit Handbremse, und die Handbremse senkte auch im Stand den Seitenhalt auf 15 % (Drift). Drift jetzt erst ab 3 m/s (`HANDBRAKE_DRIFT_MIN`).
- Chaos an Unfallorten mit mehreren Opfern: Einsatzwagen rasten mit bis zu 90 km/h heran, schoben sich gegenseitig und wurden versetzt; jedes Wrack bekam einen eigenen Feuerwehr-, Polizei- und Abschleppeinsatz, und Einsatzwagen fuhren Schaulustige an (neue Verletzte, noch mehr Rettungswagen). Jetzt: Wracks nahe einem laufenden Einsatz gehören zu dessen Unfallort (`CLUSTER_R`, eine Feuerwehr löscht mit, eine Streife sichert ab, Rettungs- und Abschleppwagen nacheinander), Rettungswagen für Passanten fahren nicht gleichzeitig zur selben Stelle (`STAGGER_R`) und bedienen nahe Opfer zuerst, Unfallermittlung und Wrack-Einsatz schicken keine zweite Streife. Einsatzfahrten (`driveTo` mit `others`) fahren die letzten 40 m höchstens 36 km/h (`SCENE_SPEED`), reihen sich hinter stehenden Wagen ein (`queueStop`), lenken um stehende Wagen herum, versetzen nie in ein Fahrzeug und rücken langsam ab (`leaveSlow`); der Abschleppwagen rangiert nicht durch andere Wagen; Einsatzfahrer (`Vehicle.careful`) drängen Passanten nur zur Seite. Browsertest `e2e/unfallort.e2e.ts` (vorher 6 Wagen gleichzeitig, 25 m/s, 10 Versetzungen, 667 Bilder Überlappung, 278 s; jetzt 4 langsam, 12 m/s, 0, 0, 155 s).
- Passanten zuckten, wenn man auf sie zufuhr: Bei einem nachgeführten Auto sprangen sie abwechselnd nach links und rechts und drehten sich dabei schlagartig um. Jetzt geht jeder weitere Sprung innerhalb von 2,5 s zur selben Seite (`dodgeMem`, `DODGE_MEMORY`), nach dem Erstarren folgt ein Sprung statt erneutem Erstarren, und die Figur dreht sich weich. Test in `npc/dodge.test.ts`.
- Passanten teleportieren sich nicht mehr beim Weglaufen: Nach Hilfe, Anruf, Sprung zur Seite oder Aufstehen kehren sie über die nächstgelegene Gehwegkante zurück (`reanchor` projiziert statt auf den Knoten zu springen), die Abweichung baut sich mit höchstens 1,6 m/s ab. Test `npc/pedTeleport.test.ts`.
- Fährt ein KI-Wagen einen Polizisten an, bekommt der Spieler keine Fahndungssterne mehr (bisher schossen die Beamten danach auf ihn). Strafen fürs Überfahren gibt es nur noch für den Spielerwagen über `onRunOver`.
- Zeugen: bleiben beim Sprung vor einem Auto Zeuge, werden nicht als neuer Anrufer verbraucht und stehen auf dem Gehweg statt auf der Fahrbahn (`sidewalkPoint`); Helfer und Anrufer geraten durch vorbeifahrenden Verkehr nicht mehr in Panik.
- Abschleppwagen fuhren mit Wrack am Haken bis 105 km/h durch die Stadt; ein Aufprall riss dann am Seil (Browsertest `rettung` schlug je nach Verkehr fehl). Jetzt Begrenzer `HAUL_SPEED` (14 m/s, rund 50 km/h).
- Aussteige-Platzsuche als reine Funktion `exitSpot` (`vehicles/exitSpot.ts`, getestet).
- Innenraum-Ablauf (Verkäufer, Tür, Überfall, Waffe in der Wache) als reine Funktion `interiorStep` (`gameplay/interiorActions.ts`, getestet); `main.ts` führt nur noch die Aktion aus.
- Bei Fahndung öffneten Gefängnis, Kaserne, Kommando, Waffenkammer und Sanitätsstation ohne Tür-Animation, weil zwei Prüfungen voneinander abwichen. Eine Türregel `doorAccess` (`gameplay/doorAccess.ts`, getestet) gilt jetzt für Hinweis und Betreten.

### Hinzugefügt
- Passanten springen vor heranrasenden Autos zur Seite (`dodgeFor` in `npc/pedestrians.ts`): ab 6 m/s, bis 0,7 s vor dem Aufprall, weg von der Fahrlinie; ein Viertel erstarrt vor Schreck. Danach Panik und Flucht vom Wagen weg. Entschieden über einen Hash der Lage, damit Browsertests mit festem Zufallsstrom gleich bleiben.
- Straßenrennen mit Gegnern (`gameplay/race.ts`): Zwei KI-Wagen (rot, blau) stehen hinter dem Start, nach einem Countdown von 3 s (auch der Spielerwagen wartet) fahren sie die Checkpoints über das Straßennetz ab. Die Missionszeile zeigt den Platz, die Prämie hängt daran (1. 100 %, 2. 55 %, 3. 30 %). Gegner sind robust gegen Rempler (`RIVAL_MIN_HP`), planen festgefahren neu und holen außer Sicht zum Checkpoint auf; nach dem Ziel räumen sie die Kreuzung. Gegner erscheinen als rote und blaue Punkte auf der Karte. Ein geklauter oder zerstörter Gegner scheidet aus. Zeitlimit großzügiger (Strecke/12 + 25 s). Statistik „Straßenrennen gewonnen“. Browsertest `e2e/rennen.e2e.ts`.
- Fahrkunst-Bonus (`gameplay/driveSkill.ts`, rein): Ab rund 45 km/h zählen knappe Vorbeifahrten an fahrenden Autos (unter 1,1 m Luft, 25 Punkte, Faktor steigt je Beinahe-Unfall bis ×5) und Fahrten auf der Gegenspur (Hauptstraßen, Einbahnstraßen gegen die Richtung; 8 Punkte je Sekunde). Die Kombo steht in der Hinweiszeile, nach 3 s ohne Kunststück oder beim Aussteigen wird sie ausgezahlt ($1 je Punkt, ab 20), ein Aufprall vernichtet sie. Bestwert in der Statistik (`ProgressData.bestSkill`). Browsertest `e2e/fahrkunst.e2e.ts`.
- Rettungsdienst für verletzte Passanten mit Trage (`traffic/medics.ts` nutzt `StretcherCrew` wie am Wrack: Trage holen, kniend versorgen, umheben, einladen, ins Krankenhaus). Der Dienst wird mit Wrack-Einsatz und Leichenwagen nachgeladen (Bundle 612 kB); `BRIBE`/`BRIBE_AMMO` liegen in `traffic/hospitalTerms.ts`.
- Leichenwagen (`traffic/hearse.ts`, Spec `hearse` mit Gardinen und Landau-Bügel): Tote Passanten bleiben liegen (`CORPSE_STAY` 300 s, höchstens 10), bis ein Zeuge sie findet; nach dem Anruf kommt erst die Polizei, nach `HEARSE_DELAY` der Leichenwagen. Zwei Bestatter decken den Toten mit einem Tuch zu, heben ihn auf die Trage und laden ihn ein (`StretcherCrew` mit `{ hearse: true }`). Verletzte holt weiter der Rettungswagen. Am Wrack ist der Fahrer in 30 % der Fälle tot (`WRECK_DEAD_CHANCE`): dann Leichenwagen ohne Blaulicht statt Rettungswagen.
- Polizeisuche: Passanten erkennen den Gesuchten während der Fahndung (bis 20 m, freie Sicht, nicht aus schnellem Auto) und melden den Ort (`spotWanted`, `onSighting`); Streifen ohne Sicht suchen die Straßen um den letzten bekannten Ort ab (`searchPoint`, `SEARCH_R` 70 m) statt dort stehen zu bleiben.
- Überwachungskameras lassen sich zerschießen: Gehäuse klappt herunter, die Kamera meldet nichts mehr und ist auf der Minikarte grau, nach 3 Minuten wird sie ersetzt (`camHead`, `CAM_REPAIR` in `world/cameras.ts`, Treffer `kind: 'camera'` in `combat/bulletWiring.ts`).
- Fahndung nur mit Zeugen: Straftaten auf der Straße zählen nur, wenn ein Beamter zusieht (sofort), eine Überwachungskamera sie aufnimmt (nach 3 s Auswertung) oder ein Passant sie bemerkt und anruft (6 s, abbrechbar). Die Polizei sucht dann am Tatort, nicht beim Spieler. Ohne Zeugen keine Sterne (`Wanted.offense`, `PedestrianManager.witnessCrime`).
- Überwachungskameras an rund einem Drittel der Kreuzungen (Mast am Bordstein) und über Ladentüren (Bank, Juwelier, Waffenladen, Kiosk, Wache immer, sonst jeder zweite Laden), sichtbar auf der Minikarte. Bei Fahndung melden sie die Position des Spielers (`world/cameras.ts`, `world/cameraMesh.ts`).
- Mehr Streifenwagen im Verkehr (tags 3, nachts 5, an Banken und Wachen mehr).
- Neue Waffen: Revolver (6 Schuss, 62 Schaden, geht aus dem Autofenster; Waffenladen $700) und Scharfschützengewehr (130 Schaden, rund 370 m Reichweite, Zielfernrohr mit Blick aus den Augen und Rahmen; Waffenladen $4000, Kommando $3200). Waffentasten jetzt 1 bis 7, im Laden wählt Taste 0 den zehnten Artikel.
- Zielen aus dem Auto: Schulterkamera über dem Fahrersitz (Fadenkreuz über dem Dach statt auf dem eigenen Wagen), Waffenanzeige beim Zielen. Mit Langwaffe in der Hand wechselt Rechtsklick/Schuss im Auto automatisch auf MP, Revolver oder Pistole; zu Fuß kommt die alte Waffe zurück (`carWeaponSwap` in `combat/weapons.ts`).
- Weitere Straßenmöbel (`world/streetFurniture.ts`, eigener Zufallsstrom): Litfaßsäulen, Verteilerkästen, Parkscheinautomaten (zerbrechlich), Fahrradbügel, Blumenkübel; Stellen gegen Gebäude, Ladentüren, Stellplätze, Bäume, Masten und Brücken geprüft. Stadt +8k Dreiecke.
- Tankstellen detaillierter (`addFuelStation` in `world/civic.ts`, ohne Zufallsstrom): Zapfinseln mit Bordstein und Rammschutz-Pollern, Säulen mit Displays, Zapfpistolen und Schlauch, Leuchtfelder unter dem Dach, Kiosk mit Schaufenstern, Glastür und „24 H“, Kühltruhe, Gasflaschen-Käfig, Luftsäule, Mülleimer; Preistafel neu (stand vorher im eigenen Kasten). Stadt +6k Dreiecke, keine zusätzlichen Draw-Calls.
- Freies Zielen aus dem Auto: Rechtsklick halten (Controller: rechter Stick) zeigt das Fadenkreuz, Pistole/MP schießen in Blickrichtung aus dem passenden Fenster (vorn, links, rechts; nach hinten bis etwa 145°, darüber blasses Fadenkreuz). Arm folgt dem Blick, Kamera rückt etwas heran, Zielhilfe am Fadenkreuz. Eigene Karosserie wird nie getroffen. Rein: `combat/driveBy.ts`.
- Fahrgefühl: Spielerfahrzeuge haben ein Automatikgetriebe mit Schaltpause und eine Drehmomentkurve je Motorart (`vehicles/drivetrain.ts`: Benziner, Sportmotor, Diesel, Motorrad, stufenlos). Motorton folgt der Drehzahl (fällt beim Hochschalten), Tacho zeigt den Gang. KI-Verkehr fährt unverändert mit der alten Kurve.
- Einschlagmarkierung der Panzerkanone: Ring am Boden vor Wand oder Ziel (rot = bereit, grau = lädt nach).
- Browsertest `e2e/panzer.e2e.ts` (Panzer kaufen, einsteigen, Auto zerstören); Leistungsbudgets für Flughafen (80 / 95k) und Basis (120 / 145k) in `e2e/perf.e2e.ts`.
- Kampfpanzer für den Spieler: kaufen im Kommando der Militärbasis ($75.000, Stellplatz `BASE_TANK_SPOT`), Basispanzer klauen (4 Sterne). Turm folgt der Kamera (`combat/tankGun.ts`), G/Linksklick feuert die Kanone (Nachladen 2,4 s, Einschlag an Wand, Fahrzeug oder Gelände, Explosion), im Panzer nur 15 % Explosionsschaden, Panzer schieben Autos weg (Masse in `collideVehicles`).
- Neues Panzermodell (`vehicles/tankModel.ts`): Laufwerk, Schürzen, Keilturm, Rohr mit Rauchabsauger, Kuppel, Nebelwerfer, Tarnflecken; Blaulicht nur bei Armee/Polizei (`spec.beacon`).
- Neue Flugzeug- und Hubschraubermodelle (`vehicles/aircraftModels.ts`): Lathe-Rumpf, gepfeilte Flügel mit Winglets, Triebwerke, Fenster, Fahrwerk, drehender Propeller; Hubschrauber mit Glaskanzel, vier Blättern, Kufen. Gilt für flugfähige Maschinen, Flugverkehr und Polizei-/Armeehubschrauber.
- Ausstattung von Flughafen und Basis (`world/siteDecor.ts`): geparkte Flugzeuge als echte Modelle, Tankwagen, Gepäckzug, Treppen, Schlepper, Leitkegel, PAPI, Windsack, drehendes Radar, Flaggen; in der Basis Sandsackstellungen, Tarnnetz, Feldzelte, Fässer, Satellitenschüssel, drehendes Radar.

### Geändert
- Polizei verfolgt in der Stadt mit Rücksicht: über die Straßen statt quer über Gehwege (direkt erst unter 45 m), Stadttempo 85 %, langsamer in Kurven, hält vor Passanten im Fahrweg, hält Abstand zu Zivilautos und weicht beiden aus (`clearAhead`, `chaseSpeedCap` in `npc/police.ts`). Gemessen in drei Verfolgungen: vorher 9 umgefahrene Passanten, jetzt keiner, Ankunft beim Spieler gleich schnell.
- Navi im Handy: Militärbasis (Westtor) und Flughafen (Terminal) als feste Ziele.
- Wrack-Einsatz (`traffic/rescue.ts` mit Abschlepp- und Trage-Animation) wird nachgeladen: Hauptbundle 647,3 → 612,9 kB. Gemeinsame Teile der Einsatzdienste (`spawnOnRoad`, `Responder`, `addAmber`) liegen jetzt in `traffic/responder.ts`.
- Behoben: Bahn, Fluss, Fußgängerbrücken, Straßenbahn und Rampen entfernten Props, ohne die Verweise zerbrechlicher Möbel (`Collider.br`) anzupassen; ein Aufprall konnte dann fremde Props wegschleudern. Neu `filterProps` (`world/propFilter.ts`) rechnet die Bereiche um (Test prüft jeden Verweis am Ort).
- Bundle: Innenräume (`world/interior.ts`) werden nachgeladen (eigener Teil, 19 kB), Hauptbundle 639 → 621 kB. Maße und Kollision in `world/interiorLayout.ts`; eine geladene Haft wartet auf das Modul.
- Kamera beim Zielen: mit gefangenem Mauszeiger zog die Kamera beim Zielen die Neigung ständig auf waagerecht zurück und schwenkte im Auto sofort hinter den Wagen. Jetzt bleibt sie, wohin die Maus sie dreht (im Fahrzeug 1,5 s Haltezeit, `MOUSE_LOOK_HOLD`); beim Zielen darf man weiter nach oben blicken (`PITCH_MIN_AIM`).
- Technik: Fliegen und eigene Flotte aus `main.ts` nach `gameplay/flightWiring.ts` ausgelagert (mit Einheitstests und Browsertest `fliegen`), Nahkampf-Zielwahl als reine Funktion `pickMeleeTarget` in `combat/weapons.ts`.
- Zielen zu Fuß: Zielhilfe misst am Fadenkreuz (Kamerastrahl, `pickCrosshairTarget`, Kegel 0,075 rad), Kugeln fliegen von der Mündung auf den Punkt unter dem Fadenkreuz (keine Parallaxe), rotes Fadenkreuz bei erfasstem Ziel, weicher Kameraübergang mit leichtem Zoom.
- Verfolgungen: Polizei holt nicht mehr durch Neuerzeugen auf. Abgehängte Wagen gelten nicht als festgefahren (`OUTRUN_SPEED`), Ersatz erst nach `OUTRUN_RESPAWN` (12 s), keine Verstärkung von vorn bei schneller Flucht (`AHEAD_SPAWN_MAX_SPEED`).
- Stunt-Sprünge: 20 Rampen im Umland (`world/ramps.ts`, Darstellung `world/rampMesh.ts` als ein InstancedMesh). Fahrzeuge fliegen nach dem Absprung ballistisch (`Vehicle.airborne`, `vy`, `AIR_GRAVITY`), harte Landungen zählen als Aufprall. Wertung `gameplay/stunts.ts`: Geld nach Weite und Flugzeit, erster Sprung über 24 m je Rampe +$250 und XP; Statistik „Stunt-Sprünge x/20“ und „Weitester Sprung“, Rampen auf der großen Karte (grau = geschafft). Anlauf und Landezone sind frei von Bäumen und Felsen.
- Handtest-Checkliste in `docs/SPIELTEST.md`.
- Offene Stunt-Rampen auch auf der Minikarte.
- Sammelobjekte: 50 versteckte Päckchen (`world/collectibles.ts`, 32 am Gehwegrand der Stadt, 18 im Umland, darunter Steg-Ende und Tunnel). Fund zu Fuß oder im Fahrzeug: $100 und XP, jede Zehnerstufe Bonus ($1000 × Stufe). Statistik „Päckchen gefunden x/50“, Browsertest `e2e/sammeln.e2e.ts`.
- Straßenbahn mitfahren: B an einer Haltestelle (bis 7 m vom Schild) oder direkt am Wagen, solange die Bahn hält ($2). Anzeige der nächsten Haltestelle mit Straßenname, Ansage am Halt, Aussteigen mit B auf den Gehweg an der Türseite, Y für Zeitraffer bis 60 m vor dem Halt; Kamera hinter dem letzten Wagenteil.
- Straßenbahn auf Mini- und großer Karte: gelber Ring, Haltestellen und die fahrenden Bahnen; Legendeneintrag „Straßenbahn“ zum Ein- und Ausblenden.
- Einsatzfahrten im Dienstwagen (`gameplay/duty.ts`, rein, getestet): Im Rettungswagen, Löschfahrzeug oder Streifenwagen startet J eine Schicht. Rettungsdienst: Verletzten abholen (anhalten, 3 s Einsteigen), ins Krankenhaus; Feuerwehr: neben dem brennenden Wrack halten, bis gelöscht; Streife: Fluchtwagen rammen oder neben dem stehenden Wagen festnehmen. Jeder Erfolg hebt die Stufe (+20 % Lohn bis Stufe 10), Fehlschlag oder Zeitablauf setzt sie zurück. Statistik „Einsätze im Dienstwagen“, Browsertest `e2e/einsatzdienst.e2e.ts`.
- Straßenbahn: neues Wagenmodell (abgerundetes Dach, schwarzes Fensterband, schräge Front, Einholm-Stromabnehmer, Faltenbälge), Gleis mit Schienenprofil, Oberleitung mit runden Masten, Rohrausleger und Kettenwerk, Wartehäuschen. Der Spieler zu Fuß wird aus den Wagen geschoben, die fahrende Front erfasst ihn.
- Zug: neues Wagenmodell mit Kopfform, Doppeltüren, Drehgestellen und Scherenstromabnehmer; je Wagen drei Meshes statt rund 70. Gleisbett mit Betonschwellen, Doppel-T-Masten, Tragseil mit Hängern; der Zug steht auf den Schienenköpfen.
- Brücken: Überführungen mit Randbalken, Längsträgern, Stahlgeländer, Laternen und runden Pfeilern; Fußgängerbrücken als überdachte Stahlstege mit Glasbrüstung; Flussbrücken im Umland als rote Stahl-Bogenbrücken (`world/bridgeArch.ts`); Straßenbrücken über den Stadtfluss mit steinerner Balustrade und Kandelabern.
- Baukasten `render/vcGeo.ts` für zusammengefasste Modelle mit Vertexfarben.
- Einsatzfahrten planen die Route neu, wenn der Wagen eine Abbiegung verpasst und sich vom Wegpunkt entfernt (`MISS_REPLAN` in `traffic/autodrive.ts`): Feuerwehr-Anfahrten mit Sprung 3,6 % → 2,1 %, Maximum 42 → 38 s (192 Messläufe).
- Browsertest Zeugen-Anruf hält den Verkehr am Stand an (ein vorbeifahrendes Auto brach den Anruf ab).
- Tests: Innenraum für alle 25 Ladenarten (keine Einrichtung ragt durch die Wände), Wächter gegen nicht escapte HTML-Einsetzungen (`ui/escaping.test.ts`), Browsertest `e2e/stunts.e2e.ts`. Coverage 70,4 %, Mindestwert 69 %.

### Behoben
- Stand-Überfall rief zwei Zeugen gleichzeitig ans Telefon (Tat und Überfall getrennt gemeldet); `witnessHoldup` übernimmt einen Anrufer in der Nähe.
- Nach dem Tod kamen Sterne zurück: Ein Zeuge, der gerade telefonierte, meldete nach dem Aufwachen noch eine Tat. Beim Respawn werden jetzt Anrufe (`cancelReports`), offene Meldungen, Granaten und Kugeln abgebrochen.
- 5 Sterne waren unentrinnbar: Hubschrauber flog 30 m/s (jetzt 18/21 m/s), Polizisten zu Fuß und Straßensperren hielten die Fahndung aus jeder Entfernung am Laufen (jetzt 35/45 m), Sperren entstanden in endloser Kette vor dem Spieler, Verstärkung erschien beim Spieler statt am letzten bekannten Ort. Gemessen: gerade Flucht mit 40 m/s frei nach 39 s, Zickzack durch die Stadt mit 32 m/s nach 82 s, mit 4 Sternen und 25 m/s nach 148 s.
- KI-Verkehr blieb an festen Hindernissen (Masten, Straßenmöbel) hängen: Er sah nur Autos und Fußgänger, und ein Wagen, der gegen etwas drückte, galt nie als festgefahren. Jetzt vorausschauen, links vorbeifahren oder anhalten, sonst zurücksetzen (`traffic/obstacleAvoid.ts`). Gemessen: vorher standen Wagen bis 137 s, jetzt keiner länger als 30 s ohne Grund.
- Streifen rangieren neben Passanten nur noch im Schritttempo.
- Wrack-Einsatz: Der Rettungswagen kommt 10 s nach Polizei und Feuerwehr und wartet mit Blaulicht, bis das Flatterband gespannt ist (höchstens 45 s); vorher konnte der Verletzte weg sein, bevor abgesperrt war.
- Trage: Sanitäter laufen an die Griffe und drehen sich weich, statt an die Griffe zu springen; der Rettungswagen wird während der Behandlung nicht mehr von anderen Wagen weggeschoben (`Vehicle.anchored`, auch Streife an der Absperrung und Abschleppwagen beim Einhängen).
- Abschleppen: Der Abschleppwagen rangiert an dem Wrack vorbei und setzt rückwärts davor (in engen Straßen wendet er langsam), statt dass das Wrack einmal durch den Wagen rutscht und sich bis zu 180° dreht. Bei der Fahrt läuft das Wrack wie ein Anhänger um die Achse am Boden nach (Knickwinkel begrenzt), Wagen und Wrack schieben sich nicht mehr gegenseitig weg (`Vehicle.towedBy`). Neuer Browsertest `e2e/rettung.e2e.ts` misst Sprünge je Schritt.

## [0.3.0] - 2026-12-02

### Hinzugefügt
- Spielstand mit Versionsmigration (`migrate`, `MIGRATIONS`, `SAVE_VERSION` in `gameplay/save.ts`): ältere Stände werden schrittweise angehoben statt verworfen, der Rohstand bleibt vor einer Migration in `gta-save-v1-vor-migration` erhalten; neuere, unbekannte Versionen landen weiter in der Sicherung.
- Content-Security-Policy im Produktions-Build (`vite.config.ts`, nur `vite build`).
- CI: Coverage-Mindestwert (Zeilen 67 %, `npm run test:cov`) und Meldung wackeliger E2E-Szenarien in der Job-Zusammenfassung.
- Einheitentests für Laden-Kontext, Zuhause-Menü, Schnellreise, Bahnsteig-Fahrgäste, Ortsanzeige und Laden-Menü (Coverage Zeilen 66,5 → 68 %).
- Test-Schnittstelle: `__game.playerHuman` (Posen der Spielerfigur im Browsertest).
- Einstellung „Grafik“ (niedrig, mittel, hoch) für schwache Geräte (`QUALITY` in `ui/settings.ts`): Auflösung (niedrig rendert mit 75 % und höchstens einfacher Pixeldichte, mittel höchstens 1,25-fach), Schattenkarte 1024/1536/2048, Sichtweite 70/85/100 % (Nebel, Fernebene, Himmelskuppel) und Reichweite der vollen Baumform 35/55/75 m. Gespeichert mit den übrigen Einstellungen, Standard hoch.
- Figuren mit Fingern: Handfläche, vier gestaffelte, leicht gekrümmte Finger und Daumen (`FINGERS` in `npc/humanBody.ts`), etwa 100 Dreiecke mehr je Figur; Stadt 404k, Stadtrand 439k Dreiecke.
- Behoben: Beutesäcke des Transporters fliegen nur noch nach hinten und zur Seite; nach vorn geworfene Säcke lagen unter dem neuen Kastenwagen und waren nicht erreichbar.
- Laden-Überfall mit Folgen draußen (`gameplay/robberyAftermath.ts`): Beim Verlassen fliehen Passanten, ein Zeuge ruft die Polizei, die Streife sperrt den Tatort mit Leitkegeln ab, kurz danach meldet das Radio den Überfall. Ein Farbbeutel (Laden 20 %, Bank 50 %) kann platzen: rote Wolke, 40 % der Beute unbrauchbar, 60 s rote Rauchspur, in der die Fahndung nicht unter 1 Stern fällt.
- Controller-Steuerung (Standard-Layout): Laufen, Lenken, Gas, Bremse und Kamera stufenlos, alle Aktionen auf Knöpfen, Menüs, Läden und Handy bedienbar; Hinweise im Spiel nennen die Knöpfe.
- Zeugen bei Überfällen auf Transporter und Marktstände: Nahe Passanten heben die Hände, ein entfernter ruft sichtbar mit dem Handy die Polizei (6 s, verhinderbar); Beamte mit Sichtlinie lösen sofort die Fahndung aus.
- Hinweise im Spiel („E: Läden“) zeigen die belegte Taste (`localizeKeys`); die Hilfe verweist auf die Tastenbelegung.
- Dev-Schalter `?seed`, `?norender`, `?manual` für reproduzierbare und schnellere Browsertests (`src/devFlags.ts`).
- Kamera wird aus Fahrzeugen gezogen (`render/cameraClip.ts`).

### Geändert
- Notruf: kein Umsetzen mehr kurz vor der harten Obergrenze (`RELOCATE_CUTOFF` in `traffic/dispatch.ts`); ein Einsatzwagen springt höchstens einmal.
- `updateOnFoot` in `main.ts` in benannte Teilschritte zerlegt; Laden-Menü-HTML und Innenraum-Hinweis in `ui/shopMenu.ts` ausgelagert.
- `npm run e2e` startet immer einen eigenen Dev-Server; einen laufenden nur mit `E2E_REUSE=1` wiederverwenden.
- Versehentlich eingecheckter Ordner `undefined/` entfernt (steht jetzt in `.gitignore`).
- Einsatzwagen und Streifen starten nie mehr in einer Sackgasse oder auf einem gesperrten Abschnitt (`approachOpen` in `world/network.ts`): Sie standen dort vor der Absperrschranke und mussten umgesetzt werden. Feuerwehr-Anfahrten mit Sprung 7,7 % → 2,8 % (640 Messläufe), Median 17 → 16 s.
- Sterbe- und Festnahme-Szene mit den neuen Figuren überarbeitet: Beim Tod geben erst die Knie nach, dann liegt die Figur flach mit ausgestreckten Armen (vorher kippte sie steif um die Füße); bei der Festnahme kniet sie mit erhobenen Händen (vorher leichte Hocke).
- Kleidung: Passanten tragen schlichte, gestreifte oder karierte Oberteile, Hemden mit Knopfleiste und Brusttasche, offene Jacken mit Shirt darunter oder Kapuzenpullis; Jeans mit Nähten und Taschen oder Stoffhosen mit Bügelfalte. Polizei und Verkäufer im Hemd, Rettungskräfte und Arbeiter mit Reflexstreifen. Alles im Shader, ohne zusätzliche Dreiecke.
- Linienbus neu: gerundete Karosserie, Fensterband mit Holmen, verglaste Doppeltüren rechts, Zielanzeige, Rammhörner, Klimaanlage, Bremslichter. LKW als Frontlenker mit Windleitblech, Kühlergrill, Kofferaufbau mit Rippen und Hecktüren, Tank, Seiten- und Unterfahrschutz. Feuerwehr und Müllwagen auf demselben Fahrerhaus (Mannschaftskabine, Rolltore, Drehleiter bzw. gerundeter Pressaufbau mit Schüttung und Trittbrettern), Wohnmobil mit Alkoven, Tür und Heckleiter. Lieferwagen (auch Geld-/Schmucktransporter, Baustellenwagen) als Kastenwagen mit Seitenlinie, Schiebetür und Hecktüren; Rettungswagen darauf mit Blaulicht, Warnmuster und Kreuz.
- Bäume weiter als 75 m vom Spieler zeichnen eine einfache Fernstufe (Auswahl je Baum, `TREE_LOD_REACH`): Stadt 472k → 405k, Stadtrand 485k → 425k Dreiecke.
- Grafik: Pkw mit echter Seitenlinie (Motorhaube, schräge Scheiben, Dach mit Säulen, Radkästen), Felgen mit Speichen, glänzender Lack (`vehicles/carBody.ts`).
- Grafik: Straßenmöbel mit eigenen Formen (Zylinder, Hydrant, Leitkegel, Glas, abgerundete Kästen, `world/propShapes.ts`): Wartehäuschen mit Glas und Werbevitrine, Lattenbänke, Abfallbehälter am Pfosten, Briefkästen; Laternen mit Ausleger, Ampelmasten mit Sockel, natürlichere Bäume.
- Grafik: Figuren als ein verformbares Mesh mit Skelett (`npc/humanBody.ts`): Rumpf mit Schultern und Taille, Hals, Kopf mit Gesicht, Nase und Ohren, Frisuren, Hände, Schuhe, Gürtel; Knie und Ellbogen beugen sich beim Gehen und Laufen, leichtes Auf und Ab, Atmen im Stand. Ein Zeichenaufruf je Figur statt sechs; Skelett wird beim Entfernen freigegeben.
- Straßen mit eigenem Charakter (`characterStreets` in `world/city.ts`): Hauptstraßen als Allee mit Baum-Mittelstreifen, mit Hecken-Mittelstreifen, mit doppelter Mittellinie oder Busspur; Nebenstraßen mit Kopfsteinpflaster (Altstadt), Spielstraße aus Klinker oder Bremsschwellen (Wohnviertel), Betonplatten (Industrie) und Parkbuchten mit P-Schild.
- Grafik: Fassaden je Gebäude (Glas, Wohnhaus mit Balkonen, Altbau, Backstein), Fenster an den Gebäudekanten ausgerichtet; Leistungsbudget im Browsertest auf den neuen Stand angehoben.
- Bricht ein Alarm eine Hilfsaktion ab, bleibt der Passant nicht mehr geduckt.
- Beutesäcke werden aus Gebäuden, Masten und Bäumen geschoben und sind immer erreichbar.
- Einsatzwagen planen ihre Route über das Straßennetz (`traffic/netRoute.ts`): gesperrte Abschnitte und Sackgassen werden umfahren, Start an der Kreuzung voraus, Startrichtung zum Einsatzort, Ankunft auch bei kreisendem Wagen in der Nähe; Feuerwehr-Anfahrt im Median 16 statt 36 s, höchstens 44 s, Sprünge in 7 statt 59 % der Läufe (192 Messläufe).
- Weniger Dreiecke: Stadtteile außerhalb des Kamerablicks werden nicht mehr gezeichnet (im Mittel 27 bis 43 % weniger je Ort, Bildvergleich in 80 Ansichten ohne Unterschied).
- Weniger Dreiecke: Der Schattendurchgang zeichnet nur noch Chunks, deren Schattenwerfer den Schattenbereich erreichen; Masten und Stämme ohne unsichtbare Deckel. Zentrum 345k → 289k, Stadtrand 512k → 412k Dreiecke, Bildvergleich ohne sichtbaren Unterschied.
- `wildlife.test.ts` mit festem Zufallsstrom; E2E-Szenarien reproduzierbar, CI-E2E 5 bis 8 statt 9 bis 14 Minuten.

## [0.2.0] - 2026-12-01

Umsetzung von `PLAN.md` (Analyse und Maßnahmenplan vom selben Tag). Alle 24 Maßnahmen sind erledigt, keine blockiert.

### Hinzugefügt
- Änderbare Tastenbelegung für Buchstabentasten (Pausenmenü, Einstellungen, Tastenbelegung), gespeichert unter `gta-keys-v1`, Konflikte werden abgelehnt (`ui/keymap.ts`).
- Barrierefreiheit: Rollen und Live-Regionen für Meldungen, Dialoge und Menüs, Fokus auf dem Hauptknopf; „Bewegung reduzieren“ stoppt das Blinken von „POLIZEI SUCHT“ und dämpft das Kamerabeben um 75 %.
- Harte Obergrenze für die Notruf-Anfahrt: nach 38 s springt der Wagen auf die nächste Straße neben den Spieler (`traffic/dispatch.ts`).
- `npm run check` (Typen für `src` und `e2e`, Tests, Build), `npm run typecheck`, `npm run test:cov`, `npm run docs:keys`.
- CI: eigener E2E-Job (Chrome, ein Wiederholungsversuch, Bericht als Artefakt bei Fehlern), Bundle-Größe in der Job-Zusammenfassung mit Budget von 600 kB.
- Tests: Spielstand-Rundlauf, Überfall-Verdrahtung, Autofahrt (`autodrive`), `TrafficManager`, Tastenbelegung, Eingabe, HTML-Escaping, Tastenliste gegen README und Hilfe; neue E2E für Feuerwehr-Anfahrt, Festnahme am Steuer, Tastenbelegung, Barrierefreiheit.
- Dokumente: `PLAN.md`, `docs/SPIELTEST.md`, `CHANGELOG.md`.

### Geändert
- Feuerwehr-Anfahrt: Umsetzfristen verkürzt (20 s, danach 12 s; kein Fortschritt nach 20 s); in 96 Messläufen höchstens 55 s statt bis zu 120 s.
- `main.ts` aufgeteilt: Spielstand-Abbildung (`gameplay/saveState.ts`), Überfälle (`gameplay/holdupWiring.ts`), Eingabe (`ui/input.ts`), Debug-Schnittstelle (`debugApi.ts`), `updateGameplay` in sieben benannte Teilphasen.
- Tastenliste in README und Hilfe kommt aus einer Quelle (`ui/keyHelp.ts`).
- Alle `innerHTML`-Stellen mit dynamischem Text nutzen `esc` (`ui/html.ts`).
- Perf-Szenario prüft Budgets für Drawcalls und Dreiecke statt nur zu messen.
- TypeScript strenger (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`), ungenutzter Code entfernt.
- Node-Version festgelegt (`.nvmrc` 22, `engines` ≥ 22.12), CI liest `.nvmrc`.
- Alte Pläne als Archiv markiert, Wunschliste nach `docs/` verschoben.

### Bekannt
- Einsatzwagen bleiben in rund 5 % der Läufe an einer Kreuzungsecke hängen; dann greift der Sprung nach 38 s.
- Die Hilfe (`H`) und das Startmenü nennen weiter die Standardtasten; Hinweise im Spiel (`E: …`) folgen der Belegung.
