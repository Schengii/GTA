# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02: 600 Einheitstests, 31 Browser-Szenarien, CI grün. PR #1 bis #12 in `main`, PR #13 (Grafikstufe, Branch `feat/grafikstufe`) offen.

## Erledigt
- Grafik: Pkw-Seitenlinie, Nutzfahrzeuge (`buildCabOver`, `buildVan`, `buildBus`), Figuren mit Skelett, Kleidungsmustern und Fingern (`npc/humanBody.ts`), Baum-Fernstufe (`chunkManager.ts`).
- Sterbe- und Festnahme-Szene (`fall`, `kneel` in `npc/human.ts`); Laden-Überfall mit Folgen draußen (`gameplay/robberyAftermath.ts`).
- Feuerwehr startet nie in Sackgassen (`approachOpen` in `world/network.ts`): Sprünge 7,7 % → 2,8 %.
- Grafikstufe niedrig/mittel/hoch (`QUALITY` in `ui/settings.ts`, `applySettings` in `main.ts`).

## Entscheidungen
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom.
- Leistungsbudget 510k/550k Dreiecke (`e2e/perf.e2e.ts`); Stadt 404k, Stadtrand 439k.
- Grafikstufe spart vor allem Pixel, kaum Dreiecke (Last liegt in der Nähe).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; Änderungen per Node-Skript im Scratchpad; eigene Dev-Server beenden.

## Offene Punkte
- PR #13 wartet auf Merge.
- Nicht von Hand geprüft: echtes schwaches Gerät, echter Controller, Ton.
- Feuerwehr: Rest-Sprünge sind Wagen, die bei 36 s umgesetzt werden und bei 38 s nochmals springen.
- `playerHuman` fehlt in `__game` (erhobene Hände im Browsertest nicht setzbar).
- Fremder Vite-Server auf Port 5173 läuft (nicht von Claude gestartet).

## Nächster Schritt
1. Feuerwehr: kein Umsetzen kurz vor `FINAL_LIMIT` (`src/traffic/dispatch.ts`).
2. Spielstand mit Version und Migration (`src/gameplay/save.ts`, `src/gameplay/saveState.ts`).
3. `src/world/wildlife.test.ts` mit `seedRandom` absichern (`src/testUtil.ts`).
