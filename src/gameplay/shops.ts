import type { PlayerStats } from './health';
import type { Loadout } from '../combat/weapons';
import { TUNE_KEYS, type TuneKey } from './tuning';
import { FLEET_KINDS, MIL_FLEET, type FleetKind } from './fleet';

export type ShopKind = 'kiosk' | 'bank' | 'food' | 'gun' | 'garage' | 'dealer' | 'home' | 'hospital' | 'prison' | 'police' | 'market' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'hotel' | 'jewelry' | 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym';
/** Begehbare Gebäude ohne Verkäufer (Wohnhaus, Büro, Schule, Kindergarten): nur ansehen, kein Laden, nicht ausraubbar. */
export const PRIVATE_KINDS: ShopKind[] = ['house', 'office', 'school', 'kinder', 'church', 'library', 'gym'];
/** Einrichtungen (Krankenhaus, Gefängnis, Kommando, Terminal): nicht ausraubbar, Dienstleistungen statt Waren. */
export const SERVICE_KINDS: ShopKind[] = ['bank', 'hospital', 'prison', 'police', 'military', 'airport', 'realtor', 'tower', 'hangar', 'barracks', 'armory', 'infirmary', 'hotel', 'house', 'office', 'school', 'kinder', 'church', 'library', 'cafe', 'gym'];
/** Immobilien im Maklerbüro, gleiche Reihenfolge wie die Artikel (Schlüssel in PROPERTIES, Preise stimmen mit home.ts überein). */
export const REALTOR_STOCK = ['studio', 'loft', 'apartment', 'penthouse', 'villa', 'hillvilla', 'manor'] as const;

/** Fahrzeuge im Autohaus, gleiche Reihenfolge wie die Artikel (Schlüssel in VEHICLE_SPECS). */
export const DEALER_STOCK = ['bike', 'taxi', 'sedan', 'sport', 'scooter', 'hatch', 'suv', 'pickup', 'muscle'] as const;
export type DealerVehicle = typeof DEALER_STOCK[number];
/** Eigene Fahrzeuge: Autohaus-Ware und der Kampfpanzer aus der Militärbasis. */
export type OwnedVehicle = DealerVehicle | 'tank' | 'jeep' | 'apc';
/** Preis des Kampfpanzers im Kommando der Militärbasis. */
export const TANK_PRICE = 75000;
/** Höchstzahl gleichzeitig besessener Fahrzeuge. */
export const MAX_OWNED = 5;

export interface ShopItem { label: string; price: number }
export interface ShopDef { name: string; clerk: string; items: ShopItem[] }

