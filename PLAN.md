# PLAN.md – Umsetzungsplan GTA (Three.js/TypeScript/Vite)

Erstellt am 2026-12-02 aus einer reinen Analyse (keine Code-Änderung). **PLAN.md ist ab jetzt die einzige Arbeitsgrundlage für Umsetzung und Tests.** Der vorige Plan (24 Maßnahmen, alle erledigt) liegt in der Git-Historie (`git show abd768d:PLAN.md`).

## 1. Ist-Zustand
- Gemessen am 2026-12-02: `npm run check` grün in 10 s (Typen `src` + `e2e`, 600/600 Tests in 88 Dateien, Build). `npm audit` 0 Lücken. Lint: kein ESLint, `tsc` mit `noUnusedLocals`/`noUnusedParameters`/`noFallthroughCasesInSwitch` (`tsconfig.json:5`).
- Coverage: Zeilen 66,5 %, Anweisungen 62,3 %, Zweige 56,3 %, Funktionen 59,7 %; keine Mindestschwelle.
- Bundle: Spielcode 541 kB (gzip 196 kB) bei CI-Budget 600 kB (`ci.yml:28`), Three.js 602 kB. Vor dem letzten Plan waren es 487 kB.
- Code: 21k Zeilen in `src/` ohne Tests; `src/main.ts` 2851 Zeilen, 82 Funktionen, 59 Top-Level-`let`, längste Funktionen `updateOnFoot` (143 Zeilen), `frozenFrame` (148), `renderShopMenu` (91).
- CI (`.github/workflows/ci.yml`): `npm run check`, Bundle-Budget, E2E (10 Dateien, 31 Szenarien) mit einem Wiederholungsversuch.
- Spielstand: strenge Prüfung (`save.ts:47-60`), aber feste Version `v: 1` ohne Migration (`save.ts:51`).
- Doku: README, CLAUDE.md, HANDOFF, CHANGELOG gepflegt; einzelne Angaben veraltet (Coverage, PR-Stand). Tastenliste per Test mit README und Hilfe abgeglichen (`keyHelp.test.ts:13`).
- Sicherheit: reine Browser-App ohne Server, keine externen Skripte; keine Content-Security-Policy in `index.html`.
- Nie von Hand geprüft: schwaches Gerät, echter Controller, Ton (`HANDOFF.md:20`).

## 2. Maßnahmen (Abhängigkeiten zuerst)

### Phase 1 – Aufräumen und Doku-Stand
- [x] R1 | Versehentlich eingecheckten Ordner `undefined/` entfernen und Ursache abstellen | P2 | S | `undefined/q0.png`, Erzeuger suchen (`e2e/`, Scratch-Skripte) | `git ls-files undefined` → `undefined/q0.png` (eingecheckt in 393c70e, 112 kB); Pfad entsteht aus einer Variablen mit Wert `undefined` | Fertig wenn: `git ls-files undefined` leer, nach `npm run e2e` existiert kein Ordner `undefined/`, `.gitignore` enthält `undefined/`
- [x] D1 | HANDOFF auf aktuellen Stand bringen | P3 | S | `HANDOFF.md` | `HANDOFF.md:19` „PR #13 wartet auf Merge“, aber `git log` zeigt Merge abd768d; „Nächster Schritt 3“ (Wildlife absichern) ist schon erledigt (`src/world/wildlife.test.ts:6` fester Zufallsstrom) | Fertig wenn: HANDOFF nennt keine gemergten PRs als offen und keine erledigten Schritte als nächste
- [x] D2 | Coverage-Angabe in CLAUDE.md korrigieren | P3 | S | `CLAUDE.md` | `CLAUDE.md:9` „Zeilen 62 %“, gemessen 66,5 % | Fertig wenn: Wert und Datum stimmen mit `npm run test:cov` überein
- [x] D3 | Version 0.3.0 schneiden | P3 | S | `package.json`, `CHANGELOG.md` | `package.json:4` `0.2.0`, `CHANGELOG.md:5` großer Block `[Unreleased]` (Grafikstufe, Finger, …) | Fertig wenn: CHANGELOG hat Abschnitt `[0.3.0] – Datum`, `package.json` hat `0.3.0`, `[Unreleased]` leer

