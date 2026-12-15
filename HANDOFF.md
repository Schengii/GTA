# HANDOFF

Aktueller Stand, Entscheidungen und offene Punkte. Was wann gebaut wurde, steht in `CHANGELOG.md` und in der Git-Historie, die Architektur in `CLAUDE.md`.

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-14: `main` enthält alles bis einschließlich Großschadenslage mit Vollsperrung (PRs #123 bis #125). 1238 Einheitstests, 130 Browsertests grün (lokal).

## Entscheidungen
- `main.ts` wird nicht weiter zerlegt (kein Nutzen im Spiel, 2026-12-08).
- Notruf: Einzelsprung bei `FINAL_LIMIT` (2,1 % der Anfahrten) bleibt. Verworfen: Ziel `roadSpotNear` statt Spieler (5,2 %), langsamere Kurven für lange Wagen (2,6 %). Änderungen nur mit `npm run measure:dispatch`.
- Unternehmen-Rendite (25 bis 30 Spieltage) bleibt.
- Fahrgefühl bleibt arcadehaft (bei Tempo sehr enge Kurven, Messwerte in `docs/SPIELTEST.md`). Wer Untersteuern will, ändert den Nenner in `steerAngle` (`vehicle.ts`) und prüft Rennen, Verfolgung und Einsatzfahrten, weil die KI dieselbe Physik nutzt.
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom. Rampen nur im Umland, abseits der Straßen.
- Leistungsbudget 510k/550k/110k Dreiecke (`e2e/perf.e2e.ts`). Grafikstufe spart Pixel, nicht CPU.
- Bundle-Budget 700 kB Start-Chunks (`npm run size`).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; eigene Dev-Server beenden.

## Fallen
- Browsertests mit `?seed` hängen vom Zufallsstrom ab. Auch Three.js zieht für jedes neue Mesh, Material, jede Geometrie und Textur eine UUID aus `Math.random`: Wer Objekte später oder zusätzlich baut, verschiebt den Strom. Abhilfe: Materialien erst bei Bedarf anlegen (`vehicles/tuneLook.ts`) oder `Math.random` vorübergehend ersetzen (`sampleChunkMeshes`). Prüfungen über Zeitfenster, nicht über Einzelwerte.
- Neue Chunk-Materialien müssen in `sampleChunkMeshes` (`world/chunkManager.ts`) vorkommen, sonst ruckelt das erste Auftauchen (Shader-Übersetzung, 70 bis 150 ms).
- Nachladen spart oft wenig: Rolldown fasst Chunks je nach Importgraph neu zusammen. Immer alle Start-Chunks vergleichen.
- Im Chrome-Fenster der Browser-Erweiterung drosselt Chrome auf 1,5 FPS; Leistung nur mit Playwright messen.
- `vcyl` in `render/vcGeo.ts` setzt die Unterkante, `vbox` die Mitte.

## Offene Punkte
- Vollsperrung: Das Gitter hat keine Kollision (es öffnet sich sichtbar für den Spieler, zu Fuß läuft man hindurch). Bewusst so.
- Unfallort: Die Überlappungs-Messgröße zählt auch nebeneinander stehende Wagen; nur einmal rund 2 s bis 1 m Eindringen (Abschleppwagen/Ermittlungs-Streife). Kein Umbau.
- **CI läuft nicht** (seit 2026-12-08): GitHub startet keine Jobs (Zahlung fehlgeschlagen oder Ausgabenlimit, unter Billing & plans). Bis dahin lokal `npm run check` und `npm run e2e`.
- **Handtest M1** nach `docs/SPIELTEST.md`: Ton, Controller, schwacher Grafikchip, Spielgefühl (Sprünge, Einsatzfahrten, Zielen, Fluchten, Panzer, Entkommen bei 1 Stern), Balance (Unternehmen, `RAID_EVERY`, `SUPPLY_EVERY`, Angeln, Café-Preise, Erfolge, Tagesziele, neue Waffen, Konvoi-Beute, Kaution $200 bis $400).
- Panzer hält bei 5 Sternen auf „normal“ nur rund 25 s; auf „leicht“ entsprechend länger (nicht gemessen). Ob normal geändert wird, entscheidet der Handtest.
- Berliner Allee und Fotofilter am 13.12. per Bild geprüft. Der Filter „Kühl“ (`ui/photoFilter.ts`) ist kaum von „Normal“ zu unterscheiden.
- KI-Verkehr: am 12.12. kein Hänger gemessen (6 Seeds, je 6 Stadtpunkte, Schwelle 20 s). Der Notweg `turnaroundLegs` meidet seit 13.12. Fahrzeuge (nach 25 s Warten trotzdem). Beim Rangieren hält der Wagen seit 13.12. bis zu 8 s an, wenn jemand dazwischenfährt.
- Draw-Calls am 13.12. gesenkt: Stadtrand rund 250, Unfallort rund 325. Das Absperrband ist schon ein Mesh je Absperrung (`cordon.ts`); nächster Hebel wäre eine Fernstufe für Fahrzeuge, vorher messen, wie viele Draw-Calls Fahrzeuge in der Stadt ausmachen. Der große Abschleppwagen ist seit 15.12. je Material zu einem Mesh gebündelt.
- Ruckler beim Fahren: am 12.12. gemessen (36 m/s, 1500 Bilder, GPU) Median 16,6 ms, 2 über 50 ms; Chunk-Aufbau höchstens 24 ms, also nicht die Ursache der Ausreißer. Kein Umbau.

- Neu am 15.12.: Navi im Umland (`ui/wildNav.ts`, meidet Landstraßen-Sperren), Abschleppdienst als vierte Dienstart (`duty.ts`, Wrack liegt sichtbar auf der Ladefläche), Abschleppwagen im Autohaus kaufbar, Großschadenslage bis 10 Einsätze mit Pendelverkehr des großen Abschleppwagens. Handtest nötig: Balance (Bezahlung 220 $, Ladezeit 7 s, Preis 9000 $) und ob der 9 m lange Wagen vor jedem Autohaus einen Stellplatz findet.

## Nächster Schritt
1. Handtest nach `docs/SPIELTEST.md`, dabei auch Zweirad-Sturz, Dauer des Stromausfalls und Wartezeit auf die Ringbahn; daraus Balance-Punkte ableiten.
2. Start-Bundle bei 681,7 von 700 kB (15.12.: Unternehmen und Polizeihubschrauber ins Nachladen verschoben). Nächste Kandidaten: Fahrzeug-Spezifikationen, die nur selten gebraucht werden, und kleine Wiring-Module; jeweils mit `npm run size` messen, Rolldown spaltet gemeinsame Module sonst anders ab.
3. CI reparieren (GitHub-Abrechnung, nur vom Konto-Inhaber).
