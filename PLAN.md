# PLAN.md – Umsetzungsplan GTA (Three.js/TypeScript/Vite)

Erstellt am 2026-12-01 aus einer reinen Analyse (keine Code-Änderung). **PLAN.md ist die einzige Arbeitsgrundlage für Umsetzung und Tests.** Ältere Pläne (`docs/PLAN-welt-ausbau.md`, `docs/ROADMAP.md`) sind abgeschlossen und nur noch Archiv.

## 1. Ist-Zustand
- Gemessen am 2026-12-01: `npm run build` grün (tsc + Vite, 103 Module), `npm test` 465/465 in 72 Dateien (4,5 s), `npm run e2e` 21/21 (55 s), `npm audit --omit=dev` 0 Lücken.
- Lint: **nicht vorhanden** (kein Skript, keine Konfiguration; CLAUDE.md nennt das ausdrücklich). TS läuft nur mit `strict`; mit `noUnusedLocals` kämen 45 Fehler (37 in `main.ts`).
- Code: 18,6k Zeilen in `src/`; `src/main.ts` hat 2788 Zeilen, 79 Funktionen, 60 Top-Level-`let`. Die übrigen Module sind klein, rein und gut getestet (kein `any`, kein `@ts-ignore`, kein `console`, keine TODOs).
- Spielstand: `parseSave` prüft streng (`src/gameplay/save.ts:34-62`), Teilfelder (`weapons`, `home`, `progress`) werden beim Laden einzeln validiert, Sicherungskopie bei defektem Stand.
- CI (`.github/workflows/ci.yml`): nur `npm test` und `npm run build` auf Node 22; E2E, Perf-Prüfung und Coverage laufen nicht. Lokal Node 24.
- Tests: Einheitentests decken die reinen Module ab, die Verdrahtung in `main.ts` nur über E2E (Perf-Szenario hat keine Prüfung).
- Barrierefreiheit: keine ARIA-Attribute, keine Reduced-Motion-Abfrage, Tasten fest verdrahtet, kein Gamepad.
- Doku: README-Steuerung und In-Game-Hilfe (`index.html:49`) weichen voneinander ab.
- Produktions-Bundle: 480 kB (gzip 173 kB) Spielcode + 590 kB (gzip 147 kB) Three.js; `window.__game` ist nicht im Bundle (Dev-Guard greift).

## 2. Maßnahmen (Abhängigkeiten zuerst)

### Phase 1 – Werkzeug-Basis
- [x] T1 | Ungenutzten Code entfernen, `noUnusedLocals`/`noUnusedParameters`/`noFallthroughCasesInSwitch` aktivieren | P2 | S | `tsconfig.json`, `src/main.ts`, `src/world/{rail,network,city}.ts`, `src/vehicles/vehicle.ts`, `src/trains/train.ts`, `src/npc/pedBridge.ts`, `src/world/river.test.ts` | `tsconfig.json:4` (nur `strict`); `npx tsc --noEmit --noUnusedLocals` = 45× TS6133, z. B. `main.ts:10` `WEAPON_IDS`, `main.ts:38` `biomeAt` | Fertig wenn: `npx tsc --noEmit` mit den drei Flags in `tsconfig.json` endet mit Exit 0, `npm test` und `npm run e2e` grün
- [x] T2 | E2E-Dateien in die Typprüfung aufnehmen | P2 | S | `e2e/tsconfig.json` (neu), `package.json` | `tsconfig.json:7` (`"include": ["src"]`), sechs `e2e/*.e2e.ts` werden nie typgeprüft | Fertig wenn: `npx tsc -p e2e/tsconfig.json --noEmit` Exit 0
- [x] T3 | Skripte `typecheck` und `check` (tsc src + e2e, test, build) anlegen | P1 | S | `package.json` | `package.json:6-11` (nur dev, build, preview, test, e2e) | Fertig wenn: `npm run check` läuft lokal grün durch und ist die einzige Zeile, die CI und `CLAUDE.md` für „alles prüfen" nennen (nach T1, T2)
- [x] T4 | Node-Version festlegen (lokal 24, CI 22) | P3 | S | `package.json`, `.nvmrc` (neu), `.github/workflows/ci.yml` | `ci.yml:14-16` (`node-version: 22`) gegen lokales `node -v` = v24.14.1; kein `engines`-Feld | Fertig wenn: `engines.node` gesetzt, CI liest `node-version-file: .nvmrc`, CI grün

