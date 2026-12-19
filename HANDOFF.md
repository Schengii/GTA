# HANDOFF (Stand 2026-12-19, Branch `main`, nichts gepusht)

## Ziel
Verkehr: alle Fahrzeuge fahren vorausschauend und in der Spur (umgesetzt). Davor: Stadt und Fahrzeuge optisch verbessern, ohne Dreiecks-, Bundle- und Bildraten-Budget zu sprengen.

## Erledigt
- `6adb16f` Nutzfahrzeuge und Militär in neuer Autografik, `7d417fe` Parks, Bäume, Straßen, Fahrzeug-Fernstufe.
- `9ea6923` Nacht auf Straßenhöhe (`world/nightSpots.ts`, `world/nightScene.ts`), ganzzahliges Rauschen gegen harte Kanten.
- `fc5288b` Innenhöfe (`world/courtyards.ts`, `world/yardDetail.ts`), Rückfassaden im Shader, Sondergrundstücke je Viertelchunk (`world/lotScene.ts`), feste Bauart je Haus.
- Verkehrs-Umbau (`traffic/trafficAI.ts`, `lanePath.ts`, `obstacleAvoid.ts`, `rightOfWay.ts`, `autodrive.ts` `laneAim`, `countryTraffic.ts`; Details in `CLAUDE.md` unter Fahr-KI).
- Stand der Innenhöfe: 1440 Vitest-Tests, Typen, Build und rund 60 Browsertests grün; die Browsertests liefen vor der letzten Beschleunigung von `courtyards.ts` (Lagen danach identisch).

## Entscheidungen
- Dreiecks-Budgets in `e2e/perf.e2e.ts` nicht anheben; Neues im Shader oder in kleinen, nachgeladenen Netzen.
- Bauart und Ladeneinheiten über `lattice` statt `hash21`; einige Häuser sehen dadurch dauerhaft anders aus.
- Hofregel `facesYard` (`courtyards.ts`) und `yardFace` (`render/materials.ts`) immer gemeinsam ändern.

## Offene Punkte
- Bildrate der Innenhöfe unbekannt: Messung unbrauchbar, weil der Rechner ausgelastet war. Nacht-Runde kostete nachts 4 bis 5 %.
- Budgets knapp: Stadt 484k von 510k Dreiecken, `unfallort` 630k von 640k (schwankt, kann vereinzelt reißen), Startbundle 889 von 900 kB.
- Gesamtlauf aller Browsertests auf dem aktuellen Stand und Messung auf schwachem Grafikchip fehlen.
- Farbiger Reklameschein auf nasser Fahrbahn nicht gezielt auf Bildern geprüft.
- Verkehr: Linienbusse stehen gelegentlich länger in der Schlange (Haltestellen mit mehreren Linien, z. B. −9/192); ein Bus stößt an der Kreuzung −317/−69 selten mit der Straßenbahn zusammen, weil KI-Wagen die Bahn nur als Hindernis kennen und ihr keine Vorfahrt geben.
- Militärbasis: Streifen bleiben auf der Anfahrt oft an Mauer und Toren hängen (z. B. 3054/76, 3228/63, 3182/115), schon vor dem Umbau so; `umland-einsatz` kann dort vereinzelt reißen.
- Älter: Ankunftszeiten der Busse bei Stau ungenau; Schräglage des Rettungshubschraubers nur rechnerisch geprüft (`traffic/rescueHeli.ts`).

## Nächster Schritt
1. Offene Verkehrspunkte: Vorfahrt der Straßenbahn, Anfahrt zur Militärbasis.
2. Bildrate auf ruhigem Rechner im Wechsel gegen `9ea6923` messen (`scripts/fps-messung.mjs`).
3. Vorgeschlagen, noch nicht freigegeben: Hochhausfassaden in `patchBuildingMaterial` (`src/render/materials.ts`), danach HUD.
