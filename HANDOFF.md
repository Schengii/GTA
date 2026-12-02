# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02, Version 0.3.0: 645 Einheitstests, 32 Browser-Szenarien, Coverage 68,1 % Zeilen. PR #1 bis #13 in `main`; `PLAN.md` umgesetzt auf Branch `feat/plan-umsetzung` (PR offen, wartet auf Freigabe).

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
- PLAN P1 blockiert: Spielcode 541 kB bei Budget 600 kB; Entscheidung nötig (Budget anheben oder Nachladen umbauen). Analyse in `PLAN.md` unter „Neu gefunden“.
- PLAN M1 blockiert: Handtest auf schwachem Gerät, mit Controller und Ton.
- Notruf: Rest-Sprünge in 3,6 % der Läufe, alle einzeln bei `FINAL_LIMIT`.
- Kein Favicon (`/favicon.ico` 404 in der Konsole).

## Nächster Schritt
1. PR von `feat/plan-umsetzung` prüfen und mergen.
2. Entscheidung zu P1 (Bundle-Budget) treffen.
3. Handtest M1 nach `docs/SPIELTEST.md`.
