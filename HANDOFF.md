# HANDOFF (Stand 2026-12-19, `feat/licht-farben` nach `main` übernommen)

## Ziel
Die Spielwelt optisch realistischer und nützlicher machen: Schilder plus vier Grafikpakete, danach Übernahme nach `main`.

## Erledigt
- `d9d2288` Schilder und Absperrungen, `d7b7a6c` Licht und Farben, `e2d7f54` Fassaden und Fenster.
- `866703a` Wahrzeichen (`world/landmarks.ts`), Öffnungszeiten (`shopOpen` in `render/materials.ts`), Gehwege und Laternen je Viertel.
- `fd3e737` Felsen, Schiffe, Tonnen (`world/umland.ts`), Raststätte (`world/restStop.ts`), Nebel und Sandsturm (`render/weather.ts`, `render/sandstorm.ts`).
- Vor dem letzten Commit grün: Typprüfung, 1403 Vitest-Tests, Build, Startbundle 853,6 von 900 kB, `perf`. Details in `CHANGELOG.md` und `CLAUDE.md`.
- Nutzfahrzeuge und Militär in der neuen Autografik (`vehicles/loft.ts`, `vehicles/serviceBody.ts`, `militaryModel.ts`, Tarnlack in `patchCarPaint`, Besatzung in `carDetail.ts`). `perf` und `leak` grün, Startbundle 868,7 von 900 kB, 50 betroffene Browsertests: 49 sofort grün, `rettungsdienst` (Toter) fiel im Parallellauf aus (Zeuge kam spät, Simulationszeit zu kurz) und bestand allein zweimal. Der Gesamtlauf aller Browsertests steht aus.
- Parks, Baumarten, Asphalt, Markierungen, Fahrzeug-Fernstufe (`treeLook.ts`, `farGeo.ts`, Shader in `materials.ts`). Bildrate im direkten Wechsel rund 3 % niedriger (106 → 103), Stadt 448k Dreiecke.

## Entscheidungen
- Dreiecks-Budgets in `e2e/perf.e2e.ts` nicht angehoben; stattdessen Fernstufe der Felsen und Ausblenden ferner Objekte.
- Fernsicht über `render/farObject.ts`: Objekte heranholen und verkleinern statt die Sichtweite zu erhöhen.
- Öffnungszeiten nur als Darstellung der Ladenzeilen; begehbare Läden sind immer offen.
- Sandsturm nur in der Wüste; Nebel und Sandsturm halbieren die Polizeisicht (`police.sight`).

## Offene Punkte
- Gesamtlauf aller 148 Browsertests auf `fd3e737`: 147 bestanden. Der eine Fehlschlag war eine veraltete Erwartung (geparkte Busse) in `e2e/hauptbahnhof.e2e.ts`; angepasst und grün.
- Fassaden kosteten vor der Kürzung ihrer Reichweite meist 10 bis 15 % Bildrate; auf schwachen Grafikchips ungetestet.
- Viertel unterscheiden sich nur dezent; Riesenrad und Schiffe sind Kulisse; Flugzeuge kollidieren nicht eigens mit dem Fernsehturm; Tonnenlichter nachts auf Bildern nicht zu sehen.
- Busse (älter): Ankunftszeiten ungenau bei Stau, manche Haltestellen ohne Linie, kein Langzeitlauf mit Spieler im Bus.
- Schräglage des Rettungshubschraubers nur rechnerisch geprüft (`place()` in `traffic/rescueHeli.ts`).

## Nächster Schritt
Weitere Grafikpakete nach Vorschlag vom 2026-12-19: Nacht auf Straßenhöhe, Innenhöfe und Erdgeschosse, Hochhausfassaden, HUD. Startbundle ist mit 878 von 900 kB fast voll: vorher etwas nachladen.
Bildrate auf einem schwachen Grafikchip messen (`scripts/fps-messung.mjs`), bei Bedarf Reichweite der Fassadendetails (`nw` in `render/materials.ts`) weiter kürzen.
