import { adoptSpecials, special, type Owned, type Special, dropClearedSpecials } from './specials';
import { markLot, turnLot } from './turnLot';
import { addCrown } from './crowns';
import { carveRail, clearRailTrees, railGround } from './rail';
import { carveHub, clearHubBenches } from './hub';
import { carveBusStation } from './busStation';
import { filterProps } from './propFilter';
import { carveRiver, inCityRiver, riverGround, RIVER_I, RIVER_J0, RIVER_J1 } from './river';
import { RAIL_J } from './rail';
import { roadMarks } from './roadMarks';
import { withModel } from './playground';
import { addRoadSigns, dropOrphanSigns, hangSignals, nextSign, roadBarrier, signPost } from './roadSigns';
import { addFootbridges, footbridgeHeight } from './footbridge';
import { furnishStreets } from './streetFurniture';
import { dressWalks, pitTrees } from './walkways';
import { furnishPark } from './parkDesign';
import { facesYard, furnishYards, type YardSpot } from './courtyards';
import { hashCoords, makeRng } from './rng';
import { canLeave, isMainLine, nodeKind, segment, segmentFrom, yieldsTo, ROAD_WIDTH } from './network';
import { TRAM_MASTS, TRAM_MAST_SIDE, TRAM_STOP_SPOTS, inTramCorridor, tramBeside, tramDistance } from './tramRoute';
import { districtAt, streetName, type District } from './names';
import type { Label } from '../render/labels';
import { isCityChunk, roadDistance, terrainSurface } from './terrain';
import type { TerrainNet } from './terrainNet';
import { RAMP_H, rampAt } from './ramps';
import { overpassAxis, overpassHeight, overpassCenter } from './overpass';
import { clearRamps, rampPush, wedgePush } from './rampSolid';
import type { StationKind } from './civic';
import { addFbiHq } from './fbiHq';
import { CORNER_APPROACH, cornerSign, addScrapyard, addJewelry, addHotel, addEmergencyStation, addBank, addFuelStation, addGardenHouse, addHospital, addKindergarten, addChurch, addLibrary, addCafe, addGym, addMarket, addOfficePark, addPrison, addRealtor, addOverpass, addRoundabout, addSchool } from './civic';
import { FLOOR_HEIGHT, PROPERTIES, PROPERTY_IDS, PROPERTY_SIZE, propertyFloors, propertyPos } from '../gameplay/home';

/** Ein Block (bebaubare Fläche) ist BLOCK breit, dazwischen liegt eine Straße der Breite ROAD. */
import { BLOCK, ROAD, CELL, CHUNK_CELLS, CHUNK_SIZE, DOOR_GLASS } from './dims';
import { separateTops } from './topSeams';
import type { StreetModel } from './propShapes';
import { MANSARD_H, houseSeed, houseStyle } from './houseLook';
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
  pumps?: { x: number; z: number; /** Säule, an der getankt wird (Standplatz liegt daneben). */ col?: { x: number; z: number } }[];
  /** Marktstände; `back` = Seite des Händlers (+1: +z), die Kundschaft steht gegenüber in der Gasse. */
  stalls?: { x: number; z: number; back: 1 | -1 }[];
  /** Sitzplätze auf Bänken (Hüftpunkt, Blickrichtung rotation.y); Passanten setzen sich beim Halt hin. */
  seats?: Seat[];
  stations?: { x: number; z: number; big: boolean; /** Markierte Stellplätze der Wache (Fahrzeugmitte, Fahrtrichtung: Nase zum Gebäude). */ bays?: { x: number; z: number; heading: number }[]; kind?: StationKind; /** Eingang nach -z statt +z (`turnLot`) */ turned?: boolean }[];
  shops: { sp?: Special; /** Verkauf über den Tresen: ohne Schild, Fußmatte und Tür */ open?: boolean; x: number; z: number; nx: number; nz: number; kind: 'kiosk' | 'hotel' | 'jewelry' | 'house' | 'office' | 'school' | 'kinder' | 'church' | 'library' | 'cafe' | 'gym' | 'barber' | 'bank' | 'food' | 'gun' | 'garage' | 'dealer' | 'home' | 'hospital' | 'prison' | 'police' | 'military' | 'airport' | 'realtor' | 'tower' | 'hangar' | 'barracks' | 'armory' | 'infirmary' | 'fire' | 'rescue' | 'station' | 'fbi'; /** Immobilien-Schlüssel (kind 'home') */ prop?: string; /** Werkstatt mit Autoankauf */ buys?: boolean }[];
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

