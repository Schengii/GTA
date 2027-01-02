/**
 * Kapitel der Hauptgeschichte, Nebenaufträge und FBI-Aufträge (reine Daten, nachgeladen über `quests.ts`); die Logik
 * (StoryRunner) liegt in `story.ts`, Wachen, Gegner und fahrende Ziele führt `storyActors.ts`. Alle Plätze von Figuren prüft
 * `storyPlaces.test.ts` auf freien Boden.
 */
import type { Chapter, GangMember } from './story';

/** Ab so vielen abgeschlossenen Kapiteln wird der Bankraub frei (wie früher nach dem letzten Kapitel). */
export const HEIST_AFTER = 12;
/** Ab so vielen abgeschlossenen Kapiteln meldet sich das FBI. */
export const FBI_AFTER = 7;

const E = Math.PI / 2, W = -Math.PI / 2;
/** Schrottplatz am Weberweg (Mitte −112/346, Tor nach +z): Wachen beim Schleichen. */
const NEST: readonly GangMember[] = [
  { x: -111, z: 354.5, walk: [{ x: -104, z: 354.5 }, { x: -111, z: 354.5 }], weapon: 'pistol' }, // am Tor
  { x: -119, z: 347.2, walk: [{ x: -106, z: 347.2 }, { x: -119, z: 347.2 }], weapon: 'smg' }, // quer über den Platz
  { x: -104.2, z: 350, walk: [{ x: -104.2, z: 345.6 }, { x: -104.2, z: 351 }], weapon: 'pistol' },
  { x: -109.5, z: 340, walk: [{ x: -105.5, z: 339.6 }, { x: -109.5, z: 340 }], weapon: 'pistol' }, // hinter den Stapeln
  { x: -110.1, z: 344.5, walk: [{ x: -110.1, z: 341.6 }, { x: -110.1, z: 344.5 }], weapon: 'shotgun', when: { choice: 'rico', is: 'fbi' } }, // Rico ist weg: Dante stellt mehr Leute auf
  { x: -103, z: 353.6, walk: [{ x: -106.4, z: 351 }, { x: -103, z: 353.6 }], weapon: 'smg', when: { choice: 'rico', is: 'fbi' } },
];
/** Schrottplatz an der Schlossallee (Mitte 346/−112, Tor nach −z): Hinterhalt. */
const TRAP: readonly GangMember[] = [
  { x: 346, z: -117, weapon: 'pistol' }, { x: 352, z: -115, weapon: 'smg' }, { x: 343, z: -113, weapon: 'shotgun' },
  { x: 348, z: -109, weapon: 'pistol' }, { x: 338, z: -114.5, weapon: 'pistol' },
  { x: 350.5, z: -104, weapon: 'smg', wave: 1 }, { x: 341, z: -104.4, weapon: 'pistol', wave: 1 },
];
/** Strand vor dem Pier: Dantes letzte Leute. Hat Rico geredet, bleibt ein Teil der Verstärkung weg. */
const BEACH: readonly GangMember[] = [
  { x: 980, z: 1057, boss: 'Dante', hp: 420, weapon: 'rifle' },
  { x: 973, z: 1050, weapon: 'pistol' }, { x: 986, z: 1048.5, weapon: 'smg' }, { x: 978, z: 1052, weapon: 'shotgun' }, { x: 965, z: 1053, weapon: 'pistol' },
  { x: 947, z: 1046, weapon: 'smg', wave: 1 }, { x: 944, z: 1050, weapon: 'pistol', wave: 1 },
  { x: 980, z: 1084, weapon: 'shotgun', wave: 2 }, { x: 980, z: 1090, weapon: 'pistol', wave: 2 },
  { x: 1003, z: 1063, weapon: 'smg', wave: 2, when: { choice: 'rico', not: 'laufen' } }, { x: 1006, z: 1066, weapon: 'smg', wave: 2, when: { choice: 'rico', not: 'laufen' } },
];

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
      { who: 'Kai', text: 'Die Maschine hebt ab. Aber der Platz am Fenster war leer: Dante ist nie eingestiegen.' },
      { who: 'Voss', text: 'Dann ist er noch in der Stadt. Und er weiß, dass wir seine Fracht haben.' },
      { who: 'Voss', text: 'Übrigens hat eine gewisse Vera nach dir gefragt. Sie plant etwas Großes und sucht Leute mit ruhiger Hand.' },
    ],
  },
  {
    id: 'schatten', title: 'Kapitel 13: Ein Schatten in der Stadt', start: { ci: 2, cj: 1 }, reward: 3500,
    intro: [
      { who: 'Voss', text: 'Dante schläft jede Nacht woanders. Aber Geld braucht er überall, und das bringt ihm ein Kurier.' },
      { who: 'Kai', text: 'Also folge ich dem Kurier.' },
      { who: 'Voss', text: 'Mit Abstand. Klebst du ihm an der Stoßstange, fährt er in die nächste Tiefgarage. Verlierst du ihn, ist die Nacht vorbei.' },
    ],
    objectives: [
      { type: 'tail', tag: 'kurier1', spec: 'wagon', ci: 2, cj: 3, to: { x: -92, z: 365 }, nav: true, text: 'Dem Kurier im Kombi folgen, ohne aufzufallen' },
      { type: 'photo', x: -111, z: 350.5, dist: 34, group: 'treffen13', text: 'Das Treffen auf dem Schrottplatz fotografieren', say: [{ who: 'Kai', text: 'Er hält am Schrottplatz. Da steht Rico, und der im weißen Anzug … Ein Foto davon ist mehr wert als mein Wort.' }],
        gang: [{ x: -112, z: 350.5, face: E, shirt: 0x2f6a3a }, { x: -110.2, z: 350.5, face: W, boss: 'Dante' }, { x: -114, z: 348.4, face: 0, weapon: 'smg' }, { x: -107.6, z: 348.6, face: 0, weapon: 'smg' }] },
      { type: 'goto', ci: 2, cj: 1, radius: 6, nav: true, text: 'Das Foto zu Voss bringen' },
    ],
    outro: [
      { who: 'Voss', text: 'Weißer Anzug, als wäre nichts gewesen. Er lebt also, und Rico trägt ihm die Tasche.' },
      { who: 'Voss', text: 'Rico ist der Schlüssel. Er war immer schneller als klug.' },
    ],
  },
  {
    id: 'rico', title: 'Kapitel 14: Rico', start: { ci: 2, cj: 1 }, reward: 4000,
    intro: [
      { who: 'Voss', text: 'Rico fährt jeden Mittag seine Runde, roter Ami-Schlitten, viel zu laut. Halt ihn an.' },
      { who: 'Kai', text: 'Und wenn er nicht anhalten will?' },
      { who: 'Voss', text: 'Dann überrede seinen Motor. Aber ich brauche Rico in einem Stück.' },
    ],
    objectives: [
      { type: 'chase', tag: 'rico1', spec: 'muscle', ci: 0, cj: -1, nav: true, text: 'Ricos Wagen stoppen: rammen, einkeilen oder beschießen' },
      { type: 'choice', choice: 'rico', title: 'Rico steht mit erhobenen Händen vor dir', text: 'Er weiß alles über Dantes Leute. Deine Entscheidung wirkt sich auf die nächsten Kapitel aus.',
        say: [{ who: 'Rico', text: 'Schon gut, schon gut! Nicht schießen. Dante hat das Nest am Weberweg, Schrottplatz, hinten links liegt sein Kassenbuch.' }, { who: 'Rico', text: 'Lass mich laufen, und ich sorge dafür, dass ein paar seiner Jungs heute Nacht zu Hause bleiben.' }],
        options: [
          { id: 'laufen', label: 'Laufen lassen', desc: 'Rico hält sein Wort: weniger Wachen im Nest und am Ende weniger Verstärkung für Dante', say: [{ who: 'Rico', text: 'Das vergesse ich dir nicht, Kai. Wenn du mal einen Fahrer brauchst …' }] },
          { id: 'fbi', label: 'Dem FBI übergeben', desc: '3.000 € Belohnung sofort. Dante ist gewarnt und stellt mehr Leute auf', money: 3000, say: [{ who: 'Agentin Kern', text: 'Den suchen wir seit drei Jahren. Die Belohnung ist unterwegs, und ich merke mir Ihren Namen, Kai.' }] },
        ] },
    ],
    outro: [
      { who: 'Voss', text: 'Laufen lassen? Du wirst weich, Kai. Aber gut, ein Mann mit Schulden bei dir ist auch etwas wert.', when: { choice: 'rico', is: 'laufen' } },
      { who: 'Voss', text: 'Dem FBI? Dann weiß Dante spätestens morgen Bescheid. Stell dich auf mehr Besuch ein.', when: { choice: 'rico', is: 'fbi' } },
      { who: 'Voss', text: 'Hol das Kassenbuch. Komm zum Weberweg, sobald du so weit bist.' },
    ],
  },
  {
    id: 'nest', title: 'Kapitel 15: Das Nest', start: { x: -69, z: 365 }, reward: 4500,
    intro: [
      { who: 'Voss', text: 'Da drüben, hinter dem blauen Container. Geduckt sehen sie dich erst spät, und hinter den Autostapeln gar nicht.' },
      { who: 'Kai', text: 'Und wenn sie mich doch sehen?' },
      { who: 'Voss', text: 'Dann war es kein Einbruch, sondern ein Überfall. Bezahlt wird beides, das eine nur besser.' },
    ],
    objectives: [
      { type: 'sneak', tag: 'nest', gang: NEST, x: -119, z: 339, radius: 2.2, bonus: 1500, text: 'Ungesehen zum Kassenbuch hinten links auf dem Schrottplatz' },
      { type: 'goto', x: -7, z: 365, radius: 9, nav: true, text: 'Mit dem Kassenbuch verschwinden' },
    ],
    outro: [
      { who: 'Kai', text: 'Seitenweise Namen. Polizisten, Beamte, und hier: „Pier, Freitag, ein Boot, vier Koffer“.' },
      { who: 'Voss', text: 'Er setzt sich ab. Aber die Hälfte seiner Leute hat seit Wochen kein Geld gesehen. Mit denen kann man reden.' },
    ],
  },
  {
    id: 'geleit', title: 'Kapitel 16: Freies Geleit', start: { ci: 2, cj: 1 }, reward: 5500,
    intro: [
      { who: 'Voss', text: 'Dantes Leute an der Schlossallee wollen die Seite wechseln. Sie reden nur mit mir persönlich.' },
      { who: 'Kai', text: 'Das riecht nach einer Falle.' },
      { who: 'Voss', text: 'Darum fährst du hinter mir. Bleib dicht dran, und halt mir jeden vom Hals, der zu nahe kommt.' },
    ],
    objectives: [
      { type: 'escort', tag: 'geleit1', spec: 'limo', ci: 0, cj: 2, to: { x: 322, z: -131 }, raiders: 3, nav: true, text: 'Voss\' Limousine zum Treffen begleiten' },
      { type: 'fight', tag: 'posten', gang: TRAP, x: 346, z: -114, text: 'Den Hinterhalt auf dem Schrottplatz ausschalten', say: [{ who: 'Voss', text: 'Das sind keine Überläufer, die haben die Waffen schon in der Hand. Kai, räum den Platz!' }] },
      { type: 'goto', ci: 2, cj: 1, radius: 6, nav: true, text: 'Zurück zu Voss\' Bar' },
    ],
    outro: [
      { who: 'Voss', text: 'Du hattest recht, und ich bin alt genug, das zuzugeben. Zwei Kugeln in der Tür, keine in mir.' },
      { who: 'Kai', text: 'Freitag ist heute.' },
      { who: 'Voss', text: 'Dann wird es Zeit, dass jemand Dante am Pier verabschiedet.' },
    ],
  },
  {
    id: 'dante', title: 'Kapitel 17: Dante', start: { ci: 2, cj: 1 }, reward: 12000,
    intro: [
      { who: 'Voss', text: 'Das Boot liegt am Ende des Piers. Dante lässt sich Zeit, er glaubt, wir säßen noch in der Schlossallee fest.' },
      { who: 'Voss', text: 'Nimm eine Weste mit, und genug Munition. Was danach mit ihm passiert, entscheidest du.' },
      { who: 'Kai', text: 'Ich melde mich, wenn es vorbei ist.' },
    ],
    objectives: [
      { type: 'goto', x: 980, z: 985, radius: 14, nav: true, text: 'Zum Strand am Pier fahren' },
      { type: 'fight', tag: 'dante', gang: BEACH, x: 980, z: 1055, text: 'Dante und seine Leute stellen',
        cars: [{ spec: 'limo', x: 976, z: 1046.5, h: 1.35, color: 0xe9e4d8 }, { spec: 'suv', x: 987, z: 1044, h: 2.2, color: 0x16171a }, { spec: 'suv', x: 965.5, z: 1048.5, h: 0.9, color: 0x16171a }],
        say: [{ who: 'Dante', text: 'Der kleine Fahrer. Ich habe dir Autos hingestellt, die Polizei geschickt, und du kommst immer noch zu Fuß bis an den Strand.' }, { who: 'Kai', text: 'Endstation, Dante.' }, { who: 'Dante', text: 'Für einen von uns.' }] },
      { type: 'choice', choice: 'dante', title: 'Dante kniet im Sand', text: 'Hinter ihm wartet das Boot mit vier Koffern. Was geschieht mit ihm? Die Folgen bleiben.',
        say: [{ who: 'Dante', text: 'Genug. Ich habe verloren. Im Boot liegt mehr Geld, als du in zehn Jahren verdienst. Lass uns reden, Kai.' }],
        options: [
          { id: 'fbi', label: 'Dem FBI übergeben', desc: '8.000 € Belohnung. Das FBI legt ein gutes Wort ein: Fahndungen klingen dauerhaft schneller ab', money: 8000, say: [{ who: 'Agentin Kern', text: 'Dante in Handschellen. Ab heute schaut mein Büro bei Ihnen manchmal weg, Kai. Übertreiben Sie es nicht.' }] },
          { id: 'geld', label: 'Koffer nehmen, Dante laufen lassen', desc: '25.000 € sofort. Dante setzt dafür ein Kopfgeld von 10.000 € auf dich aus', money: 25000, bounty: 10000, say: [{ who: 'Dante', text: 'Ein Geschäftsmann! Genieß das Geld, solange du kannst. Ich kenne Leute, die dich gern besuchen.' }] },
          { id: 'voss', label: 'Voss überlassen', desc: '4.000 € Anteil. Voss dankt es dir: Waffen und Munition kosten dauerhaft 25 % weniger', money: 4000, say: [{ who: 'Voss', text: 'Meine Leute holen ihn ab. Frag nicht, wohin. Und im Waffenladen kennst du ab heute den Besitzer: mich.' }] },
        ] },
      { type: 'escape', heat: 5, radio: 'SCHÜSSE AM STRAND GEMELDET', text: 'Die Polizei abschütteln' },
      { type: 'goto', x: 980, z: 1140, radius: 5, nav: true, text: 'Zum Ende des Piers gehen' },
    ],
    outro: [
      { who: 'Kai', text: 'Neu in der Stadt, hat Voss damals gesagt. Kommt mir vor wie ein anderes Leben.' },
      { who: 'Erzähler', text: 'Dante sitzt in einer Zelle mit Meerblick, den er nicht sehen kann. Auf Kais Akte steht seitdem: „hilfreich, bitte nicht stören“.', when: { choice: 'dante', is: 'fbi' } },
      { who: 'Erzähler', text: 'Dante schickt jedes Jahr eine Postkarte, immer ohne Absender. Die vier Koffer waren schwerer als gedacht, und Kai schläft seitdem mit einem offenen Auge.', when: { choice: 'dante', is: 'geld' } },
      { who: 'Erzähler', text: 'Von Dante hat niemand mehr gehört, und niemand hat gefragt. Voss hat an diesem Abend die ganze Bar eingeladen.', when: { choice: 'dante', is: 'voss' } },
      { who: 'Erzähler', text: 'Und Rico? Der fährt wieder seine Mittagsrunde, etwas leiser als früher.', when: { choice: 'rico', is: 'laufen' } },
      { who: 'Erzähler', text: 'ENDE. Die Stadt gehört jetzt dir: Nebenaufträge, das FBI und Veras Pläne warten weiter.' },
    ],
  },
];

