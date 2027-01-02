import type { PlayerStats } from './health';
import type { Loadout } from '../combat/weapons';
import type { TuneKey } from './tuning';
import type { FleetKind } from './fleet';
import { BARBER_ITEMS, type HairChoice } from './barber';
import { BONN_DEFS, type BonnKind } from './bonnShops';
import { CHARGES_PRICE, NVG_PRICE, SMOKES_PRICE, type Gear } from './gear';

export type ShopKind = BonnKind | 'kiosk' | 'bank' | 'food' | 'gun' | 'garage' | 'dealer' | 'home' | 'hospital' | 'prison' | 'police' | 'market' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'hotel' | 'jewelry' | 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'barber' | 'gym' | 'bounty' | 'fire' | 'rescue' | 'station' | 'fbi' | 'fbi2' | 'fbi3';
/** Begehbare Gebäude ohne Verkäufer (Wohnhaus, Büro, Schule, Kindergarten): nur ansehen, kein Laden, nicht ausraubbar. */
export const PRIVATE_KINDS: ShopKind[] = ['house', 'office', 'school', 'kinder', 'church', 'library', 'gym'];
/** Einrichtungen (Krankenhaus, Gefängnis, Kommando, Terminal): nicht ausraubbar, Dienstleistungen statt Waren. */
export const SERVICE_KINDS: ShopKind[] = ['bank', 'hospital', 'prison', 'police', 'military', 'airport', 'realtor', 'tower', 'hangar', 'barracks', 'armory', 'infirmary', 'hotel', 'house', 'office', 'school', 'kinder', 'church', 'library', 'cafe', 'gym', 'bounty', 'fire', 'rescue', 'station', 'fbi', 'doctor', 'fbi2', 'fbi3'];
/** Immobilien im Maklerbüro, gleiche Reihenfolge wie die Artikel (Schlüssel in PROPERTIES, Preise stimmen mit home.ts überein). */
export const REALTOR_STOCK = ['studio', 'loft', 'apartment', 'penthouse', 'villa', 'hillvilla', 'manor'] as const;

/** Fahrzeuge im Autohaus, gleiche Reihenfolge wie die Artikel (Schlüssel in VEHICLE_SPECS). */
export const DEALER_STOCK = ['bike', 'taxi', 'sedan', 'sport', 'scooter', 'hatch', 'suv', 'pickup', 'muscle', 'flatbed'] as const;
export type DealerVehicle = typeof DEALER_STOCK[number];
/** Eigene Fahrzeuge: Autohaus-Ware und der Kampfpanzer aus der Militärbasis. */
export type OwnedVehicle = DealerVehicle | 'tank' | 'jeep' | 'apc' | 'armytruck';
/** Preis des Kampfpanzers im Kommando der Militärbasis. */
export const TANK_PRICE = 75000;
/** Höchstzahl gleichzeitig besessener Fahrzeuge. */
export const MAX_OWNED = 5;

export interface ShopItem { label: string; price: number }
export interface ShopDef { name: string; clerk: string; items: ShopItem[] }