const darken = (c: number, f: number) => (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f);
/** Glasfassaden der Wahrzeichen-Hochhäuser im Zentrum. */
const GLASS_COLORS = [0x71899a, 0x56697a, 0x7f9694, 0x8a7562, 0x69748a, 0x93a1aa];
const GABLE_COLORS = [0x9b4a34, 0x7a3b2b, 0x4f5660, 0x6b5a4a, 0x8a5a3c];
const MANSARD_COLORS = [0x565c64, 0x4b5058, 0x7a4030, 0x5f6e68];
const AWNING_COLORS = [0xc03a2b, 0x2b6cb0, 0x2f855a, 0xd69e2e, 0x6b46c1, 0xdd6b20];
/** Bezirksstil: Höhenfaktor, zusätzliche Parkwahrscheinlichkeit, Farbpalette (8 Farben). */
const DISTRICT_STYLE: Record<District, { h: number; park: number; palette: number[] }> = {
  Zentrum: { h: 1.6, park: -0.06, palette: [0xb9b4a8, 0x8f969c, 0xcbbfa8, 0xa3a9ae, 0xd6cfc0, 0x9a8f82, 0xb4b8ba, 0xdcd6ca] },
  Altstadt: { h: 0.75, park: 0, palette: [0xd9c7a0, 0xcdb48a, 0xe0d2b0, 0xb99b78, 0xd8b896, 0xc9a77c, 0xe4d9bd, 0xbf9f80] },
  Hafenviertel: { h: 0.6, park: -0.1, palette: [0x7f8c96, 0x8a7d6e, 0x6f7d88, 0x9a8c7c, 0x76838d, 0x857868, 0x93a0a8, 0x7a6f64] },
  Wohnviertel: { h: 0.5, park: 0.04, palette: [0xe0cfc0, 0xd6b8a8, 0xc9d3b8, 0xe6dcc0, 0xbfcad8, 0xe0c0b0, 0xd2d8c0, 0xeadccf] },
  Industriegebiet: { h: 0.55, park: -0.12, palette: [0x8a8a86, 0x777b7e, 0x9a9488, 0x6f7274, 0x88857d, 0x7d8082, 0x959187, 0x727578] },
  Parkviertel: { h: 0.55, park: 0.2, palette: [0xcfd6c0, 0xc0ccb0, 0xddd8c0, 0xb8c4a8, 0xd0d8c8, 0xc8cfb8, 0xe2dcc8, 0xbfc9b4] },
};
const BANNERS = ['BURGER', 'KONZERT HEUTE', 'ZIRKUS', 'BILLIG TANKEN', 'AUTOHAUS NEUSTADT', 'FRISCH & GUT', 'DISCO NIGHT', 'WAFFEN & JAGD', '2 FÜR 1', 'KINO', 'HOTEL', 'PIZZA', 'FRISEUR', 'APOTHEKE', 'BÄCKEREI', 'TATTOO'];
const DIRS4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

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
function addDeck(d: Deck) {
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

/** Langsam variierende Dichte: hohe Werte = Hochhäuser. */
function density(i: number, j: number): number {
  return 0.5 + 0.5 * Math.sin(i * 0.37 + 1.1) * Math.cos(j * 0.31 + 0.4);
}

type Snapshot = Record<string, number>;
/** Sondergebäude mit Eingang nach +z; auf der nördlichen Blockhälfte dreht sie `turnLot` zur Straße. */
const SOUTH_DOOR: ReadonlySet<string> = new Set(['garden', 'school', 'kinder', 'church', 'library', 'cafe', 'gym', 'fuel']);
const LOT_LISTS = ['specials', 'buildings', 'towers', 'trims', 'gables', 'antennas', 'shops', 'roofs', 'awnings', 'labels', 'sites'] as const;
/** Was Gärten und Höfe zusätzlich in den Block stellen. */
const YARD_LISTS = ['props', 'colliders', 'trees', 'yards', 'seats', 'furniture', 'parking', 'glows'] as const;
/** Merkt die Längen der Listen, damit ein Grundstück nachträglich geleert werden kann (Baustelle). */
function snapshot(data: ChunkData): Snapshot {
  const s: Snapshot = {};
  for (const k of LOT_LISTS) s[k] = data[k].length;
  return s;
}
function restore(data: ChunkData, s: Snapshot) {
  for (const k of LOT_LISTS) (data[k] as unknown[]).length = s[k];
}

/** Bauart der Immobilien (`IMMO` in scripts/blender/sonderbau.py). */
const PROPERTY_LOOK: Record<string, string> = { home: 'garage', penthouse: 'modern', loft: 'loft', villa: 'villa', studio: 'modern', apartment: 'modern', hillvilla: 'hang', manor: 'villa' };
/** Immobilie des Spielers: schlichtes Gebäude mit Eingang an der Straßenseite (Innenraum siehe interior.ts). */
function addPropertyBuilding(data: ChunkData, id: string) {
  const p0 = PROPERTIES[id], { cx, cz, door, side } = propertyPos(id), { w, d } = PROPERTY_SIZE;
  const floors = propertyFloors[id] ?? 0, p = floors ? { ...p0, h: p0.h + floors * FLOOR_HEIGHT } : p0;
  const model = (name: string, y: number, build: () => void) => special(data, { model: name, x: cx, y: SIDEWALK_H + y, z: cz, ry: side * Math.PI / 2, color: p.color }, build);
  model(`Immobilie-${id}`, 0, () => {
  data.buildings.push({ x: cx, z: cz, w, d, h: p.h, color: p.color });
  for (let k = 1; k <= floors; k++) data.trims.push({ x: cx, z: cz, w: w + 0.4, d: d + 0.4, y: SIDEWALK_H + p0.h + (k - 1) * FLOOR_HEIGHT - 0.2, h: 0.4, color: darken(p.color, 0.8) }); // Geschossband je Aufstockung
  data.trims.push({ x: cx, z: cz, w: w + 0.3, d: d + 0.3, y: SIDEWALK_H, h: 0.7, color: darken(p.color, 0.7) });
  data.trims.push({ x: cx, z: cz, w: w + 0.5, d: d + 0.5, y: SIDEWALK_H + p.h - 0.5, h: 0.5, color: darken(p.color, 0.7) });
  });
  for (let k = 0; k < floors; k++) model(`Stockwerk-${PROPERTY_LOOK[id]}`, p0.h + k * FLOOR_HEIGHT, () => {});
  model(id === 'manor' ? 'Dach-Herrenhaus' : `Dach-${PROPERTY_LOOK[id]}`, p.h, () => {});
  // grüne Fahne auf dem Dach: schon von Weitem als eigenes Zuhause erkennbar
  model('Dachfahne', p.h, () => {
    data.trims.push({ x: cx, z: cz, w: 0.14, d: 0.14, y: SIDEWALK_H + p.h, h: 9, color: 0xa9b0b5 });
    data.trims.push({ x: cx, z: cz - side * 1.8, w: 0.12, d: 3.4, y: SIDEWALK_H + p.h + 6.7, h: 2.2, color: 0x2f9e62 });
  });
  data.shops.push({ x: door.x, z: door.z, nx: side, nz: 0, kind: 'home', prop: id, sp: data.specials.at(-1) });
  data.labels.push({ x: cx + side * (w / 2 + 0.06), y: SIDEWALK_H + Math.min(4.6, p.h - 0.95), z: cz, ry: side * Math.PI / 2, w: 5, h: 0.62, text: p.name.toUpperCase().slice(0, 28), style: 'poster' }); // unter der Dachkante (Kante ragt 0,25 m vor)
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
function addPoliceStation(data: ChunkData, cx: number, cz: number, big: boolean) {
  const w = big ? 36 : 14, d = big ? 26 : 12, h = big ? 15 : 6, H = SIDEWALK_H;
  special(data, { model: big ? 'Polizeipraesidium' : 'Polizeiwache', x: cx, y: H, z: cz, ry: 0, color: 0xc9d3de }, () => {
  data.buildings.push({ x: cx, z: cz, w, d, h, color: 0xc9d3de });
  data.trims.push({ x: cx, z: cz, w: w + 0.3, d: d + 0.3, y: H, h: 1.1, color: 0x1b3d7a });
  data.trims.push({ x: cx, z: cz, w: w + 0.5, d: d + 0.5, y: H + h * 0.45, h: 0.9, color: 0x1b3d7a }); // blaues Band
  data.trims.push({ x: cx, z: cz, w: w + 0.6, d: d + 0.6, y: H + h - 0.6, h: 0.6, color: 0x1b3d7a });
  });
  const my = H + h, mh = big ? 20 : 9;
  data.trims.push({ x: cx, z: cz, w: 0.7, d: 0.7, y: my, h: mh, color: 0x2a6bff });
  data.trims.push({ x: cx, z: cz, w: big ? 3.4 : 2.4, d: big ? 3.4 : 2.4, y: my + mh, h: 1.2, color: 0x2a6bff });
  data.glows.push({ x: cx, y: my + mh + 0.3, z: cz, w: 1.6, h: 0.6, d: 1.6, color: 0x4a8bff });
  const txt = big ? 'POLIZEIPRÄSIDIUM' : 'POLIZEI';
  data.labels.push({ x: cx + w / 2 + 0.06, y: H + h * 0.45 + 2.3, z: cz, ry: Math.PI / 2, w: big ? 9 : 4.6, h: 0.9, text: txt, style: 'poster' });
  data.labels.push({ x: cx - w / 2 - 0.06, y: H + h * 0.45 + 2.3, z: cz, ry: -Math.PI / 2, w: big ? 9 : 4.6, h: 0.9, text: txt, style: 'poster' });
  data.labels.push({ x: cx, y: H + h * 0.45 + 2.3, z: cz + d / 2 + 0.06, ry: 0, w: big ? 9 : 4.6, h: 0.9, text: txt, style: 'poster' });
  // Stellplätze vor dem Gebäude auf eigener Asphaltfläche mit weißen Markierungen (Nase zur Wand)
  const P = (x: number, y: number, z: number, pw: number, ph: number, pd: number, color: number) => data.props.push({ x, y, z, w: pw, h: ph, d: pd, color });
  const nBays = big ? 4 : 2, gap = 3.2, bayLen = 5.5;
  const padZ0 = cz + d / 2 + (big ? 1 : 0.3), padD = big ? 9.6 : bayLen + 0.2;
  const bayZ = padZ0 + 0.3 + bayLen / 2;
  P(cx, H, padZ0 + padD / 2, nBays * gap + 3, 0.04, padD, 0x3a3c41);
  const bays: { x: number; z: number; heading: number }[] = [];
  for (let k = 0; k <= nBays; k++) P(cx + (k - nBays / 2) * gap, H + 0.04, bayZ, 0.1, 0.01, bayLen, 0xe8e8e0); // Trennlinien
  P(cx, H + 0.04, bayZ + bayLen / 2, nBays * gap, 0.01, 0.1, 0xe8e8e0); // hintere Linie
  for (let k = 0; k < nBays; k++) {
    const bx = cx + (k - (nBays - 1) / 2) * gap;
    P(bx, H + 0.04, bayZ, 1.4, 0.01, 0.16, 0x2a6bff); // blaue Markierung je Platz
    bays.push({ x: bx, z: bayZ, heading: Math.PI });
  }
  P(cx + nBays * gap / 2 + 1.1, H, bayZ, 0.1, 2.0, 0.1, 0x6a7077);
  data.labels.push({ x: cx + nBays * gap / 2 + 1.1, y: H + 2.4, z: bayZ + 0.06, ry: 0, w: 1.0, h: 1.0, text: 'P', style: 'parking' });
  // Eingang rechts neben den Stellplätzen: dunkle Tür mit blauem Vordach und Leuchte
  const doorX = cx + (big ? 12 : 5.9), doorZ = cz + d / 2;
  data.trims.push({ x: doorX, z: doorZ + 0.12, w: 1.9, d: 0.3, y: H, h: 2.5, color: 0x1b2a4a });
  data.trims.push({ x: doorX, z: doorZ + 0.5, w: 3.2, d: 1.0, y: H + 2.7, h: 0.25, color: 0x2a6bff });
  data.glows.push({ x: doorX, y: H + 2.45, z: doorZ + 0.3, w: 0.9, h: 0.2, d: 0.2, color: 0x4a8bff });
  data.shops.push({ x: doorX, z: doorZ + 0.8, nx: 0, nz: 1, kind: 'police' });
  // Eingangsportal: Rahmen, Glastür mit Griffstange, Vordach auf zwei Pfeilern, Stufe, Leuchten, Schild, Notrufsäule
  const TR = (x: number, y: number, z: number, tw: number, th: number, td: number, color: number) => data.trims.push({ x, z, w: tw, d: td, y, h: th, color });
  const C = (x: number, z: number, r: number, hh: number) => data.colliders.push({ x, z, r, h: hh });
  TR(doorX, H, doorZ + 0.06, 2.5, 2.9, 0.12, 0xdfe6ee); // heller Türrahmen
  for (const sx of [-1, 1]) P(doorX + sx * 0.46, H + 0.12, doorZ + 0.3, 0.84, 2.3, 0.05, DOOR_GLASS); // Glasflügel
  P(doorX, H + 0.12, doorZ + 0.31, 0.06, 2.3, 0.06, 0xdfe6ee); // Mittelsprosse
  for (const sx of [-1, 1]) P(doorX + sx * 0.14, H + 1.0, doorZ + 0.36, 0.04, 0.9, 0.04, 0xc8ccd0); // Griffstangen
  P(doorX, H, doorZ + 0.85, 3.4, 0.1, 1.5, 0xb7bbc0); // Stufe
  for (const sx of [-1, 1]) { P(doorX + sx * 1.55, H, doorZ + 0.95, 0.24, 2.75, 0.24, 0xdfe6ee); C(doorX + sx * 1.55, doorZ + 0.95, 0.2, 2.75); }
  TR(doorX, H + 2.95, doorZ + 0.55, 3.6, 0.14, 1.3, 0x1b3d7a); // Vordach blau mit weißer Kante
  TR(doorX, H + 3.09, doorZ + 0.55, 3.7, 0.06, 1.4, 0xf2f2f2);
  data.glows.push({ x: doorX, y: H + 2.9, z: doorZ + 0.9, w: 2.6, h: 0.06, d: 0.2, color: 0xcfe6ff }); // Licht unter dem Dach
  for (const sx of [-1, 1]) data.glows.push({ x: doorX + sx * 1.55, y: H + 2.3, z: doorZ + 1.1, w: 0.14, h: 0.4, d: 0.14, color: 0x4a8bff });
  data.labels.push({ x: doorX, y: H + 3.55, z: doorZ + 0.06, ry: 0, w: 2.6, h: 0.5, text: 'NOTRUF 110', style: 'poster' });
  P(doorX - 2.6, H, doorZ + 0.7, 0.34, 1.35, 0.3, 0x1b3d7a); P(doorX - 2.6, H + 1.35, doorZ + 0.7, 0.4, 0.12, 0.34, 0xf2f2f2); // Notrufsäule
  data.glows.push({ x: doorX - 2.6, y: H + 1.0, z: doorZ + 0.86, w: 0.2, h: 0.2, d: 0.03, color: 0xff4a3a }); C(doorX - 2.6, doorZ + 0.7, 0.3, 1.45);
  for (const sx of [-1, 1]) { data.props.push({ x: doorX + sx * 2.2, y: H, z: doorZ + 2.3, w: 0.22, h: 0.9, d: 0.22, color: 0xdfe6ee, shape: 'cyl' }); C(doorX + sx * 2.2, doorZ + 2.3, 0.2, 0.9); } // Poller
  // Blau-weißer Sockelstreifen entlang der Vorderseite (nicht vor dem Eingang)
  for (let k = 0; k * 1.2 < w - 0.6; k++) {
    const sx = cx - w / 2 + 0.6 + k * 1.2;
    if (Math.abs(sx - doorX) < 1.8) continue;
    TR(sx, H + 1.0, doorZ + 0.03, 1.2, 0.4, 0.1, k % 2 ? 0xf2f2f2 : 0x1b3d7a); data.trims.at(-1)!.sp = data.specials.at(-1);
  }
  // Fahnenmasten rechts vom Eingang: schwarz-rot-gold, blau, weiß-blau
  const flags: number[][] = [[0x151515, 0xc8281c, 0xf2c200], [0x1b3d7a, 0x1b3d7a, 0x1b3d7a], [0xf2f2f2, 0x2a6bff, 0xf2f2f2]];
  flags.forEach((f, k) => {
    const fx = doorX + 2.9 + k * 0.9;
    data.props.push({ x: fx, y: H, z: doorZ + 1.6, w: 0.09, h: 6.4, d: 0.09, color: 0xc8ccd0, shape: 'cyl' }); C(fx, doorZ + 1.6, 0.15, 6.4);
    f.forEach((col, r) => P(fx + 0.46, H + 5.95 - r * 0.28, doorZ + 1.6, 0.86, 0.28, 0.025, col));
  });
  // Überwachungskameras an der Fassade
  for (const sx of [-1, 1]) { P(doorX + sx * 2.1, H + 3.2, doorZ + 0.22, 0.2, 0.18, 0.42, 0x2a2e34); data.glows.push({ x: doorX + sx * 2.1, y: H + 3.2, z: doorZ + 0.45, w: 0.05, h: 0.05, d: 0.03, color: 0xff2a1a }); }
  // Dach: Klimageräte, Treppenhaus, Satellitenschüssel, Antennen; große Wache mit Hubschrauberlandeplatz
  const roofY = H + h;
  for (const sx of [-1, 1]) { P(cx + sx * w * 0.25, roofY, cz - d * 0.25, 2.4, 1.0, 1.6, 0xb8bcc0); P(cx + sx * w * 0.25, roofY + 1.0, cz - d * 0.25, 1.5, 0.06, 1.0, 0x3a3d42); }
  P(cx + w / 2 - 2.6, roofY, cz - d / 2 + 2.4, 3, 2.4, 3, 0xb8c0c8); TR(cx + w / 2 - 2.6, roofY + 2.4, cz - d / 2 + 2.4, 3.3, 0.2, 3.3, 0x1b3d7a);
  data.props.push({ x: cx - w / 2 + 2.2, y: roofY + 0.3, z: cz + d / 2 - 2.4, w: 1.3, h: 0.1, d: 1.3, color: 0xe8ecef, shape: 'cyl' }, { x: cx - w / 2 + 2.2, y: roofY, z: cz + d / 2 - 2.4, w: 0.12, h: 0.5, d: 0.12, color: 0x6a7077, shape: 'cyl' });
  for (const k of [-1, 0, 1]) data.props.push({ x: cx + 2.2 + k * 0.9, y: roofY, z: cz + 2.2, w: 0.05, h: 2.2 + Math.abs(k) * 0.5, d: 0.05, color: 0x8a9096, shape: 'cyl' });
  if (big) {
    const px = cx - w / 4, py = roofY + 0.03;
    P(px, roofY, cz, 11, 0.06, 11, 0x3a3d42);
    for (const [ax, az, lw, ld] of [[0, -5.2, 10.4, 0.25], [0, 5.2, 10.4, 0.25], [-5.2, 0, 0.25, 10.4], [5.2, 0, 0.25, 10.4]] as const) P(px + ax, py, cz + az, lw, 0.03, ld, 0xf2c200);
    data.labels.push({ x: px, y: py + 0.06, z: cz, ry: 0, w: 5, h: 5, text: 'H', style: 'ground' });
    data.glows.push(...[[-5.4, -5.4], [5.4, -5.4], [-5.4, 5.4], [5.4, 5.4]].map(([ax, az]) => ({ x: px + ax, y: py + 0.1, z: cz + az, w: 0.2, h: 0.12, d: 0.2, color: 0xffe27a })));
  }
  data.stations = data.stations ?? [];
  data.stations.push({ x: cx, z: cz, big, bays });
  const own = data.specials.at(-1)!;
  for (const p of data.props) if (p.y === roofY && Math.abs(p.z - cz) < d / 2 && Math.abs(p.x - cx) < w / 2 && p.shape !== 'cyl' && p.h > 0.5) p.sp = own; // Dachgeräte: im Modell enthalten
  data.shops.at(-1)!.sp = own;
}

/** Baustelle auf einem Grundstück: Zaun mit Warnfarben, Rohbau-Stützen, Kran, Container, Leitkegel. */
function addConstructionSite(data: ChunkData, cx: number, cz: number, size: number, i: number, j: number) {
  const H = SIDEWALK_H, half = size / 2;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  P(cx, H, cz, size, 0.05, size, 0x6b6258); // aufgewühlter Boden
  data.sites.push({ kind: 'build', x: cx, z: cz, w: size, d: size, seed: hashCoords(i, j, 559) });
  // Bauzaun (Südseite bleibt als Einfahrt offen): hier nur die Hindernisse, Zaun, Kran, Gerüst und Bagger zeichnet lotScene.ts
  const seg = 2;
  for (let t = -half + seg / 2; t < half; t += seg) {
    data.colliders.push({ x: cx + t, z: cz - half, r: 0.9, h: 1.9 }, { x: cx - half, z: cz + t, r: 0.9, h: 1.9 }, { x: cx + half, z: cz + t, r: 0.9, h: 1.9 });
    if (Math.abs(t) > 3) data.colliders.push({ x: cx + t, z: cz + half, r: 0.9, h: 1.9 });
  }
  // Rohbau: vier Stützen und zwei Decken
  for (const [sx, sz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
    P(cx + sx, H, cz + sz - 1, 0.6, 7.5, 0.6, 0x9b9a95); data.colliders.push({ x: cx + sx, z: cz + sz - 1, r: 0.4, h: 7.5 });
  }
  P(cx, H + 3.4, cz - 1, 9.4, 0.4, 9.4, 0x8d8c88);
  P(cx, H + 7.1, cz - 1, 9.4, 0.4, 9.4, 0x8d8c88);
  const kx = cx + half - 2.2, kz = cz - half + 2.2;
  data.colliders.push({ x: kx, z: kz, r: 0.6, h: 24 });
  // Container und Material
  const cc = [0xb03a2e, 0x1f618d, 0x1e8449, 0xca6f1e][hashCoords(i, j, 557) % 4];
  P(cx - half + 3.6, H, cz + half - 2.4, 6, 2.6, 2.4, cc);
  P(cx - half + 3.6, H + 2.6, cz + half - 2.4, 6, 2.6, 2.4, [0xca6f1e, 0x1e8449, 0xb03a2e, 0x1f618d][hashCoords(i, j, 558) % 4]);
  for (const k of [1.6, 3.6, 5.6]) data.colliders.push({ x: cx - half + k, z: cz + half - 2.4, r: 0.9, h: 5 });
  data.colliders.push({ x: cx + 6.2, z: cz + 5.2, r: 1.0, h: 2.4 }); // Minibagger
  data.colliders.push({ x: cx - 2.4, z: cz - 3.9, r: 0.7, h: 1 }, { x: cx + 3, z: cz + 0.6, r: 0.6, h: 0.6 }, { x: cx + 1.4, z: cz + 1.2, r: 0.55, h: 1.3 }); // Ziegel, Zement, Betonmischer im Rohbau
  // Leitkegel vor der Einfahrt
  for (let k = -2; k <= 2; k += 2) {
    const at = { x: cx + k * 2.5, y: H, z: cz + half + 2.6 }, n = data.props.push({ ...at, w: 0.42, h: 0.75, d: 0.42, color: 0xe5671c, shape: 'cone' });
    (data.furniture ??= []).push({ model: 'Leitkegel', ...at, ry: k * 0.6, br: [n - 1, n] });
  }
  // Absperrschranken (rot-weiß) mit Warnleuchten, Baustellen- und Tempo-30-Schild vor der Einfahrt
  for (const sx of [-2.4, 2.4]) {
    P(cx + sx, H + 0.75, cz + half + 1.5, 2.8, 0.25, 0.04, 0xb9bcbe);
    for (const s of [0, 1]) data.labels.push({ x: cx + sx, y: H + 0.875, z: cz + half + 1.5 + (s ? -0.024 : 0.024), ry: s * Math.PI, w: 2.8, h: 0.25, text: '', style: 'barrier' });
    for (const lx of [-1.3, 1.3]) {
      P(cx + sx + lx, H, cz + half + 1.5, 0.06, 1.06, 0.06, 0x7c8288); data.colliders.push({ x: cx + sx + lx, z: cz + half + 1.5, r: 0.12, h: 1.0 });
      P(cx + sx + lx, H, cz + half + 1.5, 0.3, 0.1, 0.7, 0x1f2022); P(cx + sx + lx, H + 1.06, cz + half + 1.5, 0.15, 0.05, 0.12, 0x24262a);
      data.glows.push({ x: cx + sx + lx, y: H + 1.11, z: cz + half + 1.5, w: 0.14, h: 0.16, d: 0.14, color: 0xffa21f });
    }
  }
  for (const [sx, style, text] of [[-4.6, 'work', ''], [4.6, 'speed', '30']] as const) signPost(data, cx + sx, cz + half + 2.1, 0, [[style, text, 2.1, 0.8, 0.8]]);
}


/** Markisen an Wänden mit eigener Ladentür: vor der Ladenfront (`half` je Seite) bleibt frei, daneben je ein Stück, sofern es lohnt. */
function splitAwnings(data: ChunkData, s: { x: number; z: number; nx: number; nz: number }, half: number, wide: number) {
  data.awnings = data.awnings.flatMap((a) => {
    const alongZ = s.nx !== 0, L = Math.max(alongZ ? a.d : a.w, wide - 0.7), // die Stücke reichen bis an die Hausecken, über alle Schaufenster
      t = alongZ ? s.z - a.z : s.x - a.x;
    if (Math.abs((a.x - s.x) * s.nx + (a.z - s.z) * s.nz + 0.4) > 0.3 || Math.abs(t) > L / 2 + half) return [a];
    return [[-L / 2, t - half], [t + half, L / 2]].filter(([p, q]) => q - p > 1.6).map(([p, q]) => (alongZ ? { ...a, z: a.z + (p + q) / 2, d: q - p } : { ...a, x: a.x + (p + q) / 2, w: q - p }));
  });
}
const SHOP_LOOK = {
  food: { style: 'shopfood', name: 'Burger-Bude' },
  gun: { style: 'shopgun', name: 'Waffen & Schutz' },
  garage: { style: 'shopgarage', name: 'Werkstatt' },
  dealer: { style: 'shopdealer', name: 'Autohaus' },
  barber: { style: 'shopbarber', name: 'Friseur' },
} as const;

/**
 * Außenansicht der Geschäfte je Art: Leuchtschild mit Symbol (Burger, Fadenkreuz, Schraubenschlüssel, Auto)
 * und typische Dinge vor der Tür (Markise und Burger, Sandsäcke und Gitter, Rolltor und Reifen, Glasfront und Ausstellungswagen).
 * Rein deterministisch, ohne Zufallsstrom.
 */
function decorateShops(data: ChunkData) {
  const H = SIDEWALK_H;
  for (const s of data.shops) {
    if (s.kind === 'kiosk' || s.kind === 'bank' || s.kind === 'home' || s.kind === 'hospital' || s.kind === 'prison' || s.kind === 'police' || s.kind === 'military' || s.kind === 'airport' || s.kind === 'realtor' || s.kind === 'tower' || s.kind === 'hangar' || s.kind === 'barracks' || s.kind === 'armory' || s.kind === 'infirmary' || s.kind === 'hotel' || s.kind === 'jewelry' || s.kind === 'house' || s.kind === 'office' || s.kind === 'school' || s.kind === 'kinder' || s.kind === 'church' || s.kind === 'library' || s.kind === 'cafe' || s.kind === 'gym' || s.kind === 'fire' || s.kind === 'rescue' || s.kind === 'station' || s.kind === 'fbi') continue; // Immobilien und Einrichtungen haben ihr eigenes Aussehen
    const look = SHOP_LOOK[s.kind];
    const wall = data.buildings.find((b) => Math.abs(s.x - s.nx * 1.0 - b.x) < b.w / 2 + 0.1 && Math.abs(s.z - s.nz * 1.0 - b.z) < b.d / 2 + 0.1), wide = wall ? (s.nx ? wall.d : wall.w) : 0;
    const tight = [-4, 0, 4].some((a) => rampPush(s.x + s.nx * 2 - s.nz * a, s.z + s.nz * 2 + s.nx * a, H, 0.3)); // Rampe dicht vor dem Laden: auf dem schmalen Gang steht nichts
    const front = !wall || wide < 6 || wall.h < 4.3 ? undefined : s.sp = special(data, { model: `Ladenfront-${s.kind}`, x: s.x - s.nx, y: H, z: s.z - s.nz, ry: Math.atan2(s.nx, s.nz), sx: Math.min(1, (wide - 0.3) / 6.8), color: wall.color }, () => {}), yard = special(data, { model: `Ladenhof-${s.kind}${tight ? '-eng' : ''}`, x: s.x - s.nx, y: H, z: s.z - s.nz, ry: Math.atan2(s.nx, s.nz), color: 0xffffff }, () => {});
    splitAwnings(data, s, front ? 3.6 : 2, wide);
    if (s.kind === 'food') data.labels = data.labels.filter((l) => l.style !== 'poster' || l.y < 5 || Math.hypot(l.x - s.x, l.z - s.z) > 1.6); // kein Werbeband hinter dem Riesenburger
    const signText = s.buys ? 'Autoankauf' : look.name;
    const tx = -s.nz, tz = s.nx, alongX = s.nx !== 0;
    // a = entlang der Fassade, b = von der Tür nach außen (die Wand liegt bei b = -1)
    const at = (a: number, b: number) => ({ x: s.x + tx * a + s.nx * b, z: s.z + tz * a + s.nz * b });
    const B = (a: number, b: number, y: number, wt: number, dn: number, h: number, color: number) => (tight && b > -0.2 && y < 2.4 && Math.abs(a) > 0.1 ? 0 : data.props.push({ ...at(a, b), y: H + y, w: alongX ? dn : wt, d: alongX ? wt : dn, h, color, sp: b < -0.5 && y < 4 && h > 0.15 ? front : yard })); // nah: Ladenfront für alles an der Wand, sonst die Ausstattung davor
    const G = (a: number, b: number, y: number, wt: number, dn: number, h: number, color: number) => data.glows.push({ ...at(a, b), y: H + y, w: alongX ? dn : wt, d: alongX ? wt : dn, h, color });
    const C = (a: number, b: number, r: number, h: number) => (tight ? 0 : data.colliders.push({ ...at(a, b), r, h }));
    data.labels.push({ x: s.x - s.nx * 0.8, z: s.z - s.nz * 0.8, y: H + 3.64, ry: Math.atan2(s.nx, s.nz), w: 3.2, h: 0.8, text: signText, style: look.style });

    if (s.kind === 'food') {
      for (let k = -3; k < 3; k++) { // gestreifte Markise mit Volant
        const c = k % 2 ? 0xf4f0e4 : 0xc8321f;
        B(k * 0.6 + 0.3, -0.35, 2.6, 0.6, 1.3, 0.1, c); B(k * 0.6 + 0.3, 0.3, 2.42, 0.6, 0.06, 0.22, c);
      }
      B(1.95, 0.15, 0, 0.9, 0.12, 1.3, 0x2a2d31); B(1.95, 0.22, 0.85, 0.7, 0.02, 0.1, 0xf2f2e8); B(1.95, 0.22, 0.6, 0.55, 0.02, 0.08, 0xf2c200); B(1.95, 0.22, 0.38, 0.62, 0.02, 0.08, 0xf2f2e8); // Aufsteller mit Menü
      C(1.95, 0.15, 0.5, 1.3);
      B(0, -0.6, 4.3, 1.5, 0.95, 0.2, 0xe0a458); B(0, -0.6, 4.5, 1.6, 1.0, 0.14, 0x4fa03a); B(0, -0.6, 4.64, 1.5, 0.95, 0.18, 0x5a2e1a); B(0, -0.6, 4.82, 1.5, 0.95, 0.06, 0xf2c200); B(0, -0.6, 4.88, 1.35, 0.9, 0.4, 0xe8b068); // Burger auf dem Schild
    } else if (s.kind === 'gun') {
      B(2.0, -0.9, 0.5, 1.7, 0.08, 1.7, 0x16181b);
      for (let k = -4; k <= 4; k++) B(2.0 + k * 0.19, -0.82, 0.5, 0.05, 0.05, 1.7, 0x9aa0a6); // Gitterstäbe
      for (const sg of [-1, 1]) { // Sandsäcke
        B(sg * 1.55, 0.25, 0, 1.0, 0.55, 0.32, 0xb5a27a); B(sg * 1.55, 0.25, 0.32, 0.85, 0.5, 0.3, 0xa89870); B(sg * 1.55, 0.25, 0.62, 0.65, 0.45, 0.26, 0xb5a27a);
        C(sg * 1.55, 0.25, 0.6, 0.9);
      }
      B(-2.4, 0.1, 0, 0.8, 0.8, 0.7, 0x5a4630); B(-2.4, 0.1, 0.7, 0.85, 0.85, 0.06, 0x3e2f20); C(-2.4, 0.1, 0.55, 0.76);
      G(0, 0.0, 2.65, 1.7, 0.06, 0.12, 0xff3b2b); // rotes Leuchtband über der Tür
    } else if (s.kind === 'garage') {
      B(-2.4, -0.9, 0, 2.8, 0.12, 2.5, 0x8d9298);
      for (let y = 0.3; y < 2.4; y += 0.3) B(-2.4, -0.82, y, 2.8, 0.04, 0.06, 0x6a7077); // Rolltor-Rippen
      for (let k = 0; k < 10; k++) B(-1.8 + k * 0.4, -0.4, 2.62, 0.4, 0.1, 0.24, k % 2 ? 0x24262a : 0xf2c200); // Warnband
      for (let y = 0; y < 0.75; y += 0.25) B(2.3, 0.3, y, 0.8, 0.8, 0.25, 0x1b1b1d); // Reifenstapel
      C(2.3, 0.3, 0.55, 0.75);
      B(1.5, 0.55, 0, 0.55, 0.55, 0.95, 0x1f5fbf); B(1.5, 0.55, 0.95, 0.5, 0.5, 0.05, 0x14407f); C(1.5, 0.55, 0.4, 1.0); // Ölfass
    } else if (s.kind === 'barber') {
      for (let k = -3; k < 3; k++) { const c = k % 2 ? 0xf1ece0 : 0x1b2a44; B(k * 0.58 + 0.29, -0.35, 2.6, 0.58, 1.2, 0.1, c); B(k * 0.58 + 0.29, 0.22, 2.42, 0.58, 0.06, 0.2, c); } // Markise
      for (const sg of [-1, 1]) { // Schaufenster, darin Spiegel; Barbiersäulen neben der Tür
        B(sg * 2.05, -0.9, 0.6, 2.1, 0.05, 2.0, DOOR_GLASS);
        for (let y = 0; y < 3; y++) B(sg, -0.67, 1.2 + y * 0.24, 0.16, 0.16, 0.24, [0xb5241c, 0xf0efe8, 0x1f3f86][y]);
        B(sg, -0.67, 1.1, 0.2, 0.2, 0.1, 0xc9ced3); B(sg, -0.67, 1.92, 0.2, 0.2, 0.1, 0xc9ced3);
      }
      B(1.95, 0.2, 0, 0.66, 0.4, 1.05, 0x23282a); C(1.95, 0.2, 0.4, 1.1); // Preistafel
      B(-3.0, -0.38, 0, 1.3, 0.44, 0.45, 0x8a5c3a); B(-3.0, -0.56, 0.5, 1.3, 0.06, 0.38, 0x8a5c3a); C(-2.65, -0.38, 0.3, 0.9); C(-3.35, -0.38, 0.3, 0.9); // Wartebank
      B(-4.35, -0.3, 0, 0.5, 0.5, 0.5, 0x3a3f45); B(-4.35, -0.3, 0.5, 0.6, 0.6, 0.6, 0x3f6b34); C(-4.35, -0.3, 0.32, 1.1); // Buchskübel
    } else { // dealer
      for (const sg of [-1, 1]) {
        B(sg * 2.3, -0.88, 0.2, 1.9, 0.05, 2.5, DOOR_GLASS); B(sg * 2.3, -0.84, 0.2, 1.95, 0.02, 0.08, 0x2a3a44); B(sg * 2.3, -0.84, 2.6, 1.95, 0.02, 0.08, 0x2a3a44);
        for (const k of [-0.97, 0, 0.97]) B(sg * 2.3 + k, -0.84, 0.2, 0.05, 0.02, 2.5, 0x2a3a44);
      }
      for (const sg of [-1, 1]) B(sg * 3.6, 0.5, 0, 0.08, 0.08, 3.3, 0x8a8f95); // Wimpelkette
      for (let k = 0; k < 8; k++) B(-3.3 + k * 0.95, 0.5, 3.05 - Math.sin((k / 7) * Math.PI) * 0.25, 0.5, 0.03, 0.36, [0xc9302c, 0xf2c200, 0x2f80c8, 0xffffff][k % 4]);
      B(3.3, 0.7, 0, 2.5, 1.5, 0.22, 0x2c3036); // Podest mit Motorroller
      B(3.3, 0.7, 0.4, 1.6, 0.4, 0.4, 0x9c221c); B(2.9, 0.7, 0.8, 0.12, 0.6, 0.35, 0x9c221c);
      for (const wa of [-0.6, 0.6]) B(3.3 + wa, 0.7, 0.22, 0.42, 0.1, 0.42, 0x111111);
      C(2.8, 0.7, 0.9, 1.0); C(3.8, 0.7, 0.9, 1.0);
      B(-4.3, 0.8, 0, 0.1, 0.1, 5.0, 0xc8ccd0); B(-3.75, 0.8, 4.4, 1.0, 0.03, 0.6, 0x2f80c8); C(-4.3, 0.8, 0.12, 5.0); // Fahnenmast mit Flagge
      B(-4.9, 1.1, 0, 0.7, 0.08, 1.0, 0xf2c200); B(-4.9, 1.1, 0.6, 0.55, 0.04, 0.3, 0x1a1a1a); // Aufsteller „Probefahrt“
    }
    // Nasenschild quer zur Fassade (Ausleger, Tafel, Leuchtkante) und je Art ein Vordach
    const blade = { food: 0xc8321f, gun: 0x23262b, garage: 0x1f5fbf, dealer: 0x20b2aa, barber: 0x1b2a44 }[s.kind];
    B(2.9, -0.5, 3.5, 0.08, 1.0, 0.08, 0x2a2c30); B(2.9, 0.2, 2.75, 0.12, 0.9, 0.9, blade); B(2.9, 0.2, 2.7, 0.14, 0.95, 0.06, 0xf2f2f2); G(2.9, 0.2, 2.76, 0.16, 0.7, 0.05, 0xffe9b8);
    if (s.kind === 'gun') { B(0, -0.45, 2.78, 2.6, 1.1, 0.1, 0x3a3f46); B(0, 0.1, 2.72, 2.6, 0.06, 0.08, 0xc8281c); }
    else if (s.kind === 'garage') { B(0, -0.45, 2.78, 2.6, 1.1, 0.1, 0x1f5fbf); for (let k = 0; k < 6; k++) B(-1.1 + k * 0.44, 0.12, 2.7, 0.22, 0.06, 0.08, k % 2 ? 0x24262a : 0xf2c200); }
    else if (s.kind === 'dealer') { B(0, -0.3, 2.85, 4.4, 1.4, 0.08, 0x8fd0d8); B(0, 0.4, 2.82, 4.4, 0.05, 0.12, 0x2a3a44); for (const sg of [-1, 1]) { B(sg * 2.1, 0.35, 0, 0.1, 0.1, 2.85, 0x8a8f95); C(sg * 2.1, 0.35, 0.1, 2.85); } }
    // Für alle vier Läden: Wandleuchte, Öffnungszeiten neben der Tür, Türgriff, Fußabtreter, Mülleimer
    B(1.15, -0.78, 3.0, 0.1, 0.5, 0.1, 0x2a2c30); B(1.15, -0.55, 3.1, 0.3, 0.1, 0.1, 0x2a2c30); G(1.15, -0.5, 2.98, 0.2, 0.12, 0.12, 0xfff1d6);
    B(-1.1, -0.93, 1.1, 0.5, 0.03, 0.7, 0xf2efe0); B(-1.1, -0.95, 1.55, 0.4, 0.02, 0.08, 0x2a4a6a);
    B(0.4, -0.88, 0.9, 0.05, 0.06, 0.9, 0xc8ccd0); B(-0.4, -0.88, 0.9, 0.05, 0.06, 0.9, 0xc8ccd0);
    B(0, 0.5, 0, 1.4, 0.9, 0.03, 0x2a2c30);
    if (s.kind !== 'dealer') { B(3.6, 0.2, 0, 0.45, 0.45, 0.85, 0x3a7a4a); B(3.6, 0.2, 0.85, 0.5, 0.5, 0.06, 0x2a2c30); C(3.6, 0.2, 0.3, 0.9); }
    if (s.kind === 'food') { // Außenplätze: zwei Stehtische mit Hockern
      for (const ta of [-3.4, -4.6]) {
        B(ta, 0.8, 0, 0.12, 0.12, 0.95, 0x2a2c30); B(ta, 0.8, 0.95, 0.75, 0.75, 0.06, 0xe8e2d0); B(ta - 0.55, 0.8, 0, 0.32, 0.32, 0.55, 0xc8321f); B(ta + 0.55, 0.8, 0, 0.32, 0.32, 0.55, 0xc8321f);
        C(ta, 0.8, 0.45, 1.0);
      }
      B(-2.0, -0.9, 0.9, 1.9, 0.03, 1.2, 0xf2e2b8); B(-2.0, -0.92, 1.9, 1.9, 0.03, 0.16, 0xc8321f); // Fensterwerbung
      G(0, -0.4, 2.45, 1.3, 0.05, 0.06, 0xffd88a); // Licht unter der Markise
    } else if (s.kind === 'gun') {
      for (const sg of [-1, 1]) { B(sg * 0.9, 1.05, 0, 0.26, 0.26, 0.85, 0x7a8088); B(sg * 0.9, 1.05, 0.55, 0.28, 0.28, 0.12, 0xc8281c); C(sg * 0.9, 1.05, 0.2, 0.9); } // Betonpoller
      B(1.15, -0.93, 2.0, 0.55, 0.03, 0.55, 0xf2c200); B(1.15, -0.95, 2.25, 0.4, 0.02, 0.05, 0x1a1a1a); // Hinweisschild
      G(-1.0, -0.88, 3.0, 0.6, 0.04, 0.12, 0xff3b2b);
    } else if (s.kind === 'garage') {
      B(-4.7, 0.3, 0, 0.7, 0.5, 0.95, 0xc8281c); for (let y = 0.15; y < 0.8; y += 0.22) B(-4.7, 0.57, y, 0.5, 0.02, 0.06, 0x1a1a1a); B(-4.7, 0.3, 0.95, 0.75, 0.55, 0.06, 0x2a2c30); C(-4.7, 0.3, 0.5, 1.0); // Werkzeugwagen
      B(-5.5, 1.1, 0, 0.7, 0.08, 1.0, 0xf2c200); B(-5.5, 1.1, 0.6, 0.5, 0.04, 0.3, 0x1a1a1a); // Aufsteller „Reifenwechsel“
      for (let k = 0; k < 3; k++) B(3.2, -0.7, 0.35 + k * 0.5, 0.3 + k * 0.0, 0.3, 0.06, 0x1a1a1d); // Reifen am Regal
      B(2.2, -0.88, 1.3, 0.6, 0.03, 0.45, 0x1f5fbf); B(2.2, -0.9, 1.45, 0.4, 0.02, 0.06, 0xf2f2f2); // Schild „TÜV“
    }
  }
}


/** Parkplatz (offen) oder Parkhaus (überdacht) auf einem Grundstück: Markierungen und Stellplätze für abgestellte Autos. */
function addParkingLot(data: ChunkData, cx: number, cz: number, size: number, i: number, j: number, lx: number, lz: number) {
  const H = SIDEWALK_H, half = size / 2, covered = hashCoords(i, j, 882) % 2 === 0;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  P(cx, H, cz, size, 0.04, size, 0x3a3c41); // Asphalt
  const stalls = Math.floor((size - 2) / 2.6), x0 = cx - (stalls * 2.6) / 2;
  for (const row of [-1, 1]) {
    const rz = cz + row * 5.4;
    for (let n = 0; n <= stalls && !covered; n++) P(x0 + n * 2.6, H + 0.04, rz, 0.1, 0.01, 5, 0xe8e8e0); // Trennlinien
    if (!covered) P(cx, H + 0.04, rz + row * 2.5, stalls * 2.6, 0.01, 0.1, 0xe8e8e0); // hintere Linie
    for (let n = 0; n < stalls; n++) {
      const id = `${i},${j},${lx},${lz},${n},${row}`, seed = hashCoords(i * 31 + n, j * 17 + row, 884);
      if (seed % 100 < 62) data.parking.push({ x: x0 + n * 2.6 + 1.3, z: rz, heading: row < 0 ? 0 : Math.PI, id, seed, ...(covered && { len: DECK_CAR }) }); // Nase zur Fahrgasse
      for (let lv = 1; covered && lv <= DECK_LEVELS; lv++) { // Autos auf Ebene 1 und dem Dach (nicht an der Rampenöffnung)
        const sx = x0 + n * 2.6 + 1.3, t = (cx + half - sx) / (2 * half - DECK_CAP), sl = lv === 1 ? hashCoords(i * 37 + n, j * 19 + row, 885) : hashCoords(i * 41 + n, j * 23 + row, 886);
        if (sx > cx - half + 1 && sl % 100 < 50 && !(lv === 1 && t > DECK_GAP[0] - 0.05 && t < DECK_GAP[1] + 0.05)) {
          data.parking.push({ x: sx, z: rz, heading: row < 0 ? 0 : Math.PI, id: id + (lv === 1 ? ',d' : ',e'), seed: sl, y: H + lv * DECK_RISE, len: DECK_CAR });
        }
      }
    }
  }
  data.sites.push({ kind: covered ? 'deck' : 'park', x: cx, z: cz, w: size, d: size, seed: hashCoords(i, j, 887) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // Bordsteine an den Ecken
    P(cx + sx * (half - 0.4), H, cz + sz * (half - 0.4), 0.8, 0.12, 0.8, 0x8d8b84);
  }
  if (covered) { // Parkhaus: zwei Ebenen auf Pfeilern. Den sichtbaren Bau zeichnet `world/deckDetail.ts`; hier stehen Höhen, Hindernisse, Licht und Schilder
    const roofY = H + DECK_RISE - 0.4, A = DECK_AISLE, strip = half - A, top = H + DECK_LEVELS * DECK_RISE;
    (data.decks ??= []).push({ cx, cz, half, top }); addDeck({ cx, cz, half, top });
    const wall = (x: number, z: number, w: number, d: number, wy: number) => {
      const n = Math.max(1, Math.round(Math.max(w, d) / 1.6));
      for (let k = 0; k < n; k++) { // Kollision als Kreisreihe
        const f = (k + 0.5) / n - 0.5;
        data.colliders.push({ x: x + (w > d ? f * w : 0), z: z + (w > d ? 0 : f * d), r: 0.45, h: 0.9, y: wy });
      }
    };
    const rampU = (t: number) => half - t * (2 * half - DECK_CAP); // Abstand der Rampe vom Mittelpunkt bei Anteil t
    for (let lv = 1; lv <= DECK_LEVELS; lv++) {
      const wy = H + lv * DECK_RISE;
      for (const s of [-1, 1]) {
        wall(cx, cz + s * (half - 0.15), size, 0.3, wy); // Außenkante
        wall(cx + half - 0.15, cz + s * (A + strip / 2), 0.3, strip, wy); // Ostkante
        if (lv === DECK_LEVELS) wall(cx + DECK_CAP / 2, cz + s * A, size - DECK_CAP, 0.3, wy); // Kante zur Rampe (Dach)
        else { // Ebene 1: nur vor der Rampe, dann Öffnung, hinter ihr ist die Rampe höher
          const e0 = cx + half, e1 = cx + rampU(DECK_GAP[0]);
          wall((e0 + e1) / 2, cz + s * A, e0 - e1, 0.3, wy);
        }
      }
      if (lv === DECK_LEVELS) wall(cx - half + 0.15, cz, 0.3, 2 * A, wy); // Westkante am Ende der Rampe
      for (const s of [-1, 1]) wall(cx - half + 0.15, cz + s * (A + strip / 2), 0.3, strip, wy); // Westkante der Stellplatzreihen
    }
    for (const px of [-half + 0.4, 0, half - 0.4]) for (const pz of [-half + 0.4, -A - 0.55, A + 0.55, half - 0.4]) {
      data.colliders.push({ x: cx + px, z: cz + pz, r: 0.42, h: top - H - 0.4 });
    }
    for (let lv = 0; lv < DECK_LEVELS; lv++) for (const lx2 of [-4.5, 4.5]) for (const s of [-1, 1]) data.glows.push({ x: cx + lx2, y: roofY - 0.05 + lv * DECK_RISE, z: cz + s * 6.2, w: 1.8, h: 0.08, d: 0.3, color: 0xfff4d0 });
    data.labels.push({ x: cx, y: top - 0.7, z: cz + half + 0.3, ry: 0, w: 4.4, h: 0.85, text: 'PARKHAUS', style: 'shopdealer' });
    data.labels.push({ x: cx + half + 0.2, y: H + 3.3, z: cz, ry: Math.PI / 2, w: 5, h: 0.62, text: 'AUFFAHRT EBENEN 1-2', style: 'poster' }); // Schild an der Rampeneinfahrt (über der Rampe aufgehängt)
  }
  data.labels.push({ x: cx + half - 0.6, y: H + 2.4, z: cz + half + 0.3, ry: 0, w: 1.0, h: 1.0, text: 'P', style: 'parking' });
  P(cx + half - 0.6, H, cz + half + 0.3, 0.1, 2.0, 0.1, 0x6a7077);
}

/** Freiraum ohne Bäume um Ladentüren (m); 2,6 m ließ Kronen direkt vor dem Zuhause stehen. */
const DOOR_TREE_CLEAR = 4.5;
const SHOP_DOOR_HALF = 1.25;
const SHOP_DOOR_DEPTH = 3.2;

/** Entfernt niedriges Straßenmöbel aus dem Gehstreifen vor Ladentüren. */
function clearShopApproaches(data: ChunkData) {
  if (!data.shops.length) return;
  const approach = (s: ChunkData['shops'][number], x: number, z: number, margin = 0) => {
    const dx = x - s.x, dz = z - s.z;
    const side = -s.nz * dx + s.nx * dz, front = s.nx * dx + s.nz * dz;
    return Math.abs(side) < SHOP_DOOR_HALF + margin && front + margin > 0.35 && front - margin < SHOP_DOOR_DEPTH;
  };
  const blockedRanges: [number, number][] = [];
  for (const c of data.colliders) {
    if (c.h < 0.55 || (c.y ?? SIDEWALK_H) > SIDEWALK_H + 1.5) continue;
    const s = data.shops.find((shop) => approach(shop, c.x, c.z, c.r));
    if (s && c.br) blockedRanges.push(c.br);
  }
  const drop = (i: number) => blockedRanges.some(([a, b]) => i >= a && i < b);
  filterProps(data, (p, i) => {
    if (drop(i)) return false;
    if (p.h < 0.35 || (p.y ?? SIDEWALK_H) > SIDEWALK_H + 1.5) return true;
    return !data.shops.some((s) => {
      const dx = p.x - s.x, dz = p.z - s.z;
      const side = -s.nz * dx + s.nx * dz, front = s.nx * dx + s.nz * dz;
      const sideHalf = Math.abs(s.nz) * p.w / 2 + Math.abs(s.nx) * p.d / 2;
      const frontHalf = Math.abs(s.nx) * p.w / 2 + Math.abs(s.nz) * p.d / 2;
      return Math.abs(side) < SHOP_DOOR_HALF + sideHalf && front + frontHalf > 0.35 && front - frontHalf < SHOP_DOOR_DEPTH;
    });
  });
  data.colliders = data.colliders.filter((c) => c.h < 0.55 || (c.y ?? SIDEWALK_H) > SIDEWALK_H + 1.5 || !data.shops.some((s) => approach(s, c.x, c.z, c.r)));
  if (data.seats) data.seats = data.seats.filter((seat) => !data.shops.some((s) => approach(s, seat.x, seat.z, 0.25)));
  data.lamps = data.lamps.filter((lamp) => !data.shops.some((s) => approach(s, lamp.x, lamp.z, 0.3)));
  data.signals = data.signals.filter((signal) => !data.shops.some((s) => approach(s, signal.x, signal.z, 0.3)));
}

/** Flacher Randweg hinter der letzten Stadtstraße (Übergang zum Umland); Landstraßen, die dort abzweigen, bleiben frei. */
function edgeWalk(data: ChunkData, x0: number, z0: number, alongX: boolean) {
  for (let t = 0; t < BLOCK; t += 4) {
    const x = alongX ? x0 + t + 2 : x0 + 1.5, z = alongX ? z0 + 1.5 : z0 + t + 2;
    if (roadDistance(x, z) < 9) continue;
    data.props.push({ x, y: 0, z, w: alongX ? 4 : 3, h: 0.06, d: alongX ? 3 : 4, color: 0x9a968c });
  }
}

/** Anteil der Stadtbäume (in Prozent), der entfällt. */
const TREE_THIN_PERCENT = 15;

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
  const rng = makeRng(hashCoords(cx, cz));
  // Eigener Zufallsstrom für Zierrat: ändert die bestehende Stadtanordnung nicht
  const drng = makeRng(hashCoords(cx + 7919, cz - 104729));
  const lot = BLOCK / 2;

  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a;
      const j = cz * CHUNK_CELLS + b;
      const bx = i * CELL;
      const bz = j * CELL;
      const district = districtAt(bx + BLOCK / 2, bz + BLOCK / 2), DS = DISTRICT_STYLE[district];
      const fbiBlock = i === FBI_BLOCK.i && j === FBI_BLOCK.j;
      const park = rng() < 0.14 + DS.park && !fbiBlock; // (der Zufallswurf bleibt, damit sich die übrige Stadt nicht ändert)
      data.blocks.push({ x: bx + BLOCK / 2, z: bz + BLOCK / 2, park });

      // Straßenschilder: Mast an der Ecke zur Kreuzung (i, j) mit den Namen beider Straßen
      {
        const sx = bx + BLOCK - 0.7, sz = bz + BLOCK - 0.7, n0 = data.props.length, sign = data.colliders.length;
        withModel(data, district === 'Altstadt' ? 'Strassenmast-alt' : 'Strassenmast', sx, SIDEWALK_H, sz, 0, (box) => box(0, 0, 0, 0.09, 3.3, 0.09, 0x8c9299, 'cyl'));
        data.colliders.push({ x: sx, z: sz, r: 0.12, h: 3.3, br: [n0, n0 + 1], soft: 'sign', plate: [0x123c7c, 1.8, 0.26], sign });
        data.labels.push({ x: sx - 0.9, y: SIDEWALK_H + 3.1, z: sz, ry: 0, w: 1.8, h: 0.26, text: streetName('x', j), style: 'street', sign });
        data.labels.push({ x: sx, y: SIDEWALK_H + 2.75, z: sz - 0.9, ry: Math.PI / 2, w: 1.8, h: 0.26, text: streetName('z', i), style: 'street', sign });
      }

      // Zebrastreifen an den Fußgängerüberwegen (Linien der Gehweg-Knoten, siehe npc/pedGraph.ts)
      // (nicht über gesperrte Abschnitte)
      // Am Ost- und Südrand der Stadt liegt hinter der letzten Straße das Umland: dort kein Überweg, dafür ein Randweg
      const eastCity = isCityChunk(Math.floor((i + 1) / CHUNK_CELLS), cz), southCity = isCityChunk(cx, Math.floor((j + 1) / CHUNK_CELLS));
      const zebraZ = eastCity && segment('z', i, j - 1).type !== 'closed', zebraX = southCity && segment('x', j, i - 1).type !== 'closed';
      if (!eastCity) edgeWalk(data, bx + CELL, bz, false);
      if (!southCity) edgeWalk(data, bx, bz + CELL, true);
      for (const edge of [0.75, BLOCK - 0.75]) {
        for (let k = 0; k < 8; k++) {
          const off = BLOCK + 0.8 + k * 1.65;
          if (zebraZ) data.crosswalks.push({ x: bx + off, z: bz + edge, alongX: true });
          if (zebraX) data.crosswalks.push({ x: bx + edge, z: bz + off, alongX: false });
        }
      }

      for (const [lx, lz] of [[bx + 1, bz + 1], [bx + BLOCK - 1, bz + 1], [bx + 1, bz + BLOCK - 1], [bx + BLOCK - 1, bz + BLOCK - 1]]) {
        data.lamps.push({ x: lx, z: lz });
      }

      // Ampelmasten an der Kreuzung oberhalb/rechts dieses Blocks: rechts neben der Anfahrspur, vor der Kreuzung
      const cxc = bx + BLOCK + ROAD / 2, czc = bz + BLOCK + ROAD / 2;
      for (const [dx, dz] of DIRS4) {
        if (nodeKind(i, j) !== 'signal') continue; // Ampeln nur an Kreuzungen zweier Hauptstraßen
        // Rechtsvektor der Fahrtrichtung: (-dz, dx)
        data.signals.push({ x: cxc - dx * 9.5 + -dz * 7.5, z: czc - dz * 9.5 + dx * 7.5, dx, dz });
      }

      if (park) {
        for (let t = 0; t < 8; t++) {
          data.trees.push({
            x: bx + 5 + rng() * (BLOCK - 10), z: bz + 5 + rng() * (BLOCK - 10),
            s: 0.8 + rng() * 0.8, kind: rng() < 0.45 ? 1 : 0,
          });
        }
        continue;
      }

      const mainSnap = snapshot(data), yardSnap = YARD_LISTS.map((k) => data[k]?.length ?? 0);
      /** Der ganze Block gehört einem Bau: Grundstücke samt Gartenzäunen, Rasen und Bäumen wieder weg. */
      const clearBlock = () => { restore(data, mainSnap); YARD_LISTS.forEach((k, q) => { const l = data[k] as unknown[] | undefined; if (l) l.length = yardSnap[q]; }); };
      const dens = density(i, j);
      for (let lx = 0; lx < 2; lx++) {
        for (let lz = 0; lz < 2; lz++) {
          const propId = PROPERTY_IDS.find((id) => { const p = PROPERTIES[id]; return p.i === i && p.j === j && p.lx === lx && p.lz === lz; });
          const realtorLot = (i === REALTOR_LOT.i && j === REALTOR_LOT.j && lx === REALTOR_LOT.lx && lz === REALTOR_LOT.lz) || isBankLot(i, j, lx, lz) || isFuelLot(i, j, lx, lz);
          const siteLot = !propId && !realtorLot && hashCoords(i, j, 555) % 100 < 7 && hashCoords(i, j, 556) % 4 === lx * 2 + lz && (Math.abs(i) > 1 || Math.abs(j) > 1);
          const parkLot = !propId && !realtorLot && !siteLot && hashCoords(i, j, 880) % 100 < 8 && hashCoords(i, j, 881) % 4 === lx * 2 + lz && (Math.abs(i) > 0 || Math.abs(j) > 0);
          const policeLot = !propId && !realtorLot && !siteLot && !parkLot && !(i === MAIN_STATION.i && j === MAIN_STATION.j) && hashCoords(i, j, 990) % 100 < 4 && hashCoords(i, j, 991) % 4 === lx * 2 + lz && (Math.abs(i) > 1 || Math.abs(j) > 1);
          const civic = !propId && !siteLot && !parkLot && !policeLot ? civicLot(i, j, lx, lz) : null;
          const snap = siteLot || propId || parkLot || policeLot || civic ? snapshot(data) : null;
          const inset = 1.5 + rng() * 3;
          const w = lot - inset * 2 - rng() * 3;
          const dFull = lot - inset * 2 - rng() * 3;
          const hBase = Math.max(4, (6 + Math.pow(rng(), 1.8) * (14 + dens * 60)) * DS.h);
          // Wahrzeichen-Hochhäuser im Zentrum (nur Positions-Hashes, die Stadtanordnung bleibt): sehr hoch, Glasfarben
          const lmk = district === 'Zentrum' && !propId && !realtorLot && !siteLot && !parkLot && !policeLot && !civic && hashCoords(i * 2 + lx, j * 2 + lz, 5001) % 100 < 14;
          const h = lmk ? 56 + (hashCoords(i * 2 + lx, j * 2 + lz, 5002) % 64) : hBase;
          const bxc = bx + lx * lot + lot / 2, bzc0 = bz + lz * lot + lot / 2;
          // L-Form: Hauptbau nach hinten verkürzt, Seitenflügel in der freigewordenen Fläche (bleibt im Grundstück)
          const isL = hBase < 26 && drng() < 0.35 && !lmk;
          const lsign = drng() < 0.5 ? 1 : -1, wsx = drng() < 0.5 ? 1 : -1;
          const d = isL ? dFull * 0.55 : dFull;
          const bzc = isL ? bzc0 - lsign * dFull * 0.225 : bzc0;
          const palColor = DS.palette[Math.floor(rng() * DS.palette.length)];
          const color = lmk ? GLASS_COLORS[hashCoords(i * 2 + lx, j * 2 + lz, 5004) % GLASS_COLORS.length] : palColor;
          data.buildings.push({ x: bxc, z: bzc, w, d, h, color, row: true });
          // Hausnummer (gerade/ungerade Straßenseite) und Werbetafel, nur aus Positions-Hashes (kein Zufallsstrom)
          {
            const hh = hashCoords(i * 2 + lx, j * 2 + lz, 31);
            const faceX = (hh & 1) === 1;
            const put = (x: number, y: number, z: number, ry: number, ww: number, hgt: number, text: string, style: Label['style']) => data.labels.push({ x, y, z, ry, w: ww, h: hgt, text, style });
            const fx = (lx === 0 ? -1 : 1), fz = (lz === 0 ? -1 : 1);
            const numFor = (along: number, slot: number, positive: boolean) => `${mod(along, 9) * 10 + slot * 4 + (positive ? 2 : 1)}`;
            if (faceX) put(bxc + fx * (w / 2 + 0.04), SIDEWALK_H + 2.72, bzc + 1.5, fx > 0 ? Math.PI / 2 : -Math.PI / 2, 0.9, 0.11, numFor(j, lz, fx > 0), 'number');
            else put(bxc + 1.5, SIDEWALK_H + 2.72, bzc + fz * (d / 2 + 0.04), fz > 0 ? 0 : Math.PI, 0.9, 0.11, numFor(i, lx, fz > 0), 'number');
            if (!isL && h > 8 && hashCoords(i * 2 + lx, j * 2 + lz, 32) % 5 === 0) {
              const text = BANNERS[hashCoords(i * 2 + lx, j * 2 + lz, 33) % BANNERS.length];
              if (!faceX) put(bxc + fx * (w / 2 + 0.05), SIDEWALK_H + 5.2, bzc, fx > 0 ? Math.PI / 2 : -Math.PI / 2, Math.min(d * 0.7, 5), 0.62, text, 'poster');
              else put(bxc, SIDEWALK_H + 5.2, bzc + fz * (d / 2 + 0.05), fz > 0 ? 0 : Math.PI, Math.min(w * 0.7, 5), 0.62, text, 'poster');
            }
          }
          if (isL) {
            const wd = dFull * 0.45 + 0.5, ww = w * 0.5, wh = Math.max(5, h * (0.45 + drng() * 0.25));
            const wx = bxc + wsx * w * 0.25, wz = bzc0 + lsign * (dFull * 0.275 - 0.25);
            data.buildings.push({ x: wx, z: wz, w: ww, d: wd, h: wh, color, row: true });
            data.trims.push({ x: wx, z: wz, w: ww + 0.3, d: wd + 0.3, y: SIDEWALK_H, h: 0.12, color: darken(color, 0.7) });
            data.trims.push({ x: wx, z: wz, w: ww + 0.5, d: wd + 0.5, y: SIDEWALK_H + wh - 0.5, h: 0.5, color: darken(color, 0.7) });
          }

          // Stufenturm: hohe Gebäude bekommen einen schmaleren Oberbau
          let topY = SIDEWALK_H + h, topW = w, topD = d, topX = bxc, topZ = bzc;
          if (hBase > 26 && rng() < 0.7) {
            const tw = w * (0.55 + rng() * 0.2), td = d * (0.55 + rng() * 0.2), th = h * (0.2 + rng() * 0.25);
            data.towers.push({ x: bxc, z: bzc, w: tw, d: td, h: th, y: topY, color });
            topY += th; topW = tw; topD = td;
          } else if (lmk) { // Wahrzeichen ohne Stufe aus dem Zufallsstrom: schmaler Oberbau
            const th = h * 0.28;
            data.towers.push({ x: bxc, z: bzc, w: w * 0.62, d: d * 0.62, h: th, y: topY, color });
            topY += th; topW = w * 0.62; topD = d * 0.62;
          }

          const roofsBefore = data.roofs.length;
          if (rng() < 0.55) {
            const rw = topW * (0.25 + rng() * 0.3), rd = topD * (0.25 + rng() * 0.3);
            data.roofs.push({
              x: topX + (rng() - 0.5) * (topW - rw) * 0.8, z: topZ + (rng() - 0.5) * (topD - rd) * 0.8,
              w: rw, d: rd, h: 1.2 + rng() * 2.2, y: topY,
            });
          }

          // Zierrat: Sockel, Gesims bzw. Satteldach, Antenne
          const dark = darken(color, 0.7);
          data.trims.push({ x: bxc, z: bzc, w: w + 0.3, d: d + 0.3, y: SIDEWALK_H, h: 0.12, color: dark });
          if (hBase < 16 && topY === SIDEWALK_H + h && data.roofs.length === roofsBefore && drng() < 0.6 && !lmk) {
            const rot: 0 | 1 = w >= d ? 0 : 1;
            const ridge = Math.min(w, d) * (0.22 + drng() * 0.12);
            data.gables.push({ x: bxc, z: bzc, w: w + 0.6, d: d + 0.6, y: SIDEWALK_H + h, h: ridge, rot, color: GABLE_COLORS[Math.floor(drng() * GABLE_COLORS.length)] });
          } else {
            data.trims.push({ x: topX, z: topZ, w: topW + 0.5, d: topD + 0.5, y: topY - 0.5, h: 0.5, color: dark });
          }
          // Mansarddach auf jedem zweiten mittelhohen Altbau (nur Lage-Hashes): ersetzt Dachkasten und Attika
          if (!isL && !lmk && h > 9 && topY < 32 && !data.gables.some((g) => g.x === bxc && g.z === bzc) && topY === SIDEWALK_H + h && houseStyle(topY, houseSeed(bxc, bzc)) === 2 && hashCoords(i * 2 + lx, j * 2 + lz, 6300) % 100 < 62) {
            data.roofs.length = roofsBefore;
            data.gables.push({ x: bxc, z: bzc, w: w + 0.4, d: d + 0.4, y: topY, h: MANSARD_H, rot: 0, color: MANSARD_COLORS[hashCoords(i * 2 + lx, j * 2 + lz, 6301) % MANSARD_COLORS.length], mansard: true });
          }
          const antennasBefore = data.antennas.length;
          if (topY > 34 && drng() < 0.7) data.antennas.push({ x: topX + (drng() - 0.5) * topW * 0.4, z: topZ + (drng() - 0.5) * topD * 0.4, y: topY, h: 4 + drng() * 5 });
          addCrown(data, { x: topX, z: topZ, w: topW, d: topD, y: topY, color }, hashCoords(i * 2 + lx, j * 2 + lz, 6100), roofsBefore, antennasBefore);

          // Laden: Eingang an einer zur Straße gewandten Fassade
          const openShop = (alongX: boolean, kind: 'food' | 'gun' | 'garage' | 'barber') => {
            const nx = lx === 0 ? -1 : 1, nz = lz === 0 ? -1 : 1;
            data.shops.push(alongX ? { x: bxc + nx * (w / 2 + 1.0), z: bzc, nx, nz: 0, kind } : { x: bxc, z: bzc + nz * (d / 2 + 1.0), nx: 0, nz, kind });
          };
          if (!isL && h < 30) {
            const salon = hashCoords(i * 2 + lx, j * 2 + lz, 6400);
            if (drng() < 0.2) openShop(drng() < 0.5, shopKindFor(district, drng()));
            // Friseure nur an Häusern ohne Laden und ohne Zufallsstrom: Gekaufte Läden aus alten Spielständen bleiben, was sie sind
            else if (!lmk && w > 7 && d > 7 && salon % 1000 < 42) openShop((salon & 4096) > 0, 'barber');
          }

          // Markise über den Schaufenstern einer zufälligen Fassade
          if (rng() < 0.45 && !isL) {
            let face = Math.floor(rng() * 4);
            const onYard = face === 0 ? facesYard(bxc + w / 2, 1) : face === 1 ? facesYard(bxc - w / 2, -1) : face === 2 ? facesYard(bzc + d / 2, 1) : facesYard(bzc - d / 2, -1);
            if (onYard) face ^= 1; // Markisen hängen an der Straße, nicht an der Rückwand
            const color2 = AWNING_COLORS[Math.floor(rng() * AWNING_COLORS.length)];
            const y = SIDEWALK_H + Math.min(2.72, h - 1.6); // unter dem Namensschild der Ladenzeile
            if (face === 0) data.awnings.push({ x: bxc + w / 2 + 0.6, z: bzc, w: 1.2, d: d * 0.75, y, color: color2, out: 1 });
            else if (face === 1) data.awnings.push({ x: bxc - w / 2 - 0.6, z: bzc, w: 1.2, d: d * 0.75, y, color: color2, out: -1 });
            else if (face === 2) data.awnings.push({ x: bxc, z: bzc + d / 2 + 0.6, w: w * 0.75, d: 1.2, y, color: color2, out: 1 });
            else data.awnings.push({ x: bxc, z: bzc - d / 2 - 0.6, w: w * 0.75, d: 1.2, y, color: color2, out: -1 });
          }
          if (snap) {
            restore(data, snap);
            const mark = markLot(data), gx = bx + lx * lot + lot / 2, gz = bz + lz * lot + lot / 2;
            if (propId) addPropertyBuilding(data, propId);
            else if (civic) {
              const cr = makeRng(hashCoords(i, j, 1203 + lx * 2 + lz));
              if (civic === 'garden') addGardenHouse(data, gx, gz, lot - 2, cr);
              else if (civic === 'school') addSchool(data, gx, gz, lot - 2, cr);
              else if (civic === 'kinder') addKindergarten(data, gx, gz, lot - 2, cr);
              else if (civic === 'church') addChurch(data, gx, gz, lot - 2, cr);
              else if (civic === 'library') addLibrary(data, gx, gz, lot - 2, cr);
              else if (civic === 'cafe') addCafe(data, gx, gz, lot - 2, cr);
              else if (civic === 'gym') addGym(data, gx, gz, lot - 2, cr);
              else if (civic === 'office') addOfficePark(data, gx, gz, lot - 2, cr);
              else if (civic === 'realtor') addRealtor(data, gx, gz, lot - 2, cr, lx === 0 ? -1 : 1);
              else if (civic === 'bank') addBank(data, gx, gz, lot - 2, cr, lx === 0 ? -1 : 1);
              else if (civic === 'fuel') addFuelStation(data, gx, gz, lot - 2, cr, (lx === 0 ? -1 : 1) * (lz === 0 ? -1 : 1));
              else if (civic === 'hotel') addHotel(data, gx, gz, lot - 2, cr, lx === 0 ? -1 : 1);
              else if (civic === 'scrap') addScrapyard(data, gx, gz, lot - 2, cr, lz);
              else if (civic === 'jewelry') addJewelry(data, gx, gz, lot - 2, cr, lx === 0 ? -1 : 1);
              else if (civic === 'fire' || civic === 'ems') addEmergencyStation(data, gx, gz, lot - 2, cr, lx === 0 ? -1 : 1, civic);
              else addMarket(data, gx, gz, lot - 2, cr, lz === 0 ? -1 : 1);
              if (civic === 'office' ? lx === 0 : lz === 0 && SOUTH_DOOR.has(civic)) turnLot(data, mark, gx, gz); // Eingang zur Straße statt in den Innenhof
            }
            else if (policeLot) { addPoliceStation(data, gx, gz, false); if (lz === 0) turnLot(data, mark, gx, gz); }
            else if (parkLot) addParkingLot(data, bx + lx * lot + lot / 2, bz + lz * lot + lot / 2, lot - 3, i, j, lx, lz);
            else addConstructionSite(data, bx + lx * lot + lot / 2, bz + lz * lot + lot / 2, lot - 3, i, j);
          }
        }
      }
      if (i === MAIN_STATION.i && j === MAIN_STATION.j) { // Hauptwache ersetzt den ganzen Block
        clearBlock();
        addPoliceStation(data, bx + BLOCK / 2, bz + BLOCK / 2, true);
      }
      if (fbiBlock) {
        clearBlock();
        addFbiHq(data, bx + BLOCK / 2, bz + BLOCK / 2);
      }
      if ((i === HOSPITAL_BLOCK.i && j === HOSPITAL_BLOCK.j) || (i === PRISON_BLOCK.i && j === PRISON_BLOCK.j)) {
        clearBlock();
        const cr = makeRng(hashCoords(i, j, 1210));
        if (i === HOSPITAL_BLOCK.i) addHospital(data, bx + BLOCK / 2, bz + BLOCK / 2, cr); else addPrison(data, bx + BLOCK / 2, bz + BLOCK / 2, BLOCK, cr);
      }
      // Überführung auf manchen Kreuzungen (Hauptstraße über Nebenstraße)
      // Mini-Kreisverkehr auf manchen Nebenstraßen-Kreuzungen
      if (hasRoundabout(i, j)) addRoundabout(data, bx + BLOCK + ROAD / 2, bz + BLOCK + ROAD / 2, makeRng(hashCoords(i, j, 1221)));
    }
  }

  addApproachSigns(data, cx, cz);
  // Überführungen (unabhängig von Parkblöcken, damit Bauwerk und begehbare Höhe immer zusammenpassen)
  for (let a = -1; a <= CHUNK_CELLS; a++) for (let b = -1; b <= CHUNK_CELLS; b++) { // auch Kreuzungen der Nachbarchunks: ihre Rampen reichen herüber
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b, ax = overpassAxis(i, j);
    if (ax) { const oc = overpassCenter(i, j); addOverpass(data, oc.x, oc.z, ax, { x0: cx * CHUNK_SIZE, z0: cz * CHUNK_SIZE, size: CHUNK_SIZE }); }
  }
  // Mittellinien der Straßen (gestrichelt, nicht auf Kreuzungen)
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  for (let k = 0; k < CHUNK_CELLS; k++) {
    const roadZ = z0 + k * CELL + BLOCK + ROAD / 2;
    const roadX = x0 + k * CELL + BLOCK + ROAD / 2;
    for (let s = 0; s < CHUNK_SIZE; s += 6) {
      const xs = x0 + s + 1.5, zs = z0 + s + 1.5;
      // Abschnitt unter diesem Strich: Block-Index entlang der Achse, Abschnitt p = Block - 1
      const jl = cz * CHUNK_CELLS + k, il = cx * CHUNK_CELLS + k;
      const segX = segment('x', jl, Math.floor(xs / CELL) - 1).type, segZ = segment('z', il, Math.floor(zs / CELL) - 1).type;
      if (mod(xs, CELL) < BLOCK - 2 && (segX === 'main' || segX === 'side')) data.dashes.push({ x: xs, z: roadZ, alongX: true });
      if (mod(zs, CELL) < BLOCK - 2 && (segZ === 'main' || segZ === 'side')) data.dashes.push({ x: roadX, z: zs, alongX: false });
    }
  }
  // Ein Teil der Werkstätten wird deterministisch zum Autohaus (ohne den Zufallsstrom zu verändern)
  for (const s of data.shops) if (s.kind === 'garage' && hashCoords(Math.round(s.x), Math.round(s.z)) % 2 === 0) s.kind = 'dealer';
  for (const s of data.shops) if (s.kind === 'garage' && hashCoords(Math.round(s.x), Math.round(s.z), 313) % 3 !== 0) s.buys = true; // zwei von drei Werkstätten kaufen fremde Autos an
  decorateShops(data);
  decorate(data, cx, cz);
  decorateRoads(data, cx, cz);
  varyStreets(data, cx, cz);
  characterStreets(data, cx, cz);
  furnishStreets(data, cx, cz); // weitere Straßenmöbel (eigener Zufallsstrom)
  addRoadSigns(data, cx, cz); // Verkehrszeichen nach Straßennetz, Wegweiser (kein Zufall)
  roadMarks(data, cx, cz); // Richtungspfeile, Abläufe, Kanaldeckel (nur Hashes)
  dressWalks(data, cx, cz); // Möbel je Bezirk auf den Gehwegen (eigener Zufallsstrom, nach den Schildern)
  carveRail(data, cx, cz);
  carveHub(data, cx, cz);
  clearHubBenches(data);
  carveBusStation(data, cx, cz);
  carveRiver(data, cx, cz);
  data.sites = data.sites.filter((s) => data.props.some((p) => p.x === s.x && p.z === s.z && p.h < 0.06)); // Bahn und Fluss haben das Grundstück geräumt
  addFootbridges(data, cx, cz);
  carveTram(data);
  clearRailTrees(data); // zuletzt: kein Baum auf den Gleisen
  clearRamps(data);
  // Bäume nicht vor Ladentüren (Zugang, Aufwachpunkt und Kamerablick frei halten)
  if (data.shops.length) data.trees = data.trees.filter((t) => !data.shops.some((sh) => Math.hypot(t.x - sh.x, t.z - sh.z) < DOOR_TREE_CLEAR));
  // vor den Rolltoren der Feuer- und Rettungswachen bleibt die Ausfahrt frei
  for (const s of data.specials) if (s.model === 'Feuerwache' || s.model === 'Rettungswache') {
    const sd = Math.sin(s.ry), free = (o: { x: number; z: number }) => Math.abs(o.z - s.z) > 8.4 || (o.x - s.x) * sd < 6.3 || (o.x - s.x) * sd > 13.5;
    data.trees = data.trees.filter(free);
    const kit = (data.furniture ?? []).filter((f) => f.model !== 'Hydrant' && !free(f)), near = (c: Collider) => kit.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 0.4);
    const gone = [...kit.map((f) => f.br), ...data.colliders.filter((c) => c.br && !free(c)).map((c) => c.br!)];
    data.colliders = data.colliders.filter((c) => free(c) || !(c.br || near(c)));
    filterProps(data, (_, i) => !gone.some(([a, b]) => i >= a && i < b));
  }
  // Lichtung: ein Teil der Stadtbäume entfällt (weniger Hindernisse). Auswahl per Hash der Lage, nie über einen Zufallsstrom, damit sich die übrige Stadt nicht verschiebt.
  data.trees = data.trees.filter((t) => hashCoords(Math.round(t.x * 4), Math.round(t.z * 4), 7731) % 100 >= TREE_THIN_PERCENT);
  pitTrees(data);
  furnishYards(data, cx, cz); // Innenhöfe, wenn alle anderen Schritte geräumt haben
  clearShopApproaches(data);
  // Hindernisse aus bestehenden Listen ableiten
  data.lamps.forEach((l, i) => data.colliders.push({ x: l.x, z: l.z, r: 0.2, h: 6.2, pole: { kind: 'lamp', i } }));
  hangSignals(data);
  data.signals.forEach((s, i) => data.colliders.push({ x: s.x, z: s.z, r: 0.18, h: 4.6, pole: { kind: 'signal', i } }));
  for (const t of data.trees) data.colliders.push({ x: t.x, z: t.z, r: 0.3 * t.s, h: 2.2 * t.s });
  dropOrphanSigns(data); // nach allen Räumschritten
  dropClearedSpecials(data);
  separateTops(data, SIDEWALK_H); // Gesimse bündig mit dem Dach flimmerten
  return data;
}

