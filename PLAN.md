# PLAN (Stand 2026-12-20, Basis `be51206`)

Einzige Arbeitsgrundlage für Umsetzung und Tests. Erledigtes hier abhaken und den Commit dahinter notieren.

## 1. Ist-Zustand
- Browserspiel mit Three.js, TypeScript und Vite: 299 Quelldateien (52.000 Zeilen), 224 Testdateien, 71 Browser-Testdateien (zwei davon Messläufe), eine Laufzeitabhängigkeit.
- `npm run check` grün: Typen, 1478 Tests in 224 Dateien (80 s), Build, Start-Bundle 876,9 von 900 kB.
- `npm run test:cov` grün: 75,0 % Zeilen, 66,9 % Zweige. 0 % haben `main.ts` und mehrere Verdrahtungsmodule.
- Lint: kein ESLint vorhanden, die Prüfung übernimmt `tsc` (bewusste Entscheidung, `CLAUDE.md`).
- Browsertests in dieser Analyse: 7 von 7 grün (`barrierefreiheit`, `menue-layout`, `umfahren`, `perf`, `leak`; 2,7 Minuten). Der Gesamtlauf lief nicht.
- CI: rot, die Jobs starten nicht (Zahlung oder Ausgabenlimit bei GitHub).
- `npm audit`: 0 Schwachstellen. Drei kleinere Updates offen (Playwright, TypeScript, Vite).
- Stärken: strenge Prüfung der Spielstände, CSP im Build, Absturzsicherung, kein `@ts-ignore`, keine übersprungenen Tests.
- Schwächen: CI, stille Speicherfehler, Tastaturbedienung der Menüs, großes `main.ts`, knappes Bundle.

## 2. Maßnahmen
Aufwand: S = klein, eine Stelle. M = mehrere Dateien oder neue Tests. L = Umbau in mehreren Schritten.

### Phase 1: CI und Prüfgrundlage
- [ ] A1 **BLOCKIERT: nur der Kontoinhaber kann Abrechnung und Ausgabenlimit bei GitHub ändern** | GitHub-Abrechnung klären, damit Jobs starten (nur Kontoinhaber) | Prio P1 | Aufwand S | keine, GitHub „Billing & plans“ | Beleg `HANDOFF.md:24`, Lauf 50621999602 | Fertig wenn: ein Lauf auf `main` startet und `npm ci` ausführt
- [x] A2 (da2a634) | Browsertests in der CI aufteilen: 25 Minuten Limit, lokal dauerte der Gesamtlauf schon 33 Minuten, Software-GL ist langsamer | Prio P1 | Aufwand M | `.github/workflows/ci.yml` | Beleg `.github/workflows/ci.yml:31`, `docs/PRUEFUNG-2026-12-18.md:16`, `playwright.config.ts:11` | Fertig wenn: alle Szenarien per `--shard` laufen, jeder Teil unter seinem Zeitlimit bleibt und die Meldung wackeliger Tests je Teil erscheint
- [x] A3 (da2a634) | CI-Rechte auf Lesen begrenzen, überholte Läufe abbrechen, Zeitlimit für `test-build` | Prio P2 | Aufwand S | `.github/workflows/ci.yml` | Beleg `.github/workflows/ci.yml:9` (Jobs ohne `permissions`, `concurrency`; `test-build` ohne `timeout-minutes`) | Fertig wenn: `permissions: contents: read`, `concurrency` und `timeout-minutes` gesetzt sind und der Lauf grün ist
- [ ] A4 **BLOCKIERT: Ursache nicht nachstellbar: `umfahren` lief 10 von 10 mal grün, auch bei paralleler Last** | Wackeligen Test `umfahren` stabilisieren | Prio P2 | Aufwand M | `e2e/umfahren.e2e.ts` | Beleg `HANDOFF.md:27` | Fertig wenn: Ursache benannt ist und 10 Läufe mit `--repeat-each=10` grün sind, auch während `npm test` läuft

