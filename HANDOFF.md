# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02, Version 0.3.0, alles in `main` (PR #1 bis #14): 645 Einheitstests, 32 Browser-Szenarien, Coverage 68,2 % Zeilen.

## Erledigt
- Grafik: Pkw-Seitenlinie, Nutzfahrzeuge, Figuren mit Skelett, Kleidung und Fingern (`npc/humanBody.ts`), Baum-Fernstufe, Grafikstufe.
- `PLAN.md` umgesetzt (PR #14): Spielstand-Migration (`gameplay/save.ts`), Notruf ohne Doppelsprung (`RELOCATE_CUTOFF` in `traffic/dispatch.ts`), `__game.playerHuman`, `ui/shopMenu.ts`, `updateOnFoot` zerlegt, CSP im Build (`vite.config.ts`), Favicon.
- CI: Coverage-Schwelle 67 %, Flaky-Meldung, Bundle-Budget 650 kB (`.github/workflows/ci.yml`).
- Werkzeuge: `npm run measure:dispatch` (Feuerwehr-Messlauf), E2E gegen laufenden Server nur mit `E2E_REUSE=1`.

## Entscheidungen
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom.
- Leistungsbudget 510k/550k Dreiecke (`e2e/perf.e2e.ts`); zuletzt Stadt 410k, Stadtrand 449k.
- Grafikstufe spart Pixel, nicht CPU (bei gedrosselter CPU kein messbarer Unterschied).
- Bundle: Budget angehoben statt Nachladen umzubauen (Analyse in `PLAN.md`, P1).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; eigene Dev-Server beenden.

## Offene Punkte
- Handtest fehlt: Controller, Ton, schwacher Grafikchip (CPU-Drosselung simuliert: 37 bis 56 Bilder/s).
- Notruf: 3,6 % der Anfahrten mit Einzelsprung bei `FINAL_LIMIT`.

## Nächster Schritt
1. Handtest nach `docs/SPIELTEST.md` („Von Hand zu prüfen“), Ergebnis dort eintragen.
2. Bei Änderungen am Notruf `npm run measure:dispatch` mit den Werten in `e2e/messung-feuerwehr.e2e.ts` vergleichen.