/**
 * Straßenmöbel und Straßenbäume. Eigener Zufallsstrom und nur Anhängen an die Listen,
 * damit die bestehende Stadtanordnung unverändert bleibt.
 */
function decorate(data: ChunkData, cx: number, cz: number) {
  const pr = makeRng(hashCoords(cx - 6007, cz + 90053));
  const H = SIDEWALK_H;
  // Seiten eines Blocks: Kante, Richtung ins Blockinnere, Fahrtrichtung der Spur, deren rechter Rand die Kante ist
  const SIDES = [
    { alongX: false, inward: -1, edgeAt: BLOCK, dx: 0, dz: 1 }, // Ostkante
    { alongX: false, inward: 1, edgeAt: 0, dx: 0, dz: -1 }, // Westkante
    { alongX: true, inward: -1, edgeAt: BLOCK, dx: -1, dz: 0 }, // Südkante
    { alongX: true, inward: 1, edgeAt: 0, dx: 1, dz: 0 }, // Nordkante
  ];
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const bx = (cx * CHUNK_CELLS + a) * CELL, bz = (cz * CHUNK_CELLS + b) * CELL;
      for (const sd of SIDES) {
        const t0 = sd.alongX ? bx : bz;
        const edge = (sd.alongX ? bz : bx) + sd.edgeAt;
        /** Quader in Kantenkoordinaten: t = Position entlang, inset = Abstand ins Blockinnere (negativ = Fahrbahn). */
        const put = (t: number, inset: number, y: number, along: number, across: number, h: number, color: number, shape?: PropShape) => {
          const u = t0 + t, v = edge + sd.inward * inset;
          const p: Prop = sd.alongX ? { x: u, y, z: v, w: along, h, d: across, color } : { x: v, y, z: u, w: across, h, d: along, color };
          if (shape) p.shape = shape;
          data.props.push(p);
        };
        const glow = (t: number, inset: number, y: number, along: number, across: number, h: number, color: number) => {
          const u = t0 + t, v = edge + sd.inward * inset;
          data.glows.push(sd.alongX ? { x: u, y, z: v, w: along, h, d: across, color } : { x: v, y, z: u, w: across, h, d: along, color });
        };
        const pt = (t: number, inset: number) => (sd.alongX ? { x: t0 + t, z: edge + sd.inward * inset } : { x: edge + sd.inward * inset, z: t0 + t });

        const col = (t: number, inset: number, r: number, h: number, br?: [number, number]) => { const p = pt(t, inset); data.colliders.push(br ? { x: p.x, z: p.z, r, h, br } : { x: p.x, z: p.z, r, h }); };
        put(BLOCK / 2, -0.4, 0, BLOCK - 2, 0.14, 0.03, 0xd6d6cf); // weiße Randlinie am Bordstein

        /** Feines Modell für die Props ab `from`. */
        const model = (name: StreetModel, t: number, inset: number, from: number) => (data.furniture ??= []).push({ model: name, ...pt(t, inset), y: H, ry: faceStreet(sd.alongX, sd.inward), br: [from, data.props.length] });
        const stop = pr() < 0.12;
        if (stop) {
          const T = BLOCK / 2;
          // Wartehäuschen: Stahlpfosten, Glasrückwand und Seitenscheibe, leicht überstehendes Dach mit Blende, beleuchtete Werbevitrine
          const shelter0 = data.props.length, glow0 = data.glows.length;
          for (const dt of [-1.7, 1.7]) for (const ins of [0.35, 1.5]) put(T + dt, ins, H, 0.09, 0.09, 2.5, 0x3a4048, 'cyl');
          put(T, 0.92, H + 2.5, 3.8, 1.75, 0.08, 0x2a2e33, 'round'); // Dach
          put(T, 0.06, H + 2.38, 3.8, 0.06, 0.2, 0x1f5fbf); // Dachblende mit Haltestellenfarbe
          put(T, 1.5, H + 2.3, 3.4, 0.05, 0.08, 0x3a4048); put(T, 1.5, H + 0.08, 3.4, 0.05, 0.06, 0x3a4048); // Rahmen oben/unten
          model('Wartehaus', T, 0.925, shelter0);
          put(T + 1.7, 0.95, H + 0.15, 0.14, 1.12, 1.95, 0x23282e); // Vitrine
          model('Vitrine', T + 1.7, 0.95, data.props.length - 1);
          put(T, 1.5, H + 0.12, 3.3, 0.03, 2.2, 0xbfd6e4, 'glass'); // Rückwand
          put(T - 1.7, 0.95, H + 0.12, 0.03, 1.05, 2.2, 0xbfd6e4, 'glass'); // Seitenscheibe
          glow(T + 1.7, 0.95, H + 0.3, 0.16, 0.9, 1.6, 0xd8e4f0);
          const shelter1 = data.props.length, glow1 = data.glows.length;
          { const p = pt(T, 1.15); benchProps(data, p.x, p.z, sd.alongX ? 'x' : 'z', sd.inward, undefined, (data.seats ??= [])); }
          const sn0 = data.props.length;
          put(T + 2.6, 0.3, H, 0.08, 0.08, 2.7, 0x8c9299, 'cyl'); // Schildmast
          put(T + 2.6, 0.3, H + 2.15, 0.5, 0.05, 0.5, 0xf2c200); // Haltestellenschild (gelb, grünes H)
          put(T + 2.6, 0.3, H + 2.24, 0.3, 0.07, 0.32, 0x1f7a3a);
          put(T + 2.6, 0.3, H + 1.6, 0.4, 0.04, 0.45, 0xe9ecef); // Fahrplan
          model('Haltestelle', T + 2.6, 0.3, sn0);
          put(T, -0.25, 0.005, 12, 0.14, 0.02, 0xd8b21c); // gelbe Haltestellenmarkierung am Bordstein
          for (const [dt, ins] of [[-1.7, 0.35], [1.7, 0.35], [-1.7, 1.5], [1.7, 1.5]]) { col(T + dt, ins, 0.1, 2.5, [shelter0, shelter1]); data.colliders[data.colliders.length - 1].bg = [glow0, glow1]; } // Wartehäuschen bricht beim Anfahren auseinander
          { const p = pt(T + 2.6, 0.3); data.colliders.push({ x: p.x, z: p.z, r: 0.07, h: 2.7, br: [sn0, sn0 + 4], soft: 'sign', plate: [0xf2c200, 0.5, 0.5] }); } // Haltestellenschild kippt beim Anfahren um
          const lane = -3.5; // Spur liegt 3,5 m vor der Kante (auf der Fahrbahn)
          const stopT = T - 3 * (sd.alongX ? sd.dx : sd.dz); // Tür des Busses (3 m vor der Mitte) auf Höhe der Bank
          const p = pt(stopT, lane);
          data.busStops.push({ x: p.x, z: p.z, dx: sd.dx, dz: sd.dz });
        }
        // Straßenbäume beidseits der Mitte
        for (const t of [11, 37]) {
          if (pr() < 0.5) {
            const p = pt(t + (pr() - 0.5) * 4, 1.3);
            data.trees.push({ x: p.x, z: p.z, s: 0.55 + pr() * 0.2, kind: pr() < 0.6 ? 1 : 0 });
          }
        }
        if (pr() < 0.3) { // Hydrant
          const t = 6 + pr() * 36, n0 = data.props.length;
          put(t, 0.35, H, 0.42, 0.42, 0.75, 0xc22a1f, 'hydrant');
          model('Hydrant', t, 0.35, n0);
          col(t, 0.35, 0.22, 0.72, [n0, data.props.length]);
        }
        if (pr() < 0.3) { // Mülleimer
          const t = 6 + pr() * 36, n0 = data.props.length;
          // Abfallbehälter am Pfosten: Rohr, Behälter mit Einwurfring und Regenhaube
          put(t, 0.4, H, 0.09, 0.09, 1.0, 0x5a6066, 'cyl');
          put(t, 0.4, H + 0.3, 0.5, 0.5, 0.62, 0xd9661e, 'cyl'); put(t, 0.4, H + 0.9, 0.56, 0.56, 0.05, 0x2a2d31, 'cyl'); put(t, 0.4, H + 0.95, 0.4, 0.4, 0.06, 0xd9661e, 'cyl');
          model(['Altstadt', 'Parkviertel'].includes(districtAt(pt(t, 0).x, pt(t, 0).z)) ? 'Muelleimer-alt' : 'Muelleimer', t, 0.4, n0);
          col(t, 0.4, 0.3, 0.93, [n0, data.props.length]);
        }
        if (!stop && pr() < 0.15) { // Parkbank mit Lehne
          const t = 8 + pr() * 32;
          const p = pt(t, 1.05); benchProps(data, p.x, p.z, sd.alongX ? 'x' : 'z', sd.inward, undefined, (data.seats ??= []), data.colliders);
        }
        if (pr() < 0.07) { // Briefkasten
          const t = 8 + pr() * 32, n0 = data.props.length;
          // Briefkasten: Ständer, gerundeter Kasten, Einwurfschlitz und Schild
          put(t, 0.4, H, 0.1, 0.1, 0.55, 0x4a4f55, 'cyl');
          put(t, 0.4, H + 0.5, 0.56, 0.42, 0.68, 0xf2c200, 'round');
          put(t, 0.18, H + 0.98, 0.3, 0.03, 0.04, 0x1a1a1a); put(t, 0.18, H + 0.72, 0.18, 0.03, 0.14, 0x1a1a1a);
          model('Briefkasten', t, 0.4, n0);
          col(t, 0.4, 0.28, 1.0, [n0, data.props.length]);
        }
      }
    }
  }
}

