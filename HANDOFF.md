# HANDOFF (Stand 2026-12-20, Branch `main`, gepusht)

## Ziel
Stadt, Fahrzeuge und Anzeige optisch verbessern, ohne Dreiecks-, Bundle- und Bildraten-Budget zu sprengen.

## Erledigt
- `9ea6923` Nacht, `fc5288b` Innenhöfe, `68b8ab7`/`3f7187e` Verkehr (Details in `CLAUDE.md`).
- Hochhausfassaden (`src/render/materials.ts`), HUD mit Tacho (`src/ui/hud.ts`, `index.html`, `src/main.ts`), Messskript `scripts/fps-vergleich.mjs`, Ansichten 50 bis 54 in `scripts/grafik-bilder.mjs`.
- Aufräumen (`5a122f2` bis `4c009f5`): toter Code, der abgeschaltete Leichenwagen-Dienst (`traffic/hearse.ts`) und `docs/WEICHENPLAN.md` entfernt, Doku-Verweise korrigiert. Dabei Typen, 1478 Tests und Build grün, dazu die Browsertests `durchlauf`, `rettung` und `rettungsdienst`; `test:cov` und die übrigen Browsertests liefen nicht.
- Alle gemergten Branches lokal und auf GitHub gelöscht, es gibt nur noch `main`.
- Browsertests vor dem Aufräumen: `perf` und `leak` grün. Gesamtlauf mit zwei Arbeitern kurz vor Schluss wegen Speichermangel abgebrochen; bis dahin nur ein Fehlschlag (`umfahren`, einzeln sechsmal grün). Die danach fehlenden Dateien einzeln grün.

## Messwerte
- Bildrate im Wechsel gemessen (Akkubetrieb, 1280 x 720, Stufe hoch): Fassaden gegen `f4b7e0b` am Boden -3 %, nah am Hochhaus -2 bis +3 %, von oben nachts -7 bis +4 %. Gegen `9ea6923` (vor Innenhöfen und Verkehr): Boden +1 %, Hochhaus -4 %, von oben nachts -12 %. HUD noch nicht enthalten.
- Dreiecke: Stadt 488k von 510k, `unfallort` 596k von 640k. Startbundle 876,9 kB von 900 kB (`npm run size`).

## Entscheidungen
- Dreiecks-Budgets nicht anheben; Neues im Shader oder in kleinen, nachgeladenen Netzen.
- Bauart und Ladeneinheiten über `lattice` statt `hash21`; Hofregel `facesYard` und `yardFace` immer gemeinsam ändern.
- Beim Aufräumen bewusst behalten: Spec `hearse` (Browsertest greift darauf zu), neun Skripte ohne Doku-Verweis (Start von Hand), Funktionen nur für Tests, 564 überflüssige `export`.
- `heliModel` und `militaryStores` wirken bei einer Importsuche ungenutzt, werden aber über `vehicles/modelLoader.ts` dynamisch geladen.

## Offene Punkte
- CI auf GitHub startet nicht (Zahlung oder Ausgabenlimit, „Billing & plans“); bis dahin lokal `npm run check` und `npm run test:cov`.
- Messung auf schwachem Grafikchip fehlt.
- Browsertests lokal nur mit einem Arbeiter laufen lassen (16 GB RAM reichen neben der IDE nicht für zwei).
- `e2e/umfahren.e2e.ts` wackelt unter Last.
- Farbiger Reklameschein auf nasser Fahrbahn nicht gezielt geprüft.
- Linienbusse stehen gelegentlich länger in der Schlange (z. B. −9/192); Ankunftszeiten bei Stau ungenau.
- Schräglage des Rettungshubschraubers nur rechnerisch geprüft (`traffic/rescueHeli.ts`).

## Nächster Schritt
Vorschlag: Nachtansicht von oben beschleunigen (Innenhöfe und Dächer in `world/lotScene.ts`), danach Minikarte und Menüs an das neue HUD angleichen.
