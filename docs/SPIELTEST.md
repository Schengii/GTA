# Spieltest-Protokoll

Stand: 2026-12-01, Branch `feat/plan-umsetzung`. Geprüft per Browser-Automatisierung (Playwright mit Chrome, Software-Rendering) und Sichtprüfung von Bildschirmfotos. **Nicht von Hand gespielt** und nicht gehört: Ton und das Spielgefühl brauchen weiterhin einen echten Durchgang (siehe unten).

| Funktion | Prüfung | Ergebnis |
| --- | --- | --- |
| Laden überfallen (Hände hoch, Kasse leeren, stiller Alarm, Bank) | E2E `szenarien` (Bankraub), `holdup.test.ts` | ok |
| Marktstand: Menü heilt, Überfall bringt $40 bis $149, Sperrfrist | E2E `ueberfaelle` (Marktstand), `holdupWiring.test.ts`, Bild | ok |
| Geld- und Schmucktransporter: Besatzung steigt aus, Heck aufbrechen, 7 Beutesäcke, Wachmann schießt | E2E `ueberfaelle` (Transporter), `holdupWiring.test.ts` | ok (unerreichbare Säcke behoben, siehe CHANGELOG) |
| Polizeiwache: stellen beendet Fahndung, ab 4 Sternen gesperrt, Waffe löst Alarm aus | E2E `ueberfaelle` (Polizeiwache), Bild | ok |
| Bautrupp richtet umgefahrene Laternen und Ampeln auf | E2E `ueberfaelle` (Bautrupp), Bild (zwei Arbeiter, Leitkegel) | ok |
| Festnahme am Steuer: Fahrer wird herausgezogen, danach Festnahme-Menü | neues E2E `ueberfaelle` (Festnahme am Steuer, 3 Läufe) | ok |
| Feuerwehr-Anfahrt unter 60 s | neues E2E `einsatz` (5 Orte), 96 Messläufe | ok nach Korrektur (vorher bis 89 s), siehe PLAN.md F2 im Git-Verlauf (`git show 2fb27f3~1:PLAN.md`) |
| Tastenbelegung ändern, speichern, Konflikt ablehnen | E2E `tastenbelegung` | ok |
| Menüs und HUD für Screenreader (Rollen, Live-Regionen, Fokus) | E2E `barrierefreiheit` | ok (kein echter Screenreader getestet) |
| Leistung (Drawcalls, Dreiecke) | E2E `perf` mit Budget | ok |

## Beobachtungen aus den Bildern
- Am Heck eines Transporters sitzt die Kamera in der Karosserie (grüne Fläche über dem Bild), wenn die Figur direkt dahinter steht. Behoben: `render/cameraClip.ts` zieht die Kamera aus Fahrzeugen.
- Marktstand-Überfall: Meldung „KASSE WIRD GELEERT …“ und Fortschritt in Prozent sichtbar, Händler hinter dem Tresen.
- Polizeiwache innen: Schalter mit Beamtem, vier Fahndungsplakate, Zellengitter, Wachbeamter im Raum.

## Bildschirmfoto-Tour (2026-12-08, Branch `fix/spieltest-runde`)
48 Szenen bei 1280×720 (`?seed=2&manual`): Hauptmenü, Mittag, Abend, Nacht, Regen, Waffenmenü, Handy, Karte, Pause, Fahren, Fahndung, alle 15 begehbaren Innenräume mit Menü, Luftbilder von Stadt, Wüste, Strand, Hügeln, Fluss, Tunnel, Flughafen, Nachtstraße. Keine Seitenfehler oder Warnungen.
- Behoben: Preise im Ladenmenü rutschten bei langen Einträgen weg (Makler), Menü lag unter dem HUD-Kasten, Beträge ohne Tausenderpunkt, Büro-Titel „Büro ·“, Polizeiwache bot Verwarngeld ohne Fahndung mit Preis an.
- Behoben: Titel „FESTGENOMMEN“ nach rechts verschoben, Ortsanzeige zwischen den Pause-Knöpfen sichtbar, Straßennamen der großen Karte unter Symbolen.
- Kein Fehler: rosa Streifen am Abend ist Streiflicht der tiefen Sonne durch eine Häuserlücke (Farbe aus dem Übergang Orange → Mondblau); dunkle Fahrbahn im Vordergrund liegt im Gebäudeschatten; Regenkasten und weiße Kuppel in Luftbildern waren Artefakte von `look()` (Regen folgt im Spiel der Kamera, Himmel jetzt auch in `look()`).