/**
 * Abwechslung im Straßenbild (eigener Zufallsstrom, nur Anhängen): Kanaldeckel im Asphalt,
 * je Straßenabschnitt ein Charakter (Allee, Radstreifen, Baustelle, unscheinbar) und Parks mit eigener Ausstattung
 * (Teich, Spielplatz, Bolzplatz, Brunnen). Farben sind dunkel gewählt, weil Props aufgehellt werden (PROP_BOOST).
 */
function varyStreets(data: ChunkData, cx: number, cz: number) {
  const vr = makeRng(hashCoords(cx + 4421, cz - 1873));
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
      const bx = i * CELL, bz = j * CELL;
      for (const axis of ['x', 'z'] as const) {
        const seg = axis === 'x' ? segment('x', j, i - 1) : segment('z', i, j - 1);
        if (seg.type === 'closed') continue;
        const t0 = axis === 'x' ? bx : bz, c = (axis === 'x' ? bz : bx) + BLOCK + ROAD / 2;
        const put = (t: number, off: number, along: number, across: number, y: number, h: number, color: number, shape?: PropShape) =>
          data.props.push(axis === 'x' ? { x: t0 + t, y, z: c + off, w: along, h, d: across, color, ...(shape && { shape }) } : { x: c + off, y, z: t0 + t, w: across, h, d: along, color, ...(shape && { shape }) });
        const at = (t: number, off: number) => (axis === 'x' ? { x: t0 + t, z: c + off } : { x: c + off, z: t0 + t });
        // Flickstellen und Risse zeichnet der Fahrbahn-Shader (als dünne Kästen sahen sie von schräg wie Bretter aus); die Würfe bleiben, damit alles Weitere gleich fällt
        for (let k = Math.floor(vr() * 4) * 5; k > 0; k--) vr();
        if (vr() < 0.35) for (let k = 0; k < 3; k++) vr();
        if (vr() < 0.3) {
          put(8 + vr() * (BLOCK - 16), (vr() < 0.5 ? -1 : 1) * (2.2 + vr() * 2), 0.8, 0.8, 0.012, 0.03, 0x30333a);
          const n = data.props.length, { x, z } = data.props[n - 1];
          (data.furniture ??= []).push({ model: 'Kanaldeckel', x, y: 0.028, z, ry: x, s: 1.2, br: [n - 1, n] });
        }
        // Charakter des Abschnitts (aus der Lage, damit er stabil bleibt)
        const style = hashCoords(i, j, axis === 'x' ? 61 : 62) % 7;
        if (style === 0 && seg.type !== 'deadend') { // Allee: Bäume beidseits in Reihe
          for (const t of [4.5, 17, 31, 44]) for (const sgn of [-1, 1]) {
            const p = at(t + (vr() - 0.5) * 2, sgn * (ROAD / 2 + 1.3));
            data.trees.push({ x: p.x, z: p.z, s: 0.85 + vr() * 0.3, kind: vr() < 0.7 ? 1 : 0 });
          }
        } else if (style === 1) { // Radstreifen am Rand mit Fahrradzeichen
          const sgn = vr() < 0.5 ? -1 : 1;
          put(BLOCK / 2, sgn * (ROAD / 2 - 1.0), BLOCK - 2, 1.5, 0.02, 0.03, 0x1d4a30);
          for (const t of [10, 24, 38]) data.labels.push({ ...at(t, sgn * (ROAD / 2 - 1.0)), y: 0.056, ry: axis === 'x' ? (-sgn * Math.PI) / 2 : sgn > 0 ? 0 : Math.PI, w: 1.15, h: 1.5, text: 'mark:bike', style: 'ground' }); // Fahrtrichtung rechts der Mitte
        } else if (style === 2 && seg.type !== 'deadend') { // Baustelle: Kegelreihe am Rand, Flickstelle
          const sgn = vr() < 0.5 ? -1 : 1;
          put(24, sgn * 3.6, 10, 2.6, 0.01, 0.015, 0x3d4045);
          for (let t = 12; t <= 36; t += 4) {
            const off = sgn * (ROAD / 2 - 0.9);
            const n0 = data.props.length, p = at(t, off);
            if ((t / 4) % 2) { // Leitkegel (Reflexbänder und Fuß zeichnet der Shader, `patchPropMaterial`)
              put(t, off, 0.42, 0.42, 0, 0.75, 0xe5671c, 'cone');
              (data.furniture ??= []).push({ model: 'Leitkegel', ...p, y: 0, ry: t * 0.7, br: [n0, data.props.length] });
              data.colliders.push({ ...p, r: 0.22, h: 0.75, br: [n0, data.props.length], soft: 'cone' });
            } else { // Leitbake mit gelber Warnleuchte
              const g0 = data.glows.length, sign = nextSign(data);
              put(t, off, 0.72, 0.4, 0, 0.12, 0x1f2022); put(t, off, 0.04, 0.25, 0.12, 1.0, 0xb9bcbe); put(t, off, 0.1, 0.14, 1.12, 0.05, 0x24262a);
              data.glows.push({ ...p, y: 1.17, w: 0.13, h: 0.16, d: 0.13, color: 0xffa21f });
              for (const s of [-1, 1]) data.labels.push({ ...at(t + s * 0.024, off), y: 0.62, ry: axis === 'x' ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI, w: 0.25, h: 1.0, text: s * sgn * (axis === 'x' ? 1 : -1) > 0 ? 'r' : 'l', style: 'bake', sign });
              data.colliders.push({ ...p, r: 0.22, h: 1.2, br: [n0, data.props.length], bg: [g0, g0 + 1], soft: 'sign', plate: [0xc01f18, 0.25, 1.0], sign });
            }
          }
          // Vorwarnung am Gehweg, dem Verkehr auf dieser Straßenseite zugewandt
          const fwd = axis === 'x' ? sgn : -sgn, ws = at(fwd > 0 ? 3.2 : BLOCK - 3.2, sgn * (ROAD / 2 + 0.6));
          signPost(data, ws.x, ws.z, axis === 'x' ? (-fwd * Math.PI) / 2 : fwd > 0 ? Math.PI : 0, [['work', '', 2.75, 0.8, 0.8], ['narrow', '', 1.95, 0.8, 0.8]]);
        }
      }
    }
  }
  // Parks: je Block eine eigene Ausstattung, Zufallsbäume im belegten Bereich entfernen
  for (const bl of data.blocks) {
    if (!bl.park) continue;
    const x = bl.x, z = bl.z, v = Math.floor(vr() * 5);
    const clear = (hw: number, hd: number) => { data.trees = data.trees.filter((t) => Math.abs(t.x - x) > hw || Math.abs(t.z - z) > hd); };
    const bench = (px: number, pz: number, ry: boolean) => benchProps(data, px, pz, ry ? 'z' : 'x', -1, undefined, (data.seats ??= []), data.colliders);
    furnishPark({ data, x, z, v, bench, clear });
  }
}

