# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02, Version 0.3.0: 645 Einheitstests, 32 Browser-Szenarien, Coverage 68,2 % Zeilen. PR #1 bis #14 in `main` (PR #14: `PLAN.md` umgesetzt, gemergt ohne CI wegen GitHub-Actions-Ausfall, lokal alles grün).

## Erledigt
- Grafik: Pkw-Seitenlinie, Nutzfahrzeuge (`buildCabOver`, `buildVan`, `buildBus`), Figuren mit Skelett, Kleidungsmustern und Fingern (`npc/humanBody.ts`), Baum-Fernstufe (`chunkManager.ts`), Grafikstufe niedrig/mittel/hoch.
- Sterbe- und Festnahme-Szene (`fall`, `kneel` in `npc/human.ts`); Laden-Überfall mit Folgen draußen (`gameplay/robberyAftermath.ts`).
- PLAN.md (2026-12-02): Spielstand-Migration (`migrate` in `gameplay/save.ts`), Notruf ohne Doppelsprung (`RELOCATE_CUTOFF`), `__game.playerHuman`, Tests für sechs ungetestete Module, Coverage-Schwelle 67 % und Flaky-Meldung in der CI, E2E nur mit `E2E_REUSE=1` gegen einen laufenden Server, CSP im Build, `updateOnFoot` zerlegt, `ui/shopMenu.ts`.

## Entscheidungen
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom.
- Leistungsbudget 510k/550k Dreiecke (`e2e/perf.e2e.ts`); zuletzt Stadt 410k, Stadtrand 449k.
- Grafikstufe spart vor allem Pixel, kaum Dreiecke (Last liegt in der Nähe).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; Änderungen per Node-Skript im Scratchpad; eigene Dev-Server beenden.

## Offene Punkte
- Bundle-Budget 650 kB (Spielcode 542 kB); Analyse je Modul in `PLAN.md` unter „Neu gefunden“ (P1).
- PLAN M1 teilweise: schwaches Gerät per CPU-Drosselung simuliert (37 bis 56 Bilder/s, `docs/SPIELTEST.md`); echter Grafikchip, Controller und Ton von Hand prüfen.
- Notruf: Rest-Sprünge in 3,6 % der Läufe, alle einzeln bei `FINAL_LIMIT`.

## Nächster Schritt
1. Handtest: Controller, Ton, schwacher Grafikchip (`docs/SPIELTEST.md`, Abschnitt „Von Hand zu prüfen“).
2. Notruf-Restsprünge mit `npm run measure:dispatch` weiter beobachten.