### Phase 2: Spielstand und Bedienung
- [x] B1 (19ffbe4) | Speicherfehler melden: `writeSave` verschluckt sie, das Menü zeigt trotzdem „Gespeichert“ | Prio P1 | Aufwand S | `src/gameplay/save.ts`, `src/main.ts`, `src/gameplay/gameplay.test.ts` | Beleg `src/gameplay/save.ts:147`, `src/main.ts:3179`, `src/main.ts:1717` | Fertig wenn: `writeSave` Erfolg oder Fehler liefert, ein Test mit werfendem `setItem` besteht, Menü und Bett den Fehler nennen und das Autosave höchstens einmal je Sitzung warnt
- [x] B2 (bc146e6) | Fokus in den Einstellungen behalten: Jede Änderung zeichnet neu und springt auf „Zurück“ | Prio P1 | Aufwand S | `src/ui/menus.ts`, `e2e/barrierefreiheit.e2e.ts` | Beleg `src/ui/menus.ts:171`, `src/main.ts:3182` | Fertig wenn: nach Enter auf „+“ derselbe Knopf den Fokus hat (Browsertest, auch für Tastenbelegung)
- [x] B3 (bc146e6) | Plus- und Minus-Knöpfe der Einstellungen benennen | Prio P2 | Aufwand S | `src/ui/menus.ts`, `e2e/barrierefreiheit.e2e.ts` | Beleg `src/ui/menus.ts:281` | Fertig wenn: jeder Knopf einen eindeutigen zugänglichen Namen hat, z. B. „Motor erhöhen“ (Browsertest)
- [x] B4 (19ffbe4) | Laufende Zähler nicht ständig vorlesen: `#hint` ist Live-Region und bekommt Sekundenwerte | Prio P2 | Aufwand M | `index.html`, `src/main.ts`, `e2e/barrierefreiheit.e2e.ts` | Beleg `index.html:60`, `src/main.ts:1324` | Fertig wenn: ein Countdown höchstens eine Ansage auslöst und neue Hinweise weiter angesagt werden (Browsertest)
- [x] B5 (bc146e6) | Waffenmenü mit Rolle, Name und Auswahlzustand | Prio P3 | Aufwand S | `index.html`, `src/ui/weaponMenu.ts` | Beleg `index.html:59`, `src/ui/weaponMenu.ts:17` | Fertig wenn: Rolle, Name und aktuelle Waffe im Browsertest auslesbar sind
- [x] B6 (bc146e6) | Falschen Hinweis korrigieren: Das Menü sagt „Standardtasten“, das Spiel zeigt die belegten | Prio P3 | Aufwand S | `src/ui/menus.ts` | Beleg `src/ui/menus.ts:298`, `src/main.ts:885`, `README.md:66` | Fertig wenn: Menütext und Verhalten übereinstimmen und `tastenbelegung` grün ist

### Phase 3: Tests für ungeprüfte Logik
- [x] C1 (03eebdb) | Tests für Treffer und Schaden | Prio P1 | Aufwand M | `src/combat/bulletWiring.ts`, neu `bulletWiring.test.ts` | Beleg `src/combat/bulletWiring.ts:22` (0 % Zeilen) | Fertig wenn: Zeilenabdeckung mindestens 70 %, geprüft sind Trefferart, Kopftreffer und Explosion
- [x] C2 (667261a) | Tests für das Schießen des Spielers | Prio P2 | Aufwand M | `src/combat/playerFire.ts`, neu `playerFire.test.ts` | Beleg `src/combat/playerFire.ts:62` (0 %) | Fertig wenn: mindestens 70 %, geprüft sind Munition, Schuss aus dem Auto und Panzerkanone
- [x] C3 (c4f55fb) | Tests für Fahrzeugschaden | Prio P2 | Aufwand M | `src/vehicles/damageWiring.ts`, neu `damageWiring.test.ts` | Beleg `src/vehicles/damageWiring.ts:1` (0 %) | Fertig wenn: mindestens 70 %, geprüft sind Aufprall, Wrack und umgefahrene Schilder
- [x] C4 (c264780) | Tests für Einsatzfahrten, Handy und Unternehmen | Prio P2 | Aufwand L | `src/gameplay/dutyWiring.ts`, `phoneWiring.ts`, `businessWiring.ts` und Tests | Beleg `src/gameplay/dutyWiring.ts:18`, `src/gameplay/phoneWiring.ts:61`, `src/gameplay/businessWiring.ts:1` (je 0 %) | Fertig wenn: jedes Modul mindestens 60 % erreicht, Geldbeträge und Abbruch sind geprüft
- [x] C5 (35ec78b) | Mindestwert der Coverage anheben (nach C1 bis C4) | Prio P3 | Aufwand S | `package.json`, `README.md`, `CLAUDE.md` | Beleg `package.json:16` (70 %, erreicht 75,0 %) | Fertig wenn: der Wert 2 Punkte unter dem erreichten Stand liegt und `npm run test:cov` grün ist

