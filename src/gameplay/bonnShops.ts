/** Ladenarten, die es nur in Bonn gibt: Waren, Zuordnung zu den Ladenfronten (`bonn/format.ts` `SHOPS`), Wirkung der Waren. Rein, ohne DOM. */
import { NVG_PRICE } from './gear';
import type { BuyResult, ShopCtx, ShopDef, ShopKind } from './shops';

export const BONN_KINDS = ['bakery', 'clothes', 'shoes', 'optician', 'pharmacy', 'newsstand', 'grocery', 'books', 'flowers', 'bikes', 'tech', 'doctor', 'gifts', 'tavern'] as const;
export type BonnKind = (typeof BONN_KINDS)[number];
const ARTEN: ReadonlySet<string> = new Set(BONN_KINDS);
export const isBonnKind = (kind: string): kind is BonnKind => ARTEN.has(kind);

/** Ladenfront → Raum; Reihenfolge und Namen wie `SHOPS` in `bonn/format.ts`. */
export const BONN_ROOM = {
  laden: 'gifts', baeckerei: 'bakery', kleidung: 'clothes', gaststaette: 'tavern', cafe: 'cafe', imbiss: 'food', apotheke: 'pharmacy', friseur: 'barber', kiosk: 'newsstand', supermarkt: 'grocery', optiker: 'optician', juwelier: 'jewelry', buch: 'books',
  bank: 'bank', blumen: 'flowers', fahrrad: 'bikes', schuhe: 'shoes', technik: 'tech', arzt: 'doctor', hotel: 'hotel',
} as const satisfies Record<string, ShopKind>;

/** Outfits (Stelle in `OUTFITS`, `home.ts`), die das Modehaus verkauft. */
export const FASHION = [0, 1, 2, 3, 4, 5] as const;

export const BONN_DEFS: Record<BonnKind, ShopDef> = {
  bakery: { name: 'Bäckerei', clerk: 'Verkäuferin', items: [{ label: 'Belegtes Brötchen: +40 Gesundheit', price: 5 }, { label: 'Bienenstich und Kaffee: +90 Gesundheit', price: 12 }] },
  clothes: { name: 'Modehaus', clerk: 'Verkäuferin', items: [{ label: 'Orange Shirt und Jeans', price: 40 }, { label: 'Anzug, dunkelblau', price: 260 }, { label: 'Lederjacke, schwarz', price: 220 }, { label: 'Strandlook, gelb und kurz', price: 45 }, { label: 'Parka mit Mütze, grün', price: 140 }, { label: 'Sportdress, rot', price: 60 }] },
  shoes: { name: 'Schuhhaus', clerk: 'Verkäufer', items: [{ label: 'Feste Stiefel: +15 Weste', price: 90 }, { label: 'Sicherheitsschuhe: +30 Weste', price: 170 }] },
  optician: { name: 'Optiker', clerk: 'Optikerin', items: [{ label: 'Sehtest an der Buchstabentafel: +40 XP (einmal je Spieltag)', price: 0 }, { label: 'Nachtsichtgerät (Taste N: ein/aus)', price: NVG_PRICE }] },
  pharmacy: { name: 'Apotheke', clerk: 'Apothekerin', items: [{ label: 'Pflaster und Salbe: +60 Gesundheit', price: 14 }, { label: 'Verbandskasten: volle Gesundheit', price: 48 }] },
  newsstand: { name: 'Büdchen', clerk: 'Büdchenwirt', items: [{ label: 'Gemischte Tüte: +25 Gesundheit', price: 3 }, { label: 'Limonade und Frikadellenbrötchen: +60 Gesundheit', price: 8 }] },
  grocery: { name: 'Supermarkt', clerk: 'Kassierer', items: [{ label: 'Obst und Joghurt: +50 Gesundheit', price: 6 }, { label: 'Wocheneinkauf: volle Gesundheit', price: 38 }] },
  books: { name: 'Buchhandlung', clerk: 'Buchhändlerin', items: [{ label: 'Bonn-Krimi lesen: +40 XP (einmal je Spieltag)', price: 12 }] },
  flowers: { name: 'Blumenladen', clerk: 'Floristin', items: [{ label: 'Strauß fürs Münster: nächster Tod oder Festnahme kostet nur die Hälfte', price: 120 }] },
  bikes: { name: 'Fahrradladen', clerk: 'Mechaniker', items: [{ label: 'Helm: +25 Weste', price: 70 }, { label: 'Schutzkleidung mit Protektoren: +60 Weste', price: 210 }] },
  tech: { name: 'Elektronikladen', clerk: 'Verkäufer', items: [{ label: 'Nachtsichtgerät (Taste N: ein/aus)', price: NVG_PRICE }, { label: 'Kurs Digitales: +40 XP (einmal je Spieltag)', price: 15 }] },
  doctor: { name: 'Arztpraxis', clerk: 'Ärztin', items: [{ label: 'Untersuchung: +100 Gesundheit', price: 35 }, { label: 'Volle Behandlung: volle Gesundheit', price: 80 }] },
  gifts: { name: 'Geschenkeladen', clerk: 'Verkäuferin', items: [{ label: 'Glücksbringer: +20 Weste', price: 80 }, { label: 'Pralinen: +45 Gesundheit', price: 9 }] },
  tavern: { name: 'Gaststätte', clerk: 'Wirt', items: [{ label: 'Kölsch und Brezel: +35 Gesundheit', price: 7 }, { label: 'Himmel un Ääd: +120 Gesundheit', price: 16 }, { label: 'Rheinischer Sauerbraten: volle Gesundheit', price: 27 }] },
};

