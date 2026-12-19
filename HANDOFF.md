# HANDOFF (Stand 2026-12-18, Branch feat/busbahnhof)

## Ziel
Busbahnhof in Betrieb nehmen: Buslinien mit Fahrplan, Abfahrtstafeln, Busse halten an den richtigen Haltestellen.

## Erledigt
- Vorher in `main` gemergt (`feat/strassen-details`): vier Schranken je Bahnübergang mit Hitbox (`trains/crossing.ts`), weniger Hänger großer Fahrzeuge (`vehicles/vehicle.ts`, `traffic/trafficAI.ts`), Bus-Mitfahrer nehmen keinen Schaden mehr (`main.ts`, `updateCollisionDamage`), weichere Einsatz-Animationen (`stretcher.ts`, `cordon.ts`, `towAnim.ts`, `fireCrew.ts`, `taskForce.ts`, `rescueHeli.ts`).
- Linien als Rundkurse mit festem Fahrplan: `traffic/busLines.ts` (rein), `traffic/busService.ts`; vier Bahnhofslinien plus Ortslinien in drei versetzten 3x3-Kachelungen, jede Haltestelle wird bedient (Test `busService.test.ts`).
- `TrafficManager.spawnLineBus` setzt Busse nach Soll-Fahrplan ein (`TrafficAI.run`), höchstens 12, zählen nicht zur Autozahl; zufällige Busse entfallen. Haltestellen-Toleranz 5 m (`updateBusStop`).
- Tafeln in `world/stopDecor.ts`: Haltestellen und große Tafel über der Einfahrt (`ZOB_BOARD`, Pfosten 9,6 m in `world/busStation.ts`). Im Browser geprüft.
- `npm run check` grün (1375 Tests, Startbundle 805,3 von 900 kB). Commits `4f5d87c`, `490aa60` auf `origin/feat/busbahnhof`.

## Entscheidungen
- Zeiten als echte Sekunden/Minuten („Einfahrt", „40 s", „2 min"), keine Spielzeit-Uhrzeit (ein Spieltag = 600 s).
- Keine Haltestellen entfernt (Zufallsstrom der Stadt-Erzeugung würde sich verschieben), stattdessen mehr Linien.

## Offene Punkte
- Noch nicht nach `main` gemergt (Rückfrage an den Nutzer offen).
- Vorhersagen liegen meist 10–20 % unter der echten Zeit, Ausreißer bis 190 s bei Ampeln und Stau.
- Kleine Runden (Platz, Busbahnhof): Busse erscheinen ab 45 m vor den Augen.
- Haltestellen am Rand der geladenen Umgebung zeigen kurz „Fahrplan folgt"; außerhalb der Stadt „Kein Linienverkehr".
- Schräglage-Vorzeichen des Rettungshubschraubers nur rechnerisch geprüft (`place()` in `rescueHeli.ts`).

## Nächster Schritt
`feat/busbahnhof` nach `main` mergen und pushen, danach Branch löschen. Falls gewünscht: V_NOM in `traffic/busLines.ts` feiner abstimmen.


## Nachtrag 2026-12-19 (Branch fix/buslinien-befahrbar)
- Browsertest aller Linien (Bericht im Vault: `01 Projects/Eigenes GTA/Buslinien-Test 2026-12-19.md`), danach: nur befahrbare Kurse, 2x2/4x4-Ersatzrunden, eindeutige Nummern, Ziele, Fahrplanregelung, Wächter gegen Festhänger, Kreisbogen für lange Wagen.
- Browsertests `bahnuebergang`, `hauptbahnhof`, `rettung`, `unfallort`, `verfolgung`, `einsatzdienst`, `umleitung`, `einsatz` laufen grün; vollständiges `npm run e2e` nicht gelaufen. `hauptbahnhof`: Grenze für Hub-Busse von 4 auf 5 (Fahrplan 1+1+1+2).
- Erledigt danach: Räumung blockierter Gleise (`clearTrack`), Rechteck-Kurse gegen unbediente Haltestellen (4 von 40 im Kern), Abbiegezuschlag im Fahrplan, Kreisbogen R 24.
- Offen: Haltestellen ohne Linie zeigen „Kein Linienverkehr“; kein Langzeitlauf mit Spieler im Bus.
