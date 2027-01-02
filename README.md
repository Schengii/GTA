# Mein GTA

Eigenständiges, GTA-inspiriertes Open-World-Spiel im Browser (Three.js + TypeScript, Low-Poly, Einzelspieler).

## Start
```
npm install
npm run dev
```

## Steuerung
<!-- KEYS:START (erzeugt aus src/ui/keyHelp.ts, npm run docs:keys) -->
| Taste | Wirkung | Bereich |
| --- | --- | --- |
| WASD | laufen und fahren | Gehen |
| Shift | rennen | Gehen |
| Leertaste | springen, vor Mauern, Zäunen und Autos klettern | Gehen |
| C | halten: ducken, antippen: an Wand oder Auto in Deckung | Gehen |
| Maus | Kamera drehen (Klick ins Spiel fängt den Zeiger, Esc gibt ihn frei; sonst ziehen) | Gehen |
| F | ein/aus | Auto |
| W/S | Gas/Bremse | Auto |
| A/D | lenken | Auto |
| Leertaste | Handbremse | Auto |
| Q | Radio | Auto |
| J | Taxi- oder Einsatzdienst | Auto |
| V | Ego-Ansicht am Steuer ein/aus | Auto |
| B | mitfahren/aussteigen | Bus |
| Umschalt+B | ohne Fahrschein einsteigen | Bus |
| Z | gedrückt: Zeitraffer | Bus |
| V | beim Mitfahren: Fensterblick ein/aus | Bus |
| G | zielen/schießen (im Auto: G vorn, Y links, C rechts) | Kampf |
| Linksklick | schießen | Kampf |
| Rechtsklick | zielen (im Auto: frei aus dem Fenster in Blickrichtung) | Kampf |
| G / B | Militärflugzeug: Bordkanone / Rakete (auch Links-/Rechtsklick) | Kampf |
| E | Militärflugzeug auf der Basis abgestellt: Einsätze wählen | Kampf |
| 1-0 | Waffe | Kampf |
| Mausrad | Waffe wählen | Kampf |
| X | laden | Kampf |
| V | Nahkampf (Fäuste: Gerade, Gerade, Tritt) | Kampf |
| P | Handy (Notruf, Taxi, Garage, Bank, Nachrichten, Navi) | Sonst |
| Tab | Waffenmenü | Sonst |
| E | Läden betreten, Dialog | Sonst |
| Enter | Dialog weiter | Sonst |
| K | Kanister/Pannenhilfe | Sonst |
| N | Nachtsicht ein/aus (Gerät aus dem Kommando) | Sonst |
| U / O | Sprengladung legen / alle zünden (bis 120 m) | Sonst |
| L | Rauchgranate werfen (verdeckt vor der Polizei) | Sonst |
| I | Ego-Ansicht ein/aus (zu Fuß, in Räumen, im Fahrzeug, im Flugzeug; auch in den Einstellungen) | Sonst |
| M | Karte | Sonst |
| Esc | Pause | Sonst |
| H | Hilfe schließen | Sonst |
| T | Zeit vorspulen (nur Dev-Modus) | Entwicklung |
| R | Regen (nur Dev-Modus) | Entwicklung |
| F3 | Leistung anzeigen | Entwicklung |
| F4 | Trefferkörper anzeigen (nur Dev-Modus) | Entwicklung |
| Umschalt+N | Spielstand sofort löschen (nur Dev-Modus) | Entwicklung |
<!-- KEYS:END -->

### Controller
Ein angeschlossener Controller (Standard-Layout, Xbox-Bezeichnungen) wird erkannt, sobald eine Taste gedrückt wird. Im Pausenmenü steht die Belegung links.

| Lage | Belegung |
| --- | --- |
| Zu Fuß | Sticks laufen und Kamera, A rennen, X springen, Y ein-/aussteigen, B Nahkampf, RB benutzen, RT zielen und schießen, LT nachladen, LB Waffenmenü, ←/→ Waffe, ↑ Handy, ↓ Kanister, L3 ducken, R3 Bus, Ansicht Karte, Menü Pause |
| Auto | linker Stick lenken, RT Gas, LT Bremse, A Handbremse, X/LB/RB schießen (vorn/links/rechts), B Radio, L3 Ego-Ansicht, ← Taxi-Dienst, → benutzen |
| Flugzeug, Hubschrauber | linker Stick wie WASD, rechter Stick Nase, RT/A steigen, LT sinken, X Kanone, RB Rakete (Militär) |
| Läden und Handy | ↑/↓ Nummer wählen, A bestätigen, B zurück |
| Menüs | ↑/↓ Knopf wählen, A bestätigen, B zurück |

