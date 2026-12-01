# Changelog

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/). Versionen folgen `package.json`.

## [Unreleased]

## [0.2.0] - 2026-12-01

Umsetzung von `PLAN.md` (Analyse und Maßnahmenplan vom selben Tag). Alle 24 Maßnahmen sind erledigt, keine blockiert.

### Hinzugefügt
- Änderbare Tastenbelegung für Buchstabentasten (Pausenmenü, Einstellungen, Tastenbelegung), gespeichert unter `gta-keys-v1`, Konflikte werden abgelehnt (`ui/keymap.ts`).
- Barrierefreiheit: Rollen und Live-Regionen für Meldungen, Dialoge und Menüs, Fokus auf dem Hauptknopf; „Bewegung reduzieren“ stoppt das Blinken von „POLIZEI SUCHT“ und dämpft das Kamerabeben um 75 %.
- Harte Obergrenze für die Notruf-Anfahrt: nach 38 s springt der Wagen auf die nächste Straße neben den Spieler (`traffic/dispatch.ts`).
- `npm run check` (Typen für `src` und `e2e`, Tests, Build), `npm run typecheck`, `npm run test:cov`, `npm run docs:keys`.
- CI: eigener E2E-Job (Chrome, ein Wiederholungsversuch, Bericht als Artefakt bei Fehlern), Bundle-Größe in der Job-Zusammenfassung mit Budget von 600 kB.
- Tests: Spielstand-Rundlauf, Überfall-Verdrahtung, Autofahrt (`autodrive`), `TrafficManager`, Tastenbelegung, Eingabe, HTML-Escaping, Tastenliste gegen README und Hilfe; neue E2E für Feuerwehr-Anfahrt, Festnahme am Steuer, Tastenbelegung, Barrierefreiheit.
- Dokumente: `PLAN.md`, `docs/SPIELTEST.md`, `CHANGELOG.md`.

### Geändert
- Feuerwehr-Anfahrt: Umsetzfristen verkürzt (20 s, danach 12 s; kein Fortschritt nach 20 s); in 96 Messläufen höchstens 55 s statt bis zu 120 s.
- `main.ts` aufgeteilt: Spielstand-Abbildung (`gameplay/saveState.ts`), Überfälle (`gameplay/holdupWiring.ts`), Eingabe (`ui/input.ts`), Debug-Schnittstelle (`debugApi.ts`), `updateGameplay` in sieben benannte Teilphasen.
- Tastenliste in README und Hilfe kommt aus einer Quelle (`ui/keyHelp.ts`).
- Alle `innerHTML`-Stellen mit dynamischem Text nutzen `esc` (`ui/html.ts`).
- Perf-Szenario prüft Budgets für Drawcalls und Dreiecke statt nur zu messen.
- TypeScript strenger (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`), ungenutzter Code entfernt.
- Node-Version festgelegt (`.nvmrc` 22, `engines` ≥ 22.12), CI liest `.nvmrc`.
- Alte Pläne als Archiv markiert, Wunschliste nach `docs/` verschoben.

### Bekannt
- Beutesäcke beim Transporter-Überfall können an einem Hindernis landen und dann unerreichbar sein; am Heck sitzt die Kamera in der Karosserie.
- Einzelne E2E-Szenarien und `wildlife.test.ts` sind zufallsabhängig (Flakes), siehe `PLAN.md`, „Neu gefunden“.
- Die Hilfe (`H`) und das Startmenü nennen weiter die Standardtasten; Hinweise im Spiel (`E: …`) folgen der Belegung.
