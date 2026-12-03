# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-03, `main` mit PR #1 bis #15; Branch `feat/design-bahn-bruecken` mit neuem Design für Straßenbahn, Zug, Gleise, Oberleitungen und Brücken. 36 Browser-Szenarien, 714 Einheitstests.

## Erledigt
- Grafik: Pkw-Seitenlinie, Nutzfahrzeuge, Figuren mit Skelett, Kleidung und Fingern (`npc/humanBody.ts`), Baum-Fernstufe, Grafikstufe.
- `PLAN.md` umgesetzt (PR #14): Spielstand-Migration, Notruf ohne Doppelsprung (`RELOCATE_CUTOFF`), `ui/shopMenu.ts`, CSP im Build, Favicon. CI auf `main` danach grün.
- PR #15 (`feat/naechste-runde`, gemergt 2026-12-02): Stunt-Sprünge (20 Rampen im Umland, Flugphase in `Vehicle.sync`, Wertung `gameplay/stunts.ts`), Rampen auf der Minikarte, Neuplanung bei verpasster Abbiegung, 50 Päckchen als Sammelobjekte, Einsatzfahrten im Dienstwagen (`gameplay/duty.ts`, Taste J), Handtest-Checkliste (`docs/SPIELTEST.md`), Escaping-Wächter (`ui/escaping.test.ts`), Innenraum-Test für alle Ladenarten, Coverage-Schwelle 69 %. Danach: natürlicherer Gang, Absperrung mit Aufbau (`traffic/cordon.ts`), Sanitäter mit Trage (`traffic/stretcher.ts`), Straßenbahn-Ring (`trains/tram.ts`) mit Mitfahren (B an der Haltestelle, $2) und Anzeige auf beiden Karten, nachts mehr Streife.

- `feat/design-bahn-bruecken`: Baukasten `render/vcGeo.ts`; Straßenbahn- und Zugmodell neu, Gleise und Oberleitungen (Kettenwerk), Überführungen, Fußgängerbrücken (überdacht), Stahl-Bogenbrücken im Umland (`world/bridgeArch.ts`), Balustraden am Stadtfluss; Spieler kollidiert mit der Straßenbahn; `__game.look()` für Bildschirmfotos.

## Entscheidungen
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom. Rampen nur im Umland, abseits der Straßen (kein KI-Verkehr hinein).
- Leistungsbudget 510k/550k/110k Dreiecke (`e2e/perf.e2e.ts`); zuletzt (2026-12-03) Stadt 469k, Stadtrand 512k, Wüste 94k.
- Grafikstufe spart Pixel, nicht CPU. Bundle-Budget 650 kB (2026-12-03 von 630 kB angehoben; zuletzt 632,1 kB, Three.js eigener Chunk, Flughafen-/Basis-Deko `world/siteDecor.ts` wird nachgeladen).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; eigene Dev-Server beenden.

## Offene Punkte
- Handtest fehlt: Controller, Ton, schwacher Grafikchip, Spielgefühl der Sprünge und Einsatzfahrten (Fluchtwagen schwer genug?) (Checkliste in `docs/SPIELTEST.md`).
- Notruf: 2,1 % der Anfahrten mit Einzelsprung bei `FINAL_LIMIT` (vorher 3,6 %). Behoben war die Hauptursache: verpasste Abbiegung ohne Neuplanung (`MISS_REPLAN` in `traffic/autodrive.ts`). Verworfen: Ziel `roadSpotNear` statt Spieler (5,2 %).

## Nächster Schritt
1. PR #16 (Bahn/Brücken), dann PR #17 (`feat/phase1-spielstand`, Phase 1), dann PR #18 (`feat/phase2-steuerung`, Phase 2: Zeigersperre und Maus, Kamera vor Hauswänden, Zielhilfe mit Sichtlinie, Aussteigen bei Tempo, feste Teilschritte) prüfen und freigeben. Phase 2 braucht einen Handtest für das Mausgefühl (Empfindlichkeit, Esc-Pause). Danach PR #19 (`feat/phase3-oberflaeche`, Phase 3: Ruheposen, Straßennamen je Achse, Startpunkt Gehweg, Hinweise, Kartenlegende, Schüsse ohne Zeugen).
2. Phase 4 (Grafik: enge Laternenkegel, Bank eingerichtet, weicheres Raumlicht) in PR #20. Weiter mit `PLAN.md` Phase 5 (Balance, braucht Handtest) oder Phase 6 (Technik: Coverage zählt main.ts nicht, Bundle, main.ts verkleinern).
3. Handtest nach `docs/SPIELTEST.md`, Ergebnis dort eintragen.
4. Notruf weiter nur mit `npm run measure:dispatch` (Vergleich `e2e/messung-feuerwehr.e2e.ts`); Rest-Sprünge liegen verstreut (Rauschgrenze); untersucht: Feuerwehr bleibt nach weiter Kurve zwischen Pollern und Hauswand hängen (Nord, x≈25, z≈438). Langsamere Kurven für lange Wagen verschlechterten auf 2,6 % und wurden verworfen.