export const SHOPS: Record<ShopKind, ShopDef> = {
  food: {
    name: 'Burger-Bude', clerk: 'Verkäuferin',
    items: [{ label: 'Burger: +80 Gesundheit', price: 25 }, { label: 'Großes Menü: volle Gesundheit', price: 60 }],
  },
  gun: {
    name: 'Waffen & Schutz', clerk: 'Händler',
    items: [
      { label: 'Schutzweste: +50 Panzerung', price: 200 },
      { label: 'Schnellfeuer-Umbau für die Pistole', price: 400 },
      { label: 'Maschinenpistole (Dauerfeuer)', price: 900 },
      { label: 'Schrotflinte (8 Kugeln, kurze Distanz)', price: 1200 },
      { label: 'Sturmgewehr (stark, präzise)', price: 2500 },
      { label: '5 Granaten', price: 250 },
      { label: 'Munition für alle Waffen', price: 120 },
      { label: 'Baseballschläger (Nahkampf, V)', price: 150 },
      { label: 'Revolver (6 Schuss, sehr stark, geht aus dem Autofenster)', price: 700 },
      { label: 'Scharfschützengewehr (Zielfernrohr, große Reichweite)', price: 4000 },
      { label: 'Kampfschrotflinte (Halbautomatik, 10 Schuss)', price: 2800 },
      { label: 'Selbstladegewehr (Zielfernrohr, Halbautomatik)', price: 3600 },
    ],
  },
  garage: {
    name: 'Werkstatt', clerk: 'Mechaniker',
    items: [
      { label: 'Reparatur deines letzten Wagens', price: 150 }, { label: 'Neulackierung deines letzten Wagens', price: 50 },
      { label: 'Motor-Tuning (Stufe 1 bis 3)', price: 800 }, { label: 'Panzerung (Stufe 1 bis 3)', price: 600 }, { label: 'Sportreifen (Stufe 1 bis 3)', price: 500 },
    ],
  },
  home: { name: 'Zuhause', clerk: 'Tresor', items: [] },
  house: { name: 'Wohnhaus', clerk: '', items: [] },
  office: { name: 'Büro', clerk: '', items: [] },
  school: { name: 'Schule', clerk: '', items: [] },
  kinder: { name: 'Kindergarten', clerk: '', items: [] },
  church: { name: 'Kirche', clerk: '', items: [] },
  library: { name: 'Bibliothek', clerk: '', items: [] },
  cafe: { name: 'Café', clerk: 'Barista', items: [{ label: 'Kaffee: +40 Gesundheit', price: 6 }, { label: 'Kuchen: +90 Gesundheit', price: 18 }] },
  gym: { name: 'Fitnessstudio', clerk: '', items: [] },
  jewelry: {
    name: 'Juwelier', clerk: 'Juwelier',
    items: [{ label: 'Silberkette (Glücksbringer): +30 Weste', price: 350 }, { label: 'Goldkette (Glücksbringer): +70 Weste', price: 900 }],
  },
  hotel: {
    name: 'Hotel', clerk: 'Rezeption',
    items: [{ label: 'Zimmer: ausschlafen, heilen, speichern', price: 60 }, { label: 'Suite: wie Zimmer, dazu Weste (+50)', price: 150 }],
  },
  kiosk: {
    name: 'Tankstellen-Kiosk', clerk: 'Kassierer',
    items: [{ label: 'Tankrechnung bezahlen', price: 0 }, { label: 'Snack: +30 Gesundheit', price: 8 }, { label: 'Kaffee: +60 Gesundheit', price: 15 }, { label: 'Benzinkanister: +30 % Sprit (Taste K)', price: 25 }],
  },
  bank: {
    name: 'Bank', clerk: 'Kassiererin',
    items: [
      { label: 'Abheben: $100', price: 0 }, { label: 'Abheben: $500', price: 0 }, { label: 'Alles abheben', price: 0 },
      { label: 'Einzahlen: $500', price: 0 }, { label: 'Alles einzahlen', price: 0 }, { label: 'Starthilfe: $300 (nur bei Geldnot)', price: 0 },
    ],
  },
  hospital: {
    name: 'Krankenhaus', clerk: 'Ärztin',
    items: [
      { label: 'Erste Hilfe: +100 Gesundheit', price: 40 },
      { label: 'Volle Behandlung: Gesundheit auffüllen', price: 90 },
      { label: 'Schutzweste: volle Panzerung', price: 250 },
    ],
  },
  market: {
    name: 'Marktstand', clerk: 'Händler',
    items: [{ label: 'Äpfel: +25 Gesundheit', price: 6 }, { label: 'Gemüsekorb: +60 Gesundheit', price: 18 }, { label: 'Frischer Saft: +100 Gesundheit', price: 30 }],
  },
  police: {
    name: 'Polizeiwache', clerk: 'Wachtmeister',
    items: [
      { label: 'Verwarngeld zahlen: Fahndung um 1 Stern senken', price: 250 },
      { label: 'Sich stellen: Fahndung beenden', price: 700 },
      { label: 'Schutzweste (Dienstbestand): volle Panzerung', price: 200 },
    ],
  },
  prison: {
    name: 'Gefängnis', clerk: 'Wärter',
    items: [
      { label: 'Anwalt: Fahndung um 2 Sterne senken', price: 400 },
      { label: 'Kaution: Fahndung beenden', price: 900 },
    ],
  },
  military: {
    name: 'Kommando', clerk: 'Quartiermeister',
    items: [
      { label: 'Kampfweste: volle Panzerung', price: 300 },
      { label: 'Sturmgewehr (Armeebestand)', price: 2000 },
      { label: '5 Granaten', price: 220 },
      { label: 'Munition für alle Waffen', price: 100 },
      { label: 'Kampfpanzer (steht danach auf dem Stellplatz vor dem Kommando)', price: TANK_PRICE },
      { label: 'Scharfschützengewehr (Armeebestand)', price: 3200 },
      { label: 'Leichtes MG (Armeebestand, 75 Schuss, Dauerfeuer)', price: 5200 },
      { label: 'Militärjeep (steht danach vor dem Kommando)', price: 14000 },
      { label: 'Radpanzer (gepanzert, steht danach vor dem Kommando)', price: 48000 },
      { label: 'Kampfhubschrauber (steht danach auf dem Rollfeld des Flughafens)', price: 140000 },
      { label: 'Militärjet (steht danach auf dem Rollfeld des Flughafens)', price: 230000 },
    ],
  },
  airport: {
    name: 'Flughafen-Terminal', clerk: 'Schalter',
    items: [
      { label: 'Flug in die Stadtmitte', price: 30 },
      { label: 'Flug zum Strand (Steg)', price: 60 },
      { label: 'Flug in den Norden (Tunnel)', price: 60 },
    ],
  },
  tower: {
    name: 'Flughafen-Tower', clerk: 'Fluglotse',
    items: [
      { label: 'Wetterlage: klarer Himmel', price: 80 },
      { label: 'Zeit: Morgen (7 Uhr)', price: 40 },
      { label: 'Zeit: Mittag (12 Uhr)', price: 40 },
      { label: 'Zeit: Nacht (23 Uhr)', price: 40 },
    ],
  },
  armory: {
    name: 'Waffenkammer', clerk: 'Waffenmeister',
    items: [
      { label: 'Munition für alle Waffen', price: 80 },
      { label: '5 Granaten', price: 200 },
      { label: 'Kampfweste: volle Panzerung', price: 250 },
      { label: 'Maschinenpistole (Armeebestand)', price: 900 },
    ],
  },
  infirmary: {
    name: 'Lazarett', clerk: 'Sanitäter',
    items: [
      { label: 'Verbandskasten (+150 Leben)', price: 50 },
      { label: 'Volle Behandlung', price: 120 },
      { label: 'Entlassungspapiere: Fahndung -2 Sterne', price: 700 },
    ],
  },
  barracks: {
    name: 'Kaserne', clerk: 'Unteroffizier',
    items: [
      { label: 'Kantinenessen (+100 Leben)', price: 30 },
      { label: 'Pritsche: schlafen bis zum Morgen (volle Gesundheit)', price: 60 },
      { label: 'Dienstbefehl fälschen (Fahndung -1 Stern)', price: 400 },
    ],
  },
  hangar: {
    name: 'Hangar', clerk: 'Mechaniker',
    items: [
      { label: 'Maschinen zurück auf ihre Plätze (auch Wracks)', price: 60 },
      { label: 'Propellermaschine kaufen (bleibt, wo du sie abstellst)', price: 25000 },
      { label: 'Kleinjet kaufen', price: 70000 },
      { label: 'Hubschrauber kaufen', price: 55000 },
      { label: 'Motorboot kaufen (liegt am Pier)', price: 8000 },
    ],
  },
  realtor: {
    name: 'Immobilienmakler', clerk: 'Maklerin',
    items: [
      { label: 'Studio am Bahnhof (2 Garagenplätze)', price: 8000 },
      { label: 'Loft in der Altstadt (3 Garagenplätze)', price: 14000 },
      { label: 'Apartment am Westring (3 Garagenplätze)', price: 19000 },
      { label: 'Penthouse im Zentrum (4 Garagenplätze)', price: 25000 },
      { label: 'Villa im Parkviertel (6 Garagenplätze)', price: 40000 },
      { label: 'Villa Hügelblick (7 Garagenplätze)', price: 65000 },
      { label: 'Herrenhaus am Park (9 Garagenplätze)', price: 120000 },
    ],
  },
  dealer: {
    name: 'Autohaus', clerk: 'Verkäufer',
    items: [
      { label: 'Motorrad (schnell, wendig)', price: 1500 },
      { label: 'Taxi (Fahrgäste, Trinkgeld)', price: 2500 },
      { label: 'Limousine (robust)', price: 3000 },
      { label: 'Sportwagen (Höchsttempo)', price: 6500 },
      { label: 'Roller (günstig, gemütlich)', price: 600 },
      { label: 'Kleinwagen (sparsam, wendig)', price: 1800 },
      { label: 'Geländewagen (stabil, hoch)', price: 4200 },
      { label: 'Pickup (robust, Ladefläche)', price: 3600 },
      { label: 'Muscle Car (laut, schnell)', price: 5200 },
    ],
  },
};

