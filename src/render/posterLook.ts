/** Farben der Fassadenschilder (rein). Einrichtungen haben feste Farben, alles Übrige (Straßennamen auf Plakaten, Halle 2 …) eine aus dem Text gewürfelte. */
export interface PosterLook { bg: string; fg: string; /** senkrechte Streifen auf dem Grund (Werbeschild) */ stripes: boolean }

const plain = (bg: string, fg = '#ffffff'): PosterLook => ({ bg, fg, stripes: false });
/** Reihenfolge zählt: der erste Treffer gilt (Flughafen-Feuerwehr ist Feuerwehr). */
const FIXED: [RegExp, PosterLook][] = [
  [/^FBI/, plain('#0d1626', '#e9c75a')],
  [/POLIZEI|NOTRUF 110|WACHE \d/, plain('#123c7c')],
  [/FEUERWEHR|RETTUNGSWACHE|NOTAUFNAHME|^112$/, plain('#b3201a')],
  [/KRANKENHAUS|HAUPTEINGANG|EMPFANG · BESUCHER|CAFETERIA/, plain('#17557f')],
  [/APOTHEKE/, plain('#1e7a3c')],
  [/GEFÄNGNIS/, plain('#33383f')],
  [/MILITÄR|KOMMANDO|KASERNE|WAFFENKAMMER|FLIEGERHORST/, plain('#3d4a2c', '#efe9cf')],
  [/FLUGHAFEN|ABFLUG|ANKUNFT|CHECK-IN|^GATE|BAHNHOF|REISEZENTRUM|FAHRKARTEN|GEPÄCK/, plain('#153a63')],
  [/BANK/, plain('#14532f')],
  [/JUWELIER/, plain('#14161a', '#d9b65c')],
  [/HOTEL/, plain('#4a1f3a', '#f0d79a')],
  [/SCHULE|BIBLIOTHEK|KIRCHE|BÜROPARK/, plain('#3a2f28', '#f2ead8')],
  [/^POST$/, plain('#f2c200', '#1a1a1a')],
];
const STRIPED = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#17202a', '#d35400'];

export function posterLook(text: string, hash: number): PosterLook {
  for (const [re, look] of FIXED) if (re.test(text)) return look;
  return { bg: STRIPED[hash % STRIPED.length], fg: '#ffe66d', stripes: true };
}
