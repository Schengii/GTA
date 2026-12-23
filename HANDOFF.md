# HANDOFF (Stand 2026-12-21, PR #167 in `main` gemergt)

## Ziel

- **Abschleppen, Drehsprung (offen, 2026-12-23):** `e2e/rettung.e2e.ts` („Wrack-Einsatz“) fällt je nach Zufallsstrom durch, gemessen mit den Startzahlen 2 bis 24: vor den Grafikgruppen 5 von 23, danach 7 von 23. Meist dreht sich das Wrack beim Wegfahren einmal ruckartig (`wrack-dreh`), selten steckt der Abschleppwagen fest. Jedes zusätzliche Mesh verschiebt den Strom von `?seed` (Three.js würfelt die UUID), daher wechselt die betroffene Startzahl mit jeder Änderung.
Polizei, FBI und Festnahme glaubwürdiger machen: Nagelband mit Ablauf, platte Reifen ohne Fehler, FBI als eigene Einheit, Haft-Szenen.

## Erledigt
- Nagelband: Streifenwagen weit voraus hält an, Beamter steigt aus, öffnet Kofferraum, holt Rolle, wirft (`npc/spikeCrew.ts`, `PoliceManager.runSpike`, `npc/spikeStrips.ts`). Test `npc/spikeJob.test.ts`.
- Platte Reifen: Karosserie und Räder gemeinsam ausgeglichen, Zug zur Seite der platten Räder (`vehicles/vehicle.ts`: `applyTires`, `flatPull`).
- FBI: Hauptquartier als Block `FBI_BLOCK` (`world/fbiHq.ts`, 44×16 m Podium, 54 m Glasturm), schwarze FBI-SUVs und Agenten (`npc/fbiUnits.ts`), Sonderkommission rückt bei Mord (≥ 3 Sterne) und Banküberfall aus (`npc/taskForce.ts`, `bountyRun.crimeScene`), ab 4 Sternen FBI-SUVs in der Verfolgung. Auf Karte, Legende und im Navi (`StationKind` 'fbi').
- Haft-Szenen: Festnahme mit Handschellen, Einlieferung, Entlassung (`gameplay/cine.ts`: `jailIn`, `release`, `freed`; `main.ts`: `releaseScene`).
- Kiosk-Tankstellen: Dachstütze nicht mehr vor der Tür (`world/civic.ts`).
- Ladeneingänge: tiefe Bänke, Mülleimer, Leitkegel, Schilder und ein blaues Ölfass direkt neben der Werkstatttür aus dem 2,5 m breiten Gehstreifen entfernt; geprüft in 9×9 Chunks (`world/city.ts`, `city.test.ts`, Browseransicht der Werkstatt).
- Geprüft: Typen, 1647 Tests, Build, Bundle 877,8 von 900 kB, Browsertests `durchlauf` und `gefaengnis-bus`.

## Entscheidungen
- Der Tower-Mittelpunkt ist so gewählt, dass der Fassadenshader Glas statt Klinker würfelt (`houseSeed`); bei Verschiebung neu prüfen.
- FBI-SUVs ersetzen die früheren Polizei-SUVs ab 4 Sternen; Militärfahrzeuge bleiben olivgrün.
- Haft-Szenen laufen im Testmodus nicht.

## Offene Punkte
- Sichtprüfung abgeschlossen: Kofferraumklappe öffnet sichtbar bis 1,15 rad (ca. 66°), FBI-Agent ist im Anzug mit heller Hemdfront und Brille erkennbar, Haftzelle und Entlassung zeigen den Spieler am plausiblen Ort. Ansichten: `test-results/durchlauf/nagelband-kofferraum.png`, `fbi-einsatz.png`, `haftszene-zelle.png`, `haftszene-entlassung.png`.
- FBI-Hauptquartier hat einen Empfangsraum (nur Lagebesprechung am Schalter); darüber hinaus keine Etagen oder Aufträge.
- FBI-Wagen rücken bei Nähe (≤ 130 m) vom Vorplatz aus und wieder ein (Phasen `out`, `in`). Schaut niemand zu (Wagen und Hauptquartier weit weg) oder dauert die Heimfahrt über 90 s, verschwinden sie wie bisher.
- Geprüft, kein Fehler: Ein Stern während eines FBI-Einsatzes kommt aus der Zeugenaussage (`onTestimony`, „Täterbeschreibung“). Einsätze entstehen nur nach Taten des Spielers; wer `taskForce.report` im Test ohne Tat aufruft, bekommt den Stern trotzdem.
- Nagelband-Einsatz: Fehlt ein Streifenwagen 55 bis 190 m voraus, schickt `sendSpiker` nach 6 s einen auf 110 m (ab 4 Sternen, Spieler auf der Straße mit mindestens 8 m/s). Offen: Wagen erscheint auf freier Fahrbahn ohne Anfahrt; bei Abbiegen kann der Wurf ins Leere gehen.
- GitHub-CI läuft wieder: Das Repo ist seit Dezember 2026 öffentlich, die Läufe sind kostenlos.
- `AGENTS.md` im Stamm ist die Fassung von `CLAUDE.md` für Codex; Änderungen dort nachziehen.

## Nächster Schritt
Den Nagelband-Einsatz in der echten Verfolgung beobachten (Abbiegen, Landstraße) als nächste Spielinhalte bewerten; die Kofferraum- und Haft-Szenen brauchen nach der Sichtprüfung keine Positionskorrektur.
