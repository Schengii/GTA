import { CELL } from '../world/city';
import { propertyPos } from './home';
import { PIER_LEN, PIER_X, PIER_Z } from '../world/terrain';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';

export interface Line { who: string; text: string }

type Cell = { ci: number; cj: number };
/** Kreuzung (Zelle) oder beliebiger Weltpunkt (für Orte außerhalb des Stadtrasters wie Flughafen und Basis). */
export type Pt = Cell | { x: number; z: number };
export type Objective =
  | ({ type: 'goto'; radius: number; text: string; /** nur gültig, wenn man gerade fliegt */ flying?: boolean; /** nur gültig, wenn man gerade ein Boot fährt */ boat?: boolean } & Pt)
  | ({ type: 'enter'; kind: string; text: string } & Pt)
  | { type: 'fly'; text: string }
  | { type: 'altitude'; min: number; text: string }
  | ({ type: 'steal'; tag: string; spec: 'sport' | 'sedan' | 'van'; text: string; heat?: number } & Cell)
  | ({ type: 'deliver'; tag: string; radius: number; text: string; timeLimit?: number } & Pt)
  | { type: 'escape'; text: string; heat: number }
  | ({ type: 'destroy'; tag: string; spec: 'sport' | 'sedan' | 'van'; text: string } & Cell);

export interface Chapter {
  id: string;
  title: string;
  start: Pt;
  intro: Line[];
  objectives: Objective[];
  outro: Line[];
  reward: number;
}

/** Befehle der Story-Engine an das Spiel. */
export type Cmd =
  | { cmd: 'say'; lines: Line[] }
  | { cmd: 'spawn'; tag: string; spec: 'sport' | 'sedan' | 'van'; x: number; z: number }
  | { cmd: 'despawn'; tag: string }
  | { cmd: 'release'; tag: string }
  | { cmd: 'heat'; amount: number }
  | { cmd: 'money'; amount: number }
  | { cmd: 'banner'; text: string };

export interface StoryCtx {
  px: number; pz: number;
  drivingTag: string | null;
  stars: number;
  wrecked: (tag: string) => boolean;
  tagPos: (tag: string) => { x: number; z: number } | null;
  dialogueActive: boolean;
  /** Art des Ladens, in dem der Spieler gerade steht (null = draußen). */
  interiorKind?: string | null;
  /** Sitzt der Spieler gerade in einem Flugzeug oder Hubschrauber, und wie hoch über dem Boden. */
  flying?: boolean;
  /** Sitzt der Spieler gerade in einem Boot. */
  boating?: boolean;
  altitude?: number;
}

export const cellPos = (c: Pt): { x: number; z: number } => ('x' in c ? { x: c.x, z: c.z } : intersectionCenter(c.ci, c.cj));
export const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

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
const doorOf = (id: string) => propertyPos(id).door;