## Zweite Tour (2026-12-08): alle Innenräume, Menüseiten, 800×450
- Behoben: Titel „FESTGENOMMEN“ abgeschnitten (Folge der ersten Runde), Schultafel-Spalten überlappend, Werkstatt-Hebebühne im Wagen und Werkzeugwand vor dem Schild.
- Kein Fehler: schräg stehende Wachleute in Bank und Wache sind Perspektive am Bildrand.
- Geprüft ohne Befund: Hauptmenü, Waffenmenü, Handy, Einsteigen, Statistik, Anleitung, Einstellungen (bei 800×450 scrollbar), Schnellreise, alle 15 Innenräume.

## Spiel-Tour (2026-12-08): Abläufe mit Tasten, 1280×720 und 800×450
Gespielt per Tastendruck: Laufen, Zielen und Schießen, Nahkampf, Auto klauen und fahren, Handy (Notruf), Kurierfahrt starten, Tod mit Neustart vor der Garage, Festnahme, Gefängnis, Entlassung, Nacht, Regen. Keine Seitenfehler; alle Abläufe kamen am erwarteten Zustand an.
- Behoben: Pausemenü bei 800×450 unten abgeschnitten, Handy über der Tempoanzeige, Tempozeile über Hinweisen, Minikarte über halbe Fensterhöhe, Schild „ZUHAUSE (GARAGE)“ halb in der Dachkante, Stadtasphalt fast schwarz.
- Nicht automatisch prüfbar: Ton und Spielgefühl; dafür bleibt ein Spieltest von Hand.

## Funktionen mit Bildern (2026-12-08)
Die Browsertests `ueberfaelle`, `rennen`, `stunts`, `fliegen`, `panzer`, `einsatzdienst` und `sammeln` liefen mit Darstellung und einem Bild nach jedem Schritt (14 Szenarien, alle bestanden).
- Behoben: Schilder von hinten spiegelverkehrt („TKRAM“ am Markt), Radiodurchsage füllte ein Drittel des Bildes, Tastenhinweis durch das Festnahme-Menü sichtbar, Flughilfe bei 800 px dreizeilig über Ortsanzeige und unter der Minikarte.
- Kein Fehler: Kamera im Gebäude am Rennende (der Test setzt den Wagen sprunghaft auf die Checkpoints).

## Missionen ganz gespielt (2026-12-08)
- Eilfahrt (Kurier) bis zum Ziel: „Mission erfolgreich +$697“. Wüstenrennen (Gelände) über alle 5 Checkpoints: „1. Platz +$1456“. Unternehmen Burger-Bude gekauft ($30.000 abgezogen). Keine Seitenfehler.
- Behoben: Im Imbiss verdeckten die Hängelampen von der Tür aus die Preise der Menütafeln.

## Marktstand und Bautrupp Schritt für Schritt (2026-12-08)
- Marktstand: E öffnet das Menü (Äpfel, Gemüsekorb, Saft), Taste 2 kauft den Gemüsekorb ($18, Leben 100 auf 162), E schließt. Bautrupp nach zwei umgefahrenen Laternen: Anfahrt, Aufbau (Leitkegel), Arbeit, Abbau, Abfahrt, danach keine offenen Aufträge. Bild nach jeder Phase, keine Seitenfehler und keine Darstellungsfehler.
- Kein Fehler: `missions.def` bleibt nach der Prämie gesetzt, weil `main.ts` die Prämie daraus berechnet; ob eine Mission läuft, entscheidet `missions.phase`.

