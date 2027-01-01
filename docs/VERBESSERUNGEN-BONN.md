# Bonn: nächste Verbesserungen

Stand 2027-01-01. Alle 22 Punkte der Liste vom 2026-12-29 sind erledigt, die Befunde unten beschreiben den Zustand davor.

**Danach dazugekommen (2027-01-01):** Missionen, Bankraub, Gebäudebrände, Kopfgeld, Unternehmen, Einbruch und Stunts in Bonn, Wochentage, mehrere Staus, Radfahrer, Schnee, Theaterplatz nach Lageplan. Einzelheiten im `CHANGELOG.md`.

**Offen:**
- Radfahrer fahren nur auf Straßen, nicht auf reinen Rad- und Uferwegen (`TrafficNet` kennt nur Straßen).
- Drei Stufen von 20 bis 25 cm an Brückenköpfen: Carl-Troll-Straße, An der Dransdorfer Burg, Schultheißstraße.
- A 59 über der Stadtbahn bei Vilich-Müldorf (-7316, -3119): flach überlappende Fahrbahnplatten sind als Kanten zu sehen.
- Öffnungszeiten der Gaststätten am Theaterplatz (10 bis 22 Uhr) sind angenommen.
- Gegner im Straßenrennen kommen je nach Verkehr sehr verschieden schnell voran (475 bis 1891 m in 87 s).

## 1. Zuerst: Lücken, die beim Spielen auffallen

| Nr. | Punkt | Befund | Aufwand |
| --- | --- | --- | --- |
| 1 | Startgröße senken (**erledigt 2026-12-29**) | Der Stadtbau lädt nach dem Start: 897,4 → 795,9 von 900 kB | mittel |
| 2 | Tanken in Bonn (**erledigt 2026-12-29**) | Die Kacheln melden keine Zapfsäulen (`pumpNear` in `chunkManager.ts`), die Bonner Tankstellen sind damit nur Kulisse | klein |
| 3 | Aufwachen in Bonn (**erledigt 2026-12-29**) | Nach Tod oder Ohnmacht geht es immer zur Wohnung in der Spielstadt, rund 10 km entfernt. Besser: Bonner Klinik, nach einer Festnahme eine Bonner Wache | mittel |
| 4 | Zufallsereignisse (**erledigt 2026-12-29**) | Taschendieb, Überfall, Verfolgung und Panne entstehen nur, wo `inCityAt` gilt, also nicht in Bonn | mittel |
| 5 | Stadtteilzentren beleben (**erledigt 2026-12-29**) | `crowdTargets` kennt in Bonn nur ein Zentrum an der Innenstadt. Bad Godesberg, Beuel und Duisdorf gelten als Rand | klein |

## 2. Schon beauftragt, noch offen

| Nr. | Punkt | Befund | Aufwand |
| --- | --- | --- | --- |
| 6 | Fahrgäste in Stationen, Bahnen und Taxis (**erledigt 2026-12-29**) | Bahnsteige sind begehbar, aber leer | mittel |
| 7 | Läden der Innenstadt begehbar (**erledigt 2026-12-29**) | Ladenfronten haben Türen und Auslagen, aber keine Räume. Anfangen mit Markt, Sternstraße, Remigiusstraße | groß |
| 8 | Schwimmen (**erledigt 2026-12-29**) | Wasser im Spiel hängt an der Meereshöhe, der Rhein liegt anders. Ein angefangener Entwurf ist vorhanden | mittel |

## 3. Spielinhalte für Bonn

| Nr. | Punkt | Befund | Aufwand |
| --- | --- | --- | --- |
| 9 | Einsatzfahrten (**erledigt 2026-12-29**) | Schichten für Taxi, Rettungsdienst, Feuerwehr und Müllabfuhr haben keine Bonner Startpunkte, obwohl Wachen und Standplätze gebaut sind (prüfen, was heute schon anläuft) | mittel |
| 10 | Buslinien selbst fahren (**erledigt 2026-12-29**) | Fahrplan und Linien liegen vor, bisher nur zum Mitfahren | mittel |
| 11 | Straßenrennen (**erledigt 2026-12-29**) | In Bonn ausdrücklich ausgeschlossen, weil Gegner das Straßenraster brauchen. Die Fahrspuren der Einsatzwagen könnten sie ersetzen | groß |
| 12 | Sammelobjekte und Wohnung (**erledigt 2026-12-29**) | Päckchen und Immobilien gibt es nur in der Spielstadt | mittel |
| 13 | Parkhäuser nutzen (**erledigt 2026-12-29**) | Befahrbar sind sie. Es fehlen Parkschein und ein Stellplatz, auf dem der eigene Wagen stehen bleibt (prüfen) | klein |

## 4. Leben und Stimmung

| Nr. | Punkt | Aufwand |
| --- | --- | --- |
| 14 | Wochenmarkt am Alten Rathaus, volle Biergärten am Abend, Studierende am Hofgarten, Betrieb an Schulen (**erledigt 2026-12-29**) | mittel |
| 15 | Geräusche je Ort: Rhein, Stadtbahn in der Station, Kirchenglocken, Schulhof, Vögel im Kottenforst (**erledigt 2026-12-29**) | mittel |
| 16 | Jahreszeiten: Kirschblüte in der Altstadt, Weihnachtsmarkt, Hochwasser am Rhein (**erledigt 2026-12-29**) | groß |
| 17 | Wahrzeichen von innen: Münster, Hauptbahnhof, Haus der Geschichte (**erledigt 2026-12-29**) | groß |

## 5. Technik und Restmängel

| Nr. | Punkt | Befund | Aufwand |
| --- | --- | --- | --- |
| 18 | Bildrate in Bonn überwachen (**erledigt 2026-12-29**) | `e2e/perf.e2e.ts` hat keinen einzigen Messort in Bonn, eine Verschlechterung fiele nicht auf. Vorschlag: Innenstadt, Rheinaue und Bad Godesberg bei Nacht | klein |
| 19 | Fußgänger (**erledigt 2026-12-29**) | An 20 Orten gemessen: 311 von 86 827 Schritten (0,36 %) auf Fahrbahn oder Gleis, nirgends über 0,9 % | klein |
| 20 | Straßen (**erledigt 2026-12-29**) | Buckel in der Gerhardstraße und an der Königswinterer Straße weg, Stufen über 13 cm von 49 auf 33 Stellen gesunken. Die zehn Stellen mit 20 bis 36 cm an Brückenköpfen bekamen am 2027-01-01 flache Keile (Rest: drei Stellen um 20 bis 25 cm) | klein |
| 22 | Bahnsteige (**erledigt 2026-12-29**) | Tannenbusch Süd und Mitte, niedrige Steige in Oberkassel und am Bertha-von-Suttner-Platz, Gleishöhen vor Brücken. Ohne Wartende bleiben fünf von 145 Kanten: LVR-Klinik, zwei in Vilich, je ein Zuggleis in Hauptbahnhof und Duisdorf | mittel |
| 21 | Kachelbau (**erledigt 2026-12-29**) | Der Vollbau dauert rund 18 Minuten und legt bis zu 60 MB in Git ab | mittel |
