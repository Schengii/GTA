# HANDOFF

## Ziel
Mein GTA: Three.js/TypeScript/Vite-Browserspiel (`npm run dev`, Port 5173). Stand 2026-12-02, Version 0.3.0 in `main` (PR #1 bis #14); Branch `feat/naechste-runde` mit Stunt-Sprüngen und Tests: 686 Einheitstests, 33 Browser-Szenarien, Coverage 70,4 % Zeilen.

## Erledigt
- Grafik: Pkw-Seitenlinie, Nutzfahrzeuge, Figuren mit Skelett, Kleidung und Fingern (`npc/humanBody.ts`), Baum-Fernstufe, Grafikstufe.
- `PLAN.md` umgesetzt (PR #14): Spielstand-Migration, Notruf ohne Doppelsprung (`RELOCATE_CUTOFF`), `ui/shopMenu.ts`, CSP im Build, Favicon. CI auf `main` danach grün.
- `feat/naechste-runde`: Stunt-Sprünge (20 Rampen im Umland, Flugphase in `Vehicle.sync`, Wertung `gameplay/stunts.ts`), Handtest-Checkliste (`docs/SPIELTEST.md`), Escaping-Wächter (`ui/escaping.test.ts`), Innenraum-Test für alle Ladenarten, Coverage-Schwelle 69 %.

## Entscheidungen
- Straßenraster bleibt; neue Optik nur mit eigenem Zufallsstrom. Rampen nur im Umland, abseits der Straßen (kein KI-Verkehr hinein).
- Leistungsbudget 510k/550k Dreiecke (`e2e/perf.e2e.ts`); zuletzt Stadt 410k, Stadtrand 449k.
- Grafikstufe spart Pixel, nicht CPU. Bundle-Budget 650 kB (zuletzt 547 kB).
- PRs öffnet Claude, gemergt wird nur nach Freigabe; eigene Dev-Server beenden.

## Offene Punkte
- Handtest fehlt: Controller, Ton, schwacher Grafikchip, Spielgefühl der Sprünge (Checkliste in `docs/SPIELTEST.md`).
- Notruf: 3,6 % der Anfahrten mit Einzelsprung bei `FINAL_LIMIT`. Ursache (Spur aus dem Messlauf): Der Wagen kommt auf 48 bis 78 m heran, steuert nach der letzten Kreuzung direkt auf den Spieler zu und kurvt herum; `noGain` erreicht 20 s erst nach `RELOCATE_CUTOFF`. Versuch „Ziel = `roadSpotNear` statt Spieler“ verschlechterte auf 5,2 % und wurde verworfen.
- Rampen erscheinen nur auf der großen Karte, nicht auf der Minikarte.

## Nächster Schritt
1. PR für `feat/naechste-runde` prüfen und freigeben.
2. Handtest nach `docs/SPIELTEST.md`, Ergebnis dort eintragen.
3. Notruf weiter nur mit `npm run measure:dispatch` (Vergleich `e2e/messung-feuerwehr.e2e.ts`); Ansatz: Kreisen nahe dem Spieler (`noGain` bei d < 80 m) früher erkennen.