### Phase 4: Architektur und Bundle
- [x] D1 (siehe Commit „D1“) **zuvor blockiert: Messung: 877,6 kB; größte Anteile `main.ts` 101 kB, `vehicle.ts` 37, `city.ts` 35, `civic.ts` 33, `police.ts` 30, `chunkManager.ts` 26; anderes Build-Ziel ändert nichts; Auslagern von `wild.ts`-Teilen setzt eine asynchrone Chunk-Erzeugung voraus (Umbau, nicht in diesem Lauf)** | Start-Bundle senken, es bleiben nur 23 kB | Prio P1 | Aufwand M | `src/main.ts`, nachzuladende Module | Beleg `scripts/bundle-size.mjs:7`, `HANDOFF.md:15` | Fertig wenn: `npm run size` höchstens 850 kB meldet, Budget unverändert, `durchlauf` grün
- [x] D2 **ERLEDIGT (2026-12-21): `main.ts` 3519 auf 2995 Zeilen** | `main.ts` in kleinen Schritten verkleinern, zuerst Atmosphäre, Filmszenen und Missionen (nach C1 bis C3) | Prio P2 | Aufwand L | `src/main.ts`, neue Module mit Env-Objekt | Beleg `src/main.ts:2821`, `src/main.ts:1189`, `src/main.ts:2405` (3498 Zeilen, 118 `let` auf Modulebene) | Fertig wenn: `main.ts` unter 3000 Zeilen hat, jedes neue Modul getestet ist und das Start-Bundle nicht wächst
- [x] D3 **ERLEDIGT (2026-12-21): `update` hat 14 Zeilen, elf Teilschritte `stepTraffic` bis `stepSky` in `main.ts`, Reihenfolge unverändert** | `update()` in benannte Teilschritte gliedern (nach D2) | Prio P3 | Aufwand M | `src/main.ts` | Beleg `src/main.ts:2903` (164 Zeilen) | Fertig wenn: `update` unter 60 Zeilen hat, Reihenfolge unverändert, `szenarien` und `dauerlauf` grün

### Phase 5: Leistung und Darstellung
- [ ] E1 **ZURÜCKGESTELLT (2026-12-21): dreimal im Wechsel gegen `9ea6923` gemessen: Stadt Tag -0,8 bis -3,2 %, Hochhaus nah -2,5 bis -4,5 % (ein Ausreißer 79 gegen 219 fps verworfen), Hochhausreihe Nacht -4,5 bis -7,2 %; Streuung etwa ±3 %, Ziel um rund 1 Prozentpunkt verfehlt und im Rauschen; `pow()`-Prüfung im Sonnenglanz von `skyReflect` brachte 0,0 %, die Glasspiegelung ist kein Engpass; weiter nur mit Profiler (Chrome-Tracing: Fragment-Shader oder Draw-Calls?)** | Nachtansicht von oben beschleunigen | Prio P2 | Aufwand M | `src/world/lotScene.ts`, `src/world/roofDetail.ts`, `src/world/yardDetail.ts` | Beleg `HANDOFF.md:14` (-12 % gegen `9ea6923`), `src/world/lotScene.ts:21` | Fertig wenn: `scripts/fps-vergleich.mjs` höchstens -5 % gegen `9ea6923` zeigt, Bilder gleichwertig
- [x] E2 (c03a272) | Schilder-Atlas gegen Überlauf sichern: Feld 257 überschreibt Feld 1 still | Prio P2 | Aufwand M | `src/render/labels.ts`, neuer Test | Beleg `src/render/labels.ts:125`, `docs/PRUEFUNG-2026-12-18.md:50` (gemessen 205 Texte in 15 × 15 Chunks, 256 Felder) | Fertig wenn: ein Test die Textzahl der Stadt gegen die Kapazität prüft und ein Überlauf keine sichtbaren Schilder verfälscht
- [x] E3 (56b209b) | Regen unter Brücken, Stegen und im Tunnel ausblenden | Prio P3 | Aufwand M | `src/render/weather.ts`, `src/main.ts` | Beleg `src/render/weather.ts:91`, `docs/PRUEFUNG-2026-12-18.md:48` | Fertig wenn: Bilder unter Überführung, Steg und im Tunnel keine Tropfen zeigen, Bildrate im Freien höchstens 2 % niedriger
- [x] E4 (3dcd9cc) | Abbiegepfeile ins Grüne am Stadtrand entfernen | Prio P3 | Aufwand S | `src/world/roadMarks.ts`, neu `src/world/roadMarks.test.ts` | Beleg `src/world/roadMarks.ts:30`, `docs/PRUEFUNG-2026-12-18.md:47` (466 Pfeile) | Fertig wenn: ein Test über den Stadtrand 0 solche Pfeile findet
- [ ] E5 **BLOCKIERT: Stau nicht nachstellbar: 4 Startwerte x 3 Orte x 240 s, kein Linienbus über 30 s ohne Haltegrund; Wächter `e2e/busstau.e2e.ts` (d4dc6bf) bleibt** | Stehende Linienbusse: Ursache der Schlange finden und beheben | Prio P3 | Aufwand M | `src/traffic/trafficManager.ts`, `src/traffic/busService.ts` | Beleg `HANDOFF.md:29`, `src/traffic/trafficManager.ts:119` | Fertig wenn: ein fester Startwert den Stau nachstellt, kein Linienbus dort über 60 s ohne Haltegrund steht und `npm run measure:traffic` nicht schlechter ist

