# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

Repo: https://github.com/Schengii/GTA.git (main). Start: `npm run dev`, Tests: `npm test` (42 grün), Build: `npm run build`.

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

## Offen
- Phase 8: größere Karte (Streaming ist schon unbegrenzt, Mission/Details fehlen), Interiors, Story.
- Fußgänger ignorieren Ampeln; keine Polizisten zu Fuß; keine Fahrzeugschäden; echte FPS ungemessen.
- Gebäude sind noch Boxen plus Türme; Wetter beeinflusst Fahrphysik nicht.