## Ton gemessen (2026-12-08)
Playwright schickt echte Tastendrücke, die Web Audio freischalten; ein Analyser an jeder Verbindung zum Ausgang misst den Pegel.
- In Ordnung: Ton erst nach der ersten Geste, nirgends NaN oder Übersteuerung (Spitze unter 0,6), Schuss deutlich (Spitze 0,27), Motor im Leerlauf rms 0,014, bei Vollgas 0,035, Radio wechselt die Sender (Neon FM, Dusty Beats), Sirenen werden beim Näherkommen lauter, in der Pause alles still.
- Behoben: Die Zughupe spielte überall in der Stadt mit voller Lautstärke (rms 0,21, achtmal lauter als der Motor), weil nur der Abstand längs der Strecke zählte. Jetzt fällt sie mit dem Abstand zur Zugspitze bis 250 m auf null (0,033 an derselben Stelle).

## Fahrwerte gemessen (2026-12-08)
Tasten W/S/A über Tastenereignisse, Umland-Ebene, Schritte von 0,05 s.

| Fahrzeug | 0–50 km/h | 0–100 km/h | Spitze | Bremsweg aus 100 | Kreis bei Vollgas, voller Lenkung |
|---|---|---|---|---|---|
| Limousine | 1,4 s | 3,6 s | 137 km/h | 15 m | 15,7 m Radius bei 115 km/h |
| Sportwagen | 0,7 s | 1,8 s | 198 km/h | 16 m | 20 m bei 155 km/h |
| Lieferwagen | 2,7 s | 13,4 s | 101 km/h | 25 m | 14,8 m bei 74 km/h |
| Motorrad | 0,7 s | 1,6 s | 180 km/h | 19 m | 8,1 m bei 166 km/h |

- Abstufung zwischen den Fahrzeugen stimmig, keine Ausreißer oder Hänger.
- Bewusst arcadehaft: Der Wagen folgt in Kurven der Fahrzeugachse ohne Rutschen, der Lenkeinschlag sinkt mit dem Tempo (`steerMax / (1 + v/14)` in `vehicle.ts`). Bei hohem Tempo sind dadurch sehr enge Kreise möglich. Entschieden: bleibt so (dieselbe Physik nutzen Verkehrs-KI, Polizei und Rennen).

## Restliche Funktionen gespielt (2026-12-08)
- Autoverkauf an der Werkstatt (+$810, Käufer holt den Wagen), Versteck im Tunnel bei Fahndung („VERSTECKT: TUNNEL“), Zug (B am Bahnsteig, Zug fährt ab, „nächster Halt Hauptbahnhof“), Schwimmen im Meer, Motorboot (52 km/h), Tierfoto (Reh, +$250). Keine Seitenfehler.
- Behoben: Im Tunnel lag nahe den Portalen die Geländefläche in der Röhre und verdeckte den Wagen (Berg jetzt über der Decke, Portalkopf aus Beton). Geldbeträge in Meldungen, Hinweisen und Menüs ohne Tausenderpunkt („+$1456“), jetzt überall `money()`.

## Simuliertes schwaches Gerät (2026-12-02, PLAN M1, automatisiert)
Produktions-Build (`vite preview`) in Chrome headless, 1280×720, CPU-Drosselung über die DevTools (`Emulation.setCPUThrottlingRate`), Figur läuft 5 s durch die Stadtmitte. Mittel aus zwei Durchgängen, Bilder pro Sekunde:

| CPU | niedrig | mittel | hoch |
| --- | --- | --- | --- |
| normal | 60 | 60 | 60 |
| 4-fach gedrosselt | 51 | 56 | 51 |
| 6-fach gedrosselt | 48 | 37 | 48 |

- Keine Fehler auf der Seite, Spiel bleibt auch bei 6-facher Drosselung spielbar (über 35 Bilder/s).
- Die Grafikstufe macht bei gedrosselter CPU keinen erkennbaren Unterschied (Streuung zwischen den Durchgängen bis 8 Bilder/s): Die Last liegt dann in der Spiellogik und den Zeichenaufrufen, nicht in der Pixelzahl. Die Stufe hilft nur bei schwacher Grafik (Pixel), passend zu HANDOFF „spart vor allem Pixel“.
- Grenze der Simulation: Die Grafik lief auf der Entwickler-GPU, nicht auf einem schwachen Grafikchip; ein echter Test auf schwacher Hardware steht aus.