/** Angebot am Marktstand; auf dem Weihnachtsmarkt bei gleicher Wirkung andere Waren (`footActions.ts` tauscht beim Öffnen). */
export const WOCHENMARKT = { name: 'Marktstand', clerk: 'Händler', items: [{ label: 'Äpfel: +25 Gesundheit', price: 6 }, { label: 'Gemüsekorb: +60 Gesundheit', price: 18 }, { label: 'Frischer Saft: +100 Gesundheit', price: 30 }] };
export const WINTERMARKT: typeof WOCHENMARKT = { name: 'Weihnachtsmarkt', clerk: 'Händler', items: [{ label: 'Gebrannte Mandeln: +25 Gesundheit', price: 6 }, { label: 'Reibekuchen mit Apfelmus: +60 Gesundheit', price: 18 }, { label: 'Heißer Punsch: +100 Gesundheit', price: 30 }] };
export const SHOPS: Record<ShopKind, ShopDef> = {
  ...BONN_DEFS,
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
      // Aufsätze für die Waffe in der Hand (combat/mods.ts, Reihenfolge wie MOD_IDS); das Menü nennt die Waffe
      { label: 'Schalldämpfer', price: 900 }, { label: 'Visier', price: 700 }, { label: 'Großes Magazin', price: 600 },
      { label: 'Andere Waffe für Aufsätze', price: 0 },
    ],
  },
  garage: {
    name: 'Werkstatt', clerk: 'Mechaniker',
    items: [
      { label: 'Reparatur deines letzten Wagens', price: 150 }, { label: 'Neulackierung mit neuem Kennzeichen', price: 120 },
      { label: 'Motor-Tuning (Stufe 1 bis 3)', price: 800 }, { label: 'Panzerung (Stufe 1 bis 3)', price: 600 }, { label: 'Sportreifen (Stufe 1 bis 3)', price: 500 },
    ],
  },
  home: { name: 'Zuhause', clerk: 'Tresor', items: [] },
  house: { name: 'Wohnhaus', clerk: '', items: [] },
  office: { name: 'Büro', clerk: '', items: [] },
  school: { name: 'Schule', clerk: '', items: [] },
  kinder: { name: 'Kindergarten', clerk: '', items: [] },
  church: { name: 'Kirche', clerk: '', items: [{ label: 'Spende: nächster Tod oder Festnahme kostet nur die Hälfte', price: 150 }] },
  library: { name: 'Bibliothek', clerk: '', items: [{ label: 'Lesen: +40 XP (einmal je Spieltag)', price: 0 }] },
  cafe: { name: 'Café', clerk: 'Barista', items: [{ label: 'Kaffee: +40 Gesundheit', price: 6 }, { label: 'Kuchen: +90 Gesundheit', price: 18 }] },
  gym: { name: 'Fitnessstudio', clerk: '', items: [{ label: 'Krafttraining: +8 Höchstleben (bis +40, einmal je Spieltag)', price: 80 }] },
  barber: { name: 'Friseur', clerk: 'Friseurin', items: BARBER_ITEMS },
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
      { label: 'Abheben: 100 €', price: 0 }, { label: 'Abheben: 500 €', price: 0 }, { label: 'Alles abheben', price: 0 },
      { label: 'Einzahlen: 500 €', price: 0 }, { label: 'Alles einzahlen', price: 0 }, { label: 'Starthilfe: 300 € (nur bei Geldnot)', price: 0 },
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
  market: { ...WOCHENMARKT },
  bounty: { name: 'Kopfgeldbüro', clerk: 'Vermittler', items: [] },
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
      { label: 'Kampfpanzer (vor dem Kommando)', price: TANK_PRICE },
      { label: 'Scharfschützengewehr (Armeebestand)', price: 3200 },
      { label: 'Leichtes MG (75 Schuss, Dauerfeuer)', price: 5200 },
      { label: 'Militärjeep (vor dem Kommando)', price: 14000 },
      { label: 'Radpanzer (vor dem Kommando)', price: 48000 },
      { label: 'Kampfhubschrauber (Rollfeld am Flughafen)', price: 140000 },
      { label: 'Militärjet (Rollfeld am Flughafen)', price: 230000 },
      { label: 'Raketenwerfer (dazu je Kauf 2 Raketen)', price: 7500 },
      { label: 'Truppentransporter (6×6, vor dem Kommando)', price: 36000 },
      { label: 'Patrouillenboot (gepanzert, am Pier)', price: 42000 },
      { label: 'Nachtsichtgerät (Taste N: ein/aus)', price: NVG_PRICE },
      { label: '2 Sprengladungen (U legen, O zünden)', price: CHARGES_PRICE },
      { label: '3 Rauchgranaten (L werfen, nimmt die Sicht)', price: SMOKES_PRICE },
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
  fire: {
    name: 'Feuerwache', clerk: 'Wachführer',
    items: [
      { label: 'Erste Hilfe durch die Wache: +60 Gesundheit', price: 30 },
      { label: 'Feuerschutzanzug (Dienstbestand): volle Panzerung', price: 220 },
      { label: 'Spende für die Wache', price: 50 },
    ],
  },
  station: {
    name: 'Bahnhofshalle', clerk: 'Reiseberater',
    items: [
      { label: 'Kaffee und Brezel vom Bäcker: +35 Gesundheit', price: 6 },
      { label: 'Reiseproviant: belegtes Brötchen und Saft, volle Gesundheit', price: 25 },
      { label: 'Fahrplanheft (Souvenir) und Spende an die Bahnhofsmission', price: 20 },
    ],
  },
  rescue: {
    name: 'Rettungswache', clerk: 'Rettungsassistent',
    items: [
      { label: 'Erstversorgung im Behandlungsraum: +60 Gesundheit', price: 40 },
      { label: 'Verbandskasten und Wärmedecke: volle Gesundheit', price: 120 },
      { label: 'Spende für den Rettungsdienst', price: 50 },
    ],
  },
  fbi: { name: 'FBI-Hauptquartier', clerk: 'Agent', items: [{ label: 'Lagebesprechung: aktuelle Fahndung und Einsatzlage', price: 0 }] },
  // Stockwerke des Hauptquartiers (gameplay/floors.ts)
  fbi2: {
    name: 'Ermittlungsabteilung', clerk: 'Einsatzleiterin',
    items: [
      { label: 'Lagebesprechung: aktuelle Fahndung und Einsatzlage', price: 0 },
      { label: 'Hinweis aus den Akten: Ort des nächsten Päckchens aufs Navi', price: 350 },
    ],
  },
  fbi3: {
    name: 'Asservatenkammer', clerk: 'Verwalter',
    items: [
      { label: 'Beschlagnahmte Munition für alle Waffen', price: 60 },
      { label: 'Schutzweste aus Beständen: volle Panzerung', price: 180 },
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
      { label: 'Abschleppwagen (Ladefläche, Abschleppdienst mit J)', price: 9000 },
    ],
  },
};

