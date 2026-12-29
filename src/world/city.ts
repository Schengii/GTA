import { adoptSpecials, type Owned, type Special } from './specials';
import { railGround } from './rail';
import { riverGround } from './river';
import { footbridgeHeight } from './footbridge';
import { type YardSpot } from './courtyards';
import { hashCoords } from './rng';
import { nodeKind } from './network';
import { type District } from './names';
import type { Label } from '../render/labels';
import { isCityChunk, terrainSurface } from './terrain';
import type { TerrainNet } from './terrainNet';
import { RAMP_H, rampAt } from './ramps';
import { overpassAxis, overpassHeight } from './overpass';
import { wedgePush } from './rampSolid';
import type { StationKind } from './civic';

/** Ein Block (bebaubare Fläche) ist BLOCK breit, dazwischen liegt eine Straße der Breite ROAD. */
import { BLOCK, ROAD, CELL, CHUNK_CELLS, CHUNK_SIZE } from './dims';
import { separateTops } from './topSeams';
import type { StreetModel } from './propShapes';
export { BLOCK, ROAD, CELL, CHUNK_CELLS, CHUNK_SIZE };
export const SIDEWALK_H = 0.25;
/** Unterkante gewöhnlicher Häuser mit Ladenzeile: daran erkennt der Wand-Shader sie. */
export const SHOP_ROW_Y = SIDEWALK_H + 0.004;

/** y = Unterkante (fehlt in der Stadt: Gehwegniveau). */
export interface Box extends Owned { x: number; z: number; w: number; d: number; h: number; color: number; y?: number; /** Gewöhnliches Haus: Ladenzeile mit Namen und Auslagen im Erdgeschoss (Sonderbauten nicht) */ row?: boolean }
/**
 * Grundstück, dessen Einzelteile `world/lotScene.ts` (nachgeladen) zeichnet: Baustelle, Schrottplatz, offener Parkplatz oder ein
 * kleiner Platz, wo eine Fußgängerbrücke ein Haus verdrängt hat. Boden, Hindernisse und Schilder stehen weiter in den Chunk-Daten.
 */