export interface ShopCtx {
  stats: PlayerStats;
  /** Offene Tankrechnung bezahlen (liefert die Antwort). */
  payFuel?: () => BuyResult;
  /** Hotelzimmer: schlafen (Suite mit Panzerung), liefert die Meldung. */
  hotelSleep?: (suite: boolean) => string;
  /** Benzinkanister einpacken (liefert false, wenn die Tasche voll ist). */
  addCanister?: () => boolean;
  /** Bankgeschäft (Index des Postens). */
  bank?: (index: number) => BuyResult;
  /** Preisfaktor durch das Spieler-Level (1 = voller Preis, siehe level.ts priceFactor). */
  priceFactor?: number;
  /** Inhaber-Vorteil (gameplay/business.ts): dieser Artikel ist gratis. */
  free?: (kind: ShopKind, index: number) => boolean;
  /** Erlaubte Zahl eigener Autos (Standard MAX_OWNED, steigt mit dem Level). */
  ownedCap?: number;
  /** Repariert den zuletzt gefahrenen Wagen: 'ok', 'none' (kein Wagen), 'full' (unbeschädigt), 'wrecked'. */
  repair(): 'ok' | 'none' | 'full' | 'wrecked';
  recolor(): boolean;
  /** Werkstatt: eine Tuning-Stufe für den letzten eigenen Wagen kaufen (prüft und zahlt selbst). */
  tune?(key: TuneKey): BuyResult;
  /** Hangar: eigenes Flugzeug, Hubschrauber oder Boot kaufen (prüft Platz und Geld, zahlt selbst). */
  buyFleet?(kind: FleetKind): BuyResult;
  /** Liefert ein Fahrzeug vor die Ladentür; false, wenn kein Platz mehr ist. */
  deliver?(vehicle: DealerVehicle): boolean;
  /** Militärbasis: Kampfpanzer auf den Stellplatz vor dem Kommando stellen; false, wenn kein Platz ist. */
  /** Militärfahrzeug auf einen freien Stellplatz vor dem Kommando setzen (Standard: Kampfpanzer). */
  deliverTank?(key?: 'tank' | 'jeep' | 'apc'): boolean;
  /** Waffen und Munition des Spielers. */
  loadout?: Loadout;
  /** Fahndung um n Sterne senken ('all' = beenden); false, wenn keine Fahndung läuft. */
  lowerWanted?(stars: number | 'all'): boolean;
  /** Schnellreise vom Flughafen. */
  travel?(dest: 'city' | 'beach' | 'north'): void;
  /** Kauf einer Immobilie beim Makler (zahlt selbst, siehe buyProperty). */
  buyEstate?(id: string): BuyResult;
  /** Tower: klarer Himmel (false, wenn er es schon ist) bzw. Tageszeit setzen. */
  clearSky?(): boolean;
  setDayTime?(t: number): void;
  /** Hangar: Flugzeuge zurück an ihre Plätze; Anzahl der versetzten Maschinen. */
  resetAircraft?(): number;
}