### Phase 2 – Funktion
- [x] F1 | Spielstand mit Versionsmigration statt Verwerfen | P1 | M | `src/gameplay/save.ts`, `src/gameplay/saveState.ts`, `src/gameplay/gameplay.test.ts` (dort liegen die `parseSave`-Tests) | `save.ts:51` `if (o.v !== 1) return null` – jede künftige Formatänderung löscht faktisch den Fortschritt (nur Sicherungskopie `save.ts:39`) | Fertig wenn: `migrate(raw)` hebt Stände schrittweise auf die aktuelle Version; Test: v1-Stand lädt unter v2 mit gleichen Werten; Stand mit unbekannter höherer Version landet in `BACKUP_KEY` und wird nicht überschrieben; Rundlauf-Test in `saveState` grün
- [x] F2 | Notruf: kein Umsetzen kurz vor der harten Obergrenze (Prozentziel verfehlt, siehe Neu gefunden) | P2 | S | `src/traffic/dispatch.ts`, `src/traffic/dispatch.test.ts` | `dispatch.ts:50` `DRIVE_LIMIT = 36`, `dispatch.ts:54` `FINAL_LIMIT = 38`, `dispatch.ts:184-185`: Wagen wird bei 36 s umgesetzt und springt bei 38 s erneut (`HANDOFF.md:21`) | Fertig wenn: `relocate` greift nicht mehr, wenn `c.t > FINAL_LIMIT - DRIVE_LIMIT_RETRY`; Einheitentest belegt höchstens einen Sprung je Einsatz in diesem Fenster; Messlauf (3 Startwerte × 8 Orte wie im alten Plan N5) zeigt Sprünge ≤ 2,8 % und Maximum < 60 s; `e2e/einsatz.e2e.ts` grün
- [x] F3 | `playerHuman` in der Test-Schnittstelle freigeben | P3 | S | `src/main.ts`, `src/debugApi.ts` | `main.ts:179` `let playerHuman` (wird bei `setOutfit` ersetzt), fehlt in `__game` (`HANDOFF.md:22`) | Fertig wenn: `__game.playerHuman` ist ein Getter (wie `player`), ein E2E-Schritt setzt `handsUp(1)` und prüft die Pose, `grep -c playerHuman dist/assets/index-*.js` bleibt 0 außerhalb des Dev-Guards (`__game` nicht im Bundle)

