/**
 * Kapitel der Hauptstory und Nebenaufträge (reine Daten). Eigenes Modul, damit `main.ts` es nachladen kann und das
 * Hauptbundle kleiner bleibt; die Logik (StoryRunner) liegt in `story.ts`.
 */
import type { Chapter } from './story';

export const CHAPTERS: Chapter[] = [
  {
    id: 'ankunft', title: 'Kapitel 1: Neu in der Stadt', start: { ci: 1, cj: 0 }, reward: 300,
    intro: [
      { who: 'Voss', text: 'Du bist also der Neue. Kai, richtig? Man sagt, du fährst schneller als dein Schatten.' },
      { who: 'Kai', text: 'Ich brauche Arbeit. Und Geld. Möglichst beides schnell.' },
      { who: 'Voss', text: 'Dann komm zu meiner Bar an der Ecke Hafenstraße. Und geh zu Fuß, das Auto fällt zu früh auf.' },
    ],
    objectives: [{ type: 'goto', ci: 2, cj: 1, radius: 6, text: 'Zu Voss\' Bar gehen' }],
    outro: [
      { who: 'Voss', text: 'Pünktlich. Das gefällt mir. Ein Sportwagen wartet im Westen, der gehört jemandem, der ihn nicht mehr braucht.' },
      { who: 'Voss', text: 'Bring ihn zur Werkstatt im Norden. Und lass dich nicht erwischen.' },
    ],
  },
  {
    id: 'ware', title: 'Kapitel 2: Die erste Lieferung', start: { ci: 2, cj: 1 }, reward: 600,
    intro: [{ who: 'Kai', text: 'Ein roter Sportwagen, unbewacht. Zu einfach, um wahr zu sein.' }],
    objectives: [
      { type: 'steal', tag: 'sport1', spec: 'sport', ci: -2, cj: 1, text: 'Den Sportwagen im Westen nehmen', heat: 3 },
      { type: 'deliver', tag: 'sport1', ci: 0, cj: -3, radius: 8, text: 'Den Wagen zur Werkstatt im Norden bringen', timeLimit: 150 },
    ],
    outro: [{ who: 'Mechaniker', text: 'Sauber gemacht. Voss wird zufrieden sein. Der Kofferraum ist übrigens nicht leer, frag nicht.' }],
  },
  {
    id: 'hitze', title: 'Kapitel 3: Heiße Ware', start: { ci: 0, cj: -3 }, reward: 900,
    intro: [
      { who: 'Voss', text: 'Die Polizei hat die Ladung gerochen. Nimm die Limousine vor der Werkstatt.' },
      { who: 'Voss', text: 'Du musst sie abschütteln, bevor du zum Versteck im Osten fährst. Fahr schlau, nicht nur schnell.' },
    ],
    objectives: [
      { type: 'steal', tag: 'sedan1', spec: 'sedan', ci: 0, cj: -2, text: 'In die Limousine steigen' },
      { type: 'escape', heat: 5, text: 'Die Polizei abschütteln' },
      { type: 'deliver', tag: 'sedan1', ci: 3, cj: 0, radius: 8, text: 'Zum Versteck im Osten fahren' },
    ],
    outro: [{ who: 'Voss', text: 'Du hast sie tatsächlich abgehängt. Beeindruckend. Aber jetzt wird es persönlich.' }],
  },
  {
    id: 'abrechnung', title: 'Kapitel 4: Abrechnung', start: { ci: 3, cj: 0 }, reward: 1200,
    intro: [
      { who: 'Voss', text: 'Ein Rivale, Dante, benutzt einen Lieferwagen als rollendes Lager. Dieser Wagen darf die Stadt nicht verlassen.' },
      { who: 'Kai', text: 'Du willst, dass ich ihn sprenge?' },
      { who: 'Voss', text: 'Ich will, dass er nie angekommen ist.' },
    ],
    objectives: [
      { type: 'destroy', tag: 'van1', spec: 'van', ci: 2, cj: 3, text: 'Dantes Lieferwagen zerstören (Aufprälle, Schüsse zählen nicht)' },
      { type: 'goto', ci: 2, cj: 1, radius: 6, text: 'Zurück zur Bar' },
    ],
    outro: [{ who: 'Voss', text: 'Das Feuer sah man bis zum Hafen. Dante wird reden wollen. Wir haben nicht mehr viel Zeit.' }],
  },
  {
    id: 'finale', title: 'Kapitel 5: Fahrt ins Ungewisse', start: { ci: 2, cj: 1 }, reward: 2500,
    intro: [
      { who: 'Voss', text: 'Dante hat die halbe Stadt auf uns gehetzt. Die Polizei ist zu seinem Verbündeten geworden.' },
      { who: 'Voss', text: 'Nimm den letzten Wagen, fahr zum Hafen im Süden. Dort wartet dein Ticket hier raus.' },
    ],
    objectives: [
      { type: 'steal', tag: 'sport2', spec: 'sport', ci: 1, cj: 1, text: 'In den Fluchtwagen steigen', heat: 7 },
      { type: 'deliver', tag: 'sport2', ci: -1, cj: 4, radius: 10, text: 'Zum Hafen im Süden durchbrechen', timeLimit: 200 },
    ],
    outro: [
      { who: 'Kai', text: 'Das Wasser, die Lichter. Und kein Voss, der mir sagt, wohin ich fahren soll.' },
      { who: 'Rico', text: 'Dante lässt grüßen, Kai. Wir haben auf dich gewartet.' },
      { who: 'Kai', text: 'Das Ticket hier raus war wohl nie echt.' },
    ],
  },
  {
    id: 'hafen', title: 'Kapitel 6: Hinterhalt im Hafen', start: { ci: -1, cj: 4 }, reward: 3000,
    intro: [
      { who: 'Rico', text: 'Dantes Schmuggler stehen im Hafen. Wenn du lebend hier raus willst, räumst du den Laster aus dem Weg.' },
      { who: 'Kai', text: 'Dante schickt mich also gegen sein eigenes Lager. Der Mann hat Humor.' },
      { who: 'Rico', text: 'Er will wissen, ob Voss dich gut ausgebildet hat.' },
    ],
    objectives: [
      { type: 'destroy', tag: 'van2', spec: 'van', ci: -3, cj: 5, text: 'Den Schmugglerlaster im Hafen zerstören' },
      { type: 'escape', heat: 5, text: 'Die Hafenpolizei abschütteln' },
      { type: 'goto', ci: 2, cj: 1, radius: 6, text: 'Zurück zu Voss\' Bar' },
    ],
    outro: [
      { who: 'Voss', text: 'Du lebst. Und Dantes Lager brennt. Aber er weiß jetzt, wo wir sitzen.' },
      { who: 'Voss', text: 'Ein letztes Mal, Kai. Dann gehört die Stadt uns.' },
    ],
  },
  {
    id: 'rechnung', title: 'Kapitel 7: Die letzte Rechnung', start: { ci: 2, cj: 1 }, reward: 5000,
    intro: [
      { who: 'Voss', text: 'Dantes Versteck liegt im Norden. Nimm den schnellsten Wagen, den wir haben.' },
      { who: 'Kai', text: 'Und danach?' },
      { who: 'Voss', text: 'Danach reden wir über deine Schulden.' },
    ],
    objectives: [
      { type: 'steal', tag: 'sport3', spec: 'sport', ci: 4, cj: 1, text: 'In den schnellsten Wagen steigen', heat: 5 },
      { type: 'deliver', tag: 'sport3', ci: 0, cj: -4, radius: 9, text: 'Zu Dantes Versteck im Norden rasen', timeLimit: 130 },
      { type: 'destroy', tag: 'sedan2', spec: 'sedan', ci: -1, cj: -4, text: 'Dantes gepanzerte Limousine zerstören' },
      { type: 'escape', heat: 6, text: 'Die ganze Stadt abschütteln' },
      { type: 'goto', ci: 3, cj: 3, radius: 7, text: 'Zum Treffpunkt am Stadtrand fahren' },
    ],
    outro: [
      { who: 'Kai', text: 'Dante ist Geschichte. Und Voss wartet nicht mehr auf mich.' },
      { who: 'Voss', text: 'Nicht so schnell, Kai. Dantes Geld ist verschwunden, und das steckt irgendwo in dieser Stadt.' },
      { who: 'Kai', text: 'Dann fangen wir wohl noch einmal an.' },
    ],
  },
  {
    id: 'makler', title: 'Kapitel 8: Die Maklerin', start: { ci: 2, cj: 1 }, reward: 1500,
    intro: [
      { who: 'Voss', text: 'Dante hat Häuser gekauft, über eine Maklerin. Ihr Büro liegt nahe der Stadtmitte, gelbes Schild.' },
      { who: 'Kai', text: 'Und wenn sie nicht reden will?' },
      { who: 'Voss', text: 'Sie redet. Sie trifft sich danach am Fluss, sie mag frische Luft.' },
    ],
    objectives: [
      { type: 'enter', kind: 'realtor', x: 126.3, z: 71.4, text: 'Das Maklerbüro betreten (gelbes Schild)' },
      { type: 'goto', x: 377, z: 14, radius: 6, text: 'Zur Maklerin an die Uferpromenade am Fluss' },
    ],
    outro: [
      { who: 'Maklerin', text: 'Dante hat den Koffer nicht aus der Stadt gebracht. Er liegt im Fluss, bei den Stufen in der Mitte.' },
      { who: 'Kai', text: 'Im Wasser? Du machst Witze.' },
      { who: 'Maklerin', text: 'Nur ein Arm tief. Aber ich bin nie hineingestiegen.' },
    ],
  },
  {
    id: 'fluss', title: 'Kapitel 9: Was der Fluss verbirgt', start: { x: 377, z: 14 }, reward: 2000,
    intro: [
      { who: 'Kai', text: 'Schuhe aus, Kopf hoch. Der Einstieg liegt gleich neben der Bank.' },
      { who: 'Maklerin', text: 'Ich halte Wache. Pass auf, in der Stadt hört man jedes Platschen.' },
    ],
    objectives: [
      { type: 'goto', x: 396, z: 24, radius: 5, text: 'Durch den Einstieg in den Fluss steigen und zur Flussmitte schwimmen' },
      { type: 'goto', x: 377, z: 14, radius: 5, text: 'Mit dem Koffer zurück ans Ufer' },
      { type: 'escape', heat: 3, text: 'Die Polizei abschütteln: jemand hat den Koffer gesehen' },
    ],
    outro: [
      { who: 'Maklerin', text: 'Nass, aber vollständig. Im Koffer: ein Flugplan. Dante wollte alles per Flugzeug nach Osten bringen.' },
      { who: 'Kai', text: 'Dann fliegen wir ihm hinterher.' },
    ],
  },
  {
    id: 'abflug', title: 'Kapitel 10: Abflug', start: { x: 2155, z: -571 }, reward: 3000,
    intro: [
      { who: 'Kai', text: 'Der Flughafen. Ich brauche eine Freigabe und eine Maschine, in dieser Reihenfolge.' },
      { who: 'Voss', text: 'Der Lotse im Tower schuldet mir einen Gefallen. Der Mechaniker im Hangar auch.' },
    ],
    objectives: [
      { type: 'enter', kind: 'tower', x: 2238, z: -560.6, text: 'Im Tower die Freigabe holen' },
      { type: 'enter', kind: 'hangar', x: 2006, z: -585.3, text: 'Im Hangar mit dem Mechaniker sprechen' },
      { type: 'fly', text: 'In ein Flugzeug oder den Hubschrauber steigen (F)' },
      { type: 'altitude', min: 60, text: 'Auf 60 m Höhe steigen' },
      { type: 'goto', x: 3112, z: 115, radius: 70, flying: true, text: 'Nach Osten fliegen, über die Militärbasis' },
    ],
    outro: [
      { who: 'Kai', text: 'Dantes Lieferung steht in der Kaserne. Hübsch bewacht von oben.' },
      { who: 'Voss', text: 'Setz irgendwo in der Wüste auf. Zu Fuß kommst du näher als mit dem Flugzeug.' },
    ],
  },
  {
    id: 'kaserne', title: 'Kapitel 11: Sperrgebiet', start: { x: 3108, z: 130 }, reward: 3500,
    intro: [
      { who: 'Kai', text: 'Wachen, Zaun, Wachtürme. Die Kaserne in der Mitte ist das Ziel.' },
      { who: 'Voss', text: 'Dante hat einen Unteroffizier bestochen. Er hat dein Paket, und das Kommando den Befehl dazu.' },
    ],
    objectives: [
      { type: 'enter', kind: 'barracks', x: 3108, z: 142.25, text: 'Die mittlere Kaserne betreten (Kaserne 2)' },
      { type: 'enter', kind: 'military', x: 3145.2, z: 112, text: 'Im Kommando den Befehl abholen' },
      { type: 'escape', heat: 5, text: 'Die Wachen und die Polizei abschütteln' },
    ],
    outro: [
      { who: 'Unteroffizier', text: 'Der Befehl ist echt. Dante hat ihn gekauft, du hast ihn dir geholt. So läuft das.' },
      { who: 'Kai', text: 'Damit kann ich die letzte Fracht freigeben.' },
    ],
  },
  {
    id: 'fracht', title: 'Kapitel 12: Die letzte Fracht', start: { ci: 2, cj: 1 }, reward: 6000,
    intro: [
      { who: 'Voss', text: 'Die letzte Lieferung steht in einer Limousine. Bring sie zum Flughafen, Dantes Maschine wartet schon.' },
      { who: 'Kai', text: 'Und wenn sich jemand dagegenstellt?' },
      { who: 'Voss', text: 'Dann fährst du schneller als dein Schatten.' },
    ],
    objectives: [
      { type: 'steal', tag: 'sedan3', spec: 'sedan', ci: 1, cj: 2, text: 'In die Limousine steigen', heat: 4 },
      { type: 'deliver', tag: 'sedan3', x: 2155, z: -565, radius: 14, text: 'Die Fracht zum Flughafen-Terminal bringen', timeLimit: 300 },
      { type: 'escape', heat: 0, text: 'Die Polizei abschütteln' },
    ],
    outro: [
      { who: 'Kai', text: 'Die Maschine hebt ab, und mit ihr Dantes letzte Pläne.' },
      { who: 'Erzähler', text: 'Kai blieb in der Stadt, am Fluss, im Tower, in der Kaserne. Man erzählt sich noch heute von diesen Wochen.' },
      { who: 'Erzähler', text: 'ENDE. Du kannst weiter frei durch die Stadt fahren, Nebenaufträge annehmen und Läden besuchen.' },
    ],
  },
];