export interface SiteSpot { kind: 'build' | 'scrap' | 'park' | 'plaza' | 'deck' | 'steg'; x: number; z: number; w: number; d: number; seed: number; /** Tor zur Straße (+1: nach +z) */ out?: 1 | -1; /** Autostapel des Schrottplatzes (Lage zur Mitte, Anzahl) */ stacks?: [number, number, number][]; /** Seite des Platzes, an der die Treppe liegt (Streifen frei halten) */ stair?: number }
export interface BlockInfo { x: number; z: number; park: boolean }
export interface ChunkData {
  cx: number; cz: number;
  /** 'wild' = Gelände mit Landstraßen statt Stadtraster. */
  kind: 'city' | 'wild';
  /** Kachel der Hauptstadt Bonn: Boden und Häuser zeichnet `bonn/bonnScene.ts`, hier stehen nur Bäume, Laternen und Möbel. */
  bonn?: true;
  buildings: Box[];
  /** Oberstufen von Hochhäusern (Rücksprung); y = Unterkante. Keine eigene Kollision nötig (liegt im Grundriss). */
  towers: (Box & { y: number } & Owned)[];
  blocks: BlockInfo[];
  /** `y` und `ry` nur außerhalb des Stadtrasters (Bonn): Fußhöhe und Richtung des Auslegers. */
  /** `form`: Bauform aus `LAMP_KITS` (`propShapes.ts`), sonst die Laterne der Stadt. */
  lamps: { x: number; z: number; y?: number; ry?: number; form?: string }[];
  /** kind 0 = Nadelbaum, 1 = Laubbaum */
  trees: { x: number; z: number; s: number; kind: 0 | 1; y?: number; /** Zierkirsche */ cherry?: true }[];
  dashes: { x: number; z: number; alongX: boolean }[];
  /** Feine Straßenmöbel-Modelle für den Nahbereich (siehe `Furniture`). */
  furniture?: Furniture[];
  /** Menschen am Strand (siehe `BeachPerson`). */
  people?: BeachPerson[];
  /** Sondergebäude mit Modell aus Blender (`specials.ts`); ihre einfachen Teile verweisen darauf (`sp`). */
  specials: Special[];
  /** Dachaufbauten (Klimaanlagen, Treppenhäuser); y = Unterkante. */
  roofs: { sp?: Special; x: number; z: number; w: number; d: number; h: number; y: number }[];
  /** Zebrastreifen-Balken; alongX = Balken ist 3 m lang in z-Richtung, schmal in x. */
  crosswalks: { x: number; z: number; alongX: boolean }[];
  /** Markisen über Schaufenstern. */
  /** `out`: ragt nach +x/+z (1) oder -x/-z (-1) aus der Wand. */
  awnings: { x: number; z: number; w: number; d: number; y: number; color: number; out: 1 | -1 }[];
  /** Sockel und Gesimse (reine Optik, kein Fensterraster). */
  trims: { sp?: Special; x: number; z: number; w: number; d: number; y: number; h: number; color: number }[];
  /** Satteldächer; rot 0 = First entlang z, rot 1 = First entlang x. */
  gables: { sp?: Special; x: number; z: number; w: number; d: number; y: number; h: number; rot: 0 | 1; color: number; /** Mansarddach: steile Seiten, oben flach (`rot` ohne Bedeutung) */ mansard?: boolean }[];
  /** Antennenmasten mit Warnleuchte auf Hochhäusern; y = Dachkante. */
  antennas: { sp?: Special; x: number; z: number; y: number; h: number }[];
  /** Ladeneingänge: Türpunkt auf dem Gehweg, Fassadennormale (nx,nz), Art des Ladens. */
  /** Polizeiwachen (Karte): big = Hauptwache. */
  /** Geldautomaten (Standplatz davor, Blickrichtung nx, nz). */
  atms?: { x: number; z: number; nx: number; nz: number }[];
  /** Zapfsäulen (Standplatz des Autos daneben). */
  pumps?: { x: number; z: number; /** Säule, an der getankt wird (Standplatz liegt daneben). */ col?: { x: number; z: number }; /** Kartenzahlung an der Säule (Bonn, dort hat das Kassenhaus keinen Raum) */ karte?: true }[];
  /** Marktstände; `back` = Seite des Händlers (+1: +z), die Kundschaft steht gegenüber in der Gasse. */
  stalls?: { x: number; z: number; back: 1 | -1 }[];
  /** Sitzplätze auf Bänken (Hüftpunkt, Blickrichtung rotation.y); Passanten setzen sich beim Halt hin. */
  seats?: Seat[];
  stations?: { x: number; z: number; big: boolean; /** Markierte Stellplätze der Wache (Fahrzeugmitte, Fahrtrichtung: Nase zum Gebäude). */ bays?: { x: number; z: number; heading: number }[]; kind?: StationKind; /** Eingang nach -z statt +z (`turnLot`) */ turned?: boolean }[];
  shops: { sp?: Special; /** Verkauf über den Tresen: ohne Schild, Fußmatte und Tür */ open?: boolean; x: number; z: number; nx: number; nz: number; /** Name auf dem Schild und Bodenhöhe der Tür (Läden in Bonn) */ name?: string; y?: number; kind: import('../gameplay/bonnShops').BonnKind | 'kiosk' | 'hotel' | 'jewelry' | 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym' | 'barber' | 'bank' | 'food' | 'gun' | 'garage' | 'dealer' | 'home' | 'hospital' | 'prison' | 'police' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'fire' | 'rescue' | 'station' | 'fbi'; /** Immobilien-Schlüssel (kind 'home') */ prop?: string; /** Werkstatt mit Autoankauf */ buys?: boolean }[];
  /** Parkplätze für abgestellte, unbenutzte Autos (Kennung, Ausrichtung, Zufallswert für Modell und Farbe). */
  parking: { x: number; z: number; heading: number; id: string; seed: number; y?: number; /** längstes Fahrzeug, das hier passt (Parkhaus) */ len?: number; /** fester Wagen (Dienstwagen in Bonn) */ spec?: import('../vehicles/vehicle').VehicleSpec; /** festes Modell (Einsatzfahrzeug an der Wache) statt Alltagsauto */ model?: 'ambulance' | 'firetruck' | 'taxi' | 'bus' | 'coach' | 'shuttle' }[];
  /** Ampelmasten: Position und Fahrtrichtung (dx,dz), für die der Mast gilt. */
  signals: { x: number; z: number; dx: number; dz: number; /** Fußhöhe (fehlt in der Stadt) */ y?: number; /** Ausleger mit zweitem Signalkopf über der Fahrspur (`hangSignals`). */ arm?: boolean }[];
  /** Straßenmöbel als Quader (Fahrbahnrand, Haltestellen, Hydranten, Mülleimer, Bänke); y = Unterkante. */
  props: Prop[];
  /** Straßenbeläge über der Fahrbahn: 0 Kopfsteinpflaster, 1 rote Klinker (Spielstraße), 2 Betonplatten. */
  pavings?: { x: number; z: number; w: number; d: number; kind: 0 | 1 | 2 }[];
  /** Selbstleuchtende Quader (Tunnelbeleuchtung). */
  glows: Prop[];
  /** Lichtflecken auf dem Boden (Bahnsteige), nur nachts sichtbar: Mitte, Höhe, Breite, Tiefe. */
  lit?: { x: number; y: number; z: number; w: number; d: number }[];
  /** Bushaltestellen: Haltepunkt der Busmitte auf der rechten Spur und Fahrtrichtung. */
  busStops: { x: number; z: number; dx: number; dz: number }[];
  /** Parkhäuser mit befahrbaren Ebenen (`groundHeight`). */
  decks?: Deck[];
  /** Fertiges Geländenetz (nur Wildnis, nur aus dem Hintergrund). */
  net?: TerrainNet;
  /** Runde Hindernisse (Laternen, Ampelmasten, Baumstämme, Hydranten, Mülleimer, Haltestellenpfosten): Kreis r, Höhe h über dem Gehweg. */
  colliders: Collider[];
  /** Grundstücke mit eigener Ausstattung (`world/lotScene.ts`). */
  sites: SiteSpot[];
  /** Ausstattung der Innenhöfe (Lage; gezeichnet in `yardDetail.ts`). */
  yards?: YardSpot[];
  /** Straßenschilder, Hausnummern und Plakate (Texte, siehe render/labels.ts). */
  labels: Label[];
}

/** y = Unterkante (fehlt in der Stadt: Gehwegniveau). */
export interface Collider { x: number; z: number; r: number; h: number; y?: number; /** Parkbank: beim Zerschlagen entfallen die Sitzplätze in der Nähe */ bench?: true; /** Zerbrechliches Straßenmöbel: Bereich [von, bis) in den Props des Chunks, den ein Aufprall wegschleudert */ br?: [number, number]; /** Mast: Laterne oder Ampel (Index in lamps bzw. signals des Chunks), kippt bei hartem Aufprall um */ pole?: { kind: 'lamp' | 'signal'; i: number }; /** Leuchtflächen [von, bis) in den glows des Chunks, die mit dem zerbrechlichen Möbel (`br`) verschwinden */ bg?: [number, number]; /** Mast mit eigener Zerstörung (Straßenbahn-Signal): kippt bei hartem Aufprall um, liefert die Rückstellung für den Bautrupp */ fell?: () => () => void; /** Weiches Hindernis: Fahrzeuge fahren hindurch und werfen es um (`cone` fliegt weg, `sign` kippt mit Tafel um); Fußgänger stoßen weiter dagegen */ soft?: 'cone' | 'sign'; /** Schildtafel beim Umkippen: Farbe, Breite, Höhe */ plate?: [number, number, number]; /** Kennung der Beschriftungen (`Label.sign`), die mit dem Mast verschwinden */ sign?: number }

/** Form eines Straßenmöbels (Standard Quader): cyl = Zylinder, round = Quader mit runden Kanten, hydrant, cone = Leitkegel, glass = Glasscheibe (durchscheinend). */
export type PropShape = 'cyl' | 'round' | 'hydrant' | 'cone' | 'glass' | 'rock' | 'cactus' | 'palm' | 'fronds' | 'bush' | 'dune' | 'fruit' | 'flowers';
/** Feines Modell aus Blender für ein Möbel: ersetzt im Nahbereich die Teile `br` [von, bis) der Props, in der Ferne bleiben diese. Vorderseite bei `ry` = 0 nach +z. */
export interface Furniture { model: StreetModel; x: number; y: number; z: number; ry: number; /** Maßstab */ s?: number; /** Neigung (rad) um die eigene z-Achse: +x geht nach oben */ tilt?: number; /** Farbe für weiße Modelle (`-Farbe`) */ tint?: number; /** Reichweite gegenüber der üblichen nach Größe (Standard 1) */ reach?: number; br: [number, number] }
/** Badegast oder Verkäufer: in der Ferne Quader (`br`), nah eine Spielfigur (`beachLife.ts`). `ry` = Blickrichtung (liegend: Füße). */
export interface BeachPerson { /** Nur am Tag da (Picknick) */ tags?: true; pose: 'stand' | 'lie' | 'sit' | 'swim' | 'play' | 'fish' | 'sell'; x: number; y: number; z: number; ry: number; skin: number; cloth: number; br: [number, number]; /** Volleyball: Spielfeld */ team?: string }
export interface Prop extends Owned { x: number; y: number; z: number; w: number; h: number; d: number; color: number; shape?: PropShape; /** Drehung um die Hochachse (nur Pflanzen) */ ry?: number }

/** Drehung, mit der die Vorderseite eines Modells von der Blockkante zur Straße zeigt (`inward` = Richtung ins Blockinnere quer zur Kante). */
export const faceStreet = (alongX: boolean, inward: number) => (alongX ? (inward < 0 ? 0 : Math.PI) : -inward * Math.PI / 2);

/**
 * Parkbank: zwei gusseiserne Seitenteile, drei Sitzlatten und zwei Lehnenlatten. Mitte (x, z), Länge entlang der Achse ax,
 * back = Richtung (±1) quer zur Achse, in der die Lehne liegt.
 */
export interface Seat { x: number; z: number; ry: number }
export function benchProps(data: Pick<ChunkData, 'props' | 'furniture'>, x: number, z: number, ax: 'x' | 'z', back: number, y = SIDEWALK_H, seats?: Seat[], cols?: Collider[]) {
  const out = data.props, n0 = out.length;
  if (seats) { // zwei Sitze je Bank, Blick weg von der Lehne, Hüfte etwas zur Lehne hin
    const ry = ax === 'x' ? (back < 0 ? 0 : Math.PI) : (back < 0 ? Math.PI / 2 : -Math.PI / 2);
    for (const a of [-0.45, 0.45]) seats.push(ax === 'x' ? { x: x + a, z: z + 0.1 * back, ry } : { x: x + 0.1 * back, z: z + a, ry });
  }
  const put = (along: number, across: number, py: number, la: number, lc: number, h: number, color: number) =>
    out.push(ax === 'x' ? { x: x + along, y: py, z: z + across * back, w: la, h, d: lc, color } : { x: x + across * back, y: py, z: z + along, w: lc, h, d: la, color });
  for (const a of [-0.75, 0.75]) put(a, 0.02, y, 0.06, 0.5, 0.42, 0x24272b);
  put(0, 0, y + 0.42, 1.8, 0.44, 0.04, 0x7a5a3a);
  put(0, 0.24, y + 0.55, 1.8, 0.04, 0.32, 0x6a4c30);
  (data.furniture ??= []).push({ model: 'Bank', x, y, z, ry: faceStreet(ax === 'x', back), br: [n0, out.length] });
  if (cols) cols.push({ x, z, r: 0.75, h: y + 0.95, br: [n0, out.length], bench: true }); // Hitbox: ein Aufprall schleudert die Bank weg (smashProps)
}

export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Liegt der Punkt auf einem Block (Gehweg) statt auf der Straße? */
export function isOnBlock(x: number, z: number): boolean {
  return mod(x, CELL) < BLOCK && mod(z, CELL) < BLOCK;
}

/** Ladenart je Bezirk (Gewichte food/gun/garage); u in 0..1 aus dem bestehenden Zufallsstrom, damit die Anordnung gleich bleibt. */
const SHOP_WEIGHTS: Record<District, [number, number, number]> = {
  Zentrum: [0.45, 0.2, 0.35], Altstadt: [0.4, 0.4, 0.2], Hafenviertel: [0.2, 0.3, 0.5],
  Wohnviertel: [0.6, 0.1, 0.3], Industriegebiet: [0.15, 0.25, 0.6], Parkviertel: [0.7, 0.1, 0.2],
};
export function shopKindFor(district: District, u: number): 'food' | 'gun' | 'garage' {
  const [f, g] = SHOP_WEIGHTS[district];
  return u < f ? 'food' : u < f + g ? 'gun' : 'garage';
}

/**
 * Parkhaus mit drei Ebenen (Boden, Ebene 1 auf 3 m, Dach auf 6 m): Die Mittelgasse ist eine Rampe nach Westen bis aufs Dach.
 * Auf halber Höhe ist die Rampenwand offen, dort fährt man seitlich auf Ebene 1. Ebene 1 und Dach liegen über den Stellplatzreihen.
 */
export interface Deck { cx: number; cz: number; half: number; top: number }
/** Längstes Auto im Parkhaus: Stellplatzmitte 5,4 m neben der Achse, Längeres ragte in die Rampe (und kippte auf den oberen Ebenen hinein). */
export const DECK_CAR = 4.9;
export const DECK_RISE = 3.0, DECK_AISLE = 2.9, DECK_CAP = 4, DECK_LEVELS = 2;
/** Anteil der Rampe (0 = Einfahrt, 1 = Dach), in dem die Wand zu Ebene 1 offen ist. */
export const DECK_GAP: [number, number] = [0.33, 0.67];
const decks = new Map<string, Deck[]>();
export function addDeck(d: Deck) {
  const k = `${Math.floor(d.cx / CHUNK_SIZE)},${Math.floor(d.cz / CHUNK_SIZE)}`, l = decks.get(k) ?? [];
  if (!l.some((o) => o.cx === d.cx && o.cz === d.cz)) decks.set(k, [...l, d]);
}
/** Übernimmt einen Chunk aus dem Hintergrund (`chunkFeed.ts`): Was `generateChunk` neben den Daten einträgt, fehlt dem Hauptprogramm sonst. */
export function adoptChunk(d: ChunkData): ChunkData {
  for (const o of d.decks ?? []) addDeck(o);
  adoptSpecials(d);
  return d;
}

function deckHeights(d: Deck, x: number, z: number): number[] {
  const u = x - d.cx, w = z - d.cz;
  if (Math.abs(u) > d.half || Math.abs(w) > d.half) return [];
  if (Math.abs(w) >= DECK_AISLE) return Array.from({ length: DECK_LEVELS }, (_, k) => SIDEWALK_H + (k + 1) * DECK_RISE); // Ebenen über den Stellplatzreihen
  if (u < -d.half + DECK_CAP) return [d.top]; // Dach am Westende
  return [SIDEWALK_H + Math.min(1, (d.half - u) / (2 * d.half - DECK_CAP)) * (d.top - SIDEWALK_H)]; // Rampe
}

/** Verschiebung aus dem massiven Teil einer Parkhausrampe (Höhe y, Radius r), sonst null; siehe `world/rampSolid.ts`. */
export function deckRampPush(x: number, z: number, y: number, r: number): { x: number; z: number } | null {
  const l = decks.size ? decks.get(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`) : undefined;
  if (l) for (const d of l) { // Keil fällt nach Osten; Westkante an der Dachplatte, darunter ist frei
    const west = d.cx - d.half + DECK_CAP, run = 2 * d.half - DECK_CAP;
    const p = x > west - r - 1 ? wedgePush(z - d.cz, Math.max(0, x - west + r + 1), y, r, DECK_AISLE, r + 1, run + r + 1, (a) => SIDEWALK_H + (1 - (a - r - 1) / run) * (d.top - SIDEWALK_H)) : null;
    if (p) return { x: p[1], z: p[0] };
  }
  return null;
}

/** Parkhäuser eines Chunks (Tests, Dev-Helfer). */
export const decksIn = (kx: number, kz: number): readonly Deck[] => decks.get(`${kx},${kz}`) ?? [];

/** Liegt ein Parkhaus mit Dach in der Nähe (Neigung der Fahrzeuge berechnen)? */
export function deckNear(x: number, z: number): boolean {
  const l = decks.get(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`);
  return !!l && l.some((d) => Math.abs(x - d.cx) < d.half + 3 && Math.abs(z - d.cz) < d.half + 3);
}

/** Tragende Bodenhöhe; y = Höhe des Objekts (damit unter und auf Brücken/in Tunneln die richtige Fläche gewählt wird). */
export function groundHeight(x: number, z: number, y = Infinity): number {
  const ob = Math.max(overpassHeight(x, z), footbridgeHeight(x, z));
  const kx = Math.floor(x / CHUNK_SIZE), kz = Math.floor(z / CHUNK_SIZE);
  if (!isCityChunk(kx, kz)) {
    const t = terrainSurface(x, z, y), r = rampAt(x, z); // Stunt-Rampen liegen nur im Umland
    if (r) { const top = r.ramp.base + r.t * RAMP_H; if (top > t && top <= y + 1.5) return top; }
    return t;
  }
  const base = riverGround(x, z, y) ?? (isOnBlock(x, z) ? SIDEWALK_H : 0);
  const l = decks.size ? decks.get(`${kx},${kz}`) : undefined;
  let best = base;
  if (l) for (const d of l) for (const h of deckHeights(d, x, z)) if (h > best && h <= y + 1.5) best = h; // höchste Fläche, die man erreicht
  if (ob > 0 && ob > best && ob <= y + 1.5) best = ob; // Überführung
  const rg = railGround(x, z); if (rg > 0 && rg > best && rg <= y + 1.5) best = rg; // Bahnübergang, Bahnsteig, Schotterbett
  return best;
}

/** Hauptwache: ein ganzer Block. Kleine Wachen: ein Grundstück. Blau-weiß, mit Leuchtmast und Schild. */
export const MAIN_STATION = { i: 2, j: -2 };
/** Ganze Blöcke für Krankenhaus und Gefängnis. */
export const HOSPITAL_BLOCK = { i: -3, j: -2 };
export const PRISON_BLOCK = { i: 4, j: -5 };
/** FBI-Hauptquartier (`world/fbiHq.ts`): ganzer Block; die Einsatzwagen des FBI rücken von der Kreuzung daneben aus. */
export const FBI_BLOCK = { i: -2, j: -3 };
/** Immobilienmakler: festes Grundstück nahe der Mitte, dazu zufällig weitere (4 % der Zufallsgrundstücke). */
export const REALTOR_LOT = { i: 2, j: 1, lx: 0, lz: 0 };
/** Banken: feste Grundstücke (verteilt über die Stadt). */
export const BANK_LOTS = [{ i: -2, j: -1, lx: 0, lz: 1 }, { i: 1, j: -3, lx: 1, lz: 0 }, { i: -1, j: 2, lx: 0, lz: 0 }, { i: 4, j: 0, lx: 1, lz: 1 }];
/** Tankstellen: feste Grundstücke. */
export const FUEL_LOTS = [{ i: 0, j: -2, lx: 1, lz: 1 }, { i: -3, j: 1, lx: 0, lz: 0 }, { i: 2, j: 3, lx: 1, lz: 1 }, { i: 5, j: 2, lx: 1, lz: 0 }, { i: -2, j: -4, lx: 0, lz: 0 }, { i: 1, j: 5, lx: 1, lz: 1 }];
/** Hotels, Feuerwachen und Rettungswachen: feste Grundstücke (Einsatzfahrzeuge starten an der nächsten Wache). */
export const HOTEL_LOTS = [{ i: -1, j: -3, lx: 1, lz: 1 }, { i: -4, j: 2, lx: 0, lz: 0 }];
/** Juweliere: feste Grundstücke; von dort fahren Schmucktransporter durch die Stadt. */
export const JEWELRY_LOTS = [{ i: 0, j: 1, lx: 1, lz: 0 }, { i: -2, j: 1, lx: 1, lz: 0 }, { i: 3, j: 2, lx: 1, lz: 1 }];
/** Schrottplätze: feste Grundstücke am Stadtrand; Abschleppwagen bringen Wracks hierher. */
export const SCRAP_LOTS = [{ i: -4, j: -3, lx: 0, lz: 1 }, { i: 5, j: -2, lx: 1, lz: 0 }, { i: -2, j: 5, lx: 0, lz: 1 }];
/** Mittelpunkt eines Grundstücks. */
export const lotCenter = (l: { i: number; j: number; lx: number; lz: number }) => ({ x: l.i * CELL + l.lx * (BLOCK / 2) + BLOCK / 4, z: l.j * CELL + l.lz * (BLOCK / 2) + BLOCK / 4 });
/** Zufahrt zum Schrottplatz auf der Straße vor dem Tor, nächster zu (x, z) (oder null). */
export function scrapGateNear(x: number, z: number, reach = 900): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, bd = reach;
  for (const l of SCRAP_LOTS) {
    const c = lotCenter(l), out = l.lz === 1 ? 1 : -1, g = { x: c.x, z: c.z + out * (BLOCK / 4 + 8) };
    const d = Math.hypot(g.x - x, g.z - z);
    if (d < bd) { best = g; bd = d; }
  }
  return best;
}
export const FIRE_LOTS = [{ i: -2, j: 3, lx: 1, lz: 0 }, { i: 4, j: -3, lx: 0, lz: 1 }];
export const EMS_LOTS = [{ i: 0, j: 3, lx: 1, lz: 0 }, { i: -4, j: -1, lx: 0, lz: 1 }];
const sameLot = (l: { i: number; j: number; lx: number; lz: number }, i: number, j: number, lx: number, lz: number) => l.i === i && l.j === j && l.lx === lx && l.lz === lz;
export const isFuelLot = (i: number, j: number, lx: number, lz: number) => FUEL_LOTS.some((b) => b.i === i && b.j === j && b.lx === lx && b.lz === lz);
export const isBankLot = (i: number, j: number, lx: number, lz: number) => BANK_LOTS.some((b) => b.i === i && b.j === j && b.lx === lx && b.lz === lz);
/** Besondere Grundstücke (ohne Zufallsstrom: deterministisch aus Koordinaten). */
export function civicLot(i: number, j: number, lx: number, lz: number): 'fuel' | 'bank' | 'garden' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym' | 'office' | 'market' | 'realtor' | 'hotel' | 'jewelry' | 'scrap' | 'fire' | 'ems' | null {
  if (i === REALTOR_LOT.i && j === REALTOR_LOT.j && lx === REALTOR_LOT.lx && lz === REALTOR_LOT.lz) return 'realtor'; // ein Makler nahe der Stadtmitte
  if (isBankLot(i, j, lx, lz)) return 'bank';
  if (isFuelLot(i, j, lx, lz)) return 'fuel';
  if (HOTEL_LOTS.some((l) => sameLot(l, i, j, lx, lz))) return 'hotel';
  if (JEWELRY_LOTS.some((l) => sameLot(l, i, j, lx, lz))) return 'jewelry';
  if (SCRAP_LOTS.some((l) => sameLot(l, i, j, lx, lz))) return 'scrap';
  if (FIRE_LOTS.some((l) => sameLot(l, i, j, lx, lz))) return 'fire';
  if (EMS_LOTS.some((l) => sameLot(l, i, j, lx, lz))) return 'ems';
  if (Math.abs(i) <= 1 && Math.abs(j) <= 1) return null;
  if (hashCoords(i, j, 1201) % 4 !== lx * 2 + lz) return null;
  const v = hashCoords(i, j, 1202) % 100;
  return v < 4 ? 'school' : v < 8 ? 'kinder' : v < 13 ? 'office' : v < 18 ? 'market' : v < 36 ? 'garden' : v < 40 ? 'realtor' : v < 43 ? 'church' : v < 46 ? 'library' : v < 49 ? 'cafe' : v < 52 ? 'gym' : null;
}
/** Füllt Stadt-Chunks (`world/cityBuild.ts`, nachgeladen wie die Wildnis). */
let cityFill: ((data: ChunkData, cx: number, cz: number) => void) | null = null;
export const setCityFill = (f: (data: ChunkData, cx: number, cz: number) => void) => { cityFill = f; };
/** Ob Stadt-Chunks schon erzeugt werden können; bis dahin liefert `generateChunk` sie leer. */
export const cityReady = () => cityFill !== null;