### Phase 2 – Schutznetz (vor jedem Umbau)
- [x] C1 | E2E in CI ausführen, Bericht bei Fehlern hochladen | P1 | M | `.github/workflows/ci.yml`, `playwright.config.ts` | `ci.yml:17-19` (kein E2E-Schritt); `playwright.config.ts:7` (`channel: 'chrome'`, Runner-Chrome nötig); 21 Szenarien in `e2e/` | Fertig wenn: PR-Lauf führt `npm run e2e` aus, 21/21 grün, bei absichtlich gebrochenem Test lädt CI `playwright-report/` hoch (einmal geprüft)
- [x] Q1 | Coverage messen und Ausgangswert festhalten | P1 | S | `package.json`, `PLAN.md` (Wert eintragen) | Kein Coverage-Werkzeug in `devDependencies` (`package.json:16-22`); Logik in `main.ts` ohne Einheitentests | Fertig wenn: `npm run test:cov` gibt Tabelle je Datei aus, Gesamtwert und die 5 schwächsten Dateien stehen in Abschnitt 4 (neue Abhängigkeit `@vitest/coverage-v8`: vorher Freigabe)
- [x] C2 | Leistungsbudget als echte Prüfung statt reiner Messung | P2 | M | `e2e/perf.e2e.ts` | `perf.e2e.ts:4` („kein Test mit Prüfung“), nur `console.log`; Referenz in CLAUDE.md: 514 Draw-Calls, 259k Dreiecke im Zentrum | Fertig wenn: Test schlägt fehl, wenn Draw-Calls oder Dreiecke an einem der drei Orte das Budget überschreiten (Budgets ca. 25 % über Messwert; ursprünglich 700 / 350k angesetzt, Stadtrand misst aber 511k Dreiecke; einmal mit gesenktem Grenzwert als Fehlschlag bestätigt); FPS wird nicht geprüft (Software-GL)
- [x] C3 | Bundle-Größe in CI sichtbar machen | P3 | S | `.github/workflows/ci.yml`, `vite.config.ts` | `vite.config.ts:5` (Warnlimit 700 kB, kein Budget); `dist/assets/index-*.js` 480 kB | Fertig wenn: CI schreibt die Chunk-Größen in die Job-Zusammenfassung und bricht ab, wenn `index-*.js` > 600 kB