/** Nebenmissionen: wiederholbar, jede Runde mit 25 % mehr Belohnung. Eigene Fahrzeug-Tags (side-...). */
export const SIDE_CHAPTERS: Chapter[] = [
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
      { type: 'enter', kind: 'home', x: doorOf('home').x, z: doorOf('home').z, text: 'Dein Zuhause betreten (grüner Mast)' },
    ],
    outro: [{ who: 'Vinnie', text: 'Er war begeistert. Wer ein Zuhause hat, kann auch ein zweites kaufen.' }],
  },
  {
    id: 'umzug', title: 'Auftrag 11: Umzugswagen', start: { ci: 2, cj: 3 }, reward: 2200,
    intro: [{ who: 'Vinnie', text: 'Eine Kundin zieht in die Villa im Parkviertel. Der Lieferwagen muss in 200 Sekunden vor der Tür stehen.' }],
    objectives: [
      { type: 'steal', tag: 'side-van3', spec: 'van', ci: 2, cj: 4, text: 'In den Lieferwagen steigen' },
      { type: 'deliver', tag: 'side-van3', x: doorOf('villa').x + 2, z: doorOf('villa').z, radius: 12, text: 'Den Wagen zur Villa im Parkviertel bringen', timeLimit: 200 },
    ],
    outro: [{ who: 'Vinnie', text: 'Kein Kratzer am Sofa. Die Kundin zahlt gut.' }],
  },
  {
    id: 'einweihung', title: 'Auftrag 12: Einweihungsfeier', start: { ci: -2, cj: 2 }, reward: 2600,
    intro: [{ who: 'Vinnie', text: 'Im Penthouse steigt eine Party, und der Gastgeber braucht einen Sportwagen vor der Tür. Beeil dich.' }],
    objectives: [
      { type: 'steal', tag: 'side-sport3', spec: 'sport', ci: -2, cj: 3, text: 'In den Sportwagen steigen', heat: 1 },
      { type: 'deliver', tag: 'side-sport3', x: doorOf('penthouse').x + 2, z: doorOf('penthouse').z, radius: 12, text: 'Den Wagen zum Penthouse bringen', timeLimit: 130 },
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
];

type Phase = 'offer' | 'intro' | 'play' | 'outro' | 'done';

export class StoryRunner {
  phase: Phase = 'offer';
  /** Anzahl abgeschlossener Kapitel. */
  index: number;
  private obj = 0;
  private waiting = false;
  private entered = false;
  private armed = 0;
  private timeLeft = 0;
  private tags = new Set<string>();
  /** Aktuelles Ziel für Marker und HUD. */
  mark: { x: number; z: number; radius: number; text: string } | null = null;

  /** Anzahl vollständiger Durchläufe (nur bei loop = true). */
  rounds = 0;

  constructor(index = 0, private chapters: Chapter[] = CHAPTERS, private loop = false) {
    if (loop) { this.rounds = Math.floor(index / chapters.length); index = index % chapters.length; }
    this.index = Math.min(index, chapters.length);
    if (this.index >= chapters.length) this.phase = 'done';
  }

  /** Fortschritt für den Spielstand (bei loop inkl. Durchläufe). */
  get progress() { return this.rounds * this.chapters.length + this.index; }
  /** Wiederholte Durchläufe zahlen mehr, aber höchstens das Doppelte (sonst wächst das Geld ohne Grenze). */
  private get mult() { return 1 + 0.25 * Math.min(this.rounds, 4); }

  get chapter(): Chapter | null { return this.index < this.chapters.length ? this.chapters[this.index] : null; }
  get time() { return this.timeLeft; }
  get hasTimer() { return this.phase === 'play' && this.timeLeft > 0; }

  /** Bei Misserfolg Fahrzeuge entfernen, bei Erfolg nur freigeben (der Spieler sitzt evtl. noch drin). */
  private cleanup(keep = false): Cmd[] {
    const out: Cmd[] = [...this.tags].map((tag) => ({ cmd: keep ? 'release' as const : 'despawn' as const, tag }));
    this.tags.clear();
    return out;
  }

  /** Mission abbrechen: Fahrzeuge entfernen, Kapitel von vorn anbieten. */
  fail(): Cmd[] {
    if (this.phase !== 'play' && this.phase !== 'intro') return [];
    this.phase = 'offer';
    this.obj = 0; this.entered = false; this.waiting = false; this.timeLeft = 0;
    return [...this.cleanup(), { cmd: 'banner', text: 'KAPITEL GESCHEITERT' }];
  }

  update(dt: number, c: StoryCtx): Cmd[] {
    const ch = this.chapter;
    this.mark = null;
    if (!ch) return [];
    const out: Cmd[] = [];

    if (this.phase === 'offer') {
      const s = cellPos(ch.start);
      this.mark = { x: s.x, z: s.z, radius: 4, text: ch.title };
      if (dist(c.px, c.pz, s.x, s.z) < 4 && !c.dialogueActive) {
        this.phase = 'intro';
        this.waiting = true;
        out.push({ cmd: 'say', lines: ch.intro });
      }
      return out;
    }

    if (this.phase === 'intro' || this.phase === 'outro') {
      if (this.waiting && !c.dialogueActive) {
        this.waiting = false;
        if (this.phase === 'intro') { this.phase = 'play'; this.obj = 0; this.entered = false; }
        else {
          const pay = Math.round(ch.reward * this.mult);
          out.push({ cmd: 'money', amount: pay }, { cmd: 'banner', text: `${ch.title.split(':')[0].toUpperCase()} ABGESCHLOSSEN  +$${pay}` });
          out.push(...this.cleanup(true));
          this.index++;
          if (this.loop && this.index >= this.chapters.length) { this.index = 0; this.rounds++; }
          this.phase = this.index >= this.chapters.length ? 'done' : 'offer';
          this.timeLeft = 0;
        }
      }
      return out;
    }

    if (this.phase !== 'play') return out;
    const o = ch.objectives[this.obj];
    const next = () => { this.obj++; this.entered = false; this.timeLeft = 0; };

    if (!this.entered) {
      this.entered = true;
      this.armed = 0;
      if (o.type === 'steal' || o.type === 'destroy') {
        const p = cellPos(o);
        this.tags.add(o.tag);
        out.push({ cmd: 'spawn', tag: o.tag, spec: o.spec, x: p.x, z: p.z });
      } else if (o.type === 'escape') { if (o.heat > 0) out.push({ cmd: 'heat', amount: o.heat }); }
      else if (o.type === 'deliver' && o.timeLimit) this.timeLeft = o.timeLimit;
    }

    if ((o.type === 'steal' || o.type === 'deliver') && c.wrecked(o.tag)) {
      return [...out, ...this.fail()];
    }
    if (this.timeLeft > 0) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return [...out, ...this.fail()];
    }

    if (o.type === 'goto') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: o.radius, text: o.text };
      if (dist(c.px, c.pz, p.x, p.z) < o.radius && (!o.flying || c.flying) && (!o.boat || c.boating)) next();
    } else if (o.type === 'enter') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: 3, text: o.text };
      if (c.interiorKind === o.kind) next();
    } else if (o.type === 'fly') {
      if (c.flying) next();
    } else if (o.type === 'altitude') {
      if (c.flying && (c.altitude ?? 0) >= o.min) next();
    } else if (o.type === 'steal') {
      const pos = c.tagPos(o.tag) ?? cellPos(o);
      this.mark = { x: pos.x, z: pos.z, radius: 4, text: o.text };
      if (c.drivingTag === o.tag) { if (o.heat) out.push({ cmd: 'heat', amount: o.heat }); next(); }
    } else if (o.type === 'deliver') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: o.radius, text: o.text };
      if (c.drivingTag === o.tag && dist(c.px, c.pz, p.x, p.z) < o.radius) next();
    } else if (o.type === 'escape') {
      this.armed += dt;
      this.mark = null;
      if (c.stars === 0 && this.armed > 1.5) next();
    } else if (o.type === 'destroy') {
      const pos = c.tagPos(o.tag) ?? cellPos(o);
      this.mark = { x: pos.x, z: pos.z, radius: 4, text: o.text };
      if (c.wrecked(o.tag)) next();
    }

    if (this.obj >= ch.objectives.length && this.phase === 'play') {
      this.phase = 'outro';
      this.waiting = true;
      out.push({ cmd: 'say', lines: ch.outro });
    }
    return out;
  }

  /** Text des aktuellen Ziels für das HUD. */
  get objectiveText(): string {
    const ch = this.chapter;
    if (!ch) return '';
    if (this.phase === 'offer') return `${ch.title}: zum lila Marker gehen`;
    if (this.phase === 'play') return ch.objectives[this.obj]?.text ?? '';
    return '';
  }
}
