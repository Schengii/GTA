import { esc, money } from './html';
import { restyled, type HairChoice } from '../gameplay/barber';
import { SHOPS, type ShopKind } from '../gameplay/shops';
import { groundOf } from '../gameplay/floors';
import { TUNES, TUNE_KEYS, TUNE_MAX, tuneCost, type Tune } from '../gameplay/tuning';

/** Was das Laden-Menü anzeigen muss; main.ts liefert den Zustand, hier entsteht nur das HTML (ohne DOM, testbar). */
export interface ShopMenuView {
  kind: ShopKind;
  /** Name auf dem Schild über der Tür (Bonn), sonst der allgemeine. */
  name?: string;
  /** Level-Rabatt auf die Preise. */
  priceFactor: number;
  /** Tuning-Stufen des zuletzt gefahrenen eigenen Wagens (nur Werkstatt). */
  tune?: Tune;
  /** Offene Tankrechnung (nur Kiosk). */
  fuelDebt: number;
  /** Fahndungssterne (Polizeiwache: Verwarngeld und Stellen nur mit Fahndung). */
  stars?: number;
  /** Im Krankenhaus wartet ein Patient: zwei Einträge zum Herausholen (Bestechung, Gegenleistung). */
  patient?: { bribe: number; ammo: number };
  /** Waffenladen: Aufsätze für die Waffe in der Hand (letzte Posten vor dem Wechsel der Waffe). */
  mods?: readonly { label: string; note?: string }[];
  /** Meldung unten im Menü (letzter Kauf oder Kontostand). */
  msg: string;
  /** Inhaber-Vorteil: Artikel gratis; Faktor auf Tuning-Preise. */
  free?: (index: number) => boolean;
  tuneFactor?: number;
  /** Friseur: aktuelle Wahl (Getragenes ist markiert). */
  hair?: HairChoice;
  /** Zusätzliche Posten unten (Unternehmen), fortlaufend nummeriert. */
  extra?: readonly string[];
}

/** Erster Aufsatz in der Liste des Waffenladens. */
const GUN_MODS_AT = 12;

/** Ab so vielen Posten steht die Liste enger (in niedrigen Fenstern zweispaltig, siehe `.sh-many` in index.html): Das Menü lässt sich nicht rollen. */
const MANY = 11;
const list = (rows: readonly string[]) => (rows.length >= MANY ? '<div class="sh-many">' + rows.join('') + '</div>' : rows.join(''));

const item = (n: number, label: string, right?: string) => `<div class="sh-item"><b>${n}</b><span class="sh-l">${label}</span>${right === undefined ? '' : `<span class="sh-p">${right}</span>`}</div>`;

/** HTML des Laden-Menüs (Titel, Angebote mit Preisen, Meldung, Tastenhinweis). */
export function shopMenuHtml(v: ShopMenuView): string {
  const def = SHOPS[v.kind];
  const lines = def.items.map((it, i) => {
    if (v.kind === 'kiosk' && i === 0) return item(1, 'Tankrechnung bezahlen', v.fuelDebt > 0 ? money(Math.ceil(v.fuelDebt)) : 'keine offen');
    if (v.kind === 'bank') return item(i + 1, esc(it.label));
    if (v.kind === 'police' && i < 2 && v.stars === 0) return item(i + 1, esc(it.label), 'keine Fahndung');
    if (v.kind === 'barber' && !restyled(v.hair, i)) return item(i + 1, esc(it.label), 'trägst du');
    const mod = v.kind === 'gun' ? v.mods?.[i - GUN_MODS_AT] : undefined;
    if (mod) return item(i + 1, esc(mod.label), mod.note ?? money(it.price * v.priceFactor));
    if (v.free?.(i)) return item(i + 1, esc(it.label), 'gratis');
    if (v.kind !== 'garage' || i < 2) return item(i + 1, esc(it.label), it.price ? money(it.price * v.priceFactor) : 'gratis');
    const tk = TUNE_KEYS[i - 2], lv = v.tune ? v.tune[tk] : 0;
    return item(i + 1, `${esc(TUNES[tk].name)} ${lv >= TUNE_MAX ? `Stufe ${lv}/${TUNE_MAX} (voll)` : `Stufe ${lv + 1}/${TUNE_MAX} · ${esc(TUNES[tk].desc)}`}`, lv >= TUNE_MAX ? '' : money(tuneCost(tk, lv) * v.priceFactor * (v.tuneFactor ?? 1)));
  });
  let maxKey = def.items.length;
  for (const l of v.extra ?? []) lines.push(item(++maxKey, esc(l)));
  if (v.patient) {
    lines.push(item(4, 'Patient mitnehmen: Pfleger bestechen', money(v.patient.bribe)), item(5, `Patient mitnehmen: Gegenleistung (${v.patient.ammo} Schuss Pistolenmunition)`));
    maxKey = 5;
  }
  return `<div class="sh-title">${esc(def.clerk ? (v.name ?? def.name) + ' · ' + def.clerk : v.name ?? def.name)}</div>` + (lines.length > 12 ? `<div class="sh-long">${lines.join('')}</div>` : lines.join('')) + // lange Listen enger, damit sie bei 720 Zeilen ganz zu sehen sind
    `<div class="sh-msg">${esc(v.msg)}</div><div class="sh-hint">${esc(maxKey > 10 ? 'Taste 1-0 (ab 11: Umschalt + Ziffer)' : `Taste 1-${maxKey}`)}: wählen · E/Esc: schließen</div>`;
}

