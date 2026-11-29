# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

Repo: https://github.com/Schengii/GTA.git (main). Start: `npm run dev`, Tests: `npm test` (59 grün), Build: `npm run build`.

## Erledigt (Phase 1–7)
- Stadt per Seed, Chunk-Streaming, Fahrzeuge, Fußgänger, KI-Verkehr mit Ampeln, Optik 1+2.
- Phase 5: Wanted (0–5 Sterne), Polizei-KI mit Festnahme, Pistole (G), Gesundheit/Geld/Tod (`src/gameplay/`, `src/npc/police.ts`).
- Phase 6: Tag/Nacht (`render/daynight.ts`, T), Missionen Kurier+Rennen (`gameplay/missions.ts`), Wetter/Regen (`render/weather.ts`, R), Radio (`audio/radio.ts`, Q im Auto).
- Phase 7: Speichern (`gameplay/save.ts`, Umschalt+N = neues Spiel), Sound (`audio/sfx.ts`), Partikel (`render/particles.ts`).

## Steuerung
WASD, Shift, Leertaste, F ein-/aussteigen, G schießen, Q Radio, T Zeit, R Regen, Maus ziehen Kamera.

## Test-Hinweise
- Dev-Hook `window.__game` (nur DEV): step(dt), setTime, weather, missions, police, stats, wanted, sfx, radio, particles.
- Browser-Pane ist langsam (ca. 1,5 FPS): Logik über `__game.step` simulieren. Audio braucht echten Tastendruck (kein synthetisches Event).

- Lücken-Runde: Fußgänger beachten Ampeln (`pedMayCross` in signals.ts; Panikfliehende ignorieren sie), Fahrzeugschäden (hp, Rauch, Feuer, Explosion, Wracks), F3-Leistungsanzeige, Polizisten zu Fuß ab 2 Sternen (laufen, schießen, festnehmen, abschießbar).

- Polizisten zu Fuß folgen dem Gehwegraster (`nearestNode`/`stepToward` in pedGraph.ts) und umgehen Hindernisse auf kurze Distanz (`pickHeading`).

- Story (`gameplay/story.ts`): 5 Kapitel "Kai und Voss" (Krimi), datengetrieben als `CHAPTERS` mit Zielarten goto/steal/deliver/escape/destroy, Dialogfenster (Enter/E), lila Marker, Fortschritt im Savegame (`story`). Neue Kapitel = Einträge in `CHAPTERS`. Engine ist rein, spricht über Befehle (`Cmd`), Ausführung in `runStory()` in main.ts.

## Messwerte
Ca. 60 FPS im Test-Browser, 390 Drawcalls, 129k Dreiecke (auch bei Regen und 5 Sternen). Auf schwächerer Hardware mit F3 nachmessen.

## Offen
- Phase 8: Interiors (begehbare Läden), weitere Story-Kapitel/Nebenmissionen. Karte streamt bereits unbegrenzt.
- Keine Fahrzeugreparatur/Werkstatt; Wetter beeinflusst Fahrphysik nicht.
- Gebäude: Boxen plus Türme, jetzt mit Sockel, Gesims, Satteldächern (nur Häuser <16 m ohne Dachaufbau) und Antennen mit Warnleuchte. Noch keine L-Formen oder Interiors.