/** Türen der Immobilien (Ziele der Immobilien-Aufträge). */

/** Nebenmissionen: wiederholbar, jede Runde mit 25 % mehr Belohnung. Eigene Fahrzeug-Tags (side-...). */
/** Was die Nebenaufträge aus der übrigen Welt brauchen (von main.ts hereingereicht, damit dieses Modul nichts Statisches mitzieht). */
export interface SideDeps { doorOf: (id: string) => { x: number; z: number; side: number }; PIER_X: number; PIER_Z: number; PIER_LEN: number }

export const sideChapters = ({ doorOf, PIER_X, PIER_Z, PIER_LEN }: SideDeps): Chapter[] => [
  {
    id: 'schrott', title: 'Auftrag 1: Schrottplatz', start: { ci: -3, cj: -1 }, reward: 400,
    intro: [{ who: 'Vinnie', text: 'Ein Kunde will einen Laster nie wiedersehen. Mach ihn zu Schrott.' }],
    objectives: [{ type: 'destroy', tag: 'side-van1', spec: 'van', ci: -3, cj: -3, text: 'Den Lieferwagen zerstören' }],
    outro: [{ who: 'Vinnie', text: 'Sauber. Das Geld liegt bereit.' }],
  },
  {
    id: 'probe', title: 'Auftrag 2: Probefahrt', start: { ci: 3, cj: 3 }, reward: 600,
    intro: [{ who: 'Vinnie', text: 'Ein Käufer will den Sportwagen testen. Bring ihn hin, bevor er die Geduld verliert.' }],
    objectives: [
      { type: 'steal', tag: 'side-sport1', spec: 'sport', ci: 4, cj: 3, text: 'In den Sportwagen steigen', heat: 2 },
      { type: 'deliver', tag: 'side-sport1', ci: -2, cj: -1, radius: 8, text: 'Den Wagen zum Käufer bringen', timeLimit: 100 },
    ],
    outro: [{ who: 'Käufer', text: 'Schnell und leise. Genau mein Geschmack.' }],
  },
  {
    id: 'rauch', title: 'Auftrag 3: Rauchzeichen', start: { ci: 4, cj: -3 }, reward: 800,
    intro: [{ who: 'Vinnie', text: 'Eine Limousine muss brennen, und die Polizei darf dich dabei nicht sehen. Viel Glück.' }],
    objectives: [
      { type: 'destroy', tag: 'side-sedan1', spec: 'sedan', ci: 5, cj: -3, text: 'Die Limousine zerstören' },
      { type: 'escape', heat: 3, text: 'Die Polizei abschütteln' },
    ],
    outro: [{ who: 'Vinnie', text: 'Man sah den Rauch bis zum Hafen. Gute Arbeit.' }],
  },
  {
    id: 'hafenkurier', title: 'Auftrag 4: Hafenkurier', start: { ci: -4, cj: 2 }, reward: 900,
    intro: [{ who: 'Vinnie', text: 'Ein Lieferwagen voller Ware muss quer durch die Stadt. Fahr ruhig, die Ladung ist empfindlich.' }],
    objectives: [
      { type: 'steal', tag: 'side-van2', spec: 'van', ci: -4, cj: 3, text: 'In den Lieferwagen steigen' },
      { type: 'deliver', tag: 'side-van2', ci: 4, cj: 3, radius: 9, text: 'Die Ware im Osten abliefern', timeLimit: 150 },
    ],
    outro: [{ who: 'Vinnie', text: 'Keine Beule. Du wirst langsam zum Profi.' }],
  },
  {
    id: 'nacht', title: 'Auftrag 5: Nachtfahrt', start: { ci: -1, cj: -4 }, reward: 1200,
    intro: [{ who: 'Vinnie', text: 'Eine Limousine, die nach Ärger riecht. Schüttle die Polizei ab und liefere sie in der Stadtmitte.' }],
    objectives: [
      { type: 'steal', tag: 'side-sedan2', spec: 'sedan', ci: -1, cj: -3, text: 'In die Limousine steigen', heat: 4 },
      { type: 'escape', heat: 0, text: 'Die Polizei abschütteln' },
      { type: 'deliver', tag: 'side-sedan2', ci: 2, cj: 2, radius: 8, text: 'Die Limousine in der Stadtmitte abstellen' },
    ],
    outro: [{ who: 'Vinnie', text: 'Das war knapp. Aber ich zahle nach Ergebnis.' }],
  },
  {
    id: 'wettlauf', title: 'Auftrag 6: Wettlauf', start: { ci: 0, cj: 4 }, reward: 1500,
    intro: [{ who: 'Vinnie', text: 'Ein Rivale behauptet, er sei schneller. Beweise ihm das Gegenteil. Du hast gerade mal 75 Sekunden.' }],
    objectives: [
      { type: 'steal', tag: 'side-sport2', spec: 'sport', ci: 0, cj: 3, text: 'In den Sportwagen steigen' },
      { type: 'deliver', tag: 'side-sport2', ci: -3, cj: -3, radius: 9, text: 'Zur Ziellinie rasen', timeLimit: 75 },
    ],
    outro: [{ who: 'Vinnie', text: 'Neuer Streckenrekord. Der Rivale zahlt und schweigt.' }],
  },
  {
    id: 'tower', title: 'Auftrag 7: Freigabe', start: { x: 2155, z: -571 }, reward: 1800,
    intro: [{ who: 'Vinnie', text: 'Ein Pilot wartet auf seine Starterlaubnis. Hol sie im Tower und sprich danach im Hangar vor.' }],
    objectives: [
      { type: 'enter', kind: 'tower', x: 2238, z: -560.6, text: 'Im Tower die Freigabe holen' },
      { type: 'enter', kind: 'hangar', x: 2006, z: -585.3, text: 'Im Hangar die Papiere abgeben' },
    ],
    outro: [{ who: 'Pilot', text: 'Freigabe und Papiere in Ordnung. Er hebt in zehn Minuten ab.' }],
  },
  {
    id: 'rundflug', title: 'Auftrag 8: Rundflug', start: { x: 2155, z: -571 }, reward: 2200,
    intro: [{ who: 'Vinnie', text: 'Ein Kunde zahlt für einen Blick von oben. Setz dich in eine Maschine und steig hoch.' }],
    objectives: [
      { type: 'fly', text: 'In ein Flugzeug oder den Hubschrauber steigen (F)' },
      { type: 'altitude', min: 80, text: 'Auf 80 m Höhe steigen' },
      { type: 'goto', x: 2155, z: -571, radius: 90, flying: true, text: 'Zurück über den Flughafen fliegen' },
    ],
    outro: [{ who: 'Vinnie', text: 'Der Kunde hat gestrahlt. Trinkgeld inklusive.' }],
  },
  {
    id: 'kommando', title: 'Auftrag 9: Kommandobefehl', start: { x: 3108, z: 130 }, reward: 2800,
    intro: [{ who: 'Vinnie', text: 'In der Kaserne liegt ein Umschlag für mich. Hol ihn ab und lass dich nicht erwischen.' }],
    objectives: [
      { type: 'enter', kind: 'military', x: 3145.2, z: 112, text: 'Im Kommando den Umschlag abholen' },
      { type: 'escape', heat: 4, text: 'Die Wachen und die Polizei abschütteln' },
    ],
    outro: [{ who: 'Vinnie', text: 'Du lebst und der Umschlag auch. Ich zahle gern.' }],
  },
  {
    id: 'besichtigung', title: 'Auftrag 10: Hausbesichtigung', start: { x: 126.3, z: 71.4 }, reward: 1500,
    intro: [{ who: 'Vinnie', text: 'Ein Kunde will wissen, wie ein Makler arbeitet. Sieh dich im Büro um und zeig ihm dann dein Zuhause.' }],
    objectives: [
      { type: 'enter', kind: 'realtor', x: 126.3, z: 71.4, text: 'Das Maklerbüro betreten (gelbes Schild)' },
      { type: 'enter', kind: 'home', x: doorOf('home').x, z: doorOf('home').z, text: 'Dein Zuhause betreten (grüne Fahne auf dem Dach)' },
    ],
    outro: [{ who: 'Vinnie', text: 'Er war begeistert. Wer ein Zuhause hat, kann auch ein zweites kaufen.' }],
  },
  {
    id: 'umzug', title: 'Auftrag 11: Umzugswagen', start: { ci: 2, cj: 3 }, reward: 2200,
    intro: [{ who: 'Vinnie', text: 'Eine Kundin zieht in die Villa im Parkviertel. Der Lieferwagen muss in 200 Sekunden vor der Tür stehen.' }],
    objectives: [
      { type: 'steal', tag: 'side-van3', spec: 'van', ci: 2, cj: 4, text: 'In den Lieferwagen steigen' },
      { type: 'deliver', tag: 'side-van3', x: doorOf('villa').x + doorOf('villa').side * 2, z: doorOf('villa').z, radius: 12, text: 'Den Wagen zur Villa im Parkviertel bringen', timeLimit: 200 },
    ],
    outro: [{ who: 'Vinnie', text: 'Kein Kratzer am Sofa. Die Kundin zahlt gut.' }],
  },
  {
    id: 'einweihung', title: 'Auftrag 12: Einweihungsfeier', start: { ci: -2, cj: 2 }, reward: 2600,
    intro: [{ who: 'Vinnie', text: 'Im Penthouse steigt eine Party, und der Gastgeber braucht einen Sportwagen vor der Tür. Beeil dich.' }],
    objectives: [
      { type: 'steal', tag: 'side-sport3', spec: 'sport', ci: -2, cj: 3, text: 'In den Sportwagen steigen', heat: 1 },
      { type: 'deliver', tag: 'side-sport3', x: doorOf('penthouse').x + doorOf('penthouse').side * 2, z: doorOf('penthouse').z, radius: 12, text: 'Den Wagen zum Penthouse bringen', timeLimit: 130 },
    ],
    outro: [{ who: 'Vinnie', text: 'Der Gastgeber hat sich ins Penthouse eingeladen gefühlt. Gute Party.' }],
  },
  {
    id: 'seefracht', title: 'Auftrag 13: Seefracht', start: { x: PIER_X, z: PIER_Z + 12 }, reward: 2400,
    intro: [{ who: 'Vinnie', text: 'Ein Kutter wartet draußen auf dem Meer auf ein Paket. Nimm ein Motorboot vom Pier, bring es hin und komm zurück. Das Meer ist offen, aber nicht leer.' }],
    objectives: [
      { type: 'goto', x: PIER_X - 120, z: PIER_Z + PIER_LEN + 170, radius: 30, boat: true, text: 'Mit einem Motorboot zum Kutter draußen auf dem Meer fahren (F am Steg)' },
      { type: 'goto', x: PIER_X + 6, z: PIER_Z + PIER_LEN - 6, radius: 24, boat: true, text: 'Mit dem Boot zurück zum Pier fahren' },
    ],
    outro: [{ who: 'Vinnie', text: 'Das Paket ist übergeben und du warst pünktlich zurück. Ein Seemann bist du.' }],
  },
  {
    id: 'platzrunde', title: 'Auftrag 14: Platzrunde', start: { x: -1150, z: -88 }, reward: 1900,
    intro: [{ who: 'Vinnie', text: 'Ein Flugschüler braucht seine Platzrunde, und der Fluglehrer ist krank. Nimm das Sportflugzeug, flieg über die Innenstadt und lande wieder am Stadtflugplatz.' }],
    objectives: [
      { type: 'fly', text: 'In das Sportflugzeug oder den Hubschrauber am Stadtflugplatz steigen (F)' },
      { type: 'altitude', min: 40, text: 'Auf 40 m Höhe steigen' },
      { type: 'goto', x: 0, z: 0, radius: 140, flying: true, text: 'Über die Innenstadt fliegen' },
      { type: 'goto', x: -1250, z: -130, radius: 110, flying: true, text: 'Zurück zum Stadtflugplatz fliegen' },
    ],
    outro: [{ who: 'Vinnie', text: 'Sauber geflogen, sagt der Schüler. Er zahlt für die Stunde.' }],
  },
  {
    id: 'kurierflug', title: 'Auftrag 15: Kurierflug', start: { x: -1335, z: -60 }, reward: 2300,
    intro: [{ who: 'Vinnie', text: 'Ein Päckchen muss schnell an den Hafen, und der Verkehr ist zu langsam. Steig in den Stadt-Hubschrauber, flieg zum Pier und komm zurück.' }],
    objectives: [
      { type: 'fly', text: 'In den Stadt-Hubschrauber oder das Sportflugzeug steigen (F)' },
      { type: 'altitude', min: 30, text: 'Auf 30 m Höhe steigen' },
      { type: 'goto', x: PIER_X, z: PIER_Z + 30, radius: 90, flying: true, text: 'Zum Pier im Hafen fliegen' },
      { type: 'goto', x: -1335, z: -60, radius: 100, flying: true, text: 'Zurück zum Stadtflugplatz fliegen' },
    ],
    outro: [{ who: 'Vinnie', text: 'Das Päckchen war schneller da als die Quittung. Ich zahle gern für Tempo.' }],
  },
  {
    id: 'nachtkurier', title: 'Auftrag 16: Nachtkurier', start: { ci: -2, cj: 3 }, reward: 3200,
    intro: [
      { who: 'Vinnie', text: 'Ein Überwachungsvideo zeigt einen Kurierwagen mit Beweisen gegen meine Leute. Hol den Wagen am Hafen ab.' },
      { who: 'Kai', text: 'Und die Polizei?' },
      { who: 'Vinnie', text: 'Die sucht ihn bereits. Bring den Wagen erst weg, wenn du sie abgeschüttelt hast.' },
    ],
    objectives: [
      { type: 'steal', tag: 'side-night-van', spec: 'van', ci: -3, cj: 4, heat: 3, nav: true, text: 'Den Kurierwagen am Hafen übernehmen' },
      { type: 'escape', heat: 3, nav: true, text: 'Die Polizei abschütteln' },
      { type: 'deliver', tag: 'side-night-van', ci: 0, cj: 3, radius: 10, timeLimit: 180, nav: true, text: 'Den Kurierwagen zum sicheren Lager bringen' },
    ],
    outro: [{ who: 'Vinnie', text: 'Die Beweise sind weg, der Wagen taucht nie wieder auf. Gute Arbeit. Diesmal hat Tempo wirklich geholfen.' }],
  },
  {
    id: 'datenabgleich', title: 'Auftrag 17: Datenabgleich', start: { x: 126.3, z: 71.4 }, reward: 1800,
    intro: [
      { who: 'Vinnie', text: 'Im Maklerbüro liegt ein Datenträger mit den Konten eines Kunden. Geh hinein und kopiere die Dateien.' },
      { who: 'Vinnie', text: 'Das dauert einen Moment. Sobald das Sicherheitssystem anschlägt, bist du auf dich gestellt.' },
    ],
    objectives: [
      { type: 'enter', kind: 'realtor', x: 126.3, z: 71.4, nav: true, text: 'Das Maklerbüro betreten' },
      { type: 'hold', kind: 'realtor', x: 126.3, z: 71.4, seconds: 12, heat: 2, text: 'Daten kopieren und 12 Sekunden im Büro bleiben' },
      { type: 'escape', heat: 2, text: 'Die Polizei abschütteln' },
    ],
    outro: [{ who: 'Vinnie', text: 'Die Dateien sind da und dein Name steht nirgends drin. Saubere Arbeit.' }],
  },
];