### Phase 6: Doku und Developer Experience
- [x] F1 (af822b6) | Veraltete Zahlen korrigieren: Coverage 67 statt 70 %, Budget 800 statt 900 kB, gelöschter Leichenwagen als „abgeschaltet“ | Prio P2 | Aufwand S | `README.md`, `.github/workflows/ci.yml`, `docs/SPIELTEST.md` | Beleg `README.md:72`, `.github/workflows/ci.yml:27`, `docs/SPIELTEST.md:119` | Fertig wenn: alle drei Stellen zu `package.json` und `scripts/bundle-size.mjs` passen
- [x] F2 (537fad2) | `CLAUDE.md` kürzen: 90 kB werden in jede Sitzung geladen, Abschnitte doppelt | Prio P2 | Aufwand M | `CLAUDE.md`, neue Dateien unter `docs/` | Beleg `CLAUDE.md:85` und `CLAUDE.md:89` (Wrack-Einsatz doppelt), `CLAUDE.md:7` (Bundle-Stand 799,7 kB) | Fertig wenn: die Datei unter 30 kB liegt, Details verlinkt statt gelöscht sind und jeder genannte Pfad existiert
- [x] F3 (29f3d9b) | Gemeinsamen Browserstart für Bildskripte auslagern (19 von 22 Skripten starten selbst) | Prio P3 | Aufwand M | `scripts/*.mjs`, neu `scripts/lib/browser.mjs` | Beleg `scripts/heli-bilder.mjs:8`, `scripts/tueren-bilder.mjs:8` | Fertig wenn: der Start nur noch an einer Stelle steht und drei Skripte stichprobenartig Bilder liefern
- [x] F4 (ec1adc7) | Kleinere Updates einspielen: Playwright 1.66.1, TypeScript 7.1.2, Vite 8.4.4 | Prio P3 | Aufwand S | `package.json`, `package-lock.json` | Beleg `package.json:27` (`npm outdated`) | Fertig wenn: `npm run check`, `npm run test:cov` und `durchlauf` grün sind
- [ ] F5 **BLOCKIERT: nur der Nutzer kann Ton, Controller und Screenreader von Hand prüfen** | Spieltest von Hand: Ton, Controller, Screenreader, Spielgefühl (nur Nutzer) | Prio P2 | Aufwand M | `docs/SPIELTEST.md` | Beleg `docs/SPIELTEST.md:88` (offene Liste, Ergebnistabelle leer) | Fertig wenn: jede Zeile abgehakt ist oder einen Befund hat, Datum und Gerät stehen in der Tabelle

### Optional (Ideen ohne Beleg für einen Mangel)
- Schalter „Bewegung reduzieren“ und Größe der Anzeige im Spielmenü (bisher nur Systemeinstellung).
- ESLint nur für Regeln, die `tsc` nicht kennt, z. B. nicht abgewartete Promises.
- Formatierer gegen überlange Zeilen, vor allem in `src/world/interior.ts`.
- Minikarte und Menüs an das neue HUD angleichen.
- Bedienung per Touch.

## 3. Vorgehen je Phase
Je Phase ein Branch `plan/phase-N`, je ID ein Commit mit der ID im Betreff. Merge nach `main` erst nach grünem Phasentest. Grundtest immer: `npm run check`, danach `npm run test:cov` (nacheinander, parallel werden die Stadt-Tests zu langsam). Browsertests lokal mit einem Arbeiter.

