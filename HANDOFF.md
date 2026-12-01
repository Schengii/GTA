# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand: 456 Einheitentests (`npm test`), 17 Browser-Szenarien (`npm run e2e`), Build sauber. Letzter Commit `ed28048`. Wunschliste `GTA Spielverbesserungen.txt` (Punkte 1 bis 29) ist umgesetzt.

## Erledigt
- Punkte 19 bis 29: Juwelier, Wachen (`npc/police.ts`, `gameplay/lockups.ts`), begehbare Gebäude (`world/interior.ts`), Autoklau-Animation (`gameplay/ejected.ts`), Fesseln, Verstecke (`gameplay/hiding.ts`), Blaulicht.
- Zerstörbares Straßenmöbel inkl. Laternen und Ampeln (`gameplay/debris.ts`, `ChunkManager.smashProps`).
- Wrack-Einsatz mit Abschleppwagen und Schrottplatz (`traffic/rescue.ts`, `traffic/towAnim.ts`); Notruf-Wagen bremsen vor dem Ziel (`traffic/autodrive.ts`).
- Autoverkauf (`gameplay/carSale.ts`), Festnahme-, Tod- und Aufwach-Szenen, neue Posen (`npc/human.ts`), Handy-Aufträge (`gameplay/phone.ts`).
- Verkehr: Halten mit Grund zählt nicht als festgefahren (`hold` in `traffic/trafficAI.ts`); Bremslichter (`vehicles/vehicle.ts`).
- Fahndung: Suchzone auf der Minikarte (`npc/police.ts` `searching`/`lastSeen`, `ui/minimap.ts`), Kamera-Zoom bei Szenen (`main.ts` `updateCameraBase`), neue Anleitungsseite (`ui/menus.ts`), E2E für Wrack-Einsatz (`e2e/szenarien.e2e.ts`).

## Entscheidungen
- Rettungswagen 150 $; Wachen schießen ab 2 Sternen, 26 m, Hauptwache 3 Wachen.
- Überführungs-Rampen höchstens 51 m (`npc/pedBridge.ts`).
- Bäume und Schilder bleiben unzerstörbar (Textur-Labels würden schweben).
- `saveGame` bleibt in `main.ts`. Änderungen per Node-Skript in der Scratchpad-Datei, nicht per Shell-Heredoc mit Backticks.

## Offene Punkte
- Ton fehlt: Sirenen, Türen, Abschleppwinde, Wrack (nur von Hand prüfbar).
- Spielerauto bleibt teils an Straßenmöbeln hängen (nicht gemessen).
- Feuerwehr braucht bei weit entfernter Wache bis etwa 100 s.
- Polizeistationen ohne Innenraum, Märkte nur Stände, keine Scheinwerferkegel bei Nacht, keine Garagen als Versteck.
- Leistung auf schwacher Hardware ungetestet.

## Nächster Schritt
Geräusche ergänzen (`src/audio/`, Einbindung in `main.ts`), danach Spieltest durch dich und Feinschliff (`gameplay/carSale.ts`, `traffic/rescue.ts`, `npc/police.ts` `GUARD_*`).
