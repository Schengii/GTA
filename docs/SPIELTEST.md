# Spieltest-Protokoll

Stand: 2026-12-01, Branch `feat/plan-umsetzung`. Geprüft per Browser-Automatisierung (Playwright mit Chrome, Software-Rendering) und Sichtprüfung von Bildschirmfotos. **Nicht von Hand gespielt** und nicht gehört: Ton und das Spielgefühl brauchen weiterhin einen echten Durchgang (siehe unten).

| Funktion | Prüfung | Ergebnis |
| --- | --- | --- |
| Laden überfallen (Hände hoch, Kasse leeren, stiller Alarm, Bank) | E2E `szenarien` (Bankraub), `holdup.test.ts` | ok |
| Marktstand: Menü heilt, Überfall bringt $40 bis $149, Sperrfrist | E2E `ueberfaelle` (Marktstand), `holdupWiring.test.ts`, Bild | ok |
| Geld- und Schmucktransporter: Besatzung steigt aus, Heck aufbrechen, 7 Beutesäcke, Wachmann schießt | E2E `ueberfaelle` (Transporter), `holdupWiring.test.ts` | ok; ein Sack kann unerreichbar landen (siehe PLAN.md „Neu gefunden“) |
| Polizeiwache: stellen beendet Fahndung, ab 4 Sternen gesperrt, Waffe löst Alarm aus | E2E `ueberfaelle` (Polizeiwache), Bild | ok |
| Bautrupp richtet umgefahrene Laternen und Ampeln auf | E2E `ueberfaelle` (Bautrupp), Bild (zwei Arbeiter, Leitkegel) | ok |
| Festnahme am Steuer: Fahrer wird herausgezogen, danach Festnahme-Menü | neues E2E `ueberfaelle` (Festnahme am Steuer, 3 Läufe) | ok |
| Feuerwehr-Anfahrt unter 60 s | neues E2E `einsatz` (5 Orte), 96 Messläufe | ok nach Korrektur (vorher bis 89 s), siehe PLAN.md F2 |
| Tastenbelegung ändern, speichern, Konflikt ablehnen | E2E `tastenbelegung` | ok |
| Menüs und HUD für Screenreader (Rollen, Live-Regionen, Fokus) | E2E `barrierefreiheit` | ok (kein echter Screenreader getestet) |
| Leistung (Drawcalls, Dreiecke) | E2E `perf` mit Budget | ok |

## Beobachtungen aus den Bildern
- Am Heck eines Transporters sitzt die Kamera in der Karosserie (grüne Fläche über dem Bild), wenn die Figur direkt dahinter steht. Das stört beim Aufbrechen. Eintrag in PLAN.md „Neu gefunden“.
- Marktstand-Überfall: Meldung „KASSE WIRD GELEERT …“ und Fortschritt in Prozent sichtbar, Händler hinter dem Tresen.
- Polizeiwache innen: Schalter mit Beamtem, vier Fahndungsplakate, Zellengitter, Wachbeamter im Raum.

## Von Hand zu prüfen (vom Entwickler)
- Ton: Sirenen, Türen, Winde, Löschstrahl, Hammerschläge, Schüsse des Wachmanns.
- Spielgefühl: Dauer des Aufbrechens, Schwierigkeit des Wachmanns, Sichtbarkeit des Umsetzens der Feuerwehr (Wagen taucht nach spätestens 38 s neben der Straße auf).
- Leistung auf schwacher Hardware (Software-Rendering in der CI ist rund zehnmal langsamer als lokal, das ist kein Maß dafür).
- Screenreader (NVDA, VoiceOver) mit Menüs und Meldungen.