export interface BuyResult { ok: boolean; msg: string }

/** Kauft Artikel `index` im Laden `kind`. Prüft zuerst, ob der Kauf sinnvoll ist, erst dann wird gezahlt. */
export function buy(kind: ShopKind, index: number, ctx: ShopCtx): BuyResult {
  const item = SHOPS[kind].items[index];
  if (!item) return { ok: false, msg: 'Diesen Artikel gibt es nicht.' };
  const { stats } = ctx;
  if (kind === 'kiosk' && index === 0) return ctx.payFuel ? ctx.payFuel() : { ok: false, msg: 'Keine Rechnung offen.' };
  if (kind === 'bank') return ctx.bank ? ctx.bank(index) : { ok: false, msg: 'Die Bank ist geschlossen.' };
  if (kind === 'hangar' && index >= 1) return ctx.buyFleet ? ctx.buyFleet(FLEET_KINDS[index - 1]) : { ok: false, msg: 'Der Hangar ist geschlossen.' };
  if (kind === 'military' && index >= 9) return ctx.buyFleet ? ctx.buyFleet(MIL_FLEET[index - 9]) : { ok: false, msg: 'Der Flugdienst ist geschlossen.' };
  if (kind === 'garage' && index >= 2) return ctx.tune ? ctx.tune(TUNE_KEYS[index - 2]) : { ok: false, msg: 'Die Werkstatt ist geschlossen.' };
  const price = ctx.free?.(kind, index) ? 0 : Math.round(item.price * (ctx.priceFactor ?? 1));
  if (stats.money < price) return { ok: false, msg: 'Nicht genug Geld.' };
  const pay = () => { stats.money -= price; };

  if (kind === 'dealer') {
    if (!ctx.deliver) return { ok: false, msg: 'Kein Lieferservice verfügbar.' };
    if (!ctx.deliver(DEALER_STOCK[index])) return { ok: false, msg: `Dein Parkplatz ist voll (höchstens ${ctx.ownedCap ?? MAX_OWNED} Fahrzeuge).` };
    pay();
    return { ok: true, msg: 'Verkauft! Der Wagen steht vor der Tür.' };
  }

  if (kind === 'jewelry') {
    if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
    pay(); stats.addArmor(index === 0 ? 30 : 70);
    return { ok: true, msg: index === 0 ? 'Die Silberkette glänzt.' : 'Die Goldkette sitzt.' };
  }
  if (kind === 'hospital') {
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 0 ? 100 : 300);
    return { ok: true, msg: index === 0 ? 'Notdürftig versorgt.' : 'Wieder wie neu.' };
  }
  if (kind === 'hotel') {
    if (!ctx.hotelSleep) return { ok: false, msg: 'Die Rezeption ist unbesetzt.' };
    const price = Math.round(item.price * (ctx.priceFactor ?? 1));
    if (stats.money < price) return { ok: false, msg: 'Nicht genug Geld.' };
    stats.money -= price;
    return { ok: true, msg: ctx.hotelSleep(index === 1) };
  }
  if (kind === 'kiosk' && index === 3) {
    if (!ctx.addCanister || !ctx.addCanister()) return { ok: false, msg: 'Du kannst höchstens 3 Kanister tragen.' };
    pay();
    return { ok: true, msg: 'Kanister gekauft. Mit K nachfüllen.' };
  }
  if (kind === 'kiosk') { // Snack oder Kaffee
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 1 ? 30 : 60);
    return { ok: true, msg: index === 1 ? 'Lecker.' : 'Der Kaffee wirkt.' };
  }
  if (kind === 'market') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal([25, 60, 100][index] ?? 25);
    return { ok: true, msg: ['Knackige Äpfel.', 'Frisches Gemüse, gesund!', 'Der Saft belebt.'][index] ?? 'Danke!' };
  }
  if (kind === 'police') {
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Der Wachtmeister gibt dir eine Weste.' };
    }
    if (!ctx.lowerWanted || !ctx.lowerWanted(index === 0 ? 1 : 'all')) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: index === 0 ? 'Verwarngeld bezahlt. Eine Anzeige wird fallen gelassen.' : 'Du hast dich gestellt. Die Fahndung ist beendet.' };
  }
  if (kind === 'prison') {
    if (!ctx.lowerWanted || !ctx.lowerWanted(index === 0 ? 2 : 'all')) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: index === 0 ? 'Der Anwalt hat zwei Anzeigen vom Tisch.' : 'Kaution bezahlt. Die Fahndung ist beendet.' };
  }
  if (kind === 'military') {
    const lo = ctx.loadout;
    if (index === 4 || index === 7 || index === 8) {
      const key = index === 4 ? 'tank' : index === 7 ? 'jeep' : 'apc';
      if (!ctx.deliverTank) return { ok: false, msg: 'Der Fuhrpark ist geschlossen.' };
      if (!ctx.deliverTank(key)) return { ok: false, msg: `Kein Platz: Stellplätze belegt oder schon ${ctx.ownedCap ?? MAX_OWNED} eigene Fahrzeuge.` };
      pay();
      return { ok: true, msg: key === 'tank' ? 'Der Kampfpanzer steht vor dem Kommando. G oder Linksklick: Kanone, Maus: Turm.' : key === 'jeep' ? 'Der Militärjeep steht vor dem Kommando.' : 'Der Radpanzer steht vor dem Kommando. Fast nichts bringt ihn aus der Ruhe.' };
    }
    if (index === 0) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Kampfweste angelegt.' };
    }
    if (!lo) return { ok: false, msg: 'Das Waffenlager ist zu.' };
    if (index === 6) {
      if (lo.owned.has('lmg')) return { ok: false, msg: 'Das Leichte MG hast du schon.' };
      pay(); lo.give('lmg'); lo.select('lmg');
      return { ok: true, msg: 'Leichtes MG ausgegeben (Taste 0). 75 Schuss im Kasten, Dauerfeuer.' };
    }
    if (index === 5) {
      if (lo.owned.has('sniper')) return { ok: false, msg: 'Das Scharfschützengewehr hast du schon.' };
      pay(); lo.give('sniper'); lo.select('sniper');
      return { ok: true, msg: 'Scharfschützengewehr ausgegeben. Rechtsklick: Zielfernrohr.' };
    }
    if (index === 1) {
      if (lo.owned.has('rifle')) return { ok: false, msg: 'Das Sturmgewehr hast du schon.' };
      pay(); lo.give('rifle'); lo.select('rifle');
      return { ok: true, msg: 'Sturmgewehr ausgegeben.' };
    }
    if (index === 2) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay(); lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten ausgegeben.' };
    }
    if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
    pay();
    return { ok: true, msg: 'Munition aufgefüllt.' };
  }
  if (kind === 'tower') {
    if (index === 0) {
      if (!ctx.clearSky || !ctx.clearSky()) return { ok: false, msg: 'Der Himmel ist schon klar.' };
      pay();
      return { ok: true, msg: 'Der Lotse meldet: Wetterberuhigung folgt.' };
    }
    if (!ctx.setDayTime) return { ok: false, msg: 'Keine Verbindung zum Tower.' };
    pay(); ctx.setDayTime([0, 0.29, 0.5, 0.96][index]);
    return { ok: true, msg: 'Zeit umgestellt.' };
  }
  if (kind === 'armory') {
    const lo = ctx.loadout;
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (!lo) return { ok: false, msg: 'Die Waffenkammer ist zu.' };
    if (index === 0) {
      if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
      pay();
      return { ok: true, msg: 'Munition aufgefüllt.' };
    }
    if (index === 1) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay(); lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten ausgegeben.' };
    }
    if (lo.owned.has('smg')) return { ok: false, msg: 'Die hast du schon. Nimm Munition.' };
    pay(); lo.give('smg'); lo.select('smg');
    return { ok: true, msg: 'Maschinenpistole ausgegeben.' };
  }
  if (kind === 'infirmary') {
    if (index === 2) {
      if (!ctx.lowerWanted || !ctx.lowerWanted(2)) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
      pay();
      return { ok: true, msg: 'Die Papiere sind gefälscht, aber sie wirken: zwei Sterne weniger.' };
    }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 0 ? 150 : stats.maxHealth);
    return { ok: true, msg: index === 0 ? 'Verbunden.' : 'Wieder wie neu.' };
  }
  if (kind === 'barracks') {
    if (index === 0) {
      if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist satt und gesund.' };
      pay(); stats.heal(100);
      return { ok: true, msg: 'Eintopf. Schmeckt nach Kaserne, hilft aber.' };
    }
    if (index === 1) {
      pay(); stats.heal(stats.maxHealth);
      if (ctx.setDayTime) ctx.setDayTime(0.29);
      return { ok: true, msg: 'Geschlafen. Es ist Morgen, du bist wieder fit.' };
    }
    if (!ctx.lowerWanted || !ctx.lowerWanted(1)) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: 'Der Befehl wirkt: ein Stern weniger.' };
  }
  if (kind === 'hangar') {
    const n = ctx.resetAircraft ? ctx.resetAircraft() : 0;
    if (n <= 0) return { ok: false, msg: 'Alle Maschinen stehen schon an ihrem Platz.' };
    pay();
    return { ok: true, msg: `${n} Maschine${n > 1 ? 'n' : ''} zurückgebracht.` };
  }
  if (kind === 'realtor') {
    if (!ctx.buyEstate) return { ok: false, msg: 'Das Büro ist geschlossen.' };
    return ctx.buyEstate(REALTOR_STOCK[index]);
  }
  if (kind === 'airport') {
    if (!ctx.travel) return { ok: false, msg: 'Kein Flug verfügbar.' };
    pay();
    ctx.travel((['city', 'beach', 'north'] as const)[index]);
    return { ok: true, msg: 'Guten Flug!' };
  }

  if (kind === 'cafe') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist topfit, kein Bedarf.' };
    pay();
    stats.heal(index === 0 ? 40 : 90);
    return { ok: true, msg: index === 0 ? 'Ein starker Kaffee. Weiter geht es.' : 'Ein Stück Kuchen. Das tut gut.' };
  }
  if (kind === 'food') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist topfit, kein Hunger.' };
    pay();
    stats.heal(index === 0 ? 80 : 200);
    return { ok: true, msg: 'Lecker. Gesundheit aufgefüllt.' };
  }
  if (kind === 'gun') {
    if (index === 0) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay();
      stats.addArmor(50);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (index === 1) {
      if (stats.rapid) return { ok: false, msg: 'Die Pistole ist schon umgebaut.' };
      pay();
      stats.rapid = true;
      return { ok: true, msg: 'Pistole feuert jetzt schneller.' };
    }
    const lo = ctx.loadout;
    if (!lo) return { ok: false, msg: 'Das Waffenlager ist gerade zu.' };
    if (index >= 2 && index <= 4) {
      const id = (['smg', 'shotgun', 'rifle'] as const)[index - 2];
      if (lo.owned.has(id)) return { ok: false, msg: 'Die hast du schon. Kauf Munition.' };
      pay();
      lo.give(id);
      lo.select(id);
      return { ok: true, msg: 'Gekauft und einsatzbereit (Tasten 1 bis 0 wechseln die Waffe).' };
    }
    if (index === 5) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay();
      lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten gekauft (Taste 7 wählt sie, G wirft).' };
    }
    if (index === 6) {
      if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
      pay();
      return { ok: true, msg: 'Munition aufgefüllt.' };
    }
    if (index >= 8) {
      const id = (['revolver', 'sniper', 'autoshot', 'dmr'] as const)[index - 8];
      if (lo.owned.has(id)) return { ok: false, msg: 'Die hast du schon. Kauf Munition.' };
      pay(); lo.give(id); lo.select(id);
      const msgs = { revolver: 'Revolver gekauft. Er geht auch aus dem Autofenster.', sniper: 'Scharfschützengewehr gekauft. Rechtsklick blickt durchs Zielfernrohr.', autoshot: 'Kampfschrotflinte gekauft (Taste 8). Zehn Schuss, schnell hintereinander.', dmr: 'Selbstladegewehr gekauft (Taste 9). Rechtsklick zoomt.' } as const;
      return { ok: true, msg: msgs[id] };
    }
    if (lo.bat) return { ok: false, msg: 'Den Schläger hast du schon.' };
    pay();
    lo.bat = true;
    return { ok: true, msg: 'Schläger gekauft: V schlägt jetzt hart zu.' };
  }
  if (index === 0) {
    const r = ctx.repair();
    if (r === 'none') return { ok: false, msg: 'Du hast keinen Wagen hier.' };
    if (r === 'full') return { ok: false, msg: 'Dein Wagen ist unbeschädigt.' };
    if (r === 'wrecked') return { ok: false, msg: 'Totalschaden. Da hilft nur ein neuer Wagen.' };
    pay();
    return { ok: true, msg: 'Wagen repariert.' };
  }
  if (!ctx.recolor()) return { ok: false, msg: 'Du hast keinen Wagen hier.' };
  pay();
  return { ok: true, msg: 'Neue Farbe, neuer Look.' };
}