/** Hat die Kreuzung (i, j) einen Mini-Kreisverkehr? */
export function hasRoundabout(i: number, j: number) {
  return !overpassAxis(i, j) && nodeKind(i, j) !== 'signal' && hashCoords(i, j, 1220) % 100 < 12 && (Math.abs(i) > 1 || Math.abs(j) > 1);
}

/**
 * Schilder an den Eckmasten der Kreuzungen (auch der Nachbarchunks, deren Masten hierher reichen): Kreisverkehr mit „Vorfahrt achten“,
 * sonst auf der untergeordneten Straße „Vorfahrt achten“, auf der Hauptstraße (jede zweite Zufahrt) Vorfahrtstraße mit Fußgängerüberweg.
 * Wo es geradeaus nicht weitergeht, steht die vorgeschriebene Fahrtrichtung („Einfahrt verboten“ an der Einmündung: `roadSigns.ts`); gleichrangige Nebenstraßen: rechts vor links. Kreuzungen mit Ampel oder Überführung bleiben ohne.
 */
function addApproachSigns(data: ChunkData, cx: number, cz: number) {
  const inside = (x: number, z: number) => x >= cx * CHUNK_SIZE && x < (cx + 1) * CHUNK_SIZE && z >= cz * CHUNK_SIZE && z < (cz + 1) * CHUNK_SIZE;
  for (let a = -1; a <= CHUNK_CELLS; a++) for (let b = -1; b <= CHUNK_CELLS; b++) {
    const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
    if (!isCityChunk(Math.floor(i / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS)) || overpassAxis(i, j) || nodeKind(i, j) === 'signal') continue;
    const x = i * CELL + BLOCK + ROAD / 2, z = j * CELL + BLOCK + ROAD / 2, round = hasRoundabout(i, j);
    for (const k of CORNER_APPROACH) {
      if (segmentFrom(i - k.dx, j - k.dz, k.dx, k.dz).type === 'closed') continue; // keine Straße
      const wrongWay = !canLeave(i, j, k.dx, k.dz); // geradeaus geht es nicht weiter: Einbahnstraße gegen ihre Richtung, gesperrt oder Sackgasse von hinten
      const turns = (canLeave(i, j, k.dz, -k.dx) ? 'l' : '') + (canLeave(i, j, -k.dz, k.dx) ? 'r' : '');
      if (round) cornerSign(data, x, z, k, [['roundabout', 'Kreisverkehr', 2.7], ['yield', 'Vorfahrt', 1.85]], inside);
      else if (wrongWay && turns) cornerSign(data, x, z, k, yieldsTo(i, j, k.dx, k.dz) ? [['yield', 'Vorfahrt', 2.7], ['turn', turns, 1.85]] : [['turn', turns, 2.45]], inside);
      else if (yieldsTo(i, j, k.dx, k.dz)) cornerSign(data, x, z, k, [['yield', 'Vorfahrt', 2.45]], inside);
      else if (!isMainLine(k.dx ? j : i)) cornerSign(data, x, z, k, [['rightfirst', 'rechts vor links', 2.45]], inside); // zwei gleichrangige Nebenstraßen
      else if (hashCoords(i, j, 1230 + k.sx * 2 + k.sz) % 2 === 0) cornerSign(data, x, z, k, [['priority', 'Vorfahrtstraße', 2.7], ['crossing', 'Überweg', 1.85]], inside);
    }
  }
}