Der Controller vibriert bei Aufprall, Schuss und rutschenden Reifen (Einstellungen > Controller-Vibration).

Unter Einstellungen > Fahrverhalten lässt sich „realistisch“ wählen: Reifen rutschen, Sand und Wiese greifen schlechter, Wagen können sich überschlagen (auf dem Dach A oder D halten richtet sie auf).

Ton startet erst nach einem Mausklick oder Tastendruck (Vorgabe der Browser).

Buchstabentasten lassen sich im Pausenmenü unter Einstellungen > Tastenbelegung ändern (gespeichert im Browser). Hinweise im Spiel (z. B. „E: Läden“) zeigen die belegte Taste, die Hilfe die Standardtasten.

## Entwicklung
```
npm run check      # alles: Typen (src und e2e), Tests, Produktions-Build (das läuft auch in der CI)
npm test           # Vitest (Einheitentests)
npm run test:cov   # Vitest mit Coverage-Bericht, bricht unter 75 % Zeilen ab (läuft auch in der CI)
npm run e2e        # Playwright (Browser-Szenarien, braucht Chrome; startet einen eigenen Dev-Server,
                   # einen laufenden nur mit E2E_REUSE=1 wiederverwenden)
npm run measure:dispatch  # Messlauf Feuerwehr-Anfahrt (192 Läufe, Ankunftszeiten und Sprünge)
npm run build      # Typprüfung und Produktions-Build
npm run docs:keys  # Tastenliste aus src/ui/keyHelp.ts in README und Hilfe schreiben
```
Node 22.12 oder neuer (siehe `.nvmrc`). Der Produktions-Build setzt eine Content-Security-Policy (`vite.config.ts`).
Beim ersten Start erscheint eine kurze Einweisung, Esc öffnet das Pausenmenü, M die große Karte, P das Handy (Notruf, Taxi, Garage, Bank, Navi, Aufträge per Nachricht).

## Was es gibt
Unbegrenzte Stadt mit Wildnis, Fahrzeuge (Auto, Motorrad, Bus, Zug, Flugzeug, Boot), Polizei mit Fahndung bis Militär, Geschichte in 17 Kapiteln mit Entscheidungen, Nebenaufträge und FBI-Aufträge, Läden, Juweliere, begehbare Gebäude, Notruf mit Rettungswagen und Feuerwehr, Abschleppdienst mit Schrottplatz, zerstörbares Straßenmöbel.

Architektur und Testhinweise stehen in [CLAUDE.md](CLAUDE.md) (Verzeichnis) und [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) (ausführlich), der aktuelle Stand in [HANDOFF.md](HANDOFF.md).

## Hauptstadt Bonn
Zehn Kilometer westlich der Stadt steht das ganze Stadtgebiet von Bonn im Maßstab 1:1, von Auerberg bis Mehlem und von Röttgen bis Holzlar, erreichbar über die Autobahn, die Schnellreise oder mit dem Taxi. Straßen, Plätze und Sehenswürdigkeiten tragen ihre echten Namen, Läden und Firmen sind erfunden.

Datenquellen:
- Straßen, Wege, Möbel und Namen: © [OpenStreetMap](https://www.openstreetmap.org/copyright)-Mitwirkende, Lizenz [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Die daraus abgeleiteten Dateien in `public/bonn/` stehen ebenfalls unter der ODbL.
- Baujahre: [Denkmallisten der Bonner Ortsteile](https://de.wikipedia.org/wiki/Liste_der_Baudenkm%C3%A4ler_in_Bonn) (Wikipedia, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de)) und Zensus 2022, © Statistisches Bundesamt (Destatis), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), Daten bearbeitet. Fotovorlagen: [docs/BONN-VORLAGEN.md](docs/BONN-VORLAGEN.md).
- Gebäude (LoD2), Gelände (DGM1), Oberflächenmodell (DOM1), Luftbilder (nur als Vorlage) und Kataster (ALKIS): Geobasis NRW, Datenlizenz Deutschland – Zero – Version 2.0.

## Roadmap
Abgeschlossen, siehe [docs/ROADMAP.md](docs/ROADMAP.md) (Archiv). Änderungen: [CHANGELOG.md](CHANGELOG.md), Spieltest: [docs/SPIELTEST.md](docs/SPIELTEST.md).
