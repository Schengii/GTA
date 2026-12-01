# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand: 456 Einheitentests (`npm test`), 17 Browser-Szenarien (`npm run e2e`), Build sauber. Wunschliste: `GTA Spielverbesserungen.txt` (Punkte 1 bis 29).

## Erledigt
- Punkte 19 bis 29: Juwelier und Schmucktransporter (`world/civic.ts`, `traffic/trafficManager.ts`), keine Verhaftung ohne Fahndung, Wachen in Gefängnis (`gameplay/lockups.ts`) und vor Stationen (`npc/police.ts`), begehbare Wohnhäuser, Büros, Schulen und Kindergärten mit Autos (`world/interior.ts`), Autoklau-Animation (`gameplay/ejected.ts`), Fesseln von Polizisten, Verstecke (`gameplay/hiding.ts`, auch unter Überführungen), Blaulicht an Krankenwagen und Feuerwehr.
- Zerstörbar: Hydranten, Mülleimer, Briefkästen, Zaunfelder (`gameplay/debris.ts`, `ChunkManager.smashProps`), Laternen und Ampeln knicken ab Aufprall 7 um.
- Wrack-Einsatz (`traffic/rescue.ts`, `traffic/towAnim.ts`): Polizei, Rettungswagen mit Sanitätern, Feuerwehr, dann Abschleppwagen mit Anhänge-Animation zum Schrottplatz (`SCRAP_LOTS` in `world/city.ts`).
- Autoverkauf mit Käufer (`gameplay/carSale.ts`), Festnahme-Szene, Unfall-Einsatz mit Leitkegeln, Handy-Aufträge per SMS (`gameplay/phone.ts`), Überführungen 4,6 m hoch.
- `main.ts` verkleinert: `gameplay/storyExec.ts`, `gameplay/taxiPassenger.ts`.
- Verkehr: Halt an Ampel, Übergang, Haltestelle zählt nicht als festgefahren (`hold` in `traffic/trafficAI.ts`); Bremslichter (`Vehicle.brakeLights`, `braking`).
- Fahndung: Suchzone auf der Minikarte (`police.searching`, `lastSeen`, `zone` in `ui/minimap.ts`), Anzeige „POLIZEI SUCHT". Kamera zoomt bei Festnahme, Tod, Aufwachen (`updateCameraBase`). Anleitung um Seite „Handy, Einsätze, Verstecke" erweitert.
- Einsatzwagen bremsen vor dem Ziel (`traffic/autodrive.ts`, `APPROACH_DECEL`), Notruf-Wagen kommen zuverlässig an.

## Entscheidungen
- Rettungswagen kostet 150 $. Stationswachen schießen erst ab 2 Sternen, 26 m, Hauptwache 3 Wachen.
- Überführungs-Rampen höchstens 51 m lang (Fußgänger-Einstiege zwischen den Blöcken, `npc/pedBridge.ts`).
- Skripte: Python fehlt, Änderungen per Node-Skript in der Scratchpad-Datei, nicht per Shell-Heredoc mit Backticks.
- `saveGame` bleibt in `main.ts` (zu viele Abhängigkeiten).

## Offene Punkte
- Von Hand prüfen: Ton (Sirenen, Tür), Spielgefühl von Fahndung, Wachen, Handy-Aufträgen, Verkaufs- und Abschleppanimation.
- Feuerwehr braucht noch bis etwa 100 s, wenn die Wache weit weg ist.
- Bäume, Bushaltestellen und Schilder sind nicht zerstörbar (Schilder haben Textur-Labels, die beim Zerstören mit verschwinden müssten). Polizeistationen haben keinen Innenraum.
- Märkte sind nur Stände ohne Innenraum.

## Nächster Schritt
Spieltest durch dich, dann Feinschliff nach deiner Rückmeldung (Tempo und Look in `gameplay/carSale.ts`, Zeiten in `traffic/rescue.ts`, Wachen in `npc/police.ts` `GUARD_*`).