/** Straßentypen sichtbar machen: Randstreifen schmaler Straßen, Absperrungen bei Sackgassen und gesperrten Abschnitten. */
function decorateRoads(data: ChunkData, cx: number, cz: number) {
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
      const bx = i * CELL, bz = j * CELL;
      // Abschnitt entlang x oberhalb des Blocks (i, j): Kreuzung (i-1, j) bis (i, j); Straßenmitte z = bz + BLOCK + ROAD/2
      for (const axis of ['x', 'z'] as const) {
        const seg = axis === 'x' ? segment('x', j, i - 1) : segment('z', i, j - 1);
        if (seg.type === 'main') continue;
        const t0 = axis === 'x' ? bx : bz; // Abschnitt reicht von t0 bis t0 + BLOCK
        const c = (axis === 'x' ? bz : bx) + BLOCK + ROAD / 2;
        const put = (t: number, off: number, along: number, across: number, h: number, color: number) =>
          data.props.push(axis === 'x' ? { x: t0 + t, y: 0, z: c + off, w: along, h, d: across, color } : { x: c + off, y: 0, z: t0 + t, w: across, h, d: along, color });
        const wall = (t: number) => { // Absperrschranke quer über die Fahrbahn
          if (axis === 'x') roadBarrier(data, t0 + t, c, axis); else roadBarrier(data, c, t0 + t, axis);
          for (let k = -3; k <= 3; k++) {
            const p = axis === 'x' ? { x: t0 + t, z: c + k * 2 } : { x: c + k * 2, z: t0 + t };
            data.colliders.push({ x: p.x, z: p.z, r: 0.95, h: 0.9 });
          }
        };
        if (seg.type === 'closed') { wall(3); wall(BLOCK - 3); continue; }
        if (seg.type === 'deadend') wall(seg.dir === 1 ? BLOCK - 3 : 3);
        // Randstreifen: schmale Straße wirkt enger (flach, nur Optik)
        const strip = (ROAD - ROAD_WIDTH[seg.type]) / 2;
        for (const sgn of [-1, 1]) put(BLOCK / 2, sgn * (ROAD / 2 - strip / 2), BLOCK - 2, strip, 0.04, 0x8d8b84);
      }
    }
  }
}

