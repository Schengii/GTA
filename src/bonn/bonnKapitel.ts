/**
 * Bonner Missionsreihe (reine Daten, nachgeladen über `gameplay/quests.ts`): acht Kapitel an echten Orten der Stadt, gespielt von der Story-Engine
 * (`gameplay/story.ts`). Alle Personen, Firmen und Vorgänge sind erfunden. Ob die Plätze frei und die Wege fahrbar sind, prüft `bonnKapitel.test.ts`.
 */
import type { Chapter, GangMember } from '../gameplay/story';

const O = Math.PI / 2;
/** Falks Leute im Hofgarten (Fotoziel). */
const WIESE: readonly GangMember[] = [{ x: -9790, z: -115, face: 1.6 }, { x: -9788, z: -114.6, face: -1.6, shirt: 0x8a8f96 }, { x: -9789.2, z: -113.2, face: 2.9 }, { x: -9791.2, z: -113.6, face: 2 }];
/** Übergabe vor dem Museum Koenig (Fotoziel). */
const TREFFEN: readonly GangMember[] = [{ x: -9214.5, z: 1085.5, face: 1.2 }, { x: -9212.6, z: 1084.8, face: -1.9, shirt: 0xd8d2c4 }, { x: -9213.9, z: 1083.6, face: 0.2 }];
/** Wachen im Botanischen Garten rund um die Bank mit der Tasche. */
const GARTEN: readonly GangMember[] = [
  { x: -10618, z: 866, walk: [{ x: -10618, z: 880 }, { x: -10618, z: 866 }], weapon: 'pistol' }, { x: -10602, z: 871, walk: [{ x: -10591, z: 871 }, { x: -10602, z: 871 }], weapon: 'smg' },
  { x: -10610, z: 884, walk: [{ x: -10597, z: 884 }, { x: -10610, z: 884 }], weapon: 'pistol' }, { x: -10625, z: 857, walk: [{ x: -10611, z: 857 }, { x: -10625, z: 857 }], weapon: 'pistol' }, { x: -10609, z: 876, face: 2.4, weapon: 'shotgun' },
];
/** Wiese am Bonner Bogen: Brockmann und Falks letzte Leute. Hat das BKA die Akten, hält es einen Teil der Verstärkung auf. */
const BOGEN: readonly GangMember[] = [
  { x: -6447, z: 1703, boss: 'Brockmann', hp: 440, weapon: 'rifle', shirt: 0x2b2d33 },
  { x: -6455, z: 1698, weapon: 'pistol' }, { x: -6442, z: 1700, weapon: 'smg' }, { x: -6451, z: 1704, weapon: 'shotgun' }, { x: -6460, z: 1694, weapon: 'pistol' },
  { x: -6428, z: 1694, weapon: 'smg', wave: 1 }, { x: -6426, z: 1698, weapon: 'pistol', wave: 1 },
  { x: -6466, z: 1688, weapon: 'shotgun', wave: 2 }, { x: -6468, z: 1692, weapon: 'pistol', wave: 2 },
  { x: -6432, z: 1704, weapon: 'smg', wave: 2, when: { choice: 'akten', not: 'bka' } }, { x: -6430, z: 1700, weapon: 'rifle', wave: 2, when: { choice: 'akten', not: 'bka' } },
];