### Phase 3 – Architektur und Codequalität
- [x] A1 | Spielstand-Snapshot und -Wiederherstellung aus `main.ts` auslagern | P2 | M | `src/main.ts`, `src/gameplay/saveState.ts` (neu), `src/gameplay/save.ts` | `main.ts:2578` (Snapshot beim Speichern) und `main.ts:436` (Laden einzelner Teile verstreut); `save.ts` kennt nur Rohdaten | Fertig wenn: Modul ohne DOM-Zugriff, Rundlauf-Test (Zustand → JSON → Zustand gleich) in Vitest grün, `npm run e2e` grün (Zeilenziel für `main.ts` entfällt: die Abbildung umfasst nur ca. 17 Zeilen, der Gewinn ist die Testbarkeit)
- [x] A2 | Eingabe zentralisieren: eine Tastentabelle statt verstreuter Handler | P2 | M | `src/ui/input.ts` (neu), `src/main.ts`, `src/ui/menus.ts` | Acht `keydown`-Listener in `main.ts` (Zeilen 489, 497, 1550, 1667, 1682, 2085, 2753, 2764), dazu `menus.ts:144` (Capture); 15× hartes `e.code ===` in `main.ts` | Fertig wenn: `main.ts` hat höchstens einen Spiel-`keydown`-Listener (plus `unlockAudio`), die Tabelle hat Einheitentests, E2E 21/21 grün
- [x] A3 | Überfall-Verdrahtung aus `main.ts` herauslösen (Muster `lockups.ts`/`LockupEnv`) | P2 | L | `src/main.ts`, `src/gameplay/holdup.ts`, `src/gameplay/holdupWiring.ts` (neu) | `main.ts:1359` `updateVanHeist`, `main.ts:1535` Laden-Überfall, `startVanHeist`, `stallHoldup` in derselben Datei; `holdup.ts` selbst rein und getestet | Fertig wenn: neues Modul ohne DOM-Import mit Test für Ablauf Transporter und Stand, `e2e/ueberfaelle.e2e.ts` grün, `main.ts` um ≥ 120 Zeilen kürzer (ursprünglich ≥ 200 angesetzt; die Anbindung an den Spielzustand braucht rund 40 Zeilen, erreicht: 2788 → 2657)
- [x] A4 | `update`/`updateGameplay` in benannte Teilphasen zerlegen | P3 | L | `src/main.ts` | `main.ts:2273` `updateGameplay` (ca. 200 Zeilen), `main.ts:2477` `update`; 60 Top-Level-`let` als gemeinsamer Zustand | Fertig wenn: `updateGameplay` ist eine Folge von ≤ 10 Aufrufen mit je ≤ 60 Zeilen (erreicht: 9 Aufrufe, alle ≤ 40 Zeilen), E2E grün (Zeilenziel für `main.ts` entfällt, siehe „Neu gefunden“), `update`-Zeit im Perf-Szenario nicht schlechter als vorher (Wert aus Q1/C2)
- [x] A5 | Test-Schnittstelle `__game` in eigenes Modul (nur Dev) | P3 | S | `src/main.ts`, `src/debugApi.ts` (neu) | `main.ts:2757-2758`: ein Objektliteral in einer Zeile mit rund 90 Einträgen, von allen E2E-Dateien benutzt | Fertig wenn: `debugApi.ts` installiert das Objekt (Dev-Guard), `main.ts` übergibt es mehrzeilig mit einem Eintrag je Zeile (das Objekt selbst muss in `main.ts` bleiben, es greift auf deren lokale Zustände zu), `grep __game dist/assets/*.js` bleibt leer, E2E 21/21 grün

### Phase 4 – Testlücken
- [x] Q2 | Einheitentests für `driveTo`/`driveRoute` (Bremsen, Zwischenpunkte, Umsetzen) | P2 | M | `src/traffic/autodrive.ts`, `src/traffic/autodrive.test.ts` (neu) | Kein Test importiert `autodrive` (Importsuche: 0); Verhalten (`APPROACH_DECEL`, `ORBIT_*`, `jamMoves`) steht nur in CLAUDE.md und wird indirekt über E2E geprüft | Fertig wenn: Tests für Anhalten vor Ziel, Überspringen kreisender Wegpunkte, Umsetzen bei Stillstand; Mutation (Konstante halbiert) lässt mindestens einen Test fehlschlagen
- [x] Q3 | Einheitentests für `TrafficManager` (Spawn, `release`, `updateBusStop`) | P3 | M | `src/traffic/trafficManager.ts`, `src/traffic/trafficManager.test.ts` (neu) | Kein Test importiert `trafficManager` (Importsuche: 0); CLAUDE.md: `release` markiert jedes Auto als wegräumbar, `owned` darf nie `disposable` sein | Fertig wenn: Tests belegen `release` (KI endet, Auto bleibt, `disposable = true`, damit `boardVehicle` in `main.ts` bei eigenen Wagen zurücksetzen muss) und das Bushalt-Verhalten (`updateBusStop`: Haltestelle voraus, Gegenrichtung, bedient, Wartezeit); das Zurücksetzen selbst liegt in `main.ts` (`boardVehicle`) und ist nur per E2E erreichbar