## Von Hand zu prüfen (vom Entwickler)
Checkliste zum Abhaken. Vorher einmal eine echte Taste drücken (schaltet den Ton frei), F3 blendet FPS ein. Ergebnis mit Datum und Gerät unten eintragen.

**Ton** (Kopfhörer, Lautstärke im Menü Einstellungen)
- [ ] Radio: im Auto Q (Controller B) schaltet den Sender, Wechsel hörbar, kein Knacken
- [ ] Getriebe: Motorton steigt im Gang und fällt beim Hochschalten hörbar ab; Sportwagen dreht hoch, LKW/Bus schalten träge; Tacho zeigt den Gang
- [ ] Freies Zielen aus dem Auto: Rechtsklick im Fahren, Arm und Kugeln folgen dem Blick links/rechts/vorn, nach hinten begrenzt; mit Controller über den rechten Stick
- [ ] Schulterkamera beim Zielen im Auto: Fadenkreuz frei über dem Dach; mit Gewehr in der Hand wechselt Rechtsklick auf MP/Revolver/Pistole, zu Fuß kommt das Gewehr zurück
- [ ] Scharfschützengewehr: Zielfernrohr (Rechtsklick) fühlt sich mit Maus gut an, Treffer auf große Entfernung; Revolver kräftig
- [ ] Motor: Drehzahl steigt mit Gas, Leerlauf beim Stehen
- [ ] Sirene: Streifenwagen bei 1 Stern und Feuerwehr per Handy (P, Notruf) hörbar, wird mit Abstand leiser
- [ ] Schüsse: eigene Waffe, Wachmann am Geldtransporter
- [ ] Türen, Winde des Abschleppwagens, Löschstrahl, Hammerschläge des Bautrupps

**Controller** (Standard-Layout, Modell notieren)
- [ ] Zu Fuß: Sticks laufen/Kamera, A rennen, X springen, Y einsteigen, B Nahkampf, RT zielen/schießen, LT nachladen
- [ ] Auto: RT Gas, LT Bremse stufenlos, A Handbremse, B Radio
- [ ] LB Waffenmenü, Steuerkreuz hoch Handy, Ansicht Karte
- [ ] Läden und Handy: hoch/runter wählen, A bestätigen, B zurück
- [ ] Hinweise im Spiel nennen die Knöpfe statt der Tasten

**Schwacher Grafikchip** (z. B. Laptop mit Onboard-Grafik)
- [x] FPS je Grafikstufe niedrig/mittel/hoch in der Stadtmitte (F3), Ziel über 30. Gemessen 2026-12-07 mit Playwright auf dem echten Grafikchip (Adreno X1-45, Snapdragon-Laptop, 1920×1080 bei Skalierung 150 %): niedrig 1440×810, mittel 2400×1350, hoch 2880×1620 Pixel, jeweils 60 FPS (Bildwiederholrate) am Tag und nachts im Regen, 350 bis 400 Draw-Calls.
- [x] Wechsel der Grafikstufe im Menü wirkt sofort (2026-12-07 im Pausenmenü: hoch → mittel ändert sofort 2197×1207 → 1795×986 Pixel und Sichtweite 450 → 383 m)

