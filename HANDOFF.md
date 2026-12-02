# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02: 584 Einheitstests (`npm test`), 30 Browser-Szenarien (`npm run e2e`), Build grün.

## Erledigt
- Wunschliste `docs/GTA Spielverbesserungen.txt` (1 bis 33) und `PLAN.md` umgesetzt.
- Leistung: Schattendurchgang und Blickfeld begrenzt (`ChunkManager.cull`, `world/chunkManager.ts`); Zentrum 238k, Stadtrand 325k, Wüste 86k Dreiecke.
- Zeugen bei Transporter- und Stand-Überfällen (`npc/pedestrians.ts` `witnessHoldup`, `police.spots`).
- Controller-Steuerung (`ui/gamepad.ts`, `ui/gamepadDom.ts`, `e2e/gamepad.e2e.ts`), CI auf `checkout@v7`/`setup-node@v7`.
- PR #1 bis #4 sind in `main` (Merge `84d3a68`).

## Entscheidungen
- Anderer Routenstart für Einsatzwagen verworfen (kein klarer Gewinn); Vergleiche brauchen mindestens fünf Startwerte.
- Controller löst dieselben logischen Tasten aus wie die Tastatur; neue Tasten in `PAD_MAP` und `PAD_LEGEND` eintragen.
- Spezifikationen im Browsertest über `__game` holen (`dynamic import` liefert eine andere Modulinstanz).
- Änderungen per Node-Skript im Scratchpad, nicht per Shell-Heredoc.
- Selbst gestartete Dev-Server wieder beenden (ein verwaister Server auf 5173 zeigte nur Schwarz).

## Offene Punkte
- Nur von Hand prüfbar: echter Controller, Ton, Fairness von Zeugenanruf (6 s) und 2 Sternen beim Transporter, Aufploppen beim schnellen Drehen, schwache Hardware.
- Flugzeug und Hubschrauber mit Controller nicht im Browser getestet.
- Feuerwehr: Median 16 bis 17 s, aber 8 % Läufe mit Sprung (Ziel 3 %, Versuche in `PLAN.md`).
- Laden-Überfall im Innenraum: keine Reaktion draußen, nur stiller Alarm.

## Nächster Schritt
1. Uncommittet auf `main`: `HANDOFF.md` und die Behebung eines Wettlaufs in `e2e/durchlauf.e2e.ts` (CI auf `b548a02` deshalb rot); auf eigenem Branch committen, CI auf `main` prüfen (`gh run list --branch main`).
2. Spieltest; Controller-Belegung und Empfindlichkeit in `src/ui/gamepad.ts` anpassen.
3. Danach auf eigenem Branch: Tastenbelegung in Hilfe und Startmenü (`src/ui/keyHelp.ts`, `src/ui/menus.ts`, `src/ui/keymap.ts`) oder Folgen draußen nach dem Ladenüberfall (`src/main.ts` `shopHoldup`, `src/npc/pedestrians.ts`).
