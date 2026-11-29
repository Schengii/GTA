# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

Repo: https://github.com/Schengii/GTA.git (main). Start: `npm run dev`, Tests: `npm test` (70 grün), Build: `npm run build`. Alle Roadmap-Phasen 1–8 sind erledigt.

## Funktionen
- Stadt per Seed, unbegrenztes Chunk-Streaming, Gebäude (Türme, L-Formen, Satteldächer, Gesimse, Antennen), Ampeln, Fußgänger (beachten Ampeln), KI-Verkehr.
- Fahrzeuge: Arcade-Physik, Schäden (Rauch, Feuer, Explosion, Wracks), Wetter wirkt auf Grip/Bremsweg (`roadConditions`).
- Wanted (0–5 Sterne), Polizeiwagen und Polizisten zu Fuß (Gehwegraster-Wegfindung), Festnahme, Pistole (G), Gesundheit, Panzerung, Geld.
- Tag/Nacht (T), Regen (R), Radio (Q), Sound (Motor, Sirene), Partikel, Speichern (localStorage, Umschalt+N = neues Spiel), F3 = Leistung.
- Läden (E am Eingang): Burger-Bude, Waffen & Schutz, Werkstatt. Innenraum liegt 300 m unter dem Eingang (`world/interior.ts`), Menü 1/2 kaufen.
- Zufallsmissionen (gelb), Story (lila, 7 Kapitel „Kai und Voss“, `gameplay/story.ts` `CHAPTERS`), Nebenaufträge (türkis, 6 wiederholbar mit +25 % je Runde, `SIDE_CHAPTERS`). Hauptstory und Nebenauftrag laufen nie gleichzeitig.

## Steuerung
WASD, Shift, Leertaste, F ein-/aussteigen, E Laden/Dialog, Enter Dialog weiter, G schießen, Q Radio, T Zeit, R Regen, F3 Leistung, Maus ziehen Kamera.

## Test-Hinweise
- Dev-Hook `window.__game` (nur DEV): step(dt), setTime, weather, missions, story, side, storyVehicles, shop, police, stats, wanted, sfx, radio, particles, city, info().
- Audio braucht echten Tastendruck. Test-Bots: Ziele per Teleport anfahren, Dialoge mit synthetischem Enter weiterblättern.
- Nach Test-Läufen im Browser Umschalt+N (neues Spiel), da `beforeunload` den Stand speichert.

## Messwerte
Ca. 60 FPS, ~390 Drawcalls, 130–170k Dreiecke (auch bei Regen und 5 Sternen).

## Ideen für später
Mehr Läden/Interiors (Kleidung, Autohaus), weitere Missionsarten (Taxi, Verfolgung), Fußgänger-Interaktion, Rapier-Physik, Mehr Fahrzeugtypen (Motorrad, Bus), Minimap.