**Spielgefühl**
- [ ] Dauer des Aufbrechens am Transporter, Schwierigkeit des Wachmanns
- [ ] Umsetzen der Feuerwehr (Wagen taucht nach spätestens 38 s auf) stört nicht
- [ ] Screenreader (NVDA): Menüs und Meldungen werden vorgelesen
- [ ] Verfolgung in der Stadt (3 Sterne): Streifen fahren über die Straßen, umfahren keine Passanten, bleiben trotzdem dran; Soldaten in der Basis anfahren
- [ ] Fahndung mit Zeugen: Auto klauen ohne Zuschauer (keine Sterne), vor einer Kamera (Meldung nach 3 s), neben Passanten (Anruf); 5 Sternen mit schnellem Wagen oder durch Tunnel/Brücke entkommen; Verkehr bleibt nicht hängen
- [ ] Einbruch: nach 22 Uhr an Wohnhaus und Juwelier das Schloss knacken, geduckt ausräumen, einmal Alarm auslösen und fliehen; Schwierigkeit des Schlosses, Helligkeit und Beutehöhe beurteilen.
- [ ] Kennzeichen: Tat im Wagen vor einer Streife (Kennzeichen wird notiert, Anzeige unter den Sternen), Sterne abkühlen lassen, an einer Streife vorbeifahren (wird erkannt), in der Werkstatt umlackieren (niemand sucht mehr); während der Flucht hinter einer Ecke den Wagen wechseln („Unerkannt unterwegs“).
- [ ] Kamera zerschießen (Gehäuse klappt herunter, Minikarte grau), danach vor ihr ein Auto klauen: keine Meldung; nach dem Tod sind die Sterne weg
- [ ] Passanten umfahren: Leiche bleibt liegen, Zeuge ruft an, Polizei kommt, dann holt der Rettungsdienst ohne Blaulicht den Toten mit Trage und Tuch ab (den Leichenwagen gibt es nicht mehr); bei Fahndung versteckt bleiben: Streifen suchen um den Tatort, Passanten melden dich
- [ ] Wrack-Einsatz ansehen: ein Beamter leistet Erste Hilfe, der andere sperrt ab, dann übernehmen die Sanitäter; Trage ohne Ruckeln; Abschleppwagen setzt rückwärts an, Hubbrille fasst die Räder, beide Leute zurren vor dem Anheben, Wrack schwenkt bei der Fahrt nach
- [ ] Abschleppdienst selbst fahren (Taste J), einmal mit dem großen und einmal mit dem kleinen Wagen: mit dem Heck zum Wrack halten, aufladen lassen, am Schrottplatz absetzen
- [ ] Passanten schwer verletzen (nicht töten): Rettungswagen kommt, Sanitäter holen ihn mit der Trage; die Hecktüren schwingen nach außen, innen ist der Patientenraum eingerichtet
- [ ] Großer Einsatz (mehrere Tote und Verletzte, auch gefallene Polizisten): Großraum-Rettungswagen kommt, Verletzte und Polizisten werden zuerst geholt, niemand bleibt lange liegen
- [ ] Mehrere Wracks mit Verletzten: Rettungshubschrauber landet, Trage durch die Hecktüren, auf dem Krankenhausdach rollt sie ins Aufzughaus; am Flughafen steht derselbe Hubschrauber zum Mitfliegen

| Datum | Gerät / Controller | Grafikstufe: FPS | Ergebnis |
| --- | --- | --- | --- |
| | | | |

## Hauptstory ganz gespielt (2026-12-08)

Alle 12 Kapitel nacheinander im Browser (Seed 5, 1280×720): Dialoge mit Enter, Ziele nach Art (Gehen, Betreten, Klauen, Liefern, Abschütteln, Zerstören, Schwimmen, Fliegen bis 60 m, Landen). Jedes Ziel und jedes Kapitelende als Bild geprüft.

- Alle Kapitel abgeschlossen, Prämien richtig (z. B. `+$900`, `+$1.500`, `+$6.000`), keine Seitenfehler, keine Konsolenfehler.
- Zielanzeige, Minikarte und Banner passen in jedem Bild; Kaserne (Kapitel 11) zeigt 5 Sterne und die Sperrgebiet-Warnung wie vorgesehen.
- Kein neuer Fund.

## Handtest der Neuerungen vom 2026-12-09 (offen, bitte abhaken)

Alles unten ist automatisch geprüft (Unit- und Browsertests), aber noch nicht von Hand gespielt. Ergebnis je Punkt eintragen.

