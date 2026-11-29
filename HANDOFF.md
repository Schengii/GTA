# Handoff – Eigenes GTA (Three.js + TypeScript, Vite)

## Ziel
Eigenes GTA-inspiriertes Open-World-Spiel im Browser, Low-Poly, Einzelspieler, eigene Assets. Repo: https://github.com/Schengii/GTA.git (main). Start `npm run dev`, Tests `npm test` (70 grün), Build `npm run build`.

## Erledigt
- Alle Roadmap-Phasen 1–8 (`docs/ROADMAP.md`), alles committet und gepusht, letzter Stand `8f863d7`.
- Stadt (Seed, Streaming, L-Gebäude, Ampeln), Fußgänger, KI-Verkehr, Fahrzeuge mit Schäden, Wetter-Grip.
- Wanted, Polizeiwagen und Polizisten zu Fuß, Pistole, Gesundheit, Panzerung, Geld.
- Tag/Nacht, Regen, Radio, Sound, Partikel, Speichern, F3-Leistungsanzeige (ca. 60 FPS).
- Läden mit Innenräumen, Zufallsmissionen, Story (7 Kapitel), 6 wiederholbare Nebenaufträge.

## Entscheidungen
- Eigene Arcade-Physik statt Rapier; Stadt deterministisch per Seed.
- Story-Engine rein und datengetrieben (`CHAPTERS`, `SIDE_CHAPTERS`), Ausführung über `Cmd` in `runStory()`.
- Innenräume liegen 300 m unter dem Eingang (gleiche x/z), kein Streaming-Wechsel nötig.
- Hauptstory und Nebenauftrag laufen nie gleichzeitig. Polizisten zu Fuß folgen dem Gehwegraster.
- Test über `window.__game` (nur DEV). Audio braucht echten Tastendruck. Nach Browser-Tests Umschalt+N, da `beforeunload` speichert.

## Offene Punkte
- Keine offenen Roadmap-Punkte. Alle Läden, Hauptstory, Nebenaufträge, Zufallsmissionen, Polizei, Tod und Speichern per Skript durchgetestet (ohne Fehler). Nicht getestet: Audio (braucht echte Tasten), Fahrgefühl, Schwierigkeit und Zeitlimits von Hand.
- Tod/Festnahme kostet 10 % bzw. 20 % des Geldes, höchstens `PENALTY_CAP` (500 $) in `src/main.ts`.
- Neu: Motorrad, Linienbus (höchstens 2 im Verkehr), Taxi mit automatischen Fahrgästen (`src/gameplay/taxi.ts`, Marker orange, Trinkgeld bei wenig Schaden). Startplatz hat je eins.
- Neu: Bushaltestellen (Wartehäuschen, Bus hält 6 s an der Spur-Haltestelle), Straßenmöbel (Randlinien, Hydranten, Mülleimer, Bänke, Briefkästen), Straßenbäume, fülligere Baumkronen mit Farbvariation, nasse Straßen mit Pfützen im Regen.
- Neu: Autohaus (`ShopKind` `dealer`, ein Teil der Werkstätten per Hash, Schaufenster mit 4 Ausstellungsfahrzeugen): Motorrad 1500, Taxi 2500, Limousine 3000, Sportwagen 6500; Lieferung an den Bordstein (`world/parking.ts`), höchstens 5 Fahrzeuge, im Spielstand (`owned`) und auf der Minikarte grün. Beim Laden parken sie in einer Reihe neben dem Start.
- Neu: Kampf und Trefferkörper (`src/combat/`): Geschosse mit Flugzeit (95 m/s Spieler, 70 m/s Polizei), Strahltests gegen Gebäude, Fahrzeug-Quader, Mensch-Zylinder (Kopf = Sofortabschuss) und runde Hindernisse (Masten, Stämme, Hydranten, Mülleimer; auch solide für Spieler und Fahrzeuge). G halten = zielen (Kamera über der Schulter, Fadenkreuz, Zielhilfe ±9°), V = Faustschlag, F4 = Trefferkörper sichtbar. Passanten 35 HP, Polizisten 70 HP; Story-Fahrzeuge nehmen keinen Schaden durch Schüsse.
- Neu: Waffen (`combat/weapons.ts`, Waffenladen verkauft sie): Pistole, Maschinenpistole, Schrotflinte (8 Kugeln), Sturmgewehr, Granaten (`combat/grenades.ts`, Explosionsschaden mit Abstandsfall), Munition und Nachladen (X), Waffenmodelle in der Hand (`combat/models.ts`), Mausrad und Tasten 1-5. Nahkampf: Fausthieb-Kombo Gerade-Gerade-Tritt (Tritt schlägt nieder), Baseballschläger; niedergeschlagene Gegner stehen wieder auf, Passanten werden wütend und prügeln zurück (`Ped.angry`). Spielstand speichert `weapons`.
- Neu (Etappe 1): Polizisten zu Fuß schlagen (1 Stern nur Nahkampf, ab 2 Sternen zusätzlich Schüsse, `officerMode`), Start-, Pausen- und Todesmenü, Einweisung beim ersten Start (`ui/menus.ts`, Zustand `state` in `main.ts`, Welt läuft nur bei `playing`), große Karte (M, `BigMap`). Tests: `__game.ui.start()` beginnt das Spiel, `__game.ui.setTestMode(true)` lässt den Tod sofort respawnen.
- Plan für die nächsten Etappen: siehe `~/.claude/plans` (Figuren und Fahrzeuge, Stadt mit Straßentypen und Namen, Gelände mit Strand, Wüste, Hügeln, Tunneln, Brücken).
- Ideen: Deckung, Fahrzeug-Schießen, Buslinien mit Fahrgästen, Motorrad-Sturz, Kleidung, Rapier-Physik.

## Nächster Schritt
Von Hand durchspielen und Balancing anpassen: Zeitlimits und Belohnungen in `src/gameplay/story.ts`, Preise in `src/gameplay/shops.ts`, Schadenswerte in `src/vehicles/vehicle.ts` und `src/main.ts`. Danach neue Fahrzeugtypen (`src/vehicles/vehicle.ts`).