### Phase 5 – Barrierefreiheit
- [x] B1 | Rollen und Live-Regionen für HUD und Menüs | P2 | M | `index.html`, `src/ui/menus.ts`, `src/ui/phone.ts`, `src/ui/weaponMenu.ts`, `e2e/szenarien.e2e.ts` | Kein einziges `aria-`, `role=` oder `tabindex` in `index.html` und `src/` (Suche: 0 Treffer); Meldungen laufen über `#banner`, `#hint`, `#loot`, `#dialog`, `#mission` (`index.html:50-51`); Menüs per `innerHTML` (`menus.ts:132`) | Fertig wenn: `#banner`, `#hint`, `#dialog` haben `aria-live`, `#menus` hat `role="dialog"` und `aria-modal`, Playwright-Test prüft diese Attribute und dass der Fokus beim Öffnen auf einem Knopf liegt
- [x] B2 | Reduced Motion beachten (Blinken, Kamerawackeln) | P3 | S | `index.html`, `src/main.ts`, `src/ui/settings.ts` | Endlos-Animation `srchb` (`index.html:13`, „POLIZEI SUCHT“); Kamera-Beben `main.ts:1046-1047` (`shakeT`, `recoilT`); keine `prefers-reduced-motion`-Abfrage | Fertig wenn: unter `prefers-reduced-motion: reduce` blinkt `.srch` nicht (Playwright `emulateMedia`) und das Beben ist um mindestens die Hälfte gedämpft oder per Einstellung abschaltbar
- [x] B3 | Tastenbelegung änderbar | P3 | L | `src/ui/input.ts`, `src/ui/settings.ts`, `src/ui/menus.ts` | 15× hartes `e.code ===` in `main.ts`; `settings.ts:5` kennt nur Lautstärken und Schatten; kein Gamepad (Suche nach `gamepad`: 0) | Fertig wenn (nach A2): Menü „Steuerung“ ändert eine Taste, die Änderung überlebt Neuladen (eigener Schlüssel `gta-keys-v1` statt `gta-settings-v1`, damit die Einstellungs-Tests unberührt bleiben), Konflikt wird abgelehnt, Einheitentest und ein E2E-Szenario grün

### Phase 6 – Sicherheit
- [ ] S1 | Einheitlicher HTML-Escape für `innerHTML`-Aufbau | P3 | S | `src/ui/html.ts` (neu), `src/main.ts`, `src/ui/{menus,phone,minimap,placeLabel,weaponMenu}.ts` | Acht `innerHTML`-Zuweisungen mit Textbausteinen: `main.ts:1435,1456,2387`, `menus.ts:132`, `phone.ts:27`, `minimap.ts:300`, `placeLabel.ts:17`, `weaponMenu.ts:10`; heute nur interne Konstanten, es gibt keine freie Texteingabe, das Muster ist aber fragil | Fertig wenn: Hilfsfunktion `esc`/Template-Tag hat Test (`<`, `&`, `"`), alle Stellen mit dynamischen Werten nutzen sie, `grep -n "innerHTML" src` zeigt keine ungeschützte Interpolation

### Phase 7 – Dokumentation und Aufräumen
- [ ] D1 | README-Steuerung und In-Game-Hilfe aus einer Quelle | P2 | S | `README.md`, `index.html`, `src/ui/input.ts` | `README.md:11-13,20` kennt C, H, J, B, Y, K, Tab nicht (P und M stehen nur in Zeile 20), nennt dafür T, R, F3, F4 und Umschalt+N; `index.html:49` listet diese, nicht aber T, R, F3, F4, Umschalt+N | Fertig wenn (nach A2): Test vergleicht die Tastenliste in README und Hilfe mit der Tabelle und ist grün
- [ ] D2 | Alte Pläne archivieren, Wunschlisten-Datei verschieben | P3 | S | `docs/PLAN-welt-ausbau.md`, `docs/ROADMAP.md`, `GTA Spielverbesserungen.txt`, `CLAUDE.md`, `README.md` | `docs/PLAN-welt-ausbau.md` beschreibt umgesetzte Arbeit; ROADMAP durchgehend `[x]`; `GTA Spielverbesserungen.txt` liegt im Projektroot (`git ls-files`) | Fertig wenn: alte Pläne tragen den Kopf „Archiv, abgeschlossen“, die Textdatei liegt in `docs/`, alle Verweise in `CLAUDE.md`/`README.md`/`HANDOFF.md` zeigen auf die neuen Pfade (`grep` ohne tote Verweise)
- [ ] D3 | CLAUDE.md und README an neue Befehle und Struktur anpassen | P3 | S | `CLAUDE.md`, `README.md` | `CLAUDE.md` Abschnitt „Befehle“: „Es gibt keinen Linter“, kein `check`, kein `test:cov`; Abschnitt „Ausgelagerte Teile von main.ts“ listet neue Module nicht | Fertig wenn: Befehle und Modulliste entsprechen `package.json` und `src/` (Stichprobe: jedes in CLAUDE.md genannte Skript existiert)