- [ ] **Bankraub, Ziel Bank:** Hauptstory beenden, am Kontakt E, Ziel und Crew wählen, Raub durchspielen. Tresorzeit (25 s Profi, 60 s Anfänger) und Fahndung (4 oder 5 Sterne) fühlen sich passend an?
- [ ] **Bankraub, Ziel Juwelier:** Beute etwa 45 %, Tresor etwa 40 % kürzer. Lohnt sich der Unterschied?
- [ ] **Bankraub, Ziel Konvoi:** Transporter nehmen, ins Versteck, abschütteln. Profi-Hacker mindert die Hitze um 3 Stufen, Anfänger-Fahrer bringt 150 s Zeitlimit. Zu hart oder zu leicht? Hacker und Fahrer bekommen ihren Anteil, haben aber sonst keine Aufgabe.
- [ ] **Angeln:** Handy > Angeln am Pier oder Strand, Biss abwarten, mit E einholen (Fenster 1,2 s). Fangwerte (Erwartung etwa 19 $ je Fang, 6.800 $/h) zu hoch oder zu niedrig?
- [ ] **Tagesziele:** Handy > Ziele > Tagesziele, drei Ziele je Spieltag (600 s), Auszahlung automatisch. Belohnungen und Zielgrößen angemessen?
- [ ] **Sichtbares Tuning:** In der Werkstatt Motor, Panzerung und Reifen kaufen. Auspuff, Lufthutze, Heckflügel, Schweller, Rammbügel, Streifen und Unterbodenlicht sitzen an der Karosserie, ohne durch sie zu ragen? Bei Limousine, Sportwagen, Lieferwagen prüfen.
- [ ] **Gebäude:** Durch Innenstadt, Altstadt und Wohnviertel gehen, tags und nachts. Wirken die Häuser abwechslungsreich, springt beim Näherkommen etwas auf? Türen von Bank, Hotel, Wachen, Läden und eigenen Immobilien von der Straße aus gut zu finden und frei?
- [ ] **Flughafen, Bahnhöfe, Brücken:** Terminal, Tower, Hangars, Hauptbahnhof und Vorortbahnhöfe tags und nachts ansehen. Hochstraße, Fußgängerbrücke, Stadtfluss- und Bogenbrücke befahren und begehen: Springt beim Näherkommen etwas auf, bleibt man irgendwo hängen?
- [ ] **Automatischer Blinker:** Mit und ohne Markierung abbiegen. Blinkt der Wagen rechtzeitig, auf der richtigen Seite, und geht er danach aus?
- [ ] **Fahrzeuglicht:** Nachts fahren: Kommt das Licht aus beiden Scheinwerfern, ist die Straße hell genug, ohne zu blenden? Blinken abbiegende Wagen bei Tag und Nacht deutlich, ohne zu grell zu sein?
- [ ] **Fahrzeugschaden:** Limousine an einer Mauer entlang schrammen (Spiegel), mit rund 70 km/h frontal auffahren (Scheinwerfer, Stoßfänger, Beule), auf Türen, Scheiben und Reifen schießen, auf plattem Reifen weiterfahren. Fallen Teile zu leicht oder zu schwer ab? Ist der Wagen mit verlorenem Rad noch fahrbar genug? In der Werkstatt muss danach alles heil sein.
- [ ] **Stromausfall:** Nach etwa 7 Minuten Spielzeit fallen Ampeln aus (60 bis 90 s). Verkehr fährt langsam durch, ohne zu stauen oder zu kollidieren? Häufigkeit (alle 8 bis 15 Minuten) passend?
- [ ] **KI-Unfälle:** Alle 5 bis 10 Minuten verunglückt in Sichtnähe ein Wagen. Rettungskette läuft, Häufigkeit nicht zu oft?
- [ ] **Kirche und Bibliothek:** Beide betreten und wieder verlassen. Einrichtung, Licht und Eingang (Kirche im Turm) stimmig? Optik von außen im Bild ansehen.

| Datum | Gerät | Punkte geprüft | Auffälligkeiten |
| --- | --- | --- | --- |
| | | | |

