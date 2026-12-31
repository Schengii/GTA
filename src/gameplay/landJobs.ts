import type { HumanOpts } from '../npc/human';
import { HARBOR_BOARD, SITES, SITE_BOARDS, type SiteId } from '../world/sites';
import type { Board } from '../world/siteKit';
import type { Chapter, GangMember } from './story';

/**
 * Aufträge an den Tafeln im Umland und im Hafen (reine Daten, nachgeladen über `quests.ts`): je Ort ein eigener Strang, der nach dem
 * letzten Auftrag von vorn beginnt. Frei ist nur der Ort, in dessen Nähe der Spieler gerade ist (`LAND_REACH`).
 */
export type LandId = SiteId | 'hafen';
export const LAND_REACH = 240;
/** Standplatz vor einer Tafel: 2,2 m in Blickrichtung. */
const front = (b: Board) => ({ x: b.x + Math.sin(b.ry) * 2.2, z: b.z + Math.cos(b.ry) * 2.2 });
const boardOf = (id: LandId) => (id === 'hafen' ? HARBOR_BOARD : SITE_BOARDS[id]);
/** Der Auftraggeber steht neben der Tafel. */
const beside = (b: Board) => ({ x: b.x + Math.cos(b.ry) * 2.1 + Math.sin(b.ry) * 0.7, z: b.z - Math.sin(b.ry) * 2.1 + Math.cos(b.ry) * 0.7 });
/** Aussehen der Auftraggeber. */
export const LAND_LOOKS: Record<string, Partial<HumanOpts>> = {
  'Hafenmeisterin Jansen': { shirt: 0x1f3448, pants: 0x1c2430, accent: 0xd9b44a, female: true, hair: 0xc9a66a, scale: 1.03 },
  'Bürgermeister Hinz': { shirt: 0x3a4a3a, pants: 0x4a3a2a, accent: 0xd9b44a, old: true, beard: true, scale: 1.02 },
  'Bäuerin Lind': { shirt: 0x8a3b2b, pants: 0x3a4a6a, female: true, hair: 0x8a5a34 },
  'Platzwart Olli': { shirt: 0x3f8a5a, pants: 0xb8a27a, shorts: true, shortSleeves: true, beard: true, hair: 0xa8703a, scale: 1.05 },
  'Sägemeisterin Tann': { shirt: 0xb5432f, pants: 0x3a3f46, female: true, hair: 0x3a2a1c, scale: 1.06 },
  'Disponent Krüger': { shirt: 0xff7a1a, pants: 0x2b3440, top: 6, accent: 0xd8e2e2, old: true },
  'Wirtin Rosa': { shirt: 0xc2485a, pants: 0x2a2a30, female: true, hair: 0x1c120c, scale: 1.02 },
};
const g = (x: number, z: number, more: Partial<GangMember> = {}): GangMember => ({ x, z, ...more });
const LEATHER = 0x1c1a1a;
const POACHERS: GangMember[] = [g(800, -1306, { walk: [{ x: 816, z: -1306 }, { x: 800, z: -1306 }], weapon: 'rifle' }), g(797, -1294, { face: 2.2, weapon: 'shotgun' }), g(815, -1292, { walk: [{ x: 803, z: -1288 }, { x: 815, z: -1292 }], weapon: 'rifle' })];