/** Gesundheit je Ware (Infinity = ganz) und die Antwort darauf. */
const HEILT: Partial<Record<BonnKind, readonly (readonly [number, string] | null)[]>> = {
  bakery: [[40, 'Knusprig. Das hält eine Weile vor.'], [90, 'Frischer Bienenstich, starker Kaffee.']], pharmacy: [[60, 'Versorgt. Gute Besserung!'], [Infinity, 'Alles verbunden. Wieder ganz gesund.']], newsstand: [[25, 'Saure Zungen und Lakritz.'], [60, 'Gut gestärkt.']],
  grocery: [[50, 'Frisch und gesund.'], [Infinity, 'Der Beutel ist voll, der Magen auch.']], doctor: [[100, 'Untersucht und verbunden.'], [Infinity, 'Ganz gesund entlassen.']], gifts: [null, [45, 'Schokolade hilft immer.']],
  tavern: [[35, 'Prost! Die Brezel ist noch warm.'], [120, 'Kartoffeln, Apfelmus, Blutwurst. Lecker.'], [Infinity, 'Satt und zufrieden.']],
};
const WESTE: Partial<Record<BonnKind, readonly (number | null)[]>> = { shoes: [15, 30], bikes: [25, 60], gifts: [20, null] };

/** Kauf in einem Bonner Laden; `price` mit Rabatt. Zahlt nur, wenn die Ware etwas bewirkt. */
export function buyBonn(kind: BonnKind, index: number, price: number, ctx: ShopCtx): BuyResult {
  const { stats } = ctx, no = (msg: string): BuyResult => ({ ok: false, msg }), heil = HEILT[kind]?.[index], weste = WESTE[kind]?.[index];
  if (kind === 'books' || (kind === 'tech' && index === 1) || (kind === 'optician' && index === 0)) return stats.money < price ? no('Nicht genug Geld.') : ctx.visit?.('library', price) ?? no('Gerade geschlossen.');
  if (kind === 'flowers') return ctx.visit?.('church', price) ?? no('Gerade geschlossen.');
  if (stats.money < price) return no('Nicht genug Geld.');
  const pay = () => { stats.money -= price; };
  if (kind === 'clothes') return ctx.dress?.(FASHION[index]) ? (pay(), { ok: true, msg: 'Steht dir gut. Ältere Beschreibungen passen nicht mehr auf dich.' }) : no('Das trägst du schon.');
  if (heil) { if (stats.health >= stats.maxHealth) return no('Du bist topfit, kein Bedarf.'); pay(); stats.heal(Math.min(heil[0], stats.maxHealth)); return { ok: true, msg: heil[1] }; }
  if (weste) { if (stats.armor >= 100) return no('Du bist schon bestens geschützt.'); pay(); stats.addArmor(weste); return { ok: true, msg: 'Passt. Besser geschützt.' }; }
  if (!ctx.gear) return no('Gerade ausverkauft.'); if (ctx.gear.nvg) return no('Das hast du schon.'); pay(); ctx.gear.nvg = true; return { ok: true, msg: 'Nachtsichtgerät gekauft (Taste N: ein/aus).' };
}