/** Füllt Wildnis-Chunks (`world/wild.ts`, nachgeladen: das Modul trägt sich beim Laden selbst ein). */
let wildFill: ((data: ChunkData, cx: number, cz: number) => void) | null = null;
export const setWildFill = (f: (data: ChunkData, cx: number, cz: number) => void) => { wildFill = f; };
/** Ob Wildnis-Chunks schon erzeugt werden können; bis dahin bleiben sie leer und der `ChunkManager` baut sie nicht. */
export const wildReady = () => wildFill !== null;

export function generateChunk(cx: number, cz: number): ChunkData {
  const data: ChunkData = {
    cx, cz, kind: 'city', buildings: [], towers: [], blocks: [], lamps: [], trees: [], dashes: [], roofs: [],
    specials: [], crosswalks: [], awnings: [], signals: [], trims: [], gables: [], antennas: [], shops: [], parking: [], props: [], glows: [], busStops: [], colliders: [], labels: [], sites: [],
  };
  if (!isCityChunk(cx, cz)) { data.kind = 'wild'; wildFill?.(data, cx, cz); separateTops(data, SIDEWALK_H); return data; }
  cityFill?.(data, cx, cz); return data;
}
/** Hat die Kreuzung (i, j) einen Mini-Kreisverkehr? */
export function hasRoundabout(i: number, j: number) {
  return !overpassAxis(i, j) && nodeKind(i, j) !== 'signal' && hashCoords(i, j, 1220) % 100 < 12 && (Math.abs(i) > 1 || Math.abs(j) > 1);
}
/** Gestaltung einer Hauptstraße: 0 und 1 bepflanzter Mittelstreifen (0,85 m je Seite), 2 doppelte Mittellinie, 3 roter Radfahrstreifen. */
export const mainStyle = (axis: 'x' | 'z', line: number) => hashCoords(line, axis === 'x' ? 1 : 2, 8801) % 4;