/**
 * Charakter je Straße (eigener Zufallsstrom, nur Anhängen; Lage aus hashCoords, damit es stabil bleibt):
 * Hauptstraßen je Linie als Allee mit Baum-Mittelstreifen, Mittelstreifen mit Hecken, doppelte Mittellinie oder Radfahrstreifen;
 * Nebenstraßen je Bezirk mit Kopfsteinpflaster (Altstadt), Spielstraße oder Bremsschwellen (Wohnviertel), Betonplatten
 * (Industrie), sonst Parkbuchten auf den Randstreifen. Ausgespart: Überführungen, Fußgängerbrücken, Fluss, Bahn.
 */
/**
 * Gleiskörper der Straßenbahn freiräumen (nach allen Straßendetails, kein Zufall): Mittelstreifen, Verkehrsinseln,
 * Schilder und Bäume in der Straßenmitte der Strecke weg; den Gleiskörper selbst zeichnet `trains/tramTrack.ts`.
 * Bäume neben den Masten und Möbel auf den Haltestellen weichen ebenfalls.
 */
function carveTram(data: ChunkData) {
  const x0 = data.cx * CHUNK_SIZE, z0 = data.cz * CHUNK_SIZE;
  if (tramDistance(x0 + CHUNK_SIZE / 2, z0 + CHUNK_SIZE / 2) > CHUNK_SIZE) return; // Chunk liegt weit weg
  filterProps(data, (p) => !inTramCorridor(p.x, p.z, Math.min(2.4, Math.min(p.w, p.d) / 2 + 0.2)));
  data.colliders = data.colliders.filter((c) => c.r <= 0 || !inTramCorridor(c.x, c.z, c.r + 0.2));
  data.labels = data.labels.filter((l) => l.sign === undefined || l.y > 4 || !inTramCorridor(l.x, l.z, 0.3));
  data.dashes = data.dashes.filter((d) => !inTramCorridor(d.x, d.z, 0.2));
  const masts = TRAM_MASTS.map((s) => tramBeside(s, TRAM_MAST_SIDE));
  data.trees = data.trees.filter((t) => !inTramCorridor(t.x, t.z, 0.8) && !masts.some((m) => Math.hypot(m.x - t.x, m.z - t.z) < 1.8));
  const atStop = (o: { x: number; z: number }) => TRAM_STOP_SPOTS.some((s) => {
    const dx = o.x - s.x, dz = o.z - s.z, sn = Math.sin(s.heading), c = Math.cos(s.heading), side = dx * c - dz * sn;
    return Math.abs(dx * sn + dz * c) < 5.6 && side < 0.7 && side > -1.7;
  });
  filterProps(data, (p) => Math.max(p.w, p.d) > 3.2 || !atStop(p));
  data.colliders = data.colliders.filter((c) => c.r <= 0 || c.r > 1 || !atStop(c));
  data.trees = data.trees.filter((t) => !atStop(t));
}

