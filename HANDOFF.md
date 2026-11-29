# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

## Ziel
GTA-inspiriertes Open-World-Spiel im Browser, Low-Poly, Einzelspieler. Start `npm run dev`, Tests `npm test` (149 grün), Build `npm run build`. Repo: github.com/Schengii/GTA (main, lokal weiter als origin).

## Erledigt
- Basis: unbegrenzte Stadt, Verkehr, Passanten, Wetter, Tag/Nacht, Radio, Speichern, Story (7 Kapitel), 6 Nebenaufträge, Läden mit Innenräumen.
- Fahrzeuge: Motorrad, Linienbus (hält an Haltestellen), Taxi mit Fahrgästen, Autohaus (Kauf, Lieferung, Speicherstand).
- Welt: Straßenmöbel, Straßenbäume, Haltestellen, nasse Straßen mit Pfützen, Minikarte.
- Kampf (`src/combat/`): Trefferkörper (F4), Geschosse, Waffen 1-5 (Pistole, MP, Schrot, Gewehr, Granaten), Fausthieb-Kombo und Schläger, wütende Passanten.
- Etappe 1 (Commit ca346f2): Polizisten schlagen ab 1 Stern, schießen ab 2 Sternen; Start-, Pausen- und Todesmenü, Einweisung beim ersten Start, große Karte (M).

## Entscheidungen
- Eigene Arcade-Physik, deterministische Stadt per Seed, Story datengetrieben (`story.ts`).
- Spielzustand `state` in `main.ts` (`menu`, `playing`, `paused`, `dead`, `map`); die Welt läuft nur bei `playing`, Autosave erst nach Spielstart.
- Straßennetz bleibt ein Raster mit Typen (keine Kurven); Gebiete in festen Richtungen um die Stadt; echte Geländehöhen mit befahrbaren Brücken und Tunneln.
- Tod/Festnahme kostet 10 % bzw. 20 % des Geldes, höchstens 500 $ (`PENALTY_CAP`).
- Tests im Browser über `window.__game` (nur DEV): `ui.start()` beginnt, `ui.setTestMode(true)` respawnt sofort. Nach Tests Umschalt+N.

## Offene Punkte
- Nicht von Hand getestet: Audio (braucht echte Tasten), Fahrgefühl, Balancing (Preise, Waffenschaden, Zeitlimits).
- Etappen 2 bis 4 laut `docs/PLAN-welt-ausbau.md` offen; `HANDOFF.md` und der Plan sind noch nicht committet.
- Ideen: Deckung, Schießen aus dem Auto, Buslinien mit Fahrgästen, Kleidung, Rapier-Physik.

## Nächster Schritt
Etappe 2 aus `docs/PLAN-welt-ausbau.md`: Figuren mit Gesicht, Haaren, Schuhen in `src/npc/human.ts` (Gesicht als Shader-Patch über `src/render/materials.ts`, Teile gemergt) und neue Fahrzeugtypen in `src/vehicles/vehicle.ts`, `src/traffic/trafficManager.ts`, `src/gameplay/shops.ts`. Danach Etappe 3 (`src/world/network.ts`, `names.ts`) und 4 (`terrain.ts`, `biome.ts`).