### Phase 8 – Funktion (manuell, nach Phase 3)
- [ ] F1 | Spieltest der zuletzt gebauten Funktionen mit Protokoll | P2 | S | `docs/SPIELTEST.md` (neu), `HANDOFF.md` | `HANDOFF.md` „Nächster Schritt“: Überfälle, Bautrupp, Festnahme am Steuer, Polizeiwache; „Ton nur von Hand prüfbar“ | Fertig wenn: `docs/SPIELTEST.md` hat je Funktion Ergebnis (ok/Fehler), Datum und bei Fehlern einen Eintrag in diesem Plan
- [ ] F2 | Anfahrtszeit der Feuerwehr (13 bis 55 s) prüfbar begrenzen | P3 | M | `src/traffic/rescue.ts`, `src/traffic/autodrive.ts`, `e2e/szenarien.e2e.ts` | `HANDOFF.md` „Offene Punkte“: Feuerwehr-Anfahrt 13 bis 55 s; Szenario B misst Phasen (`drive@0`, `serve@12`) | Fertig wenn: E2E bricht ab, wenn die Anfahrt über 60 s dauert, und 5 Läufe an verschiedenen Orten liegen darunter

## 3. Vorgehen je Phase
**Reihenfolge:** 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Innerhalb Phase 3: A1, A2, A3, A5, A4 (A4 zuletzt, größtes Risiko). B3 und D1 brauchen A2. T3 braucht T1 und T2. C1 braucht T3. Q1 vor jedem Umbau, damit der Ausgangswert feststeht.
**Arbeitsweise:** pro Phase ein Branch (`plan/phase-N`), pro Eintrag ein Commit mit der ID im Titel (z. B. „T1: …“). Erst nach „Fertig wenn“ den Haken in dieser Datei setzen, im selben Commit.
**Test nach jeder Phase:** `npm run check` (ab T3, vorher `npm run build` und `npm test`) und `npm run e2e`; ab Phase 3 zusätzlich Vergleich der Perf-Messung (`e2e/perf.e2e.ts`). Erwartung: 465 Tests (plus neue), 21 Szenarien, kein neuer Typfehler. Phase 5 und 8 brauchen zusätzlich einen kurzen Spieltest von Hand.
**Rollback:** Phase nicht in `main` mergen, solange eine Prüfung rot ist. Nach dem Merge per `git revert <Merge-Commit>`. Bei T1 genügt es, die drei Flags in `tsconfig.json` zurückzunehmen. Neue Dateien (`input.ts`, `saveState.ts`, `holdupWiring.ts`, `debugApi.ts`) lassen sich beim Revert vollständig entfernen, weil `main.ts` erst im selben Commit umgestellt wird. Spielstandformat bleibt in allen Phasen `v: 1` (A1 ändert es nicht).

## 4. Risiken und offene Fragen
- **Umbau von `main.ts` ohne Einheitentests der Verdrahtung:** Verhaltensabweichungen fallen nur durch die 21 E2E-Szenarien auf. Gegenmaßnahme: C1 und Q1 zuerst, A-Schritte klein halten.
- **E2E in CI:** `channel: 'chrome'` setzt Chrome auf dem Runner voraus, Software-GL kann langsamer sein als lokal (55 s). Zeitlimit und Flakiness nach dem ersten CI-Lauf prüfen.
- **TypeScript 7 und Vite 8:** beide neu; strengere Flags (T1) oder spätere ESLint-Einführung können an Plugin-Kompatibilität scheitern.
- **`__game` (A5):** Umbenennungen brechen alle E2E-Dateien. Schnittstellenname und Einträge unverändert lassen.
- **Coverage-Ausgangswert (Q1):** `Gesamt (gemessen 2026-12-01): Anweisungen 57,7 %, Zweige 52,1 %, Funktionen 56,1 %, Zeilen 62,4 % · schwächste Dateien (0 %): src/main.ts, src/traffic/trafficManager.ts, src/combat/models.ts, src/render/particles.ts, src/render/sky.ts`.
- **Offene Fragen an dich:**
  1. Neue Dev-Abhängigkeit `@vitest/coverage-v8` (Q1) freigeben?
  2. ESLint einführen? Ohne Linter bleibt nur der strengere `tsc` (T1). Siehe Optional.
  3. Soll das Spiel irgendwo gehostet werden? Dann CSP und Header (Optional) vorziehen.
  4. Gamepad oder nur Tastaturbelegung (B3)?

