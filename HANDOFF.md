# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

## Ziel
GTA-inspiriertes Open-World-Spiel im Browser, Low-Poly, Einzelspieler. Start `npm run dev`, Tests `npm test` (223 grün), Build `npm run build`. Repo: github.com/Schengii/GTA (main, lokal weit vor origin). Testbericht im Vault: `01 Projects/Eigenes GTA/Testbericht 2026-11-29.md`.

## Erledigt
- Basis: Stadt, Verkehr, Passanten, Wetter, Tag/Nacht, Radio, Story (7 Kapitel), Nebenaufträge, Läden mit Innenräumen, Kampf, Speichern.
- Welt: Strand, Meer, Wüste, Hügel, Fluss mit Brücken, Tunnel, Pier, Küstenschaum, Landstraßen-Verkehr, Tiere, betretbare Strand-Kioske.
- Polizei bis 5 Sterne (Sperren mit Gittern und Schildern, Hubschrauber), Immobilien mit Lager und Miete.
- Grafik: Verkehrszeichen-Atlas (`render/labels.ts`), Geschäftsschilder und Außendekoration je Art, Innenräume je Art mit Möbelkollision (`world/interior.ts`), Laternenlicht, Scheinwerfer nachts.
- Karte/Missionen: größere Minikarte, bei Mission nur deren Ziele; große Karte mit Parkplätzen und Ankaufwerkstätten.
- Überfälle auf Passanten (G zielen, E) und Läden (G zielen, H), Parkplätze und Parkhäuser mit Autos (`vehicles/parkedCars.ts`), Autoankauf in Werkstätten (E im Auto).
- Balance: Spieler nimmt 60 % Schaden und heilt nach 7 s, Drops 60 %, Nebenauftrag-Belohnung höchstens 2x.
- Gesamttest im Browser: keine Konsolenfehler, ≈60 FPS, Story und Speichern fehlerfrei.

## Entscheidungen
- Raster mit Straßentypen; Stadt-Chunks flach, Wildnis-Chunks mit Gelände; `groundHeight(x, z, y)` immer mit eigener Höhe.
- Neue Optik mit eigenem Zufallsstrom bzw. deterministisch, damit die Stadtanordnung bleibt.
- Tests im Browser über `window.__game` (nur DEV); Dev-Server mit `--bypass-lock`; mehrzeiliges Python per Datei statt Heredoc.
- Testskripte: `setState` nicht aufrufen, Spieler nicht während der Fahrt versetzen.

## Offene Punkte
- Von Hand testen: Ton, Fahrgefühl am Hang, Balance (Schaden, Beute, Mieten, Ankaufpreise).
- Parkhaus (mit Deck-Linien und Einfahrtsschild): Dach als zweites Deck (Rampe in der Mittelgasse, `deckNear`/`groundHeight` in `city.ts`), im Browser noch nicht befahren.
- Polizei draußen folgt Landstraßen (`copHeading`), solange der Spieler >60 m weg ist, im Browser nicht geprüft.
- Linienbusse fahren feste Rundkurse über 3x3 Straßenabschnitte (`chooseBusTurn`), im Browser nicht beobachtet.
- Schießen aus dem Auto (G, Pistole/MP, nach vorn mit Zielhilfe) plus Z links und C rechts.
- Deckung: C halten = ducken (`updateCrouch` in main.ts): Figur und Trefferhöhe 1,05 m, langsamer, kein Sprint/Sprung; Autos fangen Schüsse dann ab.
- Fahrgäste an Bushaltestellen (`traffic/busPassengers.ts`): Wartende steigen beim Halt ein, Aussteiger gehen weg; Duck-Pose in `human.ts` (`crouch`), Arm im Autofenster (`carArm` in main.ts). Nur mit simuliertem Bus geprüft.
- Ideen: Rapier-Physik.

## Nächster Schritt
Spiel von Hand durchspielen (Autoankauf wurde auf 35 % gesenkt, `SELL_FACTOR` in shops.ts) und Balance nachjustieren (`src/gameplay/health.ts`, `shops.ts`, `progress.ts`); Parkdeck geprüft (Screenshots), Kiosk-Verkäufer ebenfalls; Dev-Helfer `__game.tp(x, z, heading, y?, pitch?)` zum Versetzen. Bus-Rundkurse noch nicht beobachtet.