type Job = Omit<Chapter, 'start'>;
const JOBS: Record<LandId, Job[]> = {
  hafen: [
    {
      id: 'hafen-insel', title: 'Hafen 1: Fracht ohne Papiere', reward: 2600,
      intro: [{ who: 'Hafenmeisterin Jansen', text: 'Auf der Containerinsel liegt seit gestern Fracht, die in keiner Liste steht. Und ein paar Herren passen darauf auf.' }, { who: 'Kai', text: 'Und du möchtest sie gern in deiner Liste haben.' }, { who: 'Hafenmeisterin Jansen', text: 'Schau nach, was in der Gasse zwischen den Stapeln steht. Dann bring mir ihren Lieferwagen. Wenn die Brücke oben ist, warte. Oder nimm Anlauf.' }],
      objectives: [
        { type: 'sneak', tag: 'hafen-wache', x: 183.2, z: 993, radius: 3, bonus: 800, nav: true, text: 'Über die Klappbrücke in die Containergasse schleichen', gang: [g(176, 978.6, { walk: [{ x: 208, z: 978.6 }, { x: 176, z: 978.6 }] }), g(183.2, 1002.4, { face: Math.PI / 2 }), g(217, 986, { walk: [{ x: 217, z: 1001 }, { x: 217, z: 986 }], weapon: 'smg' })] },
        { type: 'steal', tag: 'hafen-van', spec: 'van', x: 221, z: 991, text: 'Den Lieferwagen nehmen' },
        { type: 'deliver', tag: 'hafen-van', x: 216, z: 846, radius: 8, nav: true, text: 'Den Lieferwagen zur Hafenmeisterei bringen' },
      ],
      outro: [{ who: 'Hafenmeisterin Jansen', text: 'Zigaretten. Vierzigtausend Stangen. Der Zoll wird mir einen Blumenstrauß schicken, und du bekommst etwas Besseres.' }],
    },
    {
      id: 'hafen-lotse', title: 'Hafen 2: Lotsenfahrt', reward: 1700,
      intro: [{ who: 'Hafenmeisterin Jansen', text: 'Mein Lotsenboot liegt in der Werft, und draußen warten zwei Kapitäne mit schlechter Laune. Am Nordkai liegt ein Motorboot.' }],
      objectives: [
        { type: 'steal', tag: 'hafen-boot', spec: 'boat', x: 345, z: 922, nav: true, text: 'An der Kaitreppe in das Motorboot steigen' },
        { type: 'goto', x: 450, z: 1000, radius: 14, boat: true, text: 'Um die Ostspitze der Insel fahren' },
        { type: 'goto', x: 420, z: 1064, radius: 14, boat: true, text: 'Auf der Seeseite den ersten Kapitän einweisen', timeLimit: 45 },
        { type: 'goto', x: 262, z: 1068, radius: 12, boat: true, text: 'Beim Frachter längsseits gehen', timeLimit: 45 },
        { type: 'goto', x: 100, z: 1056, radius: 14, boat: true, text: 'Weiter zur Westspitze' },
        { type: 'goto', x: 100, z: 950, radius: 14, boat: true, text: 'In das Hafenbecken einbiegen' },
        { type: 'deliver', tag: 'hafen-boot', x: 200, z: 926, radius: 9, text: 'Das Boot am Nordkai festmachen' },
      ],
      outro: [{ who: 'Hafenmeisterin Jansen', text: 'Beide Schiffe sind eingewiesen, und keiner der Kapitäne hat geflucht. Das ist hier ein Rekord.' }],
    },
    {
      id: 'hafen-halle', title: 'Hafen 3: Besuch am Ostkai', reward: 2900,
      intro: [{ who: 'Hafenmeisterin Jansen', text: 'Eine Bande räumt am Ostkai Container aus, am helllichten Tag. Die Hafenpolizei ist zwei Mann stark und hat heute frei.' }],
      objectives: [
        { type: 'fight', tag: 'hafen-bande', x: 362, z: 886, nav: true, text: 'Die Bande am Ostkai vertreiben', cars: [{ spec: 'van', x: 358.5, z: 889, h: 1.2, color: 0x2a2c30 }, { spec: 'muscle', x: 372, z: 880, h: 0.3, color: 0x7a2420 }], gang: [g(356, 885, { weapon: 'smg' }), g(366, 893.5), g(376, 884, { weapon: 'shotgun' }), g(352, 895), g(368, 876, { wave: 1, weapon: 'smg' }), g(384, 890, { wave: 1 })] },
        { type: 'goto', x: 227, z: 835.5, radius: 4, nav: true, text: 'Der Hafenmeisterin Bescheid geben' },
      ],
      outro: [{ who: 'Hafenmeisterin Jansen', text: 'Ich habe nichts gehört außer Möwen. Hier, dein Anteil an der Belohnung der Reederei.' }],
    },
  ],
  dorf: [
    {
      id: 'dorf-fest', title: 'Oberbach 1: Das Fest ist trocken', reward: 1500,
      intro: [{ who: 'Bürgermeister Hinz', text: 'Heute ist Dorffest, und der Bierwagen steht noch in der Stadt. Der Fahrer hat kalte Füße bekommen. Oder zu viel probiert.' }, { who: 'Bürgermeister Hinz', text: 'Hol den Lieferwagen und bring ihn zum Wirtshaus. In zweieinhalb Minuten ist Anstich!' }],
      objectives: [
        { type: 'steal', tag: 'dorf-bier', spec: 'van', ci: 1, cj: -9, nav: true, text: 'Den Bierwagen am Stadtrand holen' },
        { type: 'deliver', tag: 'dorf-bier', x: 115, z: -1387, radius: 7, nav: true, text: 'Das Bier zum Wirtshaus Zum Hirschen bringen', timeLimit: 150 },
      ],
      outro: [{ who: 'Bürgermeister Hinz', text: 'Noch kalt! Du bist hiermit Ehrenbürger, bis das Fass leer ist.' }],
    },
    {
      id: 'dorf-silber', title: 'Oberbach 2: Das Kirchensilber', reward: 2300,
      intro: [{ who: 'Bürgermeister Hinz', text: 'Jemand hat heute Nacht das Silber aus der Kirche geholt. Der Schäfer hat die Kerle gesehen: Sie teilen ihre Beute auf der Wiese westlich der Kreuzung.' }],
      objectives: [
        { type: 'fight', tag: 'dorf-diebe', x: 20, z: -1385, nav: true, text: 'Den Dieben das Silber abnehmen', cars: [{ spec: 'wagon', x: 20, z: -1385, h: 0.8, color: 0x3a4a3a }], gang: [g(15, -1381), g(25, -1379, { weapon: 'shotgun' }), g(17, -1392), g(27, -1390, { weapon: 'smg' })] },
        { type: 'goto', x: 129, z: -1373.5, radius: 3, nav: true, text: 'Das Silber zurück zur Kirche bringen' },
      ],
      outro: [{ who: 'Bürgermeister Hinz', text: 'Kelch, Kreuz und Kollekte, alles da. Der Pfarrer schließt dich in seine Gebete ein, die Gemeindekasse in ihre Ausgaben.' }],
    },
    {
      id: 'dorf-kalender', title: 'Oberbach 3: Der Heimatkalender', reward: 1500,
      intro: [{ who: 'Bürgermeister Hinz', text: 'Unser Kalender hat seit elf Jahren dieselben Bilder. Ich brauche drei neue: die Kirche, die Scheune vom Lindenhof und das Lagerfeuer auf dem Campingplatz.' }],
      objectives: [
        { type: 'photo', x: 129, z: -1367.6, dist: 45, text: 'Die Kirche von Oberbach fotografieren' },
        { type: 'photo', x: -384, z: -1356, dist: 45, nav: true, text: 'Die rote Scheune am Lindenhof fotografieren' },
        { type: 'photo', x: 687, z: -1384, dist: 35, nav: true, text: 'Das Lagerfeuer auf dem Campingplatz fotografieren' },
      ],
      outro: [{ who: 'Bürgermeister Hinz', text: 'Endlich ein Februar, auf dem man etwas erkennt! Den Rest zahlt der Fremdenverkehrsverein.' }],
    },
  ],
  hof: [
    {
      id: 'hof-eier', title: 'Lindenhof 1: Frische Eier', reward: 1100,
      intro: [{ who: 'Bäuerin Lind', text: 'Der Hirschenwirt wartet auf dreihundert Eier und zwei Fass Milch. Der Pickup steht am Tor. Fahr zügig, aber fahr sie nicht zu Rührei.' }],
      objectives: [
        { type: 'steal', tag: 'hof-pickup', spec: 'pickup', x: -352, z: -1362, text: 'In den Pickup steigen' },
        { type: 'deliver', tag: 'hof-pickup', x: 115, z: -1387, radius: 7, nav: true, text: 'Die Eier zum Wirtshaus in Oberbach bringen', timeLimit: 75 },
      ],
      outro: [{ who: 'Bäuerin Lind', text: 'Der Wirt hat angerufen: nur vier Eier kaputt. Die gehen aufs Haus.' }],
    },
    {
      id: 'hof-vieh', title: 'Lindenhof 2: Viehdiebe', reward: 2200,
      intro: [{ who: 'Bäuerin Lind', text: 'Drei Kühe fehlen. Hinter dem Rapsfeld steht ein fremder Laster, und ich habe nur eine Mistgabel.' }, { who: 'Kai', text: 'Die Mistgabel bleibt hier. Ich sehe mir den Laster an.' }],
      objectives: [
        { type: 'fight', tag: 'hof-diebe', x: -480, z: -1300, nav: true, text: 'Die Viehdiebe am Laster stellen', cars: [{ spec: 'truck', x: -480, z: -1300, h: 1.57, color: 0x5a4a3a }], gang: [g(-474, -1294, { weapon: 'shotgun' }), g(-487, -1295), g(-478, -1306, { weapon: 'smg' }), g(-489, -1305), g(-470, -1302, { wave: 1, weapon: 'shotgun' })] },
        { type: 'goto', x: -339, z: -1363.2, radius: 4, nav: true, text: 'Der Bäuerin Bescheid geben' },
      ],
      outro: [{ who: 'Bäuerin Lind', text: 'Liesl, Resi und die Dicke stehen wieder auf der Weide. Hier, das hat der Viehhändler für die Finder ausgesetzt.' }],
    },
  ],
  camp: [
    {
      id: 'camp-shuttle', title: 'Campingplatz 1: Vergessene Gäste', reward: 1300,
      intro: [{ who: 'Platzwart Olli', text: 'Neun Gäste, ein Zug, und der Busfahrer liegt mit Sonnenbrand im Zelt. Der Shuttlebus steht auf dem Rundweg.' }],
      objectives: [
        { type: 'steal', tag: 'camp-bus', spec: 'shuttle', x: 657, z: -1383, text: 'In den Shuttlebus steigen' },
        { type: 'deliver', tag: 'camp-bus', ci: 9, cj: -9, radius: 10, nav: true, text: 'Die Gäste in die Stadt fahren', timeLimit: 130 },
      ],
      outro: [{ who: 'Platzwart Olli', text: 'Alle da, sogar pünktlich. Einer hat seine Luftmatratze vergessen. Die gehört jetzt dir.' }],
    },
    {
      id: 'camp-wilderer', title: 'Campingplatz 2: Schüsse im Wald', reward: 2100,
      intro: [{ who: 'Platzwart Olli', text: 'Drüben in der Senke wildert jemand. Die Gäste glauben, es ist ein Feuerwerk. Das glauben sie nicht mehr lange.' }],
      objectives: [
        { type: 'sneak', tag: 'camp-wilderer', x: 806, z: -1300, radius: 4, bonus: 500, nav: true, text: 'Das Lager der Wilderer ausspähen', gang: POACHERS },
        { type: 'fight', tag: 'camp-wilderer', x: 806, z: -1300, text: 'Die Wilderer vertreiben', gang: POACHERS },
      ],
      outro: [{ who: 'Platzwart Olli', text: 'Ruhe. Man hört wieder die Grillen. Und die Dauercamper, aber gegen die hilft nichts.' }],
    },
  ],
  saege: [
    {
      id: 'saege-bretter', title: 'Sägewerk 1: Bretter für den Hafen', reward: 2400,
      intro: [{ who: 'Sägemeisterin Tann', text: 'Zwölf Kubikmeter Lärche müssen zum Hafen, bevor das Schiff ablegt. Quer durchs Land, vier Minuten dreißig.' }],
      objectives: [
        { type: 'steal', tag: 'saege-laster', spec: 'truck', x: -1402, z: 597, text: 'In den beladenen LKW steigen' },
        { type: 'deliver', tag: 'saege-laster', x: 216, z: 846, radius: 9, nav: true, text: 'Das Holz zum Hafen Süd bringen', timeLimit: 270 },
      ],
      outro: [{ who: 'Sägemeisterin Tann', text: 'Der Kapitän hat unterschrieben, und kein Brett fehlt. Du kannst jederzeit bei mir anfangen.' }],
    },
    {
      id: 'saege-diebe', title: 'Sägewerk 2: Holzdiebe', reward: 2200,
      intro: [{ who: 'Sägemeisterin Tann', text: 'Hinter der Hecke im Osten schneidet jemand meine Stämme. Ohne mich, ohne Rechnung und ohne Schutzbrille.' }],
      objectives: [
        { type: 'fight', tag: 'saege-bande', x: -1318, z: 668, nav: true, text: 'Die Holzdiebe im Wald vertreiben', cars: [{ spec: 'pickup', x: -1318, z: 668, h: 0.5, color: 0x6a3a24 }], gang: [g(-1312, 672, { weapon: 'shotgun' }), g(-1324, 673), g(-1315, 660, { weapon: 'smg' }), g(-1326, 663)] },
        { type: 'goto', x: -1416.2, z: 602.5, radius: 4, nav: true, text: 'Zurück zur Tafel am Sägewerk' },
      ],
      outro: [{ who: 'Sägemeisterin Tann', text: 'Die Säge haben sie dagelassen. Ein gutes Modell. Danke, von mir und vom Wald.' }],
    },
  ],
  kies: [
    {
      id: 'kies-zuender', title: 'Kieswerk 1: Heiße Ladung', reward: 1900,
      intro: [{ who: 'Disponent Krüger', text: 'Im Lieferwagen liegen Sprengkapseln, und jemand hat sie scharf verpackt. Der Sprengmeister wartet an der Raststätte. Du hast 90 Sekunden. Die Kapseln haben 91.' }],
      objectives: [
        { type: 'steal', tag: 'kies-van', spec: 'van', x: 1677, z: 846, text: 'In den Lieferwagen steigen' },
        { type: 'deliver', tag: 'kies-van', x: 1945, z: 322, radius: 9, nav: true, text: 'Die Kapseln zur Raststätte bringen', timeLimit: 90 },
      ],
      outro: [{ who: 'Disponent Krüger', text: 'Der Sprengmeister sagt, es war Kapsel für Kapsel. Mehr will ich gar nicht wissen.' }],
    },
    {
      id: 'kies-kasse', title: 'Kieswerk 2: Schwarzer Kies', reward: 1800,
      intro: [{ who: 'Disponent Krüger', text: 'Jede Woche fehlen hier zwanzig Tonnen. Mein Vorarbeiter trifft sich gerade hinter den Halden mit einem Käufer. Ich brauche ein Foto von den beiden, mehr nicht.' }],
      objectives: [
        { type: 'photo', x: 1662, z: 879, dist: 28, of: 'kies-treffen', group: 'kies-treffen', gang: [g(1661, 878.4, { face: Math.PI / 2, shirt: 0xff7a1a }), g(1663, 878.6, { face: -Math.PI / 2, shirt: 0x24364a })], text: 'Das Treffen hinter den Halden fotografieren' },
        { type: 'goto', x: 1708.7, z: 846, radius: 4, text: 'Das Bild dem Disponenten bringen' },
      ],
      outro: [{ who: 'Disponent Krüger', text: 'Gestochen scharf. Er kann seine Sachen packen, und du bekommst, was er diesen Monat verdient hätte.' }],
    },
  ],
  rast: [
    {
      id: 'rast-rocker', title: 'Raststätte 1: Die Staubteufel', reward: 2300,
      intro: [{ who: 'Wirtin Rosa', text: 'Die Staubteufel haben sich auf dem Parkplatz breitgemacht. Sie zahlen nicht, sie singen, und sie singen schlecht.' }],
      objectives: [
        { type: 'fight', tag: 'rast-rocker', x: 1946, z: 318, text: 'Die Rocker vom Parkplatz jagen', cars: [{ spec: 'bike', x: 1944, z: 313, h: 0.4 }, { spec: 'bike', x: 1947, z: 313, h: 0.4 }, { spec: 'bike', x: 1950, z: 313, h: 0.4 }], gang: [g(1943, 318, { shirt: LEATHER, weapon: 'shotgun' }), g(1948, 320, { shirt: LEATHER }), g(1953, 317, { shirt: LEATHER, weapon: 'smg' }), g(1940, 312, { shirt: LEATHER }), g(1938, 322, { shirt: LEATHER, wave: 1, weapon: 'shotgun' }), g(1945, 326, { shirt: LEATHER, wave: 1, weapon: 'smg' })] },
      ],
      outro: [{ who: 'Wirtin Rosa', text: 'Diese Stille! Setz dich, der Kaktuskuchen geht heute aufs Haus. Und das hier auch.' }],
    },
    {
      id: 'rast-kuehl', title: 'Raststätte 2: Eilige Fracht', reward: 2700,
      intro: [{ who: 'Wirtin Rosa', text: 'Der Kühllaster draußen ist voller Garnelen, und das Aggregat ist ausgefallen. Am Hafen steht ein Kühlhaus. Vier Minuten, dann rieche ich dich bis hierher.' }],
      objectives: [
        { type: 'steal', tag: 'rast-laster', spec: 'truck', x: 1938, z: 314, text: 'In den Kühllaster steigen' },
        { type: 'deliver', tag: 'rast-laster', x: 262, z: 880, radius: 9, nav: true, text: 'Die Garnelen zur Fischhalle am Hafen bringen', timeLimit: 240 },
      ],
      outro: [{ who: 'Wirtin Rosa', text: 'Der Fischhändler nennt sie „erstaunlich frisch“. Mehr Lob hat hier noch niemand bekommen.' }],
    },
  ],
};

export interface LandStrand { id: LandId; name: string; x: number; z: number; chapters: Chapter[] }
export const landStrands = (): LandStrand[] => (Object.keys(JOBS) as LandId[]).map((id) => {
  const b = boardOf(id), start = front(b), contact = beside(b);
  return { id, name: SITES.find((s) => s.id === id)?.name ?? 'Hafen Süd', ...start, chapters: JOBS[id].map((j) => ({ ...j, start, contact })) };
});
