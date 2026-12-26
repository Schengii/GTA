# Bonn: Vorlagen und Quellen für Häuser und Straßen

Woran sich Fassaden, Farben, Baujahre und Gauben der Bonner Häuser und die Ausstattung der Straßen orientieren. Bilder aus Google Maps dienen nur zum Ansehen und liegen nirgends im Projekt.

## Woher welche Angabe kommt
| Angabe | Quelle | Lizenz | Werkzeug |
|---|---|---|---|
| Grundriss, Höhe, Dachform | Gebäudemodell LoD2, Geobasis NRW | dl-de/zero-2-0 | `scripts/bonn/haeuser.mjs` |
| Dachgauben | Oberflächenmodell DOM1 minus Dachfläche, Geobasis NRW | dl-de/zero-2-0 | `scripts/bonn/gauben.mjs` |
| Baujahr einzelner Häuser | [Denkmallisten der Bonner Ortsteile](https://de.wikipedia.org/wiki/Liste_der_Baudenkm%C3%A4ler_in_Bonn) (53 Seiten, 4183 Einträge), dazu `start_date` aus OpenStreetMap | CC BY-SA 4.0, ODbL | `baualter.mjs`, `baujahre.mjs` |
| Baujahr aller übrigen | Zensus 2022, Gebäude nach Baujahrzehnt im 100-m-Gitter, © Statistisches Bundesamt (Destatis) | [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) | `baualter.mjs`, `baujahre.mjs` |
| Wandfarbe, Stuckfarbe und Fachwerk der Baudenkmäler | 2785 Fotos der Denkmallisten auf Wikimedia Commons, nur ausgemessen, nicht übernommen | je Bild auf Commons | `scripts/bonn/wandfarben.mjs`, `fachwerk.json` |
| Belag vor dem Haus (Vorgarten, Gehweg) | Kataster ALKIS, OpenStreetMap | dl-de/zero-2-0, ODbL | `scripts/bonn/boden.mjs` |
| Leuchten, Verkehrszeichen, Haltestellen, Wegweiser, Fahrstreifen | OpenStreetMap (Standorte, `traffic_sign`, `maxspeed`, `turn:lanes`, Buslinien); Bauform der Leuchte nach Mastangabe und Viertel | ODbL | `leuchtenwahl.mjs`, `zeichen.mjs`, `bodenzeichen.mjs`, `wegweiser.mjs` |
| Rote Radfurten und Radstreifen | digitales Orthophoto, Geobasis NRW, ausgemessen | dl-de/zero-2-0 | `radrot.mjs` |
| Haltestellen und U-Bahn-Zugänge an der B9, Busbahnhof, Fußgängerbrücke | Lage, Umrisse, Dächer: digitales Orthophoto und Oberflächenmodell, Geobasis NRW, ausgemessen; Zahl der Läufe und Stufen: OpenStreetMap | dl-de/zero-2-0, ODbL | `halte.ts`, `ubahn.ts`, `bushof.ts`, `steg.ts` (`src/bonn`) |
| Grundstücksgrenzen | Flurstücke aus ALKIS, Geobasis NRW | dl-de/zero-2-0 | `scripts/bonn/flur.mjs` |
| Einfahrten, Terrassen, Hecken, Schwimmbecken | Infrarot-Orthophoto und Oberflächenmodell, Geobasis NRW, ausgemessen | dl-de/zero-2-0 | `gruen.mjs`, `gaerten.mjs` |
| Zaunart, Gartenmöbel | nicht verzeichnet, je Grundstück gewürfelt nach Baujahr und Nachbarn | – | `gaerten.mjs` |

Der Zensus nennt nur, wie viele Häuser einer Zelle aus welchem Jahrzehnt stammen. Welches Haus welches Jahrzehnt bekommt, entscheiden Geschosshöhe, Dachform, Reihe und Nachbarn. Zur Kontrolle wurden bekannte Baujahre verdeckt und neu geschätzt: Alt oder neu (vor oder nach 1919) stimmte bei 72 von 100.

## Fotovorlagen (Wikimedia Commons)
Aus diesen Bildern stammen Formen und Maße von `scripts/blender/bonn_fassaden.py`:
- [Lessingstraße 24](https://commons.wikimedia.org/wiki/File:2022-05-06_Lessingstra%C3%9Fe_24,_Bonn_DSC00832.jpg), [Weberstraße 21](https://commons.wikimedia.org/wiki/File:2022-05-17_Weberstra%C3%9Fe_21,_Bonn_DSC01095.jpg), [102](https://commons.wikimedia.org/wiki/File:2022-05-30_Weberstra%C3%9Fe_102,_Bonn_DSC01304.jpg) und [104](https://commons.wikimedia.org/wiki/File:2022-05-30_Weberstra%C3%9Fe_104,_Bonn_DSC01305.jpg), [Goethestraße 28](https://commons.wikimedia.org/wiki/File:2022-06-01_Goethestra%C3%9Fe_28,_Bonn_DSC01368.jpg), [33](https://commons.wikimedia.org/wiki/File:2022-06-01_Goethestra%C3%9Fe_33,_Bonn_DSC01381.jpg) und [15](https://commons.wikimedia.org/wiki/File:2022-06-01_Goethestra%C3%9Fe_15,_Bonn_DSC01388.jpg), [Bonner Talweg 65](https://commons.wikimedia.org/wiki/File:2022-06-14_Bonner_Talweg_65,_Bonn_DSC01402.jpg): CC BY-SA 3.0 DE
- [Häuserfront Lessingstraße](https://commons.wikimedia.org/wiki/File:H%C3%A4userfront_Lessingstra%C3%9Fe,_SW,_gerade_Hausnummern_-_panoramio.jpg) (CC BY-SA 3.0), [Argelanderstraße 9 und 11](https://commons.wikimedia.org/wiki/File:Argelanderstra%C3%9Fe_9_%2B_11,_53115_Bonn,_Germany.jpg) (CC BY-SA 4.0), [Südstadt, Kaiserstraße](https://commons.wikimedia.org/wiki/File:Bonn-S%C3%BCdstadt_Kaiserstra%C3%9Fe.jpg) (CC BY-SA 2.0)

## Was die Straßen zeigen
- **Gründerzeit** (Südstadt, Weststadt, Musikerviertel): drei bis vier Geschosse, 2 bis 4 Achsen, Verdachungen im ersten Stock, Ecklisenen, Konsolgesims. Überwiegend helle Putze, dazwischen Klinker mit hellem Stuck; dann ist die Trauf-Leiste weiß. Haustür außen, Souterrain mit kleinen Fenstern, Vorgarten von 2 bis 4 m mit Eisengitter auf Steinsockel, Pfeilern am Tor, Hecke oder Mauer. Nur etwa ein Drittel der Häuser hat Gauben, meist mittig.
- **Farben**: Von den vermessenen Häusern zwischen 1860 und 1905 sind die meisten cremeweiß oder hellbeige (Helligkeit 78 bis 92 %), rund 7 % kräftig gelb, 2 bis 5 % Klinker. Bunte Fronten sind die Ausnahme.
- **Fachwerk** (Oberkassel, Muffendorf, Duisdorf, Vilich): meist zwei Geschosse, schwarzes oder dunkelbraunes Gebälk, Gefache weiß oder hellbeige, kleine Sprossenfenster, oft grüne Klappläden, Eckstreben im Erdgeschoss und einzelne Andreaskreuze unter den Fenstern.
- **Nachkrieg** (Lievelingsweg, Lengsdorf): Reihen und Riegel mit zwei bis vier Geschossen, rote oder braune Klinker und weiße Putze, breite zweiflügelige Fenster mit Rollladen, Balkone mit Betonplatte und geschlossener Brüstung, Treppenhaus als senkrechtes Band, Satteldach mit wenig Überstand.
- **Pflaster der Innenstadt**: dunkelgraue Betonplatten im Verband. Sternstraße, Wenzelgasse und Bonngasse mit 4 bis 5 m breiter roter Mittelbahn zwischen Rinnen aus Kleinpflaster, Remigiusstraße mit einem schmalen roten Band, Dreieck mit zwei Rinnen. Münsterplatz und Martinsplatz: Segmentbogenpflaster mit rötlichen Bogenreihen.
- **Pflaster der Ortskerne**: Bad Godesberg (Theaterplatz, Alte Bahnhofstraße) roter Klinker, Rochusstraße in Duisdorf Klinker mit Segmentbögen in der Mitte, Beuel (Friedrich-Breuer-Straße) Klinkerband am Bordstein neben grauen Platten.
- **Leuchten**: graue Peitschenmasten an den Hauptstraßen, kurze Ansatzleuchten in Wohnstraßen, grüne gusseiserne Laternen in der Südstadt, Kugelkandelaber in der Fußgängerzone, dreiarmige Kandelaber am Markt, dunkle Laternen in den Ortskernen.
- **Haltestellen**: weiße Tafel mit gelb-grünem H, Name und Liniennummern, gelbe Fahrplankästen, Wartehallen anthrazit mit Glas.
- **Radverkehr**: Rot eingefärbt sind meist nur die Furten an Einmündungen, die Streifen selbst sind grau mit weißer Linie.
- **Einfamilienhäuser** (Friesdorf, Buchholzstraße): Satteldach mit dunklen Pfannen, helle Putze, Sockel und einzelne Wandflächen in Riemchen, Haustür mit Vordach, Glasbausteine oder schmale Fenster mit Gitter daneben, Garage am Haus, niedrige Hecke.
- **Gärten** (Luftbild Duisdorf, Bad Godesberg, Endenich, Nordstadt): lange schmale Grundstücke, fast immer mit geschnittenen Hecken eingefasst, dazwischen Maschendraht, Stabmatten und Sichtschutz. Terrasse am Haus mit Tisch und Schirm, Einfahrt aus grauem oder rotem Rechteckpflaster, hinten Beete, Kompost und Spielgeräte. Zwischen Mietshäusern der Nachkriegszeit bleibt der Rasen offen. In der Innenstadt trennen Mauern die Höfe. Becken sind oft rund und stehen auf dem Rasen.
- **Ladenstraßen der Innenstadt** (Sternstraße, Remigiusstraße, Friedrichstraße, Wenzelgasse): dunkle Metallrahmen auf niedrigem Sockel, Scheiben bis unter das Schild, Eingänge oft einen Meter zurückgesetzt, Einzelbuchstaben oder flache Schilder, viele Ausleger. Markisen nur vereinzelt, Kragdächer an Häusern der Nachkriegszeit. Die Haustür zu den Wohnungen liegt schmal neben dem Laden. Zum Pflaster siehe unten.