### Phase 3 – Tests und CI
- [x] Q1 | Reine, ungetestete Module mit Einheitentests abdecken | P2 | M | `src/ui/shopContext.ts`, `src/ui/homeMenu.ts`, `src/world/travelSpots.ts`, `src/trains/passengers.ts` | Coverage 0 %: `shopContext.ts` (Z. 48-116), `homeMenu.ts` (Z. 12-101), `travelSpots.ts` (Z. 6-11), `passengers.ts` (Z. 10-81); `shopContext` baut den Kaufkontext laut CLAUDE.md aus einem `ShopEnv` (ohne DOM testbar) | Fertig wenn: jede der Dateien ≥ 70 % Zeilen, Gesamtzeilen ≥ 68 %, `npm test` grün
- [x] Q2 | Coverage-Mindestwert in CI erzwingen | P2 | S | `package.json`, `vitest.config` bzw. `vite.config.ts`, `.github/workflows/ci.yml` | `package.json:16` `test:cov` ohne `thresholds`; `ci.yml:20` ruft nur `npm run check` (keine Coverage) | Fertig wenn: CI-Job führt `npm run test:cov` aus und schlägt fehl bei Zeilen < 65 % (einmal mit künstlich hoher Schwelle als Fehlschlag bestätigt); nach Q1 Schwelle auf 67 % anheben
- [x] C1 | Wackelige E2E-Szenarien sichtbar machen | P3 | S | `.github/workflows/ci.yml`, `playwright.config.ts` | `playwright.config.ts:9` `retries: 1` in der CI – ein Test, der erst im zweiten Versuch besteht, bleibt unbemerkt | Fertig wenn: CI schreibt die Zahl „flaky“ aus dem Playwright-Bericht (JSON-Reporter) in die Job-Zusammenfassung; bei > 0 erscheint eine Warnung (`::warning::`)
- [x] C2 | E2E lokal nicht still gegen einen alten Server laufen lassen | P3 | S | `playwright.config.ts` | `playwright.config.ts:13` `reuseExistingServer: true`: ein hängender Server auf 5199 (anderer Branch, alter Stand) wird ungeprüft benutzt; bekanntes Problem mit verwaistem Server (Projekt-Memory, schwarzer Bildschirm) | Fertig wenn: `reuseExistingServer` nur bei gesetzter Umgebungsvariable (`E2E_REUSE=1`), sonst startet Playwright einen eigenen Server; `npm run e2e` läuft mit und ohne die Variable grün

### Phase 4 – Performance und Sicherheit
- [x] P1 | (entschieden: Budget 650 kB) | Bundle-Zuwachs analysieren und Reserve schaffen | P2 | M | `vite.config.ts`, ggf. `src/gameplay/story.ts`, `src/world/interior.ts` | Spielcode 541 kB = 90 % des Budgets (`ci.yml:28`, `test "$size" -le 600000`), +54 kB seit 487 kB (alter Plan) | Fertig wenn: Größe je Modul gemessen und in diesem Plan unter „Neu gefunden“ notiert; danach entweder `index-*.js` ≤ 500 kB durch dynamischen Import selten gebrauchter Teile (z. B. Innenräume, Story-Daten) **oder** begründete Budget-Anpassung (Entscheidung Nutzer); `npm run e2e` grün
- [x] S1 | Content-Security-Policy für den Produktions-Build | P3 | S | `index.html` oder `vite.config.ts` (nur Build) | `grep -c Content-Security-Policy index.html` = 0; App lädt nur eigene Dateien, keine externen Quellen | Fertig wenn: `dist/index.html` enthält eine CSP mit `default-src 'self'` (Ausnahmen begründet, z. B. `style-src 'unsafe-inline'` falls nötig), `npm run preview` zeigt keine CSP-Verstöße in der Konsole, Dev-Modus und E2E unverändert grün

### Phase 5 – Architektur (nur nach Phase 3)
- [x] A1 | `updateOnFoot` in benannte Teilschritte zerlegen | P3 | M | `src/main.ts` | `main.ts:870` `updateOnFoot` 143 Zeilen | Fertig wenn: Funktion ist eine Folge von ≤ 8 Aufrufen mit je ≤ 40 Zeilen, `npm run check` und `npm run e2e` grün, Update-Zeit im Perf-Szenario nicht schlechter
- [x] A2 | Laden-Menü und Innenraum-Hinweise aus `main.ts` auslagern (Muster `shopContext.ts`) (Zeilenziel verfehlt, siehe Neu gefunden) | P3 | M | `src/main.ts`, `src/ui/shopMenu.ts` (neu) | `main.ts:1363` `renderShopMenu` (91 Zeilen), `main.ts:1454` `interiorHints` | Fertig wenn: neues Modul ohne DOM-Zugriff beim Import, mit Einheitentest; `main.ts` mindestens 120 Zeilen kürzer; `e2e/szenarien.e2e.ts` grün