### Nachtrag Handtest (2026-12-09, zweiter Teil)
- [ ] Fotomodus: Handy > Kamera > Foto speichern, Download prüfen; Filter wechseln (Sepia, Schwarzweiß, Retro, Kühl) und Ergebnis ansehen.
- [ ] Café betreten, am Tresen Kaffee und Kuchen kaufen (heilt nur wenn verletzt); Fitnessstudio und Bibliothek betreten.
- [ ] Erfolge: Handy > Ziele > Erfolge, Meldung und 250 $ beim Freischalten (z. B. 1 km fahren).
- [ ] Stromausfall nachts: Laternen und Fassadenfenster dunkel, Ampeln aus; KI-Unfälle (Alleinunfall, Karambolage).
- [ ] Neue Waffen: Waffenladen Posten 11 und 12 (Umschalt + 1 und 2), Kommando Leichtes MG; Tasten 8, 9, 0; Zielfernrohr des Selbstladegewehrs.
- [ ] Militär: Kommando Jeep, Radpanzer, Kampfhubschrauber, Militärjet kaufen; Fahrzeuge vor dem Kommando, Maschinen auf dem Rollfeld; Modelle und Fahrverhalten ansehen.
- [ ] Berliner Allee: Straßenbahnstrecke abfahren, keine Überführung mehr über dem Gleis.
- [ ] Bankraub: Sind die Funksprüche lange genug lesbar? Hilft der Weg vom Profi-Fahrer?
- [ ] Navi: Markierung setzen (Karte oder Handy) und der Linie folgen; führt sie sinnvoll?
- [ ] Schwierigkeit: auf leicht und schwer je eine Fahndung mit 3 Sternen und den Panzer bei 5 Sternen; fühlen sich die Stufen deutlich und fair an?
- [ ] Fitnessstudio, Bibliothek, Kirche: hinten im Raum E; Preise ($80, gratis, $150) und Wirkung (+8 Leben bis +40, +40 XP, halber Verlust) angemessen?

### Hauptstadt Bonn (2026-12-25)
- [ ] Schnellreise zum Alten Rathaus, zu Fuß über Markt, Sternstraße und Münsterplatz: Stimmen Lage, Größe und Eindruck der Häuser? Bleibt man irgendwo hängen?
- [ ] Mit dem Wagen von der bisherigen Stadt über die Autobahn nach Bonn (Navi auf den Hauptbahnhof): Führt der Weg sinnvoll, stört der Übergang am Rand?
- [ ] Rheinufer, Poppelsdorfer Allee und Bundesviertel abfahren, einmal bei Tag und einmal bei Nacht.
- [ ] Mit Hubschrauber über die Stadt fliegen: Wie wirkt sie aus der Höhe?
- [ ] Wahrzeichen aus der Nähe ansehen (Rathaus, Münster, Schloss, Poppelsdorfer Schloss, Museumsmeile): Erkennt man sie wieder, was fehlt?
- [ ] Beide Rheinbrücken zu Fuß und mit dem Wagen, dazu die Uferwege darunter: Gibt es Löcher, Kanten oder Stellen zum Hängenbleiben?
- [ ] Unterführungen mit dem Wagen (Poppelsdorfer Allee, Bundeskanzlerplatz, Endenicher Ei): Kamera, Licht und Regen in Ordnung?
- [ ] Bahnanlagen in Bonn ansehen (Haltestelle Hochkreuz, Tannenbusch Mitte, Bahnhof Beuel, Tunnelrampen Ollenhauerstraße und Stadthaus): Stimmen Bahnsteighöhe, Gleise und Fahrleitung, bleibt man hängen?
- [ ] Bad Godesberger Tunnel und Tunnel Oberkassel in beiden Richtungen durchfahren: Kamera, Licht, Portale in Ordnung?
- [ ] Ein Ausflug in die äußeren Stadtteile (Godesburg, Muffendorf, Doppelkirche in Schwarzrheindorf, Kreuzbergkirche mit Freitreppe und Vorplatz, Redoute mit Garten und Gartensaal, Röttgen, Duisdorf): Stimmen Gelände und Ortsbild? Ruckelt der Kottenforst?
- [ ] Passanten in Bonn: auf dem Markt, am Bertha-von-Suttner-Platz (Ampeln) und in einer Wohnstraße zusehen. Gehen sie natürlich, warten sie bei Rot, steckt jemand in einer Wand?
- [ ] In Bonn Sterne sammeln und zu Fuß flüchten: Kommen die Polizisten durch die Gassen hinterher?
- [ ] Rheinaue: Japanischer Garten, Auensee, Parkrestaurant und Kaskade ablaufen.
- [ ] Rheinaue: über alle sechs Pontonbrücken gehen, am Ufer Weiden, Schilf und Wasservögel ansehen, auf den großen Spielplatz über Rampe, Hängebrücke und Netztunnel, mit dem Motorrad durch die Halfpipe.
- [ ] Rheinaue: Leute auf Picknickdecken und beim Ballspiel, Jogger, Boote auf dem See, Blumenwiesen, Beete im Blindengarten und Bienenhaus ansehen; nachts sind Picknick und Boote weg.
- [ ] Friesdorf: Klufterplatz (Brunnen, Ziegendenkmal, Café), Turmhaus mit Torbogen, St. Servatius und Haus Annaberg über die Schnellreise ansehen.
- [ ] Friesdorf: durch Bernkasteler Straße und Frankengraben gehen: Gauben, Balkone, Haustüren und Vorgärten sitzen richtig, durch Hecken und Mauern kommt man nicht, zur Haustür schon.
- [ ] Rheinufer: über die Zugangsbrücke auf den Ponton neben dem Fahrgastschiff gehen, Schiffsverkehr in beide Richtungen beobachten, nachts leuchten die Fenster.
- [ ] Im Verkehr mitfahren (Adenauerallee, Bertha-von-Suttner-Platz, Südbrücke): Fahren die Autos natürlich, halten sie an Ampeln, gibt es Staus ohne Grund?
- [ ] Durch Hausdurchfahrten und unter Arkaden laufen (Stockenstraße, Friedrichstraße, Berliner Platz): Kommt man überall hindurch, sieht die Decke stimmig aus?
- [ ] Abgestellte Autos: Stehen sie sinnvoll, fällt beim Näherkommen der Wechsel von fern zu nah auf? Eines nehmen und wegfahren.