/** Ankaufpreis einer Werkstatt für ein fremdes Auto: wächst mit Tempo und Beschleunigung, sinkt mit Schaden (Hehlerabschlag inklusive). */
/** Gestohlene Wagen bringen nur einen Bruchteil des Neupreises (sonst lohnt Autodiebstahl mehr als jede Mission). */
const SELL_FACTOR = 0.35;
export function carSellValue(spec: { maxSpeed: number; accel: number; kind?: string }, hp: number): number {
  const base = spec.maxSpeed * spec.maxSpeed * 1.1 + spec.accel * 60;
  const kind = spec.kind === 'bike' ? 0.5 : spec.kind === 'bus' ? 0.8 : 1;
  const raw = base * kind * SELL_FACTOR * (0.35 + 0.65 * Math.max(0, Math.min(100, hp)) / 100);
  return Math.max(50, Math.round(raw / 10) * 10);
}

/** Beute eines Ladenüberfalls je Geschäftsart (Spanne), `r` in 0..1. */
export function robberyLoot(kind: ShopKind, r: number): number {
  const range: Record<ShopKind, [number, number]> = { kiosk: [80, 260], hotel: [0, 0], house: [0, 0], office: [0, 0], school: [0, 0], kinder: [0, 0], church: [0, 0], library: [0, 0], cafe: [0, 0], gym: [0, 0], jewelry: [900, 2600], bank: [1500, 4000], food: [120, 380], gun: [300, 800], garage: [200, 550], dealer: [500, 1500], home: [0, 0], hospital: [0, 0], prison: [0, 0], police: [0, 0], market: [0, 0], military: [0, 0], airport: [0, 0], realtor: [0, 0], tower: [0, 0], hangar: [0, 0], barracks: [0, 0], armory: [0, 0], infirmary: [0, 0] };
  const [a, b] = range[kind];
  return Math.round((a + (b - a) * r) / 10) * 10;
}

/** Beute eines überfallenen Passanten (meist wenig, manchmal viel). */
export function muggingLoot(r: number): number {
  return Math.round((15 + r * r * 160) / 5) * 5;
}