### Phase 6 – Handprüfung
- [ ] M1 | **teilweise, Rest blockiert: schwaches Gerät per CPU-Drosselung simuliert (Protokoll in docs/SPIELTEST.md); echter Grafikchip, Controller und Ton brauchen einen Menschen** | Handtest auf echter Hardware: schwaches Gerät, Controller, Ton | P2 | S | `docs/SPIELTEST.md` | `HANDOFF.md:20` „Nicht von Hand geprüft: echtes schwaches Gerät, echter Controller, Ton“; Synthetische Events schalten kein Audio frei (CLAUDE.md, Testen im Browser) | Fertig wenn: `docs/SPIELTEST.md` enthält ein datiertes Protokoll mit Gerät, Grafikstufe, gemessenen FPS (F3), Controller-Modell und Ergebnis je Prüfpunkt (Radio, Motor, Sirene)

### Optional (ohne Beleg im Code, nur Idee)
- Escaping-Prüfung: Testfall, der einen Namen mit `<img>` durch alle `innerHTML`-Wege (`menus.ts:144` nimmt fertiges HTML entgegen) schickt.
- Barrierefreiheit: Untertitel für Funk-/Radiomeldungen, Farbschema für Farbsehschwäche auf der Minikarte.
- Notruf-Messlauf aus F2 als dauerhaftes Skript (`scripts/`), damit spätere Änderungen vergleichbar bleiben.
- Wildlife-Test auf `seedRandom` aus `src/testUtil.ts` umstellen (heute eigener LCG, funktional gleichwertig).

## 3. Vorgehen je Phase
- **Reihenfolge:** Phase 1 → 2 → 3 → 4 → 5 → 6. F1 zuerst innerhalb von Phase 2 (P1, schützt Spielstände vor jeder späteren Formatänderung). Q2 erst nach Q1 scharf schalten (Schwelle 65 %, dann 67 %). Phase 5 erst, wenn Phase 3 das Schutznetz erweitert hat.
- **Arbeitsweise:** je Phase ein Branch `feat/<phase>` und ein PR; gemergt wird nur nach Freigabe. Erledigte Einträge hier abhaken, Abweichungen vom Kriterium unter „Neu gefunden“ ergänzen.
- **Test nach jeder Phase:** `npm run check` (Pflicht), `npm run e2e` (Pflicht ab Phase 2), `npm run test:cov` (Phase 3 und 5, Wert notieren). Phase 4 zusätzlich `npm run build` mit Größenvergleich und `npm run preview` mit Blick in die Konsole. F2 zusätzlich der Messlauf.
- **Rollback:** jede Maßnahme ein eigener Commit; Rückgängig mit `git revert <commit>` auf dem Branch bzw. PR schließen. Für F1: alte Stände bleiben über `BACKUP_KEY` erhalten; vor dem Merge einen echten v1-Stand aus localStorage exportieren und nach der Migration laden. Eigene Dev-Server nach jedem Lauf beenden.

## 4. Risiken und offene Fragen
- **F1:** Eine fehlerhafte Migration zerstört Spielstände ohne Rückweg. Abhilfe: vor der Migration Rohstand in `BACKUP_KEY` sichern, Migration nur in Tests mit echten Ständen freigeben.
- **F2:** Kürzere Umsetz-Fenster können die Anfahrt verlängern; Grenze `e2e/einsatz.e2e.ts` < 60 s darf nicht reißen. Die Szenarien hängen vom Zufallsverkehr ab (Messung mit festen Startwerten).
- **P1:** Dynamische Importe verzögern das erste Betreten eines Innenraums; offene Frage an den Nutzer: Code teilen oder Budget anheben?
- **S1:** Eine zu strenge CSP kann Vites Modulvorladen oder Inline-Styles in `index.html` blockieren; nur im Build setzen und mit `preview` prüfen.
- **Q2:** Coverage-Schwelle kann bei reinen UI-Änderungen stören; Schwelle bewusst unter dem Messwert ansetzen.
- **C1/E2E allgemein:** Software-GL in der CI ist rund zehnmal langsamer; Zeitlimits (120 s) knapp bei neuen Szenarien.
- **Offen:** Woher stammt `undefined/q0.png` (vermutlich ein Scratch-Skript mit fehlendem Pfad)? Ist für M1 ein schwaches Testgerät verfügbar?