### Straßenraum und Marktplatz (2026-12-23)
- [ ] Wochenmarkt zu Fuß ablaufen (Tag und Abend): Stände, Portal, Imbisswagen; kaufen und überfallen, Händler steht hinter dem Tresen.
- [ ] Gehwege in mehreren Bezirken: Stehen die Möbel sinnvoll, kommt man überall vorbei? Zeitungskasten, E-Roller und Stadtplan umfahren.
- [ ] Übergang zwischen Fern- und Nahfassung beim Vorbeifahren: Fällt der Wechsel auf?

### Einsätze, Bahn, Gefängnis, Müllabfuhr (2026-12-24)
- [ ] Müllwagen im Verkehr beobachten und den eigenen Einsatz fahren (Taste J): Wirkt das Leeren flüssig, sind 10 bis 15 s je Halt angenehm?
- [ ] Unfall abwarten, bis alle Wagen zur Wache zurückfahren: Öffnen die Tore, bleibt niemand hängen?
- [ ] Festnehmen lassen: Einlieferung, Zelle, Ausbruch und Entlassung; stimmt die Länge der Szenen?
- [ ] Auto auf den Bahnübergang stellen: Signal wird rot, der Zug hält davor.
- [ ] Ego-Ansicht zu Fuß, im Laden, im Auto und im Zug.
- [ ] Handy (P): Sind die Apps verständlich, stören die eingeblendeten Nachrichten, ist Musik zu Fuß angenehm?
- [ ] FBI am Tatort (Mord ab 3 Sternen oder Banküberfall), aus der Nähe zusehen: Koffer, Tafeln, Laserscanner, Fotos, Absperrung von Hand, Dienstmarke; räumen alle zum Schluss auf?
- [ ] Bonn, Bahnen: an einer Haltestelle warten, mit B ein- und aussteigen, durch den Tunnel fahren (Einstieg an der U-Säule), Zielanzeige und Türen ansehen; mit dem Auto vor einer Bahn stehen bleiben.