/** HTML des Zuhause-Menüs (Einträge aus ui/homeMenu.ts). */
export function homeMenuHtml(title: string, labels: readonly string[], msg: string, mainPage: boolean): string {
  return `<div class="sh-title">${esc(title)}</div>` +
    list(labels.map((l, i) => item(i + 1, esc(l)))) +
    `<div class="sh-msg">${esc(msg)}</div><div class="sh-hint">Zifferntaste: wählen · E/Esc: ${mainPage ? 'schließen' : 'zurück'}</div>`;
}

const CLERK_HINT: Partial<Record<ShopKind, string>> = { doctor: 'E: Ärztin (Behandlung)', tavern: 'E: Beim Wirt bestellen', clothes: 'E: Verkäuferin (Kleidung)', barber: 'E: Friseurin (Frisur, Bart, Haarfarbe)', airport: 'E: Schalter (Rundflüge)', tower: 'E: Fluglotse (Wetter, Uhrzeit)', hangar: 'E: Mechaniker (Maschinen, Kauf)', bank: 'E: Schalter (Konto, Einzahlen, Abheben)', hospital: 'E: Ärztin (Behandlung, Patienten)', kiosk: 'E: Kasse (Tankrechnung, Snacks)', police: 'E: Wachtmeister (Verwarngeld, Sich stellen, Weste)', prison: 'E: Wärter (Anwalt, Kaution)', hotel: 'E: Rezeption (Zimmer, Suite)', realtor: 'E: Makler (Immobilien, Unternehmen)', office: 'E: Schreibtisch (Taxi-Zentrale)', gym: 'E: Trainingsplan (Krafttraining)', library: 'E: Lesepult (Lesen)', church: 'E: Opferstock (Spende)', bounty: 'E: Vermittler (Aufträge, Freikauf)', fire: 'E: Wachabteilung (Erste Hilfe, Schutzanzug)', station: 'E: Reisezentrum (Imbiss, Reiseproviant)', rescue: 'E: Rettungsassistent (Erstversorgung, Verbandskasten)', fbi: 'E: Agent (Lagebesprechung)', fbi2: 'E: Einsatzleiterin (Lage, Hinweise)', fbi3: 'E: Verwalter (Ausrüstung aus Beständen)' };

/** Was man an der Tür verlässt, je Gebäudeart (sonst „Gebäude“). */
const EXIT_NAME: Partial<Record<ShopKind, string>> = {
  bakery: 'Laden', clothes: 'Laden', shoes: 'Laden', optician: 'Laden', pharmacy: 'Apotheke', newsstand: 'Büdchen', grocery: 'Laden', books: 'Laden', flowers: 'Laden', bikes: 'Laden', tech: 'Laden', gifts: 'Laden', doctor: 'Praxis', tavern: 'Gaststätte',
  bounty: 'Büro', fire: 'Feuerwache', rescue: 'Rettungswache', station: 'Bahnhof', fbi: 'FBI-Hauptquartier',
  kiosk: 'Laden', barber: 'Salon', food: 'Laden', gun: 'Laden', jewelry: 'Laden', market: 'Laden', realtor: 'Büro', dealer: 'Autohaus', garage: 'Werkstatt',
  bank: 'Bank', hospital: 'Krankenhaus', infirmary: 'Sanitätsstation', police: 'Wache', prison: 'Gefängnis', home: 'Wohnung', house: 'Wohnung',
  office: 'Büro', school: 'Schule', kinder: 'Kindergarten', church: 'Kirche', library: 'Bibliothek', cafe: 'Café', gym: 'Fitnessstudio', hotel: 'Hotel', airport: 'Terminal',
};
/** Türhinweis im Innenraum, z. B. „E: Bank verlassen“. */
export const exitHint = (kind: ShopKind) => (groundOf(kind) ? 'E: Treppenhaus ins Erdgeschoss' : `E: ${EXIT_NAME[kind] ?? 'Gebäude'} verlassen`);

/** Hinweis im Innenraum: am Tresen (bedienen, ausrauben, Kasse leer), an der Tür (verlassen), sonst nichts. */
export function interiorHint(o: { kind: ShopKind; nearClerk: boolean; nearDoor: boolean; armedAim: boolean; emptyTill: boolean }): string {
  if (o.nearClerk) {
    if (o.armedAim) return o.emptyTill ? 'Die Kasse ist leer' : 'H: Kasse ausrauben';
    if (o.emptyTill) return 'Der Verkäufer bedient dich nicht mehr';
    return o.kind === 'home' ? 'E: Lager, Garage, Kleiderschrank, Bett' : (CLERK_HINT[o.kind] ?? 'E: Mit Verkäufer sprechen');
  }
  return o.nearDoor ? exitHint(o.kind) : '';
}