/** Vor dem FBI-Hauptquartier (Vorplatz) und sein Haupteingang (`world/fbiHq.ts`). */
const FBI_START = { x: -100, z: -149 }, FBI_DOOR = { x: -100, z: -165.8 };
/**
 * Aufträge des FBI (ab Kapitel `FBI_AFTER`, wiederholbar wie die Nebenaufträge). Sie beginnen nur ohne Fahndung (`clean`); der erste bringt den
 * Ausweis für den Aufzug (`FBI_PASS` in `gameplay/floors.ts`). Tags `fbi-…`.
 */
export const fbiChapters = (): Chapter[] => [
  {
    id: 'fbi-observation', title: 'FBI 1: Observation', start: FBI_START, reward: 2500, clean: true,
    intro: [
      { who: 'Agentin Kern', text: 'Kai. Ihre Akte ist dicker als unser Telefonbuch. Ich biete Ihnen einen Handel an: Sie arbeiten für mich, und die Akte bleibt zu.' },
      { who: 'Kai', text: 'Und wenn ich ablehne?' },
      { who: 'Agentin Kern', text: 'Dann klopfen wir heute Abend. Folgen Sie der Limousine dieses Herrn, und machen Sie ein Bild von seinem Treffen.' },
    ],
    objectives: [
      { type: 'tail', tag: 'fbi-ziel1', spec: 'sedan', ci: 2, cj: -1, to: { x: -12, z: -255 }, nav: true, text: 'Der Limousine des Verdächtigen unauffällig folgen' },
      { type: 'photo', x: -25.6, z: -266.5, dist: 34, group: 'fbi-treffen', text: 'Die Übergabe auf der Baustelle fotografieren',
        gang: [{ x: -26.6, z: -266.5, face: E, shirt: 0x7a5a3a }, { x: -24.8, z: -266.5, face: W, shirt: 0x3a3f52 }, { x: -22.2, z: -267.4, face: 0, weapon: 'smg' }] },
      { type: 'enter', kind: 'fbi', ...FBI_DOOR, nav: true, text: 'Die Bilder ins FBI-Hauptquartier bringen' },
    ],
    outro: [
      { who: 'Agentin Kern', text: 'Scharf, gut belichtet, und niemand hat Sie bemerkt. Hier ist ein Besucherausweis, damit fährt der Aufzug auch für Sie.' },
    ],
  },
  {
    id: 'fbi-zugriff', title: 'FBI 2: Zugriff', start: FBI_START, reward: 3500, clean: true,
    intro: [{ who: 'Agentin Kern', text: 'Der Mann auf Ihrem Foto will heute die Stadt verlassen. Die Besprechung läuft schon, dritter Stock. Der Aufzug ist rechts.' }],
    objectives: [
      { type: 'enter', kind: 'fbi2', ...FBI_DOOR, text: 'Mit dem Aufzug zur Einsatzbesprechung im 3. Stock fahren' },
      { type: 'chase', tag: 'fbi-ziel2', spec: 'sport', ci: 1, cj: -2, nav: true, text: 'Den fliehenden Sportwagen stoppen', say: [{ who: 'Agent', text: 'Er sitzt in einem Sportwagen, ein paar Straßen östlich von hier. Halten Sie ihn auf, wir nehmen ihn fest.' }] },
    ],
    outro: [{ who: 'Agentin Kern', text: 'Sauber gestoppt. Unsere Leute sind in einer Minute da. Der Sachschaden geht diesmal auf uns.' }],
  },
  {
    id: 'fbi-beweis', title: 'FBI 3: Beweismittel', start: FBI_START, reward: 4500, clean: true,
    intro: [
      { who: 'Agentin Kern', text: 'Eine Festplatte fehlt in der Asservatenkammer. Jemand aus dem Haus hat sie verkauft.' },
      { who: 'Agentin Kern', text: 'Sehen Sie im Untergeschoss nach, wer zuletzt unterschrieben hat. Und dann holen Sie das Ding zurück, bevor es kopiert ist.' },
    ],
    objectives: [
      { type: 'enter', kind: 'fbi3', ...FBI_DOOR, text: 'Mit dem Aufzug in die Asservatenkammer im Untergeschoss fahren' },
      { type: 'hold', kind: 'fbi3', ...FBI_DOOR, seconds: 8, text: 'Das Ausgabebuch durchsehen' },
      { type: 'sneak', tag: 'fbi-bau', x: 129, z: 339, radius: 2.2, bonus: 1200, nav: true, text: 'Die Festplatte von der Baustelle am Weberweg holen', say: [{ who: 'Kai', text: 'Letzte Unterschrift: „Brandner, Baustelle Weberweg“. Hinten links, unter dem Rohbau.' }],
        gang: [
          { x: 135, z: 354.4, walk: [{ x: 143, z: 354.4 }, { x: 135, z: 354.4 }], weapon: 'pistol' }, { x: 134.5, z: 345, walk: [{ x: 143, z: 345 }, { x: 134.5, z: 345 }], weapon: 'smg' },
          { x: 143, z: 339, walk: [{ x: 137, z: 339 }, { x: 143, z: 339 }], weapon: 'pistol' }, { x: 143.6, z: 349, face: W, weapon: 'pistol' },
        ] },
      { type: 'enter', kind: 'fbi', ...FBI_DOOR, nav: true, text: 'Die Festplatte ins Hauptquartier bringen' },
    ],
    outro: [{ who: 'Agentin Kern', text: 'Unversehrt. Und Herr Brandner räumt gerade seinen Schreibtisch. Sie werden mir langsam unheimlich, Kai.' }],
  },
  {
    id: 'fbi-zeuge', title: 'FBI 4: Kronzeuge', start: FBI_START, reward: 5500, clean: true,
    intro: [
      { who: 'Agentin Kern', text: 'Unser Kronzeuge zieht um, in ein sicheres Haus am südlichen Stadtrand. Nur drei Leute kennen die Strecke.' },
      { who: 'Kai', text: 'Und einer davon hat geplaudert.' },
      { who: 'Agentin Kern', text: 'Davon gehe ich aus. Fahren Sie hinterher und halten Sie den Wagen am Leben.' },
    ],
    objectives: [{ type: 'escort', tag: 'fbi-zeuge', spec: 'suv', ci: -1, cj: -3, to: { ci: 3, cj: 4 }, raiders: 4, nav: true, text: 'Den Wagen des Kronzeugen zum sicheren Haus begleiten' }],
    outro: [{ who: 'Agentin Kern', text: 'Er ist blass, aber er redet. Und der erste Name, den er nennt, ist Salko.' }],
  },
  {
    id: 'fbi-razzia', title: 'FBI 5: Razzia', start: FBI_START, reward: 8000, clean: true,
    intro: [
      { who: 'Agentin Kern', text: 'Salko verkauft Waffen aus einem Rohbau an der Domgasse. Das Einsatzkommando steht im Stau, also gehen Sie vor.' },
      { who: 'Agentin Kern', text: 'Ich will ihn lebend. Wenn er aufgibt, geben die anderen auch auf.' },
    ],
    objectives: [
      { type: 'fight', tag: 'fbi-razzia', x: 160, z: -297, nav: true, text: 'Salkos Waffenlager stürmen',
        gang: [
          { x: 160, z: -304.4, boss: 'Salko', hp: 320, weapon: 'smg', shirt: 0x5a2d2d }, { x: 160.5, z: -290, weapon: 'pistol' }, { x: 166.5, z: -298, weapon: 'smg' }, { x: 153, z: -298, weapon: 'shotgun' }, { x: 160, z: -299.5, weapon: 'pistol' },
          { x: 167, z: -304, weapon: 'smg', wave: 1 }, { x: 152.6, z: -304, weapon: 'pistol', wave: 1 }, { x: 168, z: -289.6, weapon: 'pistol', wave: 2 }, { x: 158, z: -289.4, weapon: 'shotgun', wave: 2 },
        ] },
      { type: 'enter', kind: 'fbi2', ...FBI_DOOR, nav: true, text: 'Im 3. Stock des Hauptquartiers Bericht erstatten' },
    ],
    outro: [{ who: 'Agentin Kern', text: 'Salko sitzt, das Lager ist leer. Ihre Akte ist jetzt so dünn, dass sie durch den Türschlitz passt. Bis zum nächsten Mal, Kai.' }],
  },
];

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
  {
    id: 'postkarten', title: 'Auftrag 18: Postkarten', start: { ci: 1, cj: 2 }, reward: 1800,
    intro: [{ who: 'Vinnie', text: 'Ein Verlag sucht drei Bilder für seine Postkarten: Fernsehturm, Riesenrad, Leuchtturm. Stell dich hin, schau hin, drück ab.' }],
    objectives: [
      { type: 'photo', x: 86, z: 24, dist: 90, nav: true, text: 'Den Fernsehturm in der Innenstadt fotografieren' },
      { type: 'photo', x: 1014, z: 1040, dist: 80, nav: true, text: 'Das Riesenrad am Strand fotografieren' },
      { type: 'photo', x: 1076, z: 1140, dist: 110, text: 'Den Leuchtturm fotografieren' },
    ],
    outro: [{ who: 'Vinnie', text: 'Der Verlag ist begeistert. Auf dem einen Bild ist sogar dein Schatten drauf, das macht es echt.' }],
  },
  {
    id: 'zweirad', title: 'Auftrag 19: Zwei Räder', start: { ci: -4, cj: 0 }, reward: 1700,
    intro: [{ who: 'Vinnie', text: 'Ein Sammler wartet auf ein Motorrad, und der Vorbesitzer weiß noch nichts davon. In 90 Sekunden ist der Sammler weg.' }],
    objectives: [
      { type: 'steal', tag: 'side-bike1', spec: 'bike', ci: -3, cj: 0, text: 'Auf das Motorrad steigen', heat: 2 },
      { type: 'deliver', tag: 'side-bike1', ci: 3, cj: -4, radius: 8, text: 'Das Motorrad zum Sammler bringen', timeLimit: 90 },
    ],
    outro: [{ who: 'Sammler', text: 'Der Motor ist ja noch heiß. Sehr heiß. Ich frage lieber nicht.' }],
  },
  {
    id: 'schwertransport', title: 'Auftrag 20: Schwere Fracht', start: { ci: 4, cj: 2 }, reward: 2100,
    intro: [{ who: 'Vinnie', text: 'Neun Meter Lastwagen, voll mit Altmetall, das nicht jeder sehen soll. Der Schrottplatz an der Schlossallee macht in vier Minuten zu.' }],
    objectives: [
      { type: 'steal', tag: 'side-truck1', spec: 'truck', ci: 4, cj: 3, text: 'In den LKW steigen' },
      { type: 'deliver', tag: 'side-truck1', x: 346, z: -131, radius: 11, text: 'Den LKW zum Schrottplatz an der Schlossallee fahren', timeLimit: 240, nav: true },
    ],
    outro: [{ who: 'Vinnie', text: 'Niemand hat gefragt, was unter der Plane war. Gute Antwort auf eine nicht gestellte Frage.' }],
  },
  {
    id: 'linie', title: 'Auftrag 21: Linie außer Dienst', start: { ci: -1, cj: 2 }, reward: 2500,
    intro: [{ who: 'Vinnie', text: 'Ein Kunde braucht einen Linienbus als Filmkulisse. Die Verkehrsbetriebe wissen es noch nicht. Unauffällig wird das nicht.' }],
    objectives: [
      { type: 'steal', tag: 'side-bus1', spec: 'bus', ci: -1, cj: 3, text: 'In den Linienbus steigen', heat: 4 },
      { type: 'escape', heat: 0, text: 'Mit dem Bus die Polizei abschütteln' },
      { type: 'deliver', tag: 'side-bus1', x: -112, z: 365, radius: 12, text: 'Den Bus zum Schrottplatz am Weberweg bringen', nav: true },
    ],
    outro: [{ who: 'Vinnie', text: 'Der Regisseur ist verliebt. Drei Fahrgäste saßen noch drin, die spielen jetzt mit.' }],
  },
  {
    id: 'schuldner', title: 'Auftrag 22: Der Schuldner', start: { ci: 3, cj: -1 }, reward: 2200,
    intro: [{ who: 'Vinnie', text: 'Ein gewisser Herr Pohl schuldet mir Geld und fährt neuerdings Cabrio. Finde den Zusammenhang und halt ihn an.' }],
    objectives: [
      { type: 'chase', tag: 'side-cabrio1', spec: 'cabrio', ci: 3, cj: -3, text: 'Das Cabrio des Schuldners stoppen' },
      { type: 'choice', choice: 'pohl', title: 'Herr Pohl hebt die Hände', text: 'Er hat das Geld nicht dabei, nur eine goldene Uhr.', say: [{ who: 'Pohl', text: 'Bitte! Nächste Woche habe ich alles. Meine Frau weiß nicht einmal, dass wir ein Cabrio haben.' }],
        options: [
          { id: 'uhr', label: 'Die Uhr nehmen', desc: '1.200 € extra, aber Pohl ruft die Polizei', money: 1200, heat: 3, say: [{ who: 'Pohl', text: 'Das melde ich! Das melde ich alles!' }] },
          { id: 'frist', label: 'Eine Woche Frist geben', desc: 'kein Geld extra, kein Ärger', say: [{ who: 'Pohl', text: 'Danke. Wirklich, danke. Vinnie bekommt jeden Cent.' }] },
        ] },
      { type: 'escape', heat: 0, text: 'Pohl hat angerufen: die Polizei abschütteln', when: { choice: 'pohl', is: 'uhr' } },
    ],
    outro: [
      { who: 'Vinnie', text: 'Eine goldene Uhr? Die ist falsch, Kai. Aber der Gedanke zählt.', when: { choice: 'pohl', is: 'uhr' } },
      { who: 'Vinnie', text: 'Eine Woche Frist, sagt er. Und weißt du was? Er hat heute Morgen bezahlt. Mit Zinsen.', when: { choice: 'pohl', not: 'uhr' } },
    ],
  },
  {
    id: 'geldbote', title: 'Auftrag 23: Geldbote', start: { ci: -4, cj: 1 }, reward: 2900,
    intro: [{ who: 'Vinnie', text: 'Meine Wocheneinnahmen fahren heute im Lieferwagen durch die Stadt, und drei Leute zu viel wissen davon. Bleib bei ihm.' }],
    objectives: [{ type: 'escort', tag: 'side-van4', spec: 'van', ci: -4, cj: 2, to: { ci: 4, cj: 1 }, raiders: 3, text: 'Den Lieferwagen mit den Einnahmen beschützen' }],
    outro: [{ who: 'Vinnie', text: 'Alles da, bis auf ein paar Scheiben. Glas ist billiger als Geld.' }],
  },
  {
    id: 'nachtschicht', title: 'Auftrag 24: Nachtschicht', start: { ci: 4, cj: 0 }, reward: 2500,
    intro: [{ who: 'Vinnie', text: 'Auf der Baustelle Am Markt liegt ein Bauplan, den der Bauherr nicht zeigen will. Hinten links, unter dem Rohbau. Die Wachleute sind keine Maurer.' }],
    objectives: [
      { type: 'sneak', tag: 'side-bau', x: 339, z: 91, radius: 2.2, bonus: 900, nav: true, text: 'Ungesehen zum Bauplan hinten links auf der Baustelle',
        gang: [
          { x: 345, z: 106.4, walk: [{ x: 353, z: 106.4 }, { x: 345, z: 106.4 }], weapon: 'pistol' }, { x: 344.5, z: 97, walk: [{ x: 353, z: 97 }, { x: 344.5, z: 97 }], weapon: 'pistol' },
          { x: 353, z: 91.2, walk: [{ x: 347, z: 91.2 }, { x: 353, z: 91.2 }], weapon: 'smg' },
        ] },
      { type: 'goto', ci: 4, cj: 2, radius: 9, nav: true, text: 'Mit dem Bauplan verschwinden' },
    ],
    outro: [{ who: 'Vinnie', text: 'Vier Stockwerke geplant, sechs bezahlt. Dieser Plan wird den Bauherrn noch teuer.' }],
  },
  {
    id: 'sperrmuell', title: 'Auftrag 25: Sperrmüll', start: { ci: -2, cj: -4 }, reward: 1900,
    intro: [{ who: 'Vinnie', text: 'Im Müllwagen an der nächsten Ecke steckt etwas, das nie auf der Deponie ankommen darf. Der Wagen ist zäh, bring etwas Schweres mit.' }],
    objectives: [
      { type: 'destroy', tag: 'side-garbage1', spec: 'garbage', ci: -3, cj: -5, text: 'Den Müllwagen zerstören' },
      { type: 'escape', heat: 3, text: 'Die Polizei abschütteln' },
    ],
    outro: [{ who: 'Vinnie', text: 'Man riecht es bis hierher. Das Problem ist gelöst, der Geruch bleibt.' }],
  },
];