export interface ShopCtx {
  stats: PlayerStats;
  /** Aktuelle Fahndungsstufe (Lagebesprechung am FBI-Schalter). */
  wantedStars?: number;
  /** Nächstes ungefundenes Päckchen aufs Navi legen (liefert false, wenn keins mehr fehlt). */
  tipPackage?: () => boolean;
  /** Studio, Bibliothek, Kirche (gameplay/wellness.ts): prüft und zahlt selbst. */
  visit?: (kind: ShopKind, price: number) => BuyResult;
  /** Friseur: aktuelle Wahl und neue übernehmen (Figur, Spielstand). */
  hair?: HairChoice;
  /** Trägt der Spieler gerade eine Mütze? Dann sieht man die Frisur nicht. */
  capped?: boolean;
  restyle?(next: HairChoice): void;
  /** Modehaus: Kleidung wechseln (Stelle in `OUTFITS`); false, wenn der Spieler sie schon trägt. */
  dress?(outfit: number): boolean;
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
  deliverTank?(key?: 'tank' | 'jeep' | 'apc' | 'armytruck'): boolean;
  /** Kommando-Ausrüstung (Nachtsicht, Sprengladungen, Rauchgranaten). */
  gear?: Gear;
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
  const range: Record<ShopKind, [number, number]> = { bakery: [70, 220], clothes: [180, 520], shoes: [140, 420], optician: [160, 480], pharmacy: [150, 460], newsstand: [60, 200], grocery: [200, 620], books: [80, 260], flowers: [60, 190], bikes: [160, 500], tech: [260, 780], doctor: [0, 0], gifts: [60, 210], tavern: [150, 450], kiosk: [80, 260], hotel: [0, 0], house: [0, 0], office: [0, 0], school: [0, 0], kinder: [0, 0], church: [0, 0], library: [0, 0], cafe: [0, 0], gym: [0, 0], barber: [90, 320], jewelry: [900, 2600], bank: [1500, 4000], food: [120, 380], gun: [300, 800], garage: [200, 550], dealer: [500, 1500], home: [0, 0], hospital: [0, 0], prison: [0, 0], police: [0, 0], market: [0, 0], military: [0, 0], airport: [0, 0], realtor: [0, 0], tower: [0, 0], hangar: [0, 0], barracks: [0, 0], armory: [0, 0], infirmary: [0, 0], bounty: [0, 0], fire: [0, 0], rescue: [0, 0], station: [0, 0], fbi: [0, 0], fbi2: [0, 0], fbi3: [0, 0] };
  const [a, b] = range[kind];
  return Math.round((a + (b - a) * r) / 10) * 10;
}

/** Beute eines überfallenen Passanten (meist wenig, manchmal viel). */
export function muggingLoot(r: number): number {
  return Math.round((15 + r * r * 160) / 5) * 5;
}