| Phase | Reihenfolge | Test zusätzlich zum Grundtest | Rollback |
| --- | --- | --- | --- |
| 1 | A1 (Nutzer), A2, A3, A4 | CI-Lauf auf dem Branch, `umfahren` zehnmal. Ohne A1 bleiben A2 und A3 ungeprüft und offen | Commit der Workflow-Datei zurücknehmen |
| 2 | B1, B2, B3, B4, B5, B6 | `barrierefreiheit`, `menue-layout`, `tastenbelegung`, `spielstand`, `spielstaende`, `gamepad` | je ID `git revert`; Speicherformat bleibt unverändert, alte Stände laden weiter |
| 3 | C1, C2, C3, C4, C5 | `steuerung`, `panzer`, `einsatzdienst`, `unternehmen` nur bei geändertem Spielcode | nur Tests betroffen, Commit zurücknehmen |
| 4 | D1, D2 (ein Modul je Commit), D3 | `durchlauf`, `szenarien`, `story`, `leak`, `perf`, `dauerlauf` | je Modul ein Commit, einzeln rücknehmbar |
| 5 | E1, E2, E4, E3, E5 | `perf`, `leak`, `busbahnhof`, Vorher-Nachher-Bilder, `fps-vergleich` | je ID `git revert` |
| 6 | F1, F4, F3, F2, F5 (Nutzer) | `durchlauf` nach F4 | `package-lock.json` mit zurücknehmen, danach `npm ci` |

Nach Phase 4 und am Ende einmal alle Browsertests (`npm run e2e`, rund 33 Minuten). F1 darf vorgezogen werden. Schlägt ein Phasentest fehl: Ursache beheben oder die ID zurücknehmen, keine Budgets oder Erwartungen lockern.

## 4. Risiken und offene Fragen
**Risiken**
- Solange A1 offen ist, gibt es keine unabhängige Prüfung. Dann zählt nur der lokale Grundtest.
- D1 und D2: Rolldown spaltet gemeinsame Module je nach Importen neu auf, das Bundle kann trotz Auslagerung wachsen. Nach jedem Schritt `npm run size`.
- D2: Module, die beim Import Three.js-Objekte anlegen, verschieben den Zufallsstrom der `?seed`-Tests.
- E1 bis E3: wenig Luft im Dreiecksbudget (Stadt 493k von 510k, in dieser Analyse gemessen). Bildraten streuen, daher nur im Wechsel messen.
- Nicht nachgemessen und aus vorhandener Doku übernommen: Bildraten (E1), 466 Pfeile (E4), Buswarteschlange (E5), 33 Minuten Gesamtlauf (A2).

**Offene Fragen**
1. A1: Wird das GitHub-Ausgabenlimit angehoben, oder soll die CI nur Typen, Tests und Build prüfen?
2. F2: Darf `CLAUDE.md` in Themendateien unter `docs/` aufgeteilt werden?
3. F5: Welche Geräte stehen bereit (Controller, Rechner mit schwachem Grafikchip, NVDA)?

## 5. Umsetzungsstand (2026-12-20, Branch `feat/plan-umsetzung`)
- Erledigt: A2, A3, B1 bis B6, C1 bis C5, E2, E3, E4, F1 bis F4 (Hash in der Liste oben).
- Blockiert: A1, A4, D1, D2, D3, E1, E5, F5 (Grund jeweils in der Zeile).
- A2 und A3 sind nur lokal geprüft (YAML gelesen, `--shard`-Aufteilung gelistet): GitHub startet wegen A1 keine Jobs.
- Gesamtlauf: siehe Abschlussbericht im Pull Request.

## 6. Neu gefunden
- `src/vehicles/farGeo.test.ts` wackelte: Der Linienbus setzt Fahrgäste per `Math.random`, die Dreieckszahl schwankte (2719 bis 2921 gegen Grenze 2670 bis 2772). Behoben (455e0fc): fester Zufall im Test. Die Grenze „unter der Hälfte“ hat bei vollem Bus wenig Luft.
- Der Regenschutz (E3) richtet sich nach der Spielerposition, nicht nach der Kamera: Steht die Kamera knapp über dem Deck, während die Figur darunter steht, ist es trotzdem trocken. Bildrate mit Regen nicht gesondert gemessen (Shader: je Tropfen ein `length` und `smoothstep`).
- Die Änderung für B5 (`role="listbox"` in `index.html`) liegt im Commit von B1/B4 (`19ffbe4`).
- `GEMINI.md` gibt es im Projekt nicht; es wurde nicht angelegt.
- Das Start-Bundle liegt bei 877,6 kB (Budget 900): Wer es dauerhaft senken will, braucht einen Plan für asynchrone Chunk-Erzeugung (Wildnis-Teile) und die Aufteilung von `main.ts` (D1, D2).
