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
| Leertaste | springen | Gehen |
| C | ducken | Gehen |
| Maus ziehen | Kamera drehen | Gehen |
| F | ein/aus | Auto |
| W/S | Gas/Bremse | Auto |
| A/D | lenken | Auto |
| Leertaste | Handbremse | Auto |
| Q | Radio | Auto |
| J | Taxi-Dienst | Auto |
| B | mitfahren/aussteigen | Bus |
| Y | gedrückt: Zeitraffer | Bus |
| G | zielen/schießen (im Auto: G vorn, Z links, C rechts) | Kampf |
| 1-5 | Waffe | Kampf |
| Mausrad | Waffe wählen | Kampf |
| X | laden | Kampf |
| V | Nahkampf (Fäuste: Gerade, Gerade, Tritt) | Kampf |
| P | Handy (Notruf, Taxi, Wagen holen, Bank, Navi) | Sonst |
| Tab | Waffenmenü | Sonst |
| E | Läden betreten, Dialog | Sonst |
| Enter | Dialog weiter | Sonst |
| K | Kanister/Pannenhilfe | Sonst |
| M | Karte | Sonst |
| Esc | Pause | Sonst |
| H | Hilfe schließen | Sonst |
| T | Zeit vorspulen | Entwicklung |
| R | Regen | Entwicklung |
| F3 | Leistung anzeigen | Entwicklung |
| F4 | Trefferkörper anzeigen | Entwicklung |
| Umschalt+N | neues Spiel | Entwicklung |
<!-- KEYS:END -->

Buchstabentasten lassen sich im Pausenmenü unter Einstellungen > Tastenbelegung ändern (gespeichert im Browser). Hinweise im Spiel nennen weiter die Standardtasten.

## Entwicklung
```
npm test        # Vitest (Einheitentests)
npm run e2e     # Playwright (Browser-Szenarien)
npm run build   # Typprüfung und Produktions-Build
```
Beim ersten Start erscheint eine kurze Einweisung, Esc öffnet das Pausenmenü, M die große Karte, P das Handy (Notruf, Taxi, Bank, Navi, Aufträge per SMS).

## Was es gibt
Unbegrenzte Stadt mit Wildnis, Fahrzeuge (Auto, Motorrad, Bus, Zug, Flugzeug, Boot), Polizei mit Fahndung bis Militär, Story und Nebenaufträge, Läden, Juweliere, begehbare Gebäude, Notruf mit Rettungswagen und Feuerwehr, Abschleppdienst mit Schrottplatz, zerstörbares Straßenmöbel.

Architektur und Testhinweise stehen in [CLAUDE.md](CLAUDE.md), der aktuelle Stand in [HANDOFF.md](HANDOFF.md).

## Roadmap
Siehe [docs/ROADMAP.md](docs/ROADMAP.md).