/** Gestaltung einer Hauptstraße: 0 und 1 bepflanzter Mittelstreifen (0,85 m je Seite), 2 doppelte Mittellinie, 3 roter Radfahrstreifen. */
export const mainStyle = (axis: 'x' | 'z', line: number) => hashCoords(line, axis === 'x' ? 1 : 2, 8801) % 4;

function characterStreets(data: ChunkData, cx: number, cz: number) {
  const cr = makeRng(hashCoords(cx + 7717, cz - 3313));
  data.pavings ??= [];
  const dropDashes = (axis: 'x' | 'z', c: number, t0: number, t1: number) => {
    data.dashes = data.dashes.filter((d) => {
      if (d.alongX !== (axis === 'x')) return true;
      const across = axis === 'x' ? d.z : d.x, along = axis === 'x' ? d.x : d.z;
      return Math.abs(across - c) > 0.5 || along < t0 || along > t1;
    });
  };
  for (let a = 0; a < CHUNK_CELLS; a++) {
    for (let b = 0; b < CHUNK_CELLS; b++) {
      const i = cx * CHUNK_CELLS + a, j = cz * CHUNK_CELLS + b;
      const bx = i * CELL, bz = j * CELL;
      for (const axis of ['x', 'z'] as const) {
        const seg = axis === 'x' ? segment('x', j, i - 1) : segment('z', i, j - 1);
        if (seg.type === 'closed') continue;
        const t0 = axis === 'x' ? bx : bz, c = (axis === 'x' ? bz : bx) + BLOCK + ROAD / 2;
        const at = (t: number, off: number) => (axis === 'x' ? { x: t0 + t, z: c + off } : { x: c + off, z: t0 + t });
        // Sonderbauten aussparen
        let skip = (axis === 'z' && j === RAIL_J) || (Math.abs(i - RIVER_I) <= 1 && j >= RIVER_J0 - 1 && j <= RIVER_J1 + 1);
        for (const t of [2, 12, 24, 36, 46]) for (const off of [-5, 0, 5]) {
          const p = at(t, off);
          if (overpassHeight(p.x, p.z) > 0 || footbridgeHeight(p.x, p.z) > 0 || inCityRiver(p.x, p.z)) skip = true;
        }
        if (skip) continue;
        const put = (t: number, off: number, along: number, across: number, y: number, h: number, color: number, shape?: PropShape) =>
          data.props.push(axis === 'x' ? { x: t0 + t, y, z: c + off, w: along, h, d: across, color, ...(shape && { shape }) } : { x: c + off, y, z: t0 + t, w: across, h, d: along, color, ...(shape && { shape }) });
        const pave = (kind: 0 | 1 | 2, width: number) => {
          const p = at(BLOCK / 2, 0);
          data.pavings!.push(axis === 'x' ? { x: p.x, z: p.z, w: BLOCK, d: width, kind } : { x: p.x, z: p.z, w: width, d: BLOCK, kind });
        };
        const line = axis === 'x' ? j : i;
        if (seg.type === 'main') {
          const ls = mainStyle(axis, line);
          if (ls <= 1) { // Mittelstreifen: Bordstein, Grünfläche, Bäume oder Hecken, Schild „rechts vorbei“ an den Spitzen
            const m0 = 9, m1 = BLOCK - 9, len = m1 - m0, mid = (m0 + m1) / 2;
            put(mid, 0, len, 1.7, 0, 0.18, 0x6f6d68);
            put(mid, 0, len - 0.3, 1.4, 0.18, 0.02, 0x2f5226);
            dropDashes(axis, c, t0 + m0 - 1.5, t0 + m1 + 1.5);
            if (ls === 0) {
              for (let t = m0 + 3; t <= m1 - 2.5; t += 6.5) {
                const p = at(t, 0);
                data.trees.push({ x: p.x, z: p.z, s: 0.7 + cr() * 0.2, kind: 1, y: 0.18 });
                data.colliders.push({ x: p.x, z: p.z, r: 0.3, h: 3 });
              }
            } else {
              put(mid, 0, len - 1.2, 1.0, 0.18, 0.6, 0x2a4a22); // durchgehende Hecke
              for (let t = m0 + 3; t <= m1 - 3; t += 8) put(t + (cr() - 0.5) * 2, 0, 1.4, 1.25, 0.18, 0.8 + cr() * 0.2, 0x335a28, 'cyl'); // einzelne höhere Büsche
              for (let k = 0; k < 2; k++) data.colliders.push({ ...at(m0 + len * (0.25 + k * 0.5), 0), r: 0.55, h: 0.8 }); // Hecke ist 1 m breit: der Kreis ragt kaum in die Fahrspur
            }
            for (const [t, dir] of [[m0 - 0.4, -1], [m1 + 0.4, 1]] as const) {
              const p = at(t, 0);
              signPost(data, p.x, p.z, axis === 'x' ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI, [['keepright', '', 1.45, 0.6, 0.6], ['bake', 'r', 0.75, 0.25, 0.7]], 0);
            }
          } else if (ls === 2) { // doppelte durchgezogene Mittellinie
            dropDashes(axis, c, t0 - 1, t0 + BLOCK + 1);
            for (const off of [-0.17, 0.17]) put(BLOCK / 2, off, BLOCK - 4, 0.12, 0, 0.022, 0xd6d6cf);
          } else { // roter Radfahrstreifen am Bordstein auf einer Seite; Autos fahren bei 3,5 m und bleiben links der Linie
            const sgn = hashCoords(line, 3, 8802) % 2 ? 1 : -1;
            put(BLOCK / 2, sgn * 5.75, BLOCK - 8, 1.7, 0, 0.018, 0x5a2420);
            put(BLOCK / 2, sgn * 4.82, BLOCK - 8, 0.2, 0, 0.022, 0xd6d6cf);
            for (const t of [10, 30]) data.labels.push({ ...at(t, sgn * 5.75), y: 0.026, ry: axis === 'x' ? (-sgn * Math.PI) / 2 : sgn > 0 ? 0 : Math.PI, w: 1.15, h: 1.5, text: 'mark:bike', style: 'ground' });
          }
          continue;
        }
        // Nebenstraßen: Belag und Ausstattung nach Bezirk
        const mid = at(BLOCK / 2, 0), dist = districtAt(mid.x, mid.z), u = (hashCoords(i, j, axis === 'x' ? 8803 : 8804) % 1000) / 1000;
        const roadW = ROAD_WIDTH[seg.type];
        if (dist === 'Altstadt' && u < 0.7) { pave(0, roadW); dropDashes(axis, c, t0 - 1, t0 + BLOCK + 1); }
        else if (dist === 'Wohnviertel' && u < 0.35) { pave(1, roadW); dropDashes(axis, c, t0 - 1, t0 + BLOCK + 1); }
        else if (dist === 'Industriegebiet' && u < 0.5) pave(2, roadW);
        else if (dist === 'Wohnviertel' && u < 0.75 && seg.type !== 'deadend') { // Bremsschwellen mit Warnstreifen
          for (const t of [14, 34]) {
            put(t, 0, 0.6, roadW, 0, 0.07, 0x3a3a38);
            for (let k = -4; k <= 4; k += 2) put(t, k * roadW / 10, 0.62, roadW / 10, 0.07, 0.005, 0xd8b21c);
          }
        }
        // Parkbuchten auf einem Randstreifen (Querlinien), mit Parkschild (nicht an einer Baustelle, siehe varyStreets)
        if (cr() < 0.55) {
          const sgn = cr() < 0.5 ? -1 : 1, strip = (ROAD - roadW) / 2, off = sgn * (ROAD / 2 - strip / 2);
          for (let t = 6; t <= BLOCK - 6; t += 5.5) put(t, off, 0.1, strip - 0.2, 0.04, 0.012, 0xd6d6cf);
          put(BLOCK / 2, sgn * (ROAD / 2 - strip + 0.06), BLOCK - 11, 0.1, 0.04, 0.012, 0xd6d6cf);
          const p = at(8, sgn * (ROAD / 2 + 0.3));
          const fwd = axis === 'x' ? sgn : -sgn;
          if (hashCoords(i, j, axis === 'x' ? 61 : 62) % 7 !== 2) signPost(data, p.x, p.z, axis === 'x' ? (-fwd * Math.PI) / 2 : fwd > 0 ? Math.PI : 0, [['parking', 'P', 2.15, 0.55, 0.55]]);
        }
      }
    }
  }
}