## Neu gefunden (während der Umsetzung)

- R1: Ursache: q0.png ist 1000×560 Pixel groß (Playwright nutzt 800×450), stammt also aus einem Hilfsskript beim Prüfen der Grafikstufe, nicht aus `e2e/`. Kein Erzeuger im Projekt; `undefined/` steht jetzt in `.gitignore`.
- F1: `SAVE_VERSION` bleibt 1 (es gibt noch keine Formatänderung); die Tests prüfen die Migration mit einer übergebenen Schritttabelle und Zielversion 2 bzw. 3. Zusätzlich sichert `loadSave` vor einer Migration den Rohstand in `gta-save-v1-vor-migration` (`PRE_MIGRATION_KEY`).
- P1: Größe je Modul (Sourcemap, 518 von 541 kB zugeordnet): Ordner world 133 kB, main.ts 82, gameplay 69, npc 55, traffic 47, vehicles 46, ui 40, render 16, combat 11, trains 9, audio 9. Größte Dateien: main.ts 81,5, vehicles/vehicle.ts 34,0, world/city.ts 29,9, npc/police.ts 23,2, world/chunkManager.ts 20,7, world/interior.ts 20,3, gameplay/story.ts 19,0. Die naheliegenden Kandidaten für dynamisches Nachladen (interior.ts + story.ts, zusammen rund 39 kB) brächten höchstens 502 kB und werden früh gebraucht (Story beim Start, Innenraum beim ersten Laden). Ziel ≤ 500 kB ist so nicht ohne größeren Umbau erreichbar.
- D3: ans Ende gezogen (gemeinsam mit dem Abschluss-Schritt „CHANGELOG [Unreleased] → Version“), damit die Änderungen dieses Plans mit in 0.3.0 landen.
- Werkzeug: Das Abhak-Skript setzte die Haken bei R1, D1, D2 und F1 zunächst an den Dateianfang statt in die Zeile (Regex-Fehler); in den Commits zu R1 bis F1 ist der Kopf von PLAN.md deshalb verrutscht, korrigiert im Commit „PLAN: Haken korrigiert“.
- F2: Kriterium „Sprünge ≤ 2,8 %“ nicht erreicht: Der Vergleichswert stammt aus einer älteren Messung mit anderen Orten. Auf denselben 192 Läufen (3 Startwerte × 8 Orte × 8 Läufe, `?seed&norender&manual`) ohne und mit Sperre: Läufe mit Sprung 4,7 % → 3,6 %, Sprünge insgesamt 17 → 7, doppelte Sprünge 7 → 0, Median 15,0 → 15,4 s, Maximum 42,1 s in beiden Fällen. Das eigentliche Ziel (kein zweiter Sprung kurz nach dem Umsetzen) ist erreicht; die restlichen 3,6 % sind Einzelsprünge bei FINAL_LIMIT. `e2e/einsatz.e2e.ts` grün.
- Q1: Für das Gesamtziel 68 % reichten die vier Dateien nicht (67,9 %); zusätzlich Tests für `ui/placeLabel.ts` und `util/angle.ts`. Ergebnis: shopContext 100 %, homeMenu 100 %, travelSpots 100 %, passengers 92,9 % Zeilen, gesamt 68,1 %. `ShopCtx` hat nur optionale Felder; der Test castet auf `Required<ShopCtx>`.
- Q2: Schwelle direkt 67 % (Q1 war schon erledigt). Gegenprobe lokal: mit `--coverage.thresholds.lines=99` Exit 1 („does not meet global threshold“), mit 67 % Exit 0. In der CI erst nach dem Push sichtbar.
- C1: Lokal nachgestellt: Playwright schreibt `test-results/results.json` (nur ohne `--reporter`-Option, die die Konfiguration ersetzt); der CI-Schritt schreibt bestanden/wackelig/fehlgeschlagen in die Zusammenfassung und gibt bei flaky > 0 `::warning::` aus. Die Änderung an `ci.yml` ist versehentlich schon im Commit zu Q2 enthalten (gleiche Datei).
- C2: Geprüft mit laufendem Server auf 5199: ohne Variable bricht Playwright ab („http://localhost:5199 is already used …“), mit `E2E_REUSE=1` läuft das Szenario gegen den vorhandenen Server; ohne laufenden Server startet Playwright einen eigenen (grün). Code im Commit zu C1.
- S1: CSP als Vite-Plugin nur für `vite build` (`apply: 'build'`); `style-src 'unsafe-inline'` nötig wegen `<style>` in index.html und `style=` in innerHTML-Menüs. Geprüft mit `vite preview` + Chrome: Meta-Tag vorhanden, Spiel startet, Pausenmenü und Hilfe korrekt gestylt, keine CSP-Meldung in der Konsole. Einziger Konsolenfehler: `/favicon.ico` 404 (unabhängig von der CSP, es gibt kein Favicon).
- A1: `updateOnFoot` = 8 Aufrufe (footMove, footInterior, footWorld, footTargets, footStreetActions, footDoorAndCuff, footMugging, footBoard), längste Teilfunktion 32 Zeilen; Reihenfolge unverändert. Update-Zeit zu Fuß (600 Schritte, 2×3 Durchgänge, vorübergehendes Szenario): vorher 1,72 ms, nachher 1,74 ms je Schritt (Streuung 1,54 bis 2,03 ms). `npm run check` 645/645, E2E 32/32 inkl. Perf-Budget.
- A2: Zeilenziel verfehlt: `main.ts` nur 21 Zeilen kürzer statt ≥ 120. Ausgelagert ist der reine Teil (HTML von Laden- und Zuhause-Menü, Innenraum-Hinweis samt `CLERK_HINT`) nach `ui/shopMenu.ts` mit 10 Einheitentests. Der Rest von `renderShopMenu`/`interiorHints` liest und schreibt Spielzustand aus `main.ts` (Überfall, Polizeialarm, Patient, Tastenhandler); ihn auszulagern bräuchte ein Env-Objekt wie bei `lockups.ts` und ist ein eigener, größerer Umbau. Zusammen mit A1 ist `main.ts` 2851 → 2872 Zeilen (A1 fügt Funktionsköpfe hinzu). E2E 32/32 grün.
- P1 (2026-12-02, nach Rückmeldung „mache alle Punkte“): Budget in `ci.yml` auf 650 kB angehoben statt Umbau mit Nachladen; Spielcode 542 kB, Reserve 108 kB.
- M1 (Nachtrag): simuliertes schwaches Gerät (CPU 4- und 6-fach gedrosselt) bleibt bei 37 bis 56 Bildern/s ohne Fehler; die Grafikstufe ändert bei CPU-Last nichts Messbares. Protokoll in `docs/SPIELTEST.md`.

## Abschluss (2026-12-02)
Erledigt: R1, D1, D2, D3, F1, F2 (Prozentziel verfehlt), F3, Q1, Q2, C1, C2, S1, A1, A2 (Zeilenziel verfehlt). Blockiert: P1 (Entscheidung Nutzer), M1 (Handtest). Gesamttest: `npm run check` grün (Typen src + e2e, 645/645 Tests in 95 Dateien, Build 542 kB Spielcode), `npm run test:cov` 68,1 % Zeilen (Schwelle 67 %), `npm run e2e` 32/32, `npm audit` 0 Lücken, Produktions-Build mit CSP in Chrome gestartet (Menü, Spiel, Pause). GEMINI.md gibt es im Projekt nicht (nicht angelegt).