export const BONN_KAPITEL: readonly Chapter[] = [
  {
    id: 'bonn-ankunft', title: 'Bonn 1: Endstation Hauptbahnhof', start: { x: -10130, z: -73 }, reward: 500,
    intro: [
      { who: 'Merle', text: 'Kai? Merle Hansen, freie Reporterin. Sie haben geschrieben, dass Sie schnell fahren und wenig fragen.' },
      { who: 'Kai', text: 'Das mit dem Fragen stimmt nicht ganz. Worum geht es?' },
      { who: 'Merle', text: 'Um Conrad Falk. Er berät halb Bonn und erpresst die andere Hälfte, mit Akten, die es gar nicht geben dürfte. Seine Leute kennen mein Gesicht, Ihres nicht.' },
      { who: 'Merle', text: 'Gehen Sie über den Markt, da fällt niemand auf. Im Hofgarten treffen sie sich gleich.' },
    ],
    objectives: [
      { type: 'goto', x: -9905, z: -404, radius: 7, text: 'Zu Fuß zum Alten Rathaus am Markt' },
      { type: 'photo', x: -9789.5, z: -114, dist: 42, gang: WIESE, group: 'falk-wiese', nav: true, radio: 'Merle: Sie stehen mitten auf der Wiese. Ein Foto genügt.', text: 'Falks Leute im Hofgarten fotografieren' },
      { type: 'goto', x: -9486, z: -262, radius: 5, text: 'Merle im Stadtgarten am Alten Zoll treffen' },
    ],
    outro: [{ who: 'Merle', text: 'Der Große in der Mitte ist Brockmann, Falks Mann fürs Grobe. Wo der hinfährt, liegen die Akten.' }],
  },
  {
    id: 'bonn-wagen', title: 'Bonn 2: Der graue Wagen', start: { x: -9486, z: -262 }, reward: 900,
    intro: [
      { who: 'Merle', text: 'Brockmann steht mit seinem Wagen an der Adenauerallee. Er fährt jeden Tag um diese Zeit los.' },
      { who: 'Kai', text: 'Und ich fahre hinterher.' },
      { who: 'Merle', text: 'Mit Abstand. Merkt er etwas, ist er für Wochen weg.' },
    ],
    objectives: [
      { type: 'tail', tag: 'brockmann', spec: 'wagon', x: -9666, z: -288, to: { x: -9222, z: 1113 }, text: 'Brockmann auf der Adenauerallee beschatten' },
      { type: 'photo', x: -9213.6, z: 1084.7, dist: 40, gang: TREFFEN, group: 'falk-treffen', radio: 'Merle: Er übergibt etwas, vor dem Museum!', text: 'Die Übergabe vor dem Museum Koenig fotografieren' },
    ],
    outro: [{ who: 'Merle', text: 'Eine Aktentasche. Und der Empfänger arbeitet in Poppelsdorf, in der Verwaltung des Gartens. Das ist das Versteck.' }],
  },
  {
    id: 'bonn-garten', title: 'Bonn 3: Gewächse und Geheimnisse', start: { x: -10552, z: 661 }, reward: 1500,
    intro: [
      { who: 'Merle', text: 'Die Tasche steht im Botanischen Garten auf einer Bank. Fünf Mann passen auf, und sie tun so, als mögen sie Blumen.' },
      { who: 'Kai', text: 'Ich gehe leise hinein.' },
      { who: 'Merle', text: 'Wenn Schüsse fallen, steht morgen mein Name in der Zeitung statt darüber. Also bitte.' },
    ],
    objectives: [
      { type: 'sneak', tag: 'garten', gang: GARTEN, x: -10612, z: 872, radius: 2.5, bonus: 800, text: 'Die Aktentasche aus dem Botanischen Garten holen' },
      { type: 'escape', heat: 4, say: [{ who: 'Kai', text: 'Ich habe sie. Aber jemand hat die Polizei gerufen.' }], text: 'Die Polizei abschütteln' },
    ],
    outro: [
      { who: 'Merle', text: 'Das ist nur der erste Band. Hier steht: „Rest in Beuel, Lieferwagen am Rathaus“. Der Mann schreibt wirklich alles auf.' },
      { who: 'Kai', text: 'Dann holen wir uns den Rest.' },
    ],
  },
  {
    id: 'bonn-rhein', title: 'Bonn 4: Über den Rhein', start: { x: -8925, z: -816 }, reward: 1800,
    intro: [
      { who: 'Merle', text: 'Der Lieferwagen steht am Rathaus Beuel. Im Laderaum liegen dreißig Jahre Erpressung.' },
      { who: 'Merle', text: 'Mein Archiv ist in Castell, in der Graurheindorfer Straße. Sie müssen über den Rhein, und Falk lässt die Brücken beobachten. Trödeln Sie nicht.' },
    ],
    objectives: [
      { type: 'steal', tag: 'aktenwagen', spec: 'van', x: -8668, z: -912, h: O, heat: 4, nav: true, text: 'Den Lieferwagen am Rathaus Beuel nehmen' },
      { type: 'deliver', tag: 'aktenwagen', x: -10528, z: -1901, radius: 9, nav: true, timeLimit: 320, text: 'Den Lieferwagen zum Archiv in Castell bringen' },
    ],
    outro: [
      { who: 'Merle', text: 'Alle Kisten da. Bis auf eine: Die mit den Namen fehlt. Falks Fahrer muss sie umgeladen haben.' },
      { who: 'Kai', text: 'Wo finde ich ihn?' },
    ],
  },
  {
    id: 'bonn-jagd', title: 'Bonn 5: Falks Fahrer', start: { x: -10520, z: -1897 }, reward: 2200,
    intro: [
      { who: 'Merle', text: 'Am Kaiser-Karl-Ring. Er wartet dort auf Brockmann. Stoppen Sie ihn vorher, aber lebend, er muss reden.' },
      { who: 'Kai', text: 'Das hängt davon ab, wie gut er fährt.' },
    ],
    objectives: [{ type: 'chase', tag: 'fahrer', spec: 'suv', x: -10762, z: -1364, far: 300, nav: true, text: 'Falks Fahrer stoppen (rammen oder einkeilen)' }],
    outro: [
      { who: 'Fahrer', text: 'Schon gut! Die Kiste ist bei Lenz, dem Buchhalter. Der will aussteigen und hat Angst um sein Leben.' },
      { who: 'Merle', text: 'Ein Zeuge. Jetzt brauchen wir jemanden, der ihn schützen kann.' },
    ],
  },
  {
    id: 'bonn-zeuge', title: 'Bonn 6: Zeugenschutz', start: { x: -8045, z: 1868.5 }, reward: 3000,
    intro: [
      { who: 'Demir', text: 'Aylin Demir, Bundeskriminalamt. Frau Hansen sagt, Sie seien der Einzige, auf den Falk keinen Zugriff hat.' },
      { who: 'Kai', text: 'Das ist das Netteste, was eine Polizistin je zu mir gesagt hat.' },
      { who: 'Demir', text: 'Lenz fährt gleich los, zu einer sicheren Wohnung in Friesdorf. Ohne Blaulicht, ohne Kolonne. Bleiben Sie dicht bei ihm.' },
    ],
    objectives: [{ type: 'escort', tag: 'zeuge', spec: 'sedan', x: -8011, z: 1901, to: { x: -8271.7, z: 3800 }, raiders: 2, text: 'Lenz sicher nach Friesdorf begleiten' }],
    outro: [
      { who: 'Lenz', text: 'Die Liste mit den Namen … Falk hat sie immer bei sich. Im Kofferraum seines Wagens, oben an der Redoute.' },
      { who: 'Demir', text: 'Das habe ich jetzt nicht gehört. Ich bin in einer Stunde auf der Godesburg, falls mir jemand etwas geben möchte.' },
    ],
  },
  {
    id: 'bonn-liste', title: 'Bonn 7: Die Liste', start: { x: -8284, z: 3797 }, reward: 3000,
    intro: [
      { who: 'Merle', text: 'Falk sitzt in Bad Godesberg beim Essen. Sein Wagen steht in der Auffahrt an der Redoute.' },
      { who: 'Kai', text: 'Ich nehme den Wagen und verschwinde. Wir treffen uns auf der Burg.' },
    ],
    objectives: [
      { type: 'steal', tag: 'falkwagen', spec: 'muscle', x: -6526, z: 5661, h: O, heat: 5, nav: true, text: 'Falks Wagen an der Redoute nehmen' },
      { type: 'escape', heat: 0, text: 'Die Polizei abschütteln' },
      { type: 'goto', x: -6664, z: 5204, radius: 6, nav: true, text: 'Zur Godesburg, Merle und Demir warten' },
      {
        type: 'choice', choice: 'akten', title: 'Wer bekommt die Liste?', text: 'Zweihundert Namen, dreißig Jahre Erpressung. Merle und Demir sehen dich an, und dein Telefon klingelt: Falk.',
        say: [{ who: 'Demir', text: 'Damit bringe ich ihn vor Gericht. Ohne Umwege, ohne Schlagzeilen.' }, { who: 'Merle', text: 'Und dann verschwindet sie in einem Keller. Die Leute sollen erfahren, wer sich kaufen ließ.' }, { who: 'Falk', text: 'Fünfzehntausend, sofort. Und wir haben uns nie gesehen.' }],
        options: [
          { id: 'presse', label: 'Merle: alles veröffentlichen', desc: 'Falk verliert seine Freunde, aber nicht seine Leute', say: [{ who: 'Merle', text: 'Morgen früh steht es überall. Passen Sie auf sich auf, bis dahin.' }] },
          { id: 'bka', label: 'Demir: dem BKA geben', desc: 'Das BKA hält dir am Ende den Rücken frei, keine Fahndung nach dem letzten Kampf', say: [{ who: 'Demir', text: 'Danke. Ich habe ein gutes Gedächtnis, in beide Richtungen.' }] },
          { id: 'falk', label: 'Falk: die Liste verkaufen', desc: '15.000 € sofort, aber beide wenden sich ab', money: 15000, say: [{ who: 'Falk', text: 'Vernünftig. Holen Sie sich den Rest am Bonner Bogen ab.' }, { who: 'Merle', text: 'Ich dachte, Sie wären anders.' }] },
        ],
      },
    ],
    outro: [
      { who: 'Kai', text: 'Eine Adresse auf der anderen Rheinseite. Brockmann wartet dort.', when: { choice: 'akten', is: 'falk' } },
      { who: 'Kai', text: 'Brockmann hat geschrieben. Bonner Bogen, heute. Er klingt nicht gut gelaunt.', when: { choice: 'akten', not: 'falk' } },
    ],
  },
  {
    id: 'bonn-bogen', title: 'Bonn 8: Am Bonner Bogen', start: { x: -6452, z: 1668 }, reward: 8000,
    intro: [
      { who: 'Brockmann', text: 'Der Chauffeur der Reporterin. Falk lässt ausrichten, dass es keinen Rest gibt.', when: { choice: 'akten', is: 'falk' } },
      { who: 'Brockmann', text: 'Der Chauffeur der Reporterin. Wegen Ihnen sitzt Falk auf gepackten Koffern.', when: { choice: 'akten', not: 'falk' } },
      { who: 'Kai', text: 'Dann sollte er sich beeilen.' },
    ],
    objectives: [
      { type: 'fight', tag: 'bogen', gang: BOGEN, cars: [{ spec: 'suv', x: -6450, z: 1692, h: 0.5, color: 0x16171a }, { spec: 'wagon', x: -6438, z: 1695, h: 2.2, color: 0x777b80 }], x: -6447, z: 1699, text: 'Brockmann und seine Leute ausschalten' },
      { type: 'escape', heat: 6, when: { choice: 'akten', not: 'bka' }, text: 'Die Polizei abschütteln' },
      { type: 'goto', x: -9486, z: -262, radius: 6, nav: true, radio: 'Merle: Falk ist am Flughafen gestoppt worden. Kommen Sie zum Alten Zoll.', when: { choice: 'akten', not: 'falk' }, text: 'Zurück in den Stadtgarten am Alten Zoll' },
    ],
    outro: [
      { who: 'Merle', text: 'Seit heute früh klingelt mein Telefon ohne Pause. Drei Rücktritte, und es ist erst Mittag.', when: { choice: 'akten', is: 'presse' } },
      { who: 'Merle', text: 'Und Sie wollen wirklich nicht genannt werden?', when: { choice: 'akten', is: 'presse' } },
      { who: 'Demir', text: 'Falk redet. Er hört gar nicht mehr auf. Ihr Name kommt in keiner Akte vor, dafür habe ich gesorgt.', when: { choice: 'akten', is: 'bka' } },
      { who: 'Kai', text: 'Falk ist weg, sein Geld ist bei mir. Und niemand in dieser Stadt schuldet mir noch ein Lächeln.', when: { choice: 'akten', is: 'falk' } },
      { who: 'Kai', text: 'Für eine ruhige Stadt am Fluss ist hier ganz schön was los.' },
    ],
  },
];
/** Meldungen des Radios nach einem Kapitel der Reihe (nur wenn ein Programm läuft). */
export const KAPITEL_MELDUNG: Readonly<Record<string, string | ((akten: string) => string)>> = {
  'bonn-garten': 'In Poppelsdorf hat die Polizei nach einem Zwischenfall im Botanischen Garten eine Person gesucht. Der Garten ist wieder geöffnet.',
  'bonn-zeuge': 'In Friesdorf haben Anwohner Schüsse aus fahrenden Autos gemeldet. Verletzte soll es nicht gegeben haben.',
  'bonn-bogen': (akten) => (akten === 'presse' ? 'Der Berater Conrad Falk ist nach Veröffentlichungen über jahrzehntelange Erpressung festgenommen worden. Mehrere Personen sind zurückgetreten.' : akten === 'bka' ? 'Das Bundeskriminalamt hat den Berater Conrad Falk festgenommen. Ihm wird Erpressung in rund zweihundert Fällen vorgeworfen.' : 'Der Berater Conrad Falk hat Deutschland verlassen. Am Bonner Bogen ermittelt die Polizei nach einer Schießerei.'),
};
