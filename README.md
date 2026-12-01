# Mein GTA

Eigenständiges, GTA-inspiriertes Open-World-Spiel im Browser (Three.js + TypeScript, Low-Poly, Einzelspieler).

## Start
```
npm install
npm run dev
```

## Steuerung
WASD laufen/fahren, Shift rennen, Leertaste springen/Handbremse, F ein-/aussteigen, E Laden betreten/Dialog, Enter Dialog weiter, G zielen/schießen (Fadenkreuz), 1-5 Waffe wählen (Mausrad), X nachladen, V Nahkampf (Fäuste: Gerade, Gerade, Tritt), F4 Trefferkörper anzeigen, Q Radio (im Auto), T Zeit vorspulen, R Regen, F3 Leistung, Maus ziehen Kamera, Umschalt+N neues Spiel.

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