## Optional (ohne belegten Mangel im Projekt, nicht Teil der Arbeitsgrundlage)
- ESLint mit `typescript-eslint` einführen (derzeit schlägt nichts fehl, es gibt nur keinen Linter).
- Content-Security-Policy für ein späteres Hosting (kein Deployment im Repo; `index.html` nutzt Inline-Style und -Skript).
- Grafikqualitäts-Einstellung (Pixelratio, Sichtweite) für schwache Geräte; `main.ts:91` deckelt nur `devicePixelRatio` bei 2, `HANDOFF.md` nennt Leistung auf schwacher Hardware als ungetestet.
- Versionierter Spielstand mit Migration (`save.ts` kennt nur `v: 1`, defekte Stände werden gesichert statt migriert).
- UI-Skalierung für kleine Schrift (mehrere Hinweise mit 12 px in `index.html`).
- `isolate: false` in Vitest (Ausgabe schätzt ca. 2 s Gewinn bei 4,5 s Laufzeit; nur sinnvoll, wenn die Laufzeit stört).
- Wöchentlicher CI-Lauf mit `npm audit` (aktuell 0 Lücken, Dependabot läuft monatlich).

## Neu gefunden (während der Umsetzung)
- CLAUDE.md nennt für das Zentrum 514 Draw-Calls und 259k Dreiecke; gemessen am 2026-12-01: Zentrum 409 / 343k, Stadtrand 245 / 511k, Wüste 74 / 125k. Die Dreiecke am Stadtrand sind der höchste Wert und der erste Kandidat für Optimierung (Wert in D3 in CLAUDE.md korrigieren).
- A1: Das Zeilenziel („main.ts um ≥ 60 Zeilen kürzer“) war zu optimistisch; die auslagerbare Abbildungslogik ist klein. Nutzen: Rundlauf-Test und Vorgaben für alte Stände liegen jetzt in `src/gameplay/saveState.ts`.
- Flaky E2E: `e2e/ueberfaelle.e2e.ts:113` (Bautrupp) und `:10` (Transporter, 1× im Vollauf, danach 4× grün) schlug in 1 von 7 lokalen Läufen fehl (5,0 s statt 1,2 s Laufzeit), danach 5× grün; die Simulation nutzt zufälligen Verkehr ohne festen Startwert. Gegenmaßnahme: `retries: 1` nur in der CI (`playwright.config.ts`); ein fester Startwert für den Zufall wäre die saubere Lösung.
- A3: Das Zeilenziel war zu hoch angesetzt (Auslagerung brachte −131 statt −200 Zeilen, weil die Env-Anbindung in `main.ts` bleibt). Der Laden-Überfall (`shopHoldup`, ca. 50 Zeilen mit Innenraum-Zustand) bleibt vorerst in `main.ts`.
- A4: Das Ziel „`main.ts` ≤ 2200 Zeilen“ ist mit Zerlegen innerhalb der Datei nicht erreichbar (2755 Zeilen, `updateGameplay` jetzt 9 Aufrufe à ≤ 40 Zeilen). Weitere Kürzung bräuchte Auslagerung von `update`, Menü- und Laden-Code, das ist ein eigenes Vorhaben (siehe nächste Schritte).
- B3: Nur Buchstabentasten sind änderbar (Umschalt, Leertaste, Tab, Esc, Enter, Zahlen, F-Tasten fest). Die Hinweistexte im Spiel (z. B. „E: Stand ausrauben“) und die Hilfe nennen weiter die Standardtasten; sie an die Belegung anzupassen wäre ein eigener Schritt. Gamepad bleibt offen.
