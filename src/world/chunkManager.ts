import type { StallInfo } from '../gameplay/holdupWiring';
import { specialShare, type Owned, type Special } from './specials';
import { treeGeometry, treeAtlas } from './treeData';
import { TREE_FORMS, treeLook } from './treeLook';
import { districtAt, type District } from './names';
import { nightUniform, powerUniform } from '../render/daynight';
import * as THREE from 'three';
import { type Crown, crownOf } from '../render/cameraClip';
import { rampPush } from './rampSolid';
import type { ChunkFeed } from './chunkFeed';
import { type BeachPerson, BLOCK, CELL, CHUNK_SIZE, SHOP_ROW_Y, SIDEWALK_H, adoptChunk, cityReady, deckRampPush, generateChunk, wildReady, type Box, type ChunkData, type Collider, type Furniture, type PropShape, type Seat } from './city';
import { MANSARD_IN, houseSeed, houseStyle } from './houseLook';
import { streetGeometry, type StreetModel, NATURE, PROP_SHAPES, cylFarGeo, topGeo, isNature, natureGeometry, propGlassMat, ARM_HEAD, signalArmGeo, lampPostGeo, oldLampPostGeo, lampConeGeo, lampGlowGeo, LAMP_HEAD, LAMP_KITS, type LampKit, signalHeadGeo, signalLensGeo, signalMastGeo } from './propShapes';
import type { StationKind } from './civic';
import { rayAabb, rayCylinder, type Ray } from '../combat/hitbox';
import { makeLampConeMaterial, patchVeil, patchAsphaltMaterial, patchMarkingMaterial, patchPavingMaterial, patchBuildingMaterial, patchRoofBoxMaterial, patchGrassMaterial, patchSidewalkMaterial, patchTerrainMaterial, patchTreeMaterial, patchBushMaterial, patchPropMaterial, makeSpillMaterial, patchTrimMaterial, patchRoofTiles, patchGableWall, patchDoormat, patchDoorMaterial, SPILL_REACH } from '../render/materials';
import { isCityChunk } from './terrain';
import { BONN_EAST, bonnFade, bonnNah, bonnReady, bonnTown, isBonnChunk } from '../bonn/region';
import { terrainNet, type TerrainNet } from './terrainNet';
import type { Axis, Light, LensState } from '../traffic/signals';
import { buildLabelMeshes } from '../render/labels';

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const antennaGeo = new THREE.CylinderGeometry(0.06, 0.1, 1, 5).translate(0, 0.5, 0);
// Dreiecksprisma für Satteldächer: Breite 1 (x), Höhe 1 (y), Länge 1 (z)
const gableGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();

/** Unterkante eines Hauses mit Ladenzeile: 4 mm über dem Gehweg, daran erkennt sie der Fassaden-Shader (`named`). */
/** Gehwegplatten je Viertel (Faktor auf die Grundfarbe): Altstadt Sandstein, Hafen Basalt, Wohnviertel rötlich, Industrie Beton. */
const tint = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
const PAVE_TINT: Record<District, THREE.Color> = {
  Zentrum: tint(1, 1, 1), Altstadt: tint(1.08, 0.9, 0.66), Hafenviertel: tint(0.66, 0.74, 0.84), Wohnviertel: tint(1.04, 0.86, 0.78), Industriegebiet: tint(0.72, 0.72, 0.68), Parkviertel: tint(0.94, 1.0, 0.8),
};
const coneMat = makeLampConeMaterial();
const spillMat = makeSpillMaterial(), spillGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const buildingMat = patchBuildingMaterial(new THREE.MeshLambertMaterial());
const sidewalkMat = patchSidewalkMaterial(new THREE.MeshLambertMaterial({ color: 0xa4a49f }));
export const asphaltMat = patchAsphaltMaterial(new THREE.MeshLambertMaterial({ color: 0x585c63 })); // vorher 0x3a3d42: fast schwarz, fünfmal dunkler als die Landstraßen
const terrainMat = patchTerrainMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }));
const pavingMats = [
  patchPavingMaterial(new THREE.MeshLambertMaterial({ color: 0x77736c }), 0),
  patchPavingMaterial(new THREE.MeshLambertMaterial({ color: 0x80473b }), 1),
  patchPavingMaterial(new THREE.MeshLambertMaterial({ color: 0x9a9890 }), 2),
];
const parkMat = patchGrassMaterial(new THREE.MeshLambertMaterial({ color: 0x6d824a }));
const roofMat = patchRoofBoxMaterial(new THREE.MeshLambertMaterial({ color: 0x858a8f }));
const dashMat = patchMarkingMaterial(new THREE.MeshLambertMaterial({ color: 0xe8e2b0 }));
const zebraMat = patchMarkingMaterial(new THREE.MeshLambertMaterial({ color: 0xe9e9e4 }));
const poleMat = new THREE.MeshLambertMaterial({ color: 0x444a50 });
const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1b0 });
/** Straßenlaternen an oder aus (Stromausfall). */
let streetPower = true, lampNight = 1;
const LAMP_ON = new THREE.Color(0xfff1b0), LAMP_DAY = new THREE.Color(0xc9c6bd), LAMP_DEAD = new THREE.Color(0x3a3830);
function paintLamps() {
  if (!streetPower) { lampMat.color.copy(LAMP_DEAD); return; }
  // Dämmerungsschalter: tagsüber aus (helles Glas), ab halber Dämmerung an, nachts über 1 (leuchtet mit den Lichteffekten)
  const on = THREE.MathUtils.smoothstep(lampNight, 0.25, 0.5);
  lampMat.color.copy(LAMP_DAY).lerp(LAMP_ON, on).multiplyScalar(1 + 1.0 * on * lampNight);
}
export function setStreetPower(on: boolean) { streetPower = on; paintLamps(); }
/** Nachtanteil 0..1 aus der Tageszeit (main.ts `applyAtmosphere`). */
export function setLampNight(night: number) { if (Math.abs(night - lampNight) > 0.005) { lampNight = night; paintLamps(); } }
const treeMat = patchTreeMaterial(new THREE.MeshLambertMaterial({ map: treeAtlas }));
const PINE_GREEN = new THREE.Color(0x46693f), LEAF_GREEN = new THREE.Color(0x628d42);
const bushMat = patchBushMaterial(new THREE.MeshLambertMaterial());
const propMat = patchPropMaterial(new THREE.MeshLambertMaterial());
/** Felsen, Kakteen, Dünen, Obst und Blumen aus Blender: Vertexfarben als Faktor auf die Farbe der Instanz; Wedel von beiden Seiten. */
const natureMat = patchPropMaterial(new THREE.MeshLambertMaterial({ vertexColors: true })), frondMat = patchPropMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
/** Straßenmöbel und Felsen wirkten bei Tageslicht zu dunkel (Lambert ohne Fassaden-Shader): Instanzfarbe aufhellen. */
const PROP_BOOST = 1.9;
/** Instanzen eines Props: seine Meshes (Naturformen nah und fern) und das feine Modell, das ihn vertritt. */
type Slot = [THREE.InstancedMesh, number][];
/** Größtes Maß eines Möbelmodells (m). */
const modelSize = (f: Furniture) => { const b = streetGeometry(f.model).boundingBox!; return Math.max(b.max.x - b.min.x, b.max.y, b.max.z - b.min.z) * (f.s ?? 1) * (f.reach ?? 1); };
/** Bis hierher (m) stehen am Strand Spielfiguren statt der Blockfiguren (höchstens `treeReach`). */
export const PEOPLE_REACH = 45;
/** Große Möbel werfen Schatten; bei den kleinen lohnt der zusätzliche Zeichenaufruf nicht. */
const MODEL_SHADOW: ReadonlySet<StreetModel> = new Set<StreetModel>(['Wartehaus', 'Litfass', 'Bank', 'Rasthaus', 'Tankdach', 'Motelbau', 'Rasthofmast', 'Schilderbruecke', 'Schutzwand', 'Schutzwand-Ende', 'Strandschirm', 'Strandschirm-Farbe', 'Rettungsturm', 'Strandkiosk', 'Kioskmarkise-Farbe', 'Kiosktisch', 'Pierstueck', 'Stand-Dach', 'Stand-Dach-Pult', 'Marktportal', 'Fasstisch', 'Imbisswagen', 'Paketstation', 'Altglas', 'Standuhr']);
/** Größe (m), nach der Laternen und Ampeln auf die Fernfassung wechseln (`nearReach`). */
const POLE_SIZE = 3.5;
const glowMat = new THREE.MeshBasicMaterial();
/** Weicher Lichtfleck auf dem Boden: additiv, Stärke folgt Nacht und Stromnetz. */
const litGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const litMat = new THREE.MeshBasicMaterial({ color: 0xffe9bd, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false });
litMat.onBeforeCompile = (shader) => {
  shader.uniforms.uNight = nightUniform;
  shader.uniforms.uPower = powerUniform;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = position.xz * 2.0;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLit;\nuniform float uNight;\nuniform float uPower;')
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= uNight * uPower * (1.0 - smoothstep(0.15, 1.0, length(vLit)));');
};
/** Pseudozufall 0..1 aus der Position, damit Bäume je Instanz leicht unterschiedlich getönt sind. */
const hash01 = (x: number, z: number) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };
const awningMat = patchVeil(new THREE.MeshLambertMaterial());
const trimMat = patchTrimMaterial(new THREE.MeshLambertMaterial());
const gableMat = patchRoofTiles(new THREE.MeshLambertMaterial()), giebelMat = patchGableWall(new THREE.MeshLambertMaterial());
/** Ziegelton im Wand-Shader (linear). */
const BRICK_WALL = new THREE.Color().setRGB(0.55, 0.28, 0.2);
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
const signMat = new THREE.MeshBasicMaterial();
const doorMatMat = patchDoormat(new THREE.MeshLambertMaterial());
const doorFrameMat = new THREE.MeshLambertMaterial({ color: 0xc8cdd2 });
const doorLeafMat = patchDoorMaterial(new THREE.MeshLambertMaterial({ color: 0x4f7088 }));
export const SHOP_COLORS: Record<import('../gameplay/shops').ShopKind, number> = { bakery: 0xd9a35a, clothes: 0xc46a86, shoes: 0xa8683c, optician: 0x5a9ab0, pharmacy: 0xe04a4a, newsstand: 0xe0b030, grocery: 0x4fa860, books: 0xa07a52, flowers: 0x7fb86a, bikes: 0x4a86c0, tech: 0x6f8fd0, doctor: 0x58b0b4, gifts: 0xb57a9a, tavern: 0xb8743a, barber: 0xa8324a, hotel: 0xb57edc, jewelry: 0xc9a227, house: 0xd9b99a, office: 0x6f8fb0, school: 0xb5523a, kinder: 0xf2c14e, church: 0xc9c3d6, library: 0xa07a52, cafe: 0xc98a5a, gym: 0x4aa0b8, kiosk: 0xe07b1a, bank: 0x2e9e5b, food: 0xf0a020, gun: 0xd03a2a, garage: 0x2f80e0, dealer: 0x20b2aa, home: 0x3ddc84, market: 0x3fa34d, hospital: 0xd0202a, police: 0x2a6bff, prison: 0xe0a21f, military: 0x6b8e3a, airport: 0x2f80e0, realtor: 0xe8c64a, tower: 0x2f80e0, hangar: 0x2f80e0, barracks: 0x6b8e3a, armory: 0x6b8e3a, infirmary: 0x6b8e3a, bounty: 0xffcf4a, fire: 0xff5a2a, rescue: 0xe8453c, station: 0x8a96a8, fbi: 0xd4ad35, fbi2: 0xd4ad35, fbi3: 0xd4ad35 } as const;
const housingMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const lensMat = new THREE.MeshBasicMaterial();

export const LIGHT_COLORS: Record<Light, number> = { green: 0x28e060, yellow: 0xffc820, red: 0xff2a1a };
/** Erloschene Linsen (oben rot, Mitte gelb, unten grün) und Reihenfolge der Linsen im Gehäuse. */
const LIGHT_DARK: Record<Light, number> = { red: 0x3a1410, yellow: 0x3a3010, green: 0x103a1c };
const LENS_ORDER: Light[] = ['red', 'yellow', 'green'];
/** Straßenmöbel, die eine Animation vorübergehend ersetzt (`lendFurniture`). */
const LENDABLE: ReadonlySet<StreetModel> = new Set<StreetModel>(['Muelltonnen']);
/** Linsen je Ampel im gemeinsamen Mesh: 0..2 Mast, 3..4 Fußgänger, 5..7 Ausleger (ohne Ausleger auf Größe 0). */
const LENSES = 8;

/** Hauptstadt Bonn (`bonn/bonnScene.ts`): liefert Dinge fertiger Kacheln und kennt die Häuser. */
export interface BonnSource {
  take(cx: number, cz: number): ChunkData | null;
  push(x: number, z: number, r: number, y?: number): { x: number; z: number } | null;
  hit(x: number, y: number, z: number, r: number): boolean;
  ray(r: Ray, maxT: number): number | null;
  /** Haus für einen Brand (`bonn/brand.ts`). */ brandhaus(x: number, z: number, r: number, maxH?: number): Box | null;
}
/** Wildnis neben Bonn richtet sich nach dessen Gelände: erst bauen, wenn es geladen ist. */
const terrainKnown = (cx: number, cz: number) => bonnReady() || cx * CHUNK_SIZE > BONN_EAST || [-1, 2].every((i) => [-1, 2].every((j) => bonnFade((cx + i) * CHUNK_SIZE, (cz + j) * CHUNK_SIZE) >= 1));

/** Ausschnitt eines geladenen Chunks, den `world/lotScene.ts` braucht. */
export type LotSource = Pick<LoadedChunk, 'boxes' | 'towers' | 'roofs' | 'gables' | 'sites' | 'yards' | 'shops' | 'awnings' | 'posters' | 'ox' | 'oz' | 'wild'>;

interface LoadedChunk {
  /** Bäume des Chunks (Kamera: nicht in Kronen stehen). */
  trees: ChunkData['trees'];
  /** Rasenflächen (Parkblöcke) mit den Belägen und Möbeln darauf (Halme: `grassField.ts`). */
  lawns: { x: number; z: number; holes: ChunkData['props'] }[];
  group: THREE.Group;
  boxes: Box[];
  meshes: THREE.InstancedMesh[];
  /** Gelände- und Bodenflächen (eigene Geometrie, wird beim Entladen freigegeben). */
  extras: THREE.Mesh[];
  lens: THREE.InstancedMesh;
  lensAxes: Axis[];
  /** Bonn: Ampeln, deren Gruppe die Karte noch nachliefert (Kreuzungen stehen dort schräg zum Raster). */
  heads?: ChunkData['signals'];
  shops: ChunkData['shops'];
  stations: NonNullable<ChunkData['stations']>;
  atms: NonNullable<ChunkData['atms']>;
  /** Möbel, die sich bewegen lassen (`LENDABLE`). */
  lend: Furniture[];
  pumps: NonNullable<ChunkData['pumps']>;
  stalls: NonNullable<ChunkData['stalls']>;
  seats: NonNullable<ChunkData['seats']>;
  people: NonNullable<ChunkData['people']>;
  parking: ChunkData['parking'];
  busStops: ChunkData['busStops'];
  towers: ChunkData['towers'];
  /** Dachkästen, Satteldächer und Sondergrundstücke (Ausstattung: world/lotScene.ts). */
  roofs: ChunkData['roofs']; gables: ChunkData['gables']; sites: ChunkData['sites']; yards: ChunkData['yards'];
  specials: ChunkData['specials'];
  /** Markisen und Werbetafeln an Häusern (Fassadenteile: world/facade.ts). */
  awnings: ChunkData['awnings']; posters: ChunkData['labels'];
  colliders: Collider[];
  /** Ursprung (Weltkoordinaten) des Chunks, wird beim Laden gesetzt. */
  ox: number; oz: number;
  /** Wildnis-Chunk (Nebel reicht dort weiter, wird immer gezeichnet). */
  wild: boolean;
  /** Hülle aller schattenwerfenden Instanzen: nur wenn sie den Schattenbereich schneidet, geht der Chunk in den Schattendurchgang. */
  casterBox: THREE.Box3;
  /** Hülle aller Instanzen: Chunks außerhalb des Kamerablicks (und des Schattenbereichs) werden nicht gezeichnet. */
  viewBox: THREE.Box3;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, shadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, count);
  m.castShadow = shadow;
  m.userData.casts = shadow;
  m.receiveShadow = true;
  return m;
}

/** Zugabe (m) um die Hülle eines Chunks beim Sichttest. */
const VIEW_PAD = 4;

/** Markise 1 m breit, 1,2 m tief: Schräge, Unterseite, Volant und Wangen; Wand bei z = -0,6, Vorderkante bei y = 0. */
const awningGeo = (() => {
  const R = 0.42, D = 0.6, V = -0.15, p: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-0.5, R, -D], [-0.5, 0, D], [0.5, 0, D], [0.5, R, -D]);
  quad([-0.5, R - 0.02, -D], [0.5, R - 0.02, -D], [0.5, -0.02, D], [-0.5, -0.02, D]);
  quad([-0.5, V, D], [0.5, V, D], [0.5, 0, D], [-0.5, 0, D]);
  quad([0.5, 0, D - 0.01], [0.5, V, D - 0.01], [-0.5, V, D - 0.01], [-0.5, 0, D - 0.01]);
  for (const s of [-0.5, 0.5]) { const w = [[s, R, -D], [s, R - 0.3, -D], [s, V, D], [s, 0, D]]; quad(w[0], w[1], w[2], w[3]); quad(w[3], w[2], w[1], w[0]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return g;
})();

/** Dach eines Hauses im Einheitsmaß: zwei Dachflächen mit Dicke und offenen Giebeln (dort steht die Wand, `giebelGeo`). First entlang z. */
const T_ROOF = 0.07;
const quads = (list: number[][][]) => {
  const pos = list.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flat()), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
};
const houseRoofGeo = quads([-1, 1].flatMap((s) => {
  const o = 0.5 * s, i = s > 0 ? -0.5 : 0.5, j = -i, slope = (y: number) => [[o, y, i], [o, y, j], [0, 1 + y, j], [0, 1 + y, i]];
  const top = s > 0 ? slope(0).reverse() : slope(0).reverse(), under = slope(-T_ROOF);
  const ends = [i, j].map((z) => { const q = [[o, 0, z], [0, 1, z], [0, 1 - T_ROOF, z], [o, -T_ROOF, z]]; return (z > 0) === (s > 0) ? q : q.reverse(); });
  return [top, under, ...ends, [[o, 0, i], [o, 0, j], [o, -T_ROOF, j], [o, -T_ROOF, i]].reverse()];
}));
/** Giebelwände: zwei Dreiecke an den Enden, Einheitsmaß wie das Dach. */
const giebelGeo = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, 0, 1, -0.5], 3)); g.computeVertexNormals();
  return g;
})();
const mansardGeo = (() => {
  const a = 0.5, b = 0.5 - MANSARD_IN, r = (k: number, y: number) => [[-k, y, k], [k, y, k], [k, y, -k], [-k, y, -k]], lo = r(a, 0), hi = r(b, 1);
  return quads([...[0, 1, 2, 3].map((k) => [lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]]), hi]);
})();

/** Im Schattendurchgang nur die ersten `userData.shadowCount` Instanzen zeichnen (Three.js liest `count` erst nach `onBeforeShadow`). */
function limitShadowInstances(m: THREE.InstancedMesh) {
  let total = 0;
  m.onBeforeShadow = () => { total = m.count; m.count = m.userData.shadowCount as number; };
  m.onAfterShadow = () => { m.count = total; };
}

/** Lage eines Chunks zu Schattenbereich und Kamerablick (Bits), daraus die Reihenfolge im zusammengelegten Puffer. */
export const SHADOW_BIT = 1, VIEW_BIT = 2;
/** Schattenwerfende Meshes: 0 im Schattenbereich (Schatten- und Hauptdurchgang), 1 nur im Blick (Hauptdurchgang), 2 nicht gezeichnet. */
export const castOrder = (c: number) => (c & SHADOW_BIT ? 0 : c & VIEW_BIT ? 1 : 2);
/** Meshes ohne Schatten: nur Chunks im Blick zeichnen. */
export const viewOrder = (c: number) => (c & VIEW_BIT ? 0 : 2);

/** Stadt-Chunks, deren nächste Kante weiter als das vom Spieler entfernt ist, liegen im Nebel (Sichtweite ca. 340 m) und werden nicht gezeichnet. */
const VISIBLE_REACH = 380;
/** Kleinteile (Laternen, Schilder, Bäume, Möbel, Markierungen) nur in Chunks, deren nächste Kante näher als das liegt. */
const DETAIL_REACH = 230;
/** Bäume weiter als das vom Spieler zeichnen die vereinfachte Fernstufe (`userData.lod` 1 statt 0); Auswahl je Baum in `rebuildMerged`. */
export const TREE_LOD_REACH = 55;
/** Straßenmöbel, deren größtes Maß kleiner als Abstand / dieser Wert ist, sind im Bild unter zwei Bildpunkte groß und werden nicht gezeichnet. */
export const PROP_CULL = 400;
/** Reichweite (m) der feinen Fassung von Naturformen und Straßenmöbeln nach ihrem größten Maß (Hydrant 15 m, Bank 25 m, Kaktus 45 m), höchstens `treeReach`. */
export const nearReach = (size: number) => 8 + 9 * size;
/** Reichweite (m) des achtseitigen Zylinders nach seinem größten Maß: dahinter ist er höchstens rund 12 Bildpunkte groß und hat fünf Seiten. */
const cylReach = (size: number) => 10 + 30 * size;
/** Quader bis zu dieser Höhe (m), die auf Fahrbahn oder Gehweg liegen, zeichnen nur ihre Oberseite. */
const FLAT_H = 0.03;
/** So viele Bilder hintereinander darf das Vereinen warten, während Chunks dazukommen. */
const SETTLE = 4;
const WHITE = new Float32Array([1, 1, 1]);
/** Schreibt in einen vereinten Puffer und merkt sich, was sich geändert hat: Nur dieses Stück geht zur Grafikkarte (meist ein Siebtel, oft gar nichts). */
class Dirty {
  private lo = Infinity; private hi = 0;
  constructor(private to: Float32Array) {}
  put(from: Float32Array, at: number, n: number, o: number) {
    const to = this.to;
    for (let k = 0; k < n; k++) if (to[o + k] !== from[at + k]) { to[o + k] = from[at + k]; if (o + k < this.lo) this.lo = o + k; if (o + k >= this.hi) this.hi = o + k + 1; }
  }
  send(a: THREE.InstancedBufferAttribute) {
    if (this.hi <= this.lo) return;
    a.addUpdateRange(this.lo, this.hi - this.lo); a.needsUpdate = true;
  }
}
/** Rasterweite (m), in der die Spielerposition die Baumauswahl neu anstößt. */
const TREE_LOD_STEP = 12;

/** Geländenetz eines Wildnis-Chunks (`terrainNet.ts`); `n` kommt für nahe Chunks fertig aus dem Hintergrund. */
export function buildTerrainMesh(n: TerrainNet): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(n.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(n.nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(n.color, 3));
  g.setAttribute('aRoad', new THREE.BufferAttribute(n.road, 2));
  g.setIndex(new THREE.BufferAttribute(n.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  const m = new THREE.Mesh(g, terrainMat);
  m.receiveShadow = true;
  return m;
}

// Läden mit eigener Tür (data.shops) behalten ihre eigene Front: dort keine Ladenzeile
const ownShopOf = (data: Pick<ChunkData, 'shops'>) => (b: Box) => data.shops.some((s) => Math.abs(s.x - b.x) < b.w / 2 + 1.5 && Math.abs(s.z - b.z) < b.d / 2 + 1.5);
/** Häuser und Stufentürme eines Stadt-Chunks (auch für die Fernstadt, `farCity.ts`). */
export function buildingMesh(data: Pick<ChunkData, 'buildings' | 'towers' | 'shops'>): THREE.InstancedMesh {
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  const ownShop = ownShopOf(data);
  // Gebäude und Stufentürme (gleiches Material, gemeinsames Fensterraster in Weltkoordinaten)
  const bm = instanced(unitBox, buildingMat, data.buildings.length + data.towers.length, true);
  data.buildings.forEach((b, i) => {
    mtx.compose(new THREE.Vector3(b.x, b.row && !ownShop(b) ? SHOP_ROW_Y : b.y ?? SIDEWALK_H, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
    bm.setMatrixAt(i, mtx);
    bm.setColorAt(i, col.setHex(b.color));
  });
  data.towers.forEach((t, k) => {
    const i = data.buildings.length + k;
    mtx.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.w, t.h, t.d));
    bm.setMatrixAt(i, mtx);
    bm.setColorAt(i, col.setHex(t.color).multiplyScalar(0.92));
  });
  return bm;
}
/** Gehwegblöcke und Parkflächen eines Stadt-Chunks. */
export function blockMeshes(data: Pick<ChunkData, 'blocks'>): [THREE.InstancedMesh, THREE.InstancedMesh] {
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion();
  const sm = instanced(unitBox, sidewalkMat, data.blocks.length);
  const pm = instanced(unitBox, parkMat, data.blocks.length);
  let si = 0, pi = 0;
  for (const bl of data.blocks) {
    mtx.compose(new THREE.Vector3(bl.x, 0, bl.z), q, new THREE.Vector3(BLOCK, SIDEWALK_H, BLOCK));
    if (bl.park) pm.setMatrixAt(pi++, mtx); else { sm.setColorAt(si, PAVE_TINT[districtAt(bl.x, bl.z)]); sm.setMatrixAt(si++, mtx); }
  }
  sm.count = si; pm.count = pi;
  return [sm, pm];
}

function buildChunk(data: ChunkData): LoadedChunk {
  const group = new THREE.Group();
  const extras: THREE.Mesh[] = [];
  if (data.bonn) { /* Boden und Häuser: bonn/bonnScene.ts */ } else if (data.kind === 'wild') {
    const tm = buildTerrainMesh(data.net ?? terrainNet(data.cx, data.cz));
    extras.push(tm); group.add(tm);
  } else { // Asphalt unter der Stadt
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE), asphaltMat);
    gm.rotation.x = -Math.PI / 2;
    gm.position.set(data.cx * CHUNK_SIZE + CHUNK_SIZE / 2, 0, data.cz * CHUNK_SIZE + CHUNK_SIZE / 2);
    gm.receiveShadow = true;
    extras.push(gm); group.add(gm);
  }
  const meshes: THREE.InstancedMesh[] = [];
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  const add = (m: THREE.InstancedMesh) => { meshes.push(m); };
  /** Kleinteile (Schilder, Laternen, Bäume, Möbel, Markierungen): nur in der Nähe gezeichnet. */
  const addDetail = (m: THREE.InstancedMesh) => { m.userData.detail = true; meshes.push(m); }; // Datenhalter: gezeichnet werden die über alle Chunks verschmolzenen Meshes (ChunkManager.rebuildMerged)

  /** Merkt je Instanz, zu welchem Sondergebäude sie gehört (Nummer in `data.specials`): sie fällt weg, solange dessen Modell steht. */
  const owned = (m: THREE.InstancedMesh, list: readonly Owned[]) => { if (list.some((o) => o.sp)) m.userData.special = list.map((o) => (o.sp ? data.specials.indexOf(o.sp) : -1)); return m; };
  const ownShop = ownShopOf(data);
  add(owned(buildingMesh(data), [...data.buildings, ...data.towers]));
  // Ladenlicht auf dem Gehweg (nur nachts sichtbar); Höhe des Hauses steckt in der y-Skalierung der flachen Fläche
  const rows = data.buildings.filter((b) => b.row && !ownShop(b)), lit = instanced(spillGeo, spillMat, rows.length);
  rows.forEach((b, i) => lit.setMatrixAt(i, mtx.compose(new THREE.Vector3(b.x, SHOP_ROW_Y + 0.06, b.z), q, new THREE.Vector3(b.w + 2 * SPILL_REACH, b.h, b.d + 2 * SPILL_REACH))));
  addDetail(lit);

  // Sockel und Gesimse
  const tm = instanced(unitBox, trimMat, data.trims.length, true);
  data.trims.forEach((t, i) => {
    mtx.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.w, t.h, t.d));
    tm.setMatrixAt(i, mtx);
    tm.setColorAt(i, col.setHex(t.color));
  });
  addDetail(owned(tm, data.trims));

  // Satteldächer: rot 0 = First entlang z (Prisma-Länge = d), rot 1 = entlang x
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  // Häuser: Dach mit offenem Giebel und verputzter oder gemauerter Giebelwand; Hallen ohne Haus darunter bleiben einfache Prismen
  const under = data.gables.map((g) => g.mansard ? undefined : data.buildings.find((b) => Math.abs(b.x - g.x) < 0.1 && Math.abs(b.z - g.z) < 0.1 && Math.abs((b.y ?? SIDEWALK_H) + b.h - g.y) < 0.1));
  const kindOf = (i: number) => (data.gables[i].mansard ? 2 : under[i] ? 1 : 0);
  for (const kind of [0, 1, 2]) {
    const list = data.gables.filter((_, i) => kindOf(i) === kind);
    if (!list.length) continue;
    const gm = instanced([gableGeo, houseRoofGeo, mansardGeo][kind], gableMat, list.length, true);
    list.forEach((g, i) => {
      if (g.rot === 0) mtx.compose(new THREE.Vector3(g.x, g.y, g.z), q, new THREE.Vector3(g.w, g.h, g.d));
      else mtx.compose(new THREE.Vector3(g.x, g.y, g.z), qy, new THREE.Vector3(g.d, g.h, g.w));
      gm.setMatrixAt(i, mtx);
      gm.setColorAt(i, col.setHex(g.color));
    });
  add(owned(gm, list));
  }
  const walled = data.gables.map((g, i) => ({ g, b: under[i] })).filter((o) => o.b), wm = instanced(giebelGeo, giebelMat, walled.length);
  walled.forEach(({ g, b }, i) => {
    const w = g.rot === 0 ? b!.w : b!.d, L = (g.rot === 0 ? b!.d : b!.w) + 0.01, span = g.rot === 0 ? g.w : g.d;
    wm.setMatrixAt(i, mtx.compose(new THREE.Vector3(g.x, g.y, g.z), g.rot === 0 ? q : qy, new THREE.Vector3(w, g.h * Math.min(1, w / span + 0.02), L)));
    col.setHex(b!.color);
    if (b!.row && houseStyle(b!.h + SIDEWALK_H, houseSeed(b!.x, b!.z)) === 3) col.lerp(BRICK_WALL, 0.75);
    wm.setColorAt(i, col);
  });
  if (walled.length) add(owned(wm, walled.map((o) => o.g)));

  // Laden: Leuchtschild über der Tür und Fußmatte in der Farbe des Ladens davor
  const doors = data.shops.filter((s) => !s.open && !data.bonn); // Bonner Läden haben ihre eigene Front (`bonn/ladenfront.ts`)
  const ss = instanced(unitBox, signMat, doors.length);
  const sm2 = instanced(unitBox, doorMatMat, doors.length);
  doors.forEach((s, i) => {
    const alongZ = s.nx !== 0; // Fassade steht senkrecht zur x-Achse -> Schild ist in z breit
    mtx.compose(new THREE.Vector3(s.x - s.nx * 0.95, SIDEWALK_H + 2.95, s.z - s.nz * 0.95), q, alongZ ? new THREE.Vector3(0.45, 0.3, 3.4) : new THREE.Vector3(3.4, 0.3, 0.45));
    ss.setMatrixAt(i, mtx);
    ss.setColorAt(i, col.setHex(SHOP_COLORS[s.kind]));
    mtx.compose(new THREE.Vector3(s.x - s.nx * 0.22, SIDEWALK_H, s.z - s.nz * 0.22), q, alongZ ? new THREE.Vector3(1.05, 0.03, 1.7) : new THREE.Vector3(1.7, 0.03, 1.05));
    sm2.setMatrixAt(i, mtx);
    sm2.setColorAt(i, col.setHex(SHOP_COLORS[s.kind]));
  });
  addDetail(owned(ss, doors)); addDetail(sm2);
  // sichtbare Tür: Rahmen und dunkles Türblatt in der Fassade (Wand liegt etwa 0,95 m hinter dem Türpunkt)
  const df = instanced(unitBox, doorFrameMat, doors.length), dl = instanced(unitBox, doorLeafMat, doors.length);
  doors.forEach((s, i) => {
    const alongZ = s.nx !== 0, y = SIDEWALK_H; // `unitBox` steht mit der Unterkante auf y: die Tür beginnt am Gehweg (vorher 1,25 m darüber, schwebte)
    mtx.compose(new THREE.Vector3(s.x - s.nx * 0.93, y, s.z - s.nz * 0.93), q, alongZ ? new THREE.Vector3(0.14, 2.45, 1.55) : new THREE.Vector3(1.55, 2.45, 0.14));
    df.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(s.x - s.nx * 0.88, y + 0.02, s.z - s.nz * 0.88), q, alongZ ? new THREE.Vector3(0.1, 2.2, 1.25) : new THREE.Vector3(1.25, 2.2, 0.1));
    dl.setMatrixAt(i, mtx);
  });
  addDetail(owned(df, doors)); addDetail(owned(dl, doors));

  // Antennen mit Warnleuchte
  const an = instanced(antennaGeo, poleMat, data.antennas.length, true);
  const bc = instanced(unitBox, beaconMat, data.antennas.length);
  data.antennas.forEach((a, i) => {
    mtx.compose(new THREE.Vector3(a.x, a.y, a.z), q, new THREE.Vector3(1, a.h, 1));
    an.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(a.x - 0.15, a.y + a.h, a.z - 0.15), q, new THREE.Vector3(0.3, 0.3, 0.3));
    bc.setMatrixAt(i, mtx);
  });
  addDetail(an); addDetail(bc);

  // Markisen
  const am = instanced(awningGeo, awningMat, data.awnings.length, true); // Fernfassung: Schräge, nah liegt das Stoffmodell darüber (`facade.ts`)
  const eq = new THREE.Quaternion(), yUp = new THREE.Vector3(0, 1, 0);
  data.awnings.forEach((a, i) => {
    const long = a.w === 1.2; // liegt entlang z
    mtx.compose(new THREE.Vector3(a.x, a.y, a.z), eq.setFromAxisAngle(yUp, long ? a.out * Math.PI / 2 : a.out > 0 ? 0 : Math.PI), new THREE.Vector3(long ? a.d : a.w, 1, 1));
    am.setMatrixAt(i, mtx);
    am.setColorAt(i, col.setHex(a.color));
  });
  addDetail(am);

  // Ampeln: Mast, Gehäuse, farbige Linse (Farbe wird je Phase gesetzt). Gehäuse (3,12 bis 4,42) sitzt am Mastkopf (4,6), Linsen davor
  const poles = (near: THREE.BufferGeometry, far: THREE.BufferGeometry, farMat: THREE.Material, kind: 'lamp' | 'signal', n: number) => {
    const pair = [instanced(near, housingMat, n, true), instanced(far, farMat, n, true)];
    pair.forEach((m, lod) => { m.userData.pole = kind; m.userData.lod = lod; m.userData.sizes = new Float32Array(n).fill(POLE_SIZE); });
    return pair;
  };
  const sp = poles(streetGeometry('Ampelmast'), signalMastGeo, poleMat, 'signal', data.signals.length);
  const sh = poles(streetGeometry('Ampelkopf'), signalHeadGeo, housingMat, 'signal', data.signals.length); // Kopf für Fahrzeuge und Fußgängerkopf
  const arms = data.signals.some((s) => s.arm) ? poles(streetGeometry('Ampelarm'), signalArmGeo, housingMat, 'signal', data.signals.length) : []; // zweiter Kopf über der Fahrspur
  const lens = instanced(signalLensGeo, lensMat, data.signals.length * LENSES); // drei Linsen je Ampel, zwei am Fußgängerkopf (rot, grün), drei am Ausleger
  lens.userData.pole = 'signal'; lens.userData.stride = LENSES;
  const lensAxes: Axis[] = [];
  const yAxis = new THREE.Vector3(0, 1, 0);
  data.signals.forEach((s, i) => {
    // Gehäuse zeigt dem herannahenden Fahrer entgegen (Richtung -d)
    q.setFromAxisAngle(yAxis, Math.atan2(-s.dx, -s.dz));
    const y0 = s.y ?? SIDEWALK_H;
    mtx.compose(new THREE.Vector3(s.x, y0, s.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    for (const m of sp) m.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(s.x, y0, s.z), q, new THREE.Vector3(1, 1, 1));
    for (const m of sh) m.setMatrixAt(i, mtx);
    if (!s.arm) mtx.makeScale(0, 0, 0).setPosition(s.x, y0, s.z);
    for (const m of arms) m.setMatrixAt(i, mtx);
    for (let k = 0; k < 3; k++) { // Ausleger ragt nach links über die Spur (Bauraum -x)
      const a = s.arm ? 0.27 : 0;
      mtx.compose(new THREE.Vector3(s.x - s.dx * 0.24 - s.dz * ARM_HEAD.x, y0 + ARM_HEAD.y - 0.135 - k * 0.4, s.z - s.dz * 0.24 + s.dx * ARM_HEAD.x), q, new THREE.Vector3(a, a, a * 0.2));
      lens.setMatrixAt(i * LENSES + 5 + k, mtx); lens.setColorAt(i * LENSES + 5 + k, col.setHex(k === 0 ? 0xff2a1a : LIGHT_DARK[LENS_ORDER[k]]));
    }
    for (let k = 0; k < 3; k++) {
      mtx.compose(new THREE.Vector3(s.x - s.dx * 0.24, y0 + 3.97 - k * 0.4, s.z - s.dz * 0.24), q, new THREE.Vector3(0.27, 0.27, 0.05));
      lens.setMatrixAt(i * LENSES + k, mtx);
      lens.setColorAt(i * LENSES + k, col.setHex(k === 0 ? 0xff2a1a : LIGHT_DARK[LENS_ORDER[k]]));
    }
    { // Fußgängerkopf am Mast, zeigt über die Straße (Querrichtung): rot, solange der Verkehr dieser Achse fährt
      const fx = s.dz, fz = -s.dx, qp = new THREE.Quaternion().setFromAxisAngle(yAxis, Math.atan2(fx, fz));
      for (let k = 0; k < 2; k++) {
        mtx.compose(new THREE.Vector3(s.x + fx * 0.19, y0 + 2.68 - k * 0.3, s.z + fz * 0.19), qp, new THREE.Vector3(0.2, 0.2, 0.04));
        lens.setMatrixAt(i * LENSES + 3 + k, mtx);
        lens.setColorAt(i * LENSES + 3 + k, col.setHex(k === 0 ? 0xff2a1a : LIGHT_DARK.green));
      }
    }
    lensAxes.push(Math.abs(s.dz) > Math.abs(s.dx) ? 'z' : 'x');
  });
  q.identity();
  [...sp, ...sh, ...arms, lens].forEach(addDetail);
  group.add(lens); // Linsen ändern ihre Farbe je Ampelphase und bleiben deshalb je Chunk eigene Meshes

  // Dachaufbauten
  const rm = instanced(unitBox, roofMat, data.roofs.length, true);
  data.roofs.forEach((r, i) => {
    mtx.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.w, r.h, r.d));
    rm.setMatrixAt(i, mtx);
  });
  add(owned(rm, data.roofs));

  // Zebrastreifen
  const zm = instanced(topGeo, zebraMat, data.crosswalks.length);
  data.crosswalks.forEach((c, i) => {
    mtx.compose(new THREE.Vector3(c.x, 0.015, c.z), q, c.alongX ? new THREE.Vector3(0.8, 0.02, 3) : new THREE.Vector3(3, 0.02, 0.8));
    zm.setMatrixAt(i, mtx);
  });
  addDetail(zm);

  // Gehwege und Parks
  blockMeshes(data).forEach(add);

  // Straßenbeläge (Kopfsteinpflaster, Klinker, Beton) je Art ein Mesh
  for (const kind of [0, 1, 2] as const) {
    const list = (data.pavings ?? []).filter((p) => p.kind === kind);
    if (!list.length) continue;
    const pv = instanced(topGeo, pavingMats[kind], list.length);
    list.forEach((p, i) => { mtx.compose(new THREE.Vector3(p.x, 0.002, p.z), q, new THREE.Vector3(p.w, 0.012, p.d)); pv.setMatrixAt(i, mtx); });
    add(pv);
  }

  // Mittellinien
  const dm = instanced(topGeo, dashMat, data.dashes.length);
  data.dashes.forEach((d, i) => {
    mtx.compose(new THREE.Vector3(d.x, 0.02, d.z), q, d.alongX ? new THREE.Vector3(3, 0.02, 0.3) : new THREE.Vector3(0.3, 0.02, 3));
    dm.setMatrixAt(i, mtx);
  });
  addDetail(dm);

  // Laternen
  const quarter = data.lamps.length > 0 && data.kind === 'city' ? districtAt(data.lamps[0].x, data.lamps[0].z) : null, old = quarter === 'Altstadt';
  const one = new THREE.Vector3(1, 1, 1), ql = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const forms = new Map<LampKit | undefined, number[]>(); // je Bauform eigene Meshes; `ids` nennt zu jeder Instanz ihre Laterne (smashProps)
  data.lamps.forEach((l, i) => { const k = l.form ? LAMP_KITS.get(l.form) : undefined, e = forms.get(k); if (e) e.push(i); else forms.set(k, [i]); });
  for (const [kit, ids] of forms) {
    const pl = kit ? poles(kit.near, kit.far, housingMat, 'lamp', ids.length) : poles(streetGeometry(old ? 'Laterne-alt' : quarter === 'Zentrum' ? 'Laterne-zentrum' : 'Laterne'), old ? oldLampPostGeo : lampPostGeo, poleMat, 'lamp', ids.length);
    const at = kit?.cones ?? [[LAMP_HEAD.x, LAMP_HEAD.y]], lh = instanced(kit?.glow ?? lampGlowGeo, lampMat, ids.length), lc = instanced(lampConeGeo, coneMat, ids.length * at.length), cone = new THREE.Matrix4();
    ids.forEach((i, k) => {
      // Ausleger zeigt zur nächsten Fahrbahn (Stadt: Blockkante in x), in der Wildnis entlang +x
      const l = data.lamps[i], lx = ((l.x % CELL) + CELL) % CELL;
      ql.setFromAxisAngle(up, l.ry ?? (data.kind === 'city' && lx < BLOCK / 2 ? Math.PI : 0));
      mtx.compose(new THREE.Vector3(l.x, l.y ?? SIDEWALK_H, l.z), ql, one);
      for (const m of pl) m.setMatrixAt(k, mtx);
      lh.setMatrixAt(k, mtx);
      at.forEach(([x, y], c) => lc.setMatrixAt(k * at.length + c, cone.makeScale(1, y / LAMP_HEAD.y, 1).setPosition(x - LAMP_HEAD.x, 0, 0).premultiply(mtx))); // der Kegel reicht vom Lichtpunkt bis zum Boden
    });
    for (const m of [...pl, lh, lc]) { m.userData.pole = 'lamp'; m.userData.ids = m === lc ? ids.flatMap((i) => at.map(() => i)) : ids; addDetail(m); }
  }

  // Bäume
  if (data.trees.length) {
    // Jeder Baum anders gedreht und etwas anders gewachsen (Hash der Lage, kein Zufallsstrom); Baumart aus `treeLook.ts`
    const looks = data.trees.map((t) => treeLook(t.kind, hash01(t.z, t.x), data.kind === 'city', t.cherry, bonnNah(t.x, t.z) ? t.s : 1)); // hohe Formen nur in Bonn und seinem Umland
    for (const form of TREE_FORMS) {
      const list = data.trees.filter((_, i) => looks[i].form === form), looksOf = looks.filter((l) => l.form === form);
      if (!list.length) continue;
      for (const lod of [0, 1]) { // nahe Form und Fernstufe mit denselben Instanzen
        const m = instanced(treeGeometry(form, lod === 1), treeMat, list.length, true);
        m.userData.lod = lod;
        list.forEach((t, i) => {
          const a = hash01(t.x * 1.7, t.z * 0.9), b = hash01(t.z * 2.3, t.x * 1.3), l = looksOf[i];
          mtx.compose(new THREE.Vector3(t.x, t.y ?? SIDEWALK_H, t.z), q.setFromAxisAngle(up, a * Math.PI * 2), new THREE.Vector3(t.s * l.w * (0.9 + 0.2 * b), t.s * l.h * (0.88 + 0.24 * a), t.s * l.w * (0.9 + 0.2 * (1 - b))));
          m.setMatrixAt(i, mtx);
          m.setColorAt(i, col.setRGB(...l.crown).multiply(t.kind === 0 ? PINE_GREEN : LEAF_GREEN));
        });
        addDetail(m);
      }
    }
    q.identity(); // weiter unten wieder ungedreht
  }

  // Straßenmöbel: ein einziger Draw-Call für alle Quader
  // Straßenmöbel: je Form ein Mesh (Quader, Zylinder, Hydrant, Kegel, Glas); slots ordnet jedem Prop-Index Mesh und Instanz zu (smashProps)
  const byShape = new Map<PropShape | 'box' | 'flat', number[]>();
  data.props.forEach((p, i) => { const k = p.shape ?? (p.h <= FLAT_H && p.y < SIDEWALK_H + FLAT_H ? 'flat' : 'box'); const l = byShape.get(k); if (l) l.push(i); else byShape.set(k, [i]); });
  const slots: Slot[] = new Array(data.props.length), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  const pm2 = instanced(unitBox, propMat, Math.max(1, byShape.get('box')?.length ?? 0));
  pm2.count = byShape.get('box')?.length ?? 0;
  pm2.userData.props = true;
  pm2.userData.slots = slots;
  const modelOf = new Map<number, Furniture>(); // Prop-Index → feines Modell, das ihn im Nahbereich ersetzt
  for (const f of data.furniture ?? []) for (let i = f.br[0]; i < f.br[1]; i++) modelOf.set(i, f);
  const personOf = new Map<number, BeachPerson>();
  for (const p of data.people ?? []) for (let i = p.br[0]; i < p.br[1]; i++) personOf.set(i, p);
  for (const [shape, idx] of byShape) {
    if (shape !== 'flat' && isNature(shape)) { // je Fassung ein Mesh nah und eines fern mit denselben Instanzen (wie die Bäume)
      const kinds = NATURE[shape], mat = shape === 'bush' ? bushMat : shape === 'fronds' ? frondMat : natureMat, casts = shape === 'rock' || shape === 'cactus' || shape === 'palm' || shape === 'fronds';
      kinds.forEach((model, n) => {
        const own = idx.filter((pi) => Math.floor(hash01(data.props[pi].x, data.props[pi].z) * kinds.length) === n);
        if (!own.length) return;
        const near = instanced(natureGeometry(model, false), mat, own.length, casts), far = instanced(natureGeometry(model, true), mat, own.length);
        own.forEach((pi, k) => {
          const p = data.props[pi], round = shape === 'rock' || (shape === 'bush' && p.d < p.w * 1.5 && p.w < p.d * 1.5); // Hecken behalten ihre Richtung
          const ry = p.ry ?? (round ? hash01(p.z, p.x) * Math.PI * 2 : 0);
          mtx.compose(new THREE.Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(UP, ry), new THREE.Vector3(p.w, p.h, p.d));
          col.setHex(p.color).multiplyScalar(PROP_BOOST);
          for (const m of [near, far]) { m.setMatrixAt(k, mtx); m.setColorAt(k, col); }
          slots[pi] = [[near, k], [far, k]];
        });
        near.userData.sizes = far.userData.sizes = Float32Array.from(own, (pi) => Math.max(data.props[pi].w, data.props[pi].h, data.props[pi].d));
        near.userData.lod = 0; far.userData.lod = 1;
        addDetail(near); addDetail(far);
      });
      continue;
    }
    const m = shape === 'box' ? pm2 : instanced(shape === 'flat' ? topGeo : PROP_SHAPES[shape], shape === 'glass' ? propGlassMat : propMat, idx.length, false);
    const far = shape === 'cyl' ? instanced(cylFarGeo, propMat, idx.length, false) : null; // Fernfassung mit denselben Instanzen
    idx.forEach((pi, k) => {
      const p = data.props[pi];
      mtx.compose(new THREE.Vector3(p.x, p.y, p.z), p.ry ? turn.setFromAxisAngle(UP, p.ry) : q, new THREE.Vector3(p.w, p.h, p.d));
      m.setMatrixAt(k, mtx);
      m.setColorAt(k, col.setHex(p.color).multiplyScalar(shape === 'glass' ? 1 : PROP_BOOST));
      slots[pi] = [[m, k]];
      if (far) { far.setMatrixAt(k, mtx); far.setColorAt(k, col); slots[pi].push([far, k]); }
    });
    if (shape !== 'glass') m.userData.sizes = Float32Array.from(idx, (pi) => Math.max(data.props[pi].w, data.props[pi].h, data.props[pi].d)); // für `PROP_CULL`
    if (idx.some((pi) => modelOf.has(pi) || personOf.has(pi))) m.userData.model = Float32Array.from(idx.flatMap((pi) => { const f = modelOf.get(pi), h = personOf.get(pi); return h ? [h.x, h.z, PEOPLE_REACH] : f ? [f.x, f.z, nearReach(modelSize(f))] : [0, 0, 0]; }));
    addDetail(owned(m, idx.map((pi) => data.props[pi])));
    if (far) {
      m.userData.lod = 0; far.userData.lod = 1; m.userData.round = far.userData.round = true;
      far.userData.sizes = m.userData.sizes; far.userData.model = m.userData.model;
      addDetail(owned(far, idx.map((pi) => data.props[pi])));
    }
  }
  // Feine Straßenmöbel aus Blender, nur im Nahbereich (`lod` 0); in der Ferne stehen ihre einfachen Teile
  for (const model of new Set((data.furniture ?? []).map((f) => f.model))) {
    const list = data.furniture!.filter((f) => f.model === model), m = instanced(streetGeometry(model), natureMat, list.length, MODEL_SHADOW.has(model));
    m.userData.sizes = Float32Array.from(list, modelSize); m.userData.lod = 0; m.userData.furniture = true;
    list.forEach((f, k) => {
      turn.setFromAxisAngle(UP, f.ry); if (f.tilt) turn.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), f.tilt));
      mtx.compose(new THREE.Vector3(f.x, f.y, f.z), turn, new THREE.Vector3().setScalar(f.s ?? 1));
      m.setMatrixAt(k, mtx); m.setColorAt(k, (f.tint === undefined ? col.setScalar(1) : col.setHex(f.tint)).multiplyScalar(model === 'Leitkegel' ? 1 : PROP_BOOST));
      slots[f.br[0]].push([m, k]); // verschwindet mit seinem ersten Teil
    });
    addDetail(m);
  }

  if (data.glows.length) {
    const gm2 = instanced(unitBox, glowMat, data.glows.length); gm2.userData.glows = true;
    data.glows.forEach((p, i) => { mtx.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.w, p.h, p.d)); gm2.setMatrixAt(i, mtx); gm2.setColorAt(i, col.setHex(p.color)); });
    addDetail(owned(gm2, data.glows));
  }

  if (data.lit?.length) {
    const lm = instanced(litGeo, litMat, data.lit.length);
    data.lit.forEach((p, i) => { mtx.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.w, 1, p.d)); lm.setMatrixAt(i, mtx); });
    addDetail(lm);
  }

  // Straßenschilder, Hausnummern, Plakate
  if (data.labels.length) for (const m of buildLabelMeshes(data.labels)) addDetail(m);

  const casterBox = new THREE.Box3(), viewBox = new THREE.Box3();
  for (const m of meshes) {
    if (m.count === 0) continue;
    m.computeBoundingBox(); viewBox.union(m.boundingBox!);
    if (m.userData.casts) casterBox.union(m.boundingBox!);
  }
  viewBox.expandByScalar(VIEW_PAD);

  const lawns = data.blocks.filter((b) => b.park).map((b) => ({
    x: b.x, z: b.z,
    holes: data.props.filter((p) => p.y < 0.6 && p.shape !== 'bush' && Math.abs(p.x - b.x) < BLOCK / 2 && Math.abs(p.z - b.z) < BLOCK / 2),
  }));
  return { lend: (data.furniture ?? []).filter((f) => LENDABLE.has(f.model)), lawns, specials: data.specials, yards: data.yards, trees: data.trees, casterBox, viewBox, group, boxes: data.buildings, meshes, extras, lens, lensAxes, heads: data.bonn && data.signals.length ? data.signals : undefined, shops: data.shops, stations: data.stations ?? [], atms: data.atms ?? [], pumps: data.pumps ?? [], stalls: data.stalls ?? [], seats: data.seats ?? [], people: data.people ?? [], parking: data.parking, busStops: data.busStops, towers: data.towers, roofs: data.roofs, gables: data.gables, sites: data.sites, awnings: data.awnings, posters: data.labels.filter((l) => l.style === 'poster'), colliders: data.colliders, ox: 0, oz: 0, wild: data.kind === 'wild' };
}

/**
 * Probestücke zum Vorübersetzen der Shader (`renderer.compileAsync`): je ein Chunk mit jedem Straßenbelag und einer aus dem
 * Umland. Ohne das übersetzt der Browser sie erst, wenn man dort ankommt, und das Bild steht 70 bis 100 ms.
 * Eigener Zufallsstrom, damit die UUIDs der Probestücke den Strom des Spiels (und der Browsertests) nicht verschieben.
 */
/**
 * Probestücke für die Shader, die am längsten übersetzen (Fassade rund 2 bis 4 s, Straßenmöbel und Laub je rund 1 s). `main.ts` stößt
 * sie an, sobald die Lichter stehen: Der Treiber arbeitet dann, während die Stadt entsteht. Eigener Zufallsstrom wie unten.
 */
export function slowShaderMeshes(): THREE.Group {
  const random = Math.random;
  let seed = 11;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    const group = new THREE.Group();
    for (const mat of [buildingMat, frondMat, propMat]) {
      const m = instanced(unitBox, mat, 1);
      m.setColorAt(0, new THREE.Color(1, 1, 1)); group.add(m);
    }
    return group;
  } finally { Math.random = random; }
}

export function sampleChunkMeshes(): { group: THREE.Group; dispose: () => void } {
  const random = Math.random;
  let seed = 7;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    const samples: ChunkData[] = [], missing = new Set([0, 1, 2]);
    for (let r = 0; r <= 8 && missing.size; r++) for (let cx = -r; cx <= r && missing.size; cx++) for (let cz = -r; cz <= r && missing.size; cz++) {
      if (Math.max(Math.abs(cx), Math.abs(cz)) !== r) continue;
      const d = generateChunk(cx, cz), found = (d.pavings ?? []).filter((p) => missing.has(p.kind));
      if (!found.length) continue;
      for (const p of found) missing.delete(p.kind);
      samples.push(d);
    }
    if (wildReady()) samples.push(generateChunk(30, 0)); // Umland: Geländenetz und Felsen
    const built = samples.map(buildChunk), group = new THREE.Group();
    for (const c of built) { group.add(c.group); for (const m of c.meshes) if (m.count) group.add(m); } // leere Meshes haben keine Farben und brauchen ein eigenes, nie benutztes Programm (Fassade: 3 s)
    const palm = instanced(natureGeometry('Wedel', false), frondMat, 1, true); // Palmen stehen nur am Strand
    palm.setColorAt(0, new THREE.Color(1, 1, 1)); group.add(palm);
    const dispose = () => {
      palm.dispose();
      for (const c of built) {
        c.extras.forEach((m) => m.geometry.dispose());
        c.meshes.forEach((m) => { m.dispose(); if (m.geometry.getAttribute('aRect')) m.geometry.dispose(); });
      }
    };
    return { group, dispose };
  } finally { Math.random = random; }
}

const GRID_CELL = 16;

/** Mindest-Aufprall (lastImpact), bei dem Laternen und Ampeln umknicken (Straßenmöbel brechen schon ab 2,5). */
export const POLE_POWER = 7;

/** Ein zerschlagenes Straßenmöbel (Trümmerdaten für `gameplay/debris.ts`). */
export interface Smashed {
  x: number; z: number; h: number; color: number;
  /** Laterne oder Ampel (kippt um, Bautrupp richtet sie wieder auf). */
  pole?: 'lamp' | 'signal';
  /** Feine Modelle des Masts mit Drehung, damit er als Ganzes umkippt. */
  model?: { geo: THREE.BufferGeometry; mat: THREE.Material; ry: number }[];
  /** Stellt den Mast wieder auf (Bautrupp). */
  restore?: () => void;
  /** Weiches Hindernis: Leitkegel fliegt weg, Schildermast kippt mit Tafel `plate` um. */
  soft?: 'cone' | 'sign';
  plate?: [number, number, number];
  /** Das Möbel als Ganzes (feines Modell und Schilder, Ursprung am Fuß): kippt oder fliegt so davon. */
  whole?: THREE.Group;
}
/** Lädt Chunks rund um den Spieler und entlädt entfernte. */
/** Näher als das (m) wird nicht auf den Hintergrund gewartet: Der Spieler stünde sonst im Leeren. */
const FEED_GAP = 60;

/** Treffer eines Strahls: Abstand, Art und bei Hauswänden der Quader. */
export interface RayHit { t: number; kind: 'building' | 'prop'; wall?: { x: number; z: number; w: number; d: number; y?: number; h: number } }

export class ChunkManager {
  private chunks = new Map<string, LoadedChunk>();
  /** Raster (16 m) über alle geladenen Kreishindernisse: Abfragen prüfen nur Zellen in der Nähe statt tausender Kreise. */
  private grid = new Map<number, Collider[]>();
  private maxR = 0.5;
  private scratch: Collider[] = [];
  private static gk(ix: number, iz: number) { return (ix + 8192) * 16384 + (iz + 8192); }
  private gridAdd(list: readonly Collider[]) {
    for (const o of list) {
      const k = ChunkManager.gk(Math.floor(o.x / GRID_CELL), Math.floor(o.z / GRID_CELL));
      let a = this.grid.get(k);
      if (!a) this.grid.set(k, a = []);
      a.push(o);
      if (o.r > this.maxR) this.maxR = o.r;
    }
  }
  private gridRemove(list: readonly Collider[]) {
    for (const o of list) {
      const k = ChunkManager.gk(Math.floor(o.x / GRID_CELL), Math.floor(o.z / GRID_CELL));
      const a = this.grid.get(k);
      if (!a) continue;
      const i = a.indexOf(o);
      if (i >= 0) a.splice(i, 1);
      if (!a.length) this.grid.delete(k);
    }
  }
  /** Kreishindernisse, deren Mitte höchstens `reach` (plus größter Radius) von (x, z) entfernt liegt. Der Puffer wird bei jedem Aufruf wiederverwendet. */
  /** Zusätzliche feste Hindernisse von nachgeladenen Modulen (Haltestellen-Ausstattung); je Aufruf nur nahe Teile. */
  readonly extraColliders: Collider[] = [];
  collidersAround(x: number, z: number, reach: number): Collider[] {
    const out = this.scratch;
    out.length = 0;
    for (const o of this.extraColliders) if (Math.abs(o.x - x) < reach + o.r && Math.abs(o.z - z) < reach + o.r) out.push(o);
    const r = reach + this.maxR;
    const i0 = Math.floor((x - r) / GRID_CELL), i1 = Math.floor((x + r) / GRID_CELL), j0 = Math.floor((z - r) / GRID_CELL), j1 = Math.floor((z + r) / GRID_CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.grid.get(ChunkManager.gk(i, j));
      if (a) for (let n = 0; n < a.length; n++) out.push(a[n]);
    }
    return out;
  }
  /** Geladene Stadt-Chunks mit ihren Dächern und Sondergrundstücken (für world/lotScene.ts). */
  get lots(): ReadonlyMap<string, LotSource> { return this.chunks; }
  /** Geladene Chunks, deren Fläche (um `m` erweitert) den Punkt enthält. */
  private chunksNear(x: number, z: number, m: number): LoadedChunk[] {
    const out: LoadedChunk[] = [];
    for (const c of this.chunks.values()) {
      if (x >= c.ox - m && x < c.ox + CHUNK_SIZE + m && z >= c.oz - m && z < c.oz + CHUNK_SIZE + m) out.push(c);
    }
    return out;
  }
  private lightX: LensState = 'red';
  private lightZ: LensState = 'green';
  constructor(private scene: THREE.Scene, private radius = 1) {}
  /** Ist der Chunk (`cx,cz`) geladen? */
  has(key: string) { return this.chunks.has(key); }

  /** Nächste Zapfsäule im Umkreis r (Standplatz daneben), oder null. */
  pumpNear(x: number, z: number, r: number) {
    let best: { x: number; z: number; karte?: true } | null = null, bd = r;
    for (const c of this.chunks.values()) for (const a of c.pumps) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  /** Zapfsäulen (Mitte der Säule) im Umkreis r. */
  pumpColumnsNear(x: number, z: number, r: number) {
    const out: { x: number; z: number }[] = [];
    for (const c of this.chunks.values()) for (const a of c.pumps) if (a.col && Math.hypot(a.col.x - x, a.col.z - z) < r && !out.includes(a.col)) out.push(a.col); // zwei Standplätze teilen sich eine Säule
    return out;
  }

  /** Gebäude (Grundfläche) im Umkreis r um (x, z), das den Punkt am dichtesten umschließt; `maxH` begrenzt die Höhe (Kiosk statt Hochhaus). */
  buildingNear(x: number, z: number, r: number, maxH = Infinity): Box | null {
    if (this.bonn && x < BONN_EAST) return this.bonn.brandhaus(x, z, r, maxH);
    let best: Box | null = null, bd = r;
    for (const c of this.chunks.values()) for (const b of c.boxes) {
      if (b.h > maxH || b.y) continue;
      const d = Math.hypot(Math.max(0, Math.abs(b.x - x) - b.w / 2), Math.max(0, Math.abs(b.z - z) - b.d / 2));
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  /** Nächster Geldautomat im Umkreis r (Standplatz davor), oder null. */
  atmNear(x: number, z: number, r: number) {
    let best: { x: number; z: number; nx: number; nz: number } | null = null, bd = r;
    for (const c of this.chunks.values()) for (const a of c.atms) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  /** Aufgestellte Möbel eines Modells im Umkreis (nur solche, die `LENDABLE` nennt; umgefahrene fehlen). */
  furnitureNear(x: number, z: number, r: number, model: StreetModel) {
    const out: Furniture[] = [];
    for (const c of this.chunksNear(x, z, r)) for (const f of c.lend) if (f.model === model && Math.hypot(f.x - x, f.z - z) < r && c.colliders.some((o) => o.br && o.br[0] === f.br[0] && o.r > 0)) out.push(f);
    return out;
  }
  /** Blendet das Möbel an (x, z) aus, solange bewegliche Teile seinen Platz einnehmen (Müllabfuhr); liefert das Zurückstellen oder null. */
  lendFurniture(x: number, z: number): (() => void) | null {
    for (const c of this.chunksNear(x, z, 2)) for (const f of c.lend) {
      if (Math.hypot(f.x - x, f.z - z) > 0.1) continue;
      const pm = c.meshes.find((m) => m.userData.props), saved: { m: THREE.InstancedMesh; k: number; mat: THREE.Matrix4 }[] = [], zero = new THREE.Matrix4().makeScale(0, 0, 0), p = new THREE.Vector3();
      if (!pm) return null;
      for (let i = f.br[0]; i < f.br[1]; i++) for (const [m, k] of (pm.userData.slots as Slot[])[i]) {
        const mat = new THREE.Matrix4(); m.getMatrixAt(k, mat); saved.push({ m, k, mat });
        m.setMatrixAt(k, zero.clone().setPosition(p.setFromMatrixPosition(mat))); m.instanceMatrix.needsUpdate = true;
      }
      this.mergedDirty = true;
      return () => { for (const s of saved) { s.m.setMatrixAt(s.k, s.mat); s.m.instanceMatrix.needsUpdate = true; } this.mergedDirty = true; };
    }
    return null;
  }

  /** Alle Marktstände im Umkreis r. */
  stallsNear(x: number, z: number, r: number) {
    const out: StallInfo[] = [];
    for (const c of this.chunks.values()) for (const a of c.stalls) if (Math.hypot(a.x - x, a.z - z) < r) out.push(a);
    return this.bonnStaende ? [...out, ...this.bonnStaende(x, z, r)] : out;
  }

  /** Nächster freier Bankplatz im Umkreis r (`taken` nennt belegte), oder null. */
  seatNear(x: number, z: number, r: number, taken?: ReadonlySet<unknown>) {
    let best: Seat | null = null, bd = r;
    for (const c of this.chunks.values()) for (const a of c.seats) { if (taken?.has(a)) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best;
  }

  /** Nächster Marktstand im Umkreis r, oder null. */
  stallNear(x: number, z: number, r: number) {
    let best: { x: number; z: number; winter?: true } | null = null, bd = r;
    for (const c of this.chunks.values()) for (const a of c.stalls) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best ?? this.bonnStaende?.(x, z, r)[0] ?? null;
  }

  /** Geldautomaten im Umkreis r (für die Karte). */
  atmsNear(x: number, z: number, r: number) {
    const out: { x: number; z: number }[] = [];
    for (const c of this.chunks.values()) for (const a of c.atms) if (Math.hypot(a.x - x, a.z - z) < r) out.push(a);
    return out;
  }

  /** Nächster Ladeneingang im Umkreis r (Weltkoordinaten), oder null. */
  /** Baumkronen als Kugeln (Mitte, Radius) im Umkreis m um (x, z), für die Kamera (siehe render/cameraClip.ts `pullOutOfCrowns`). */
  /** Freie Rasenfläche eines Stadtparks (nicht auf Wegen, Beeten und Möbeln)? */
  lawnAt = (x: number, z: number): boolean => {
    const c = this.chunks.get(Math.floor(x / CHUNK_SIZE) + ',' + Math.floor(z / CHUNK_SIZE));
    const l = c?.lawns.find((b) => Math.abs(b.x - x) < BLOCK / 2 - 0.4 && Math.abs(b.z - z) < BLOCK / 2 - 0.4);
    return !!l && !l.holes.some((p) => { const u = Math.abs(p.x - x) / (p.w / 2 + 0.12), v = Math.abs(p.z - z) / (p.d / 2 + 0.12); return p.shape === 'cyl' ? u * u + v * v < 1 : u < 1 && v < 1; });
  };
  crownsNear(x: number, z: number, m: number): Crown[] {
    const out: Crown[] = [];
    for (const c of this.chunksNear(x, z, m)) for (const t of c.trees) {
      if (Math.abs(t.x - x) > m || Math.abs(t.z - z) > m) continue;
      out.push(crownOf(t.x, t.y ?? SIDEWALK_H, t.z, t.s, t.kind));
    }
    return out;
  }

  /** Menschen am Strand im Umkreis (Spielfiguren stellt `beachLife.ts`). */
  peopleNear(x: number, z: number, r: number): BeachPerson[] {
    const out: BeachPerson[] = [];
    for (const c of this.chunks.values()) for (const p of c.people) if (Math.hypot(p.x - x, p.z - z) < r && !(p.tags && nightUniform.value > 0.5)) out.push(p);
    return out;
  }

  shopNear(x: number, z: number, r: number, y?: number) {
    let best: ChunkData['shops'][number] | null = null, bd = r;
    for (const c of this.chunks.values()) {
      for (const s of c.shops) {
        if (y !== undefined && s.y !== undefined && Math.abs(s.y - y) > 2) continue; // Bonn: Tür über einer Station oder Tiefgarage
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bd) { bd = d; best = s; }
      }
    }
    return best;
  }

  /** Alle geladenen Ladeneingänge im Umkreis r (für die Minikarte). */
  shopsNear(x: number, z: number, r: number) {
    const out: ChunkData['shops'] = [];
    for (const c of this.chunks.values()) for (const s of c.shops) if (Math.hypot(s.x - x, s.z - z) < r) out.push(s);
    return out;
  }

  /** Geladene Polizeiwachen im Umkreis r. */
  stationsNear(x: number, z: number, r: number) {
    const out: { x: number; z: number; big: boolean; bays?: { x: number; z: number; heading: number }[]; kind?: StationKind }[] = [];
    for (const c of this.chunks.values()) for (const s of c.stations) if (Math.hypot(s.x - x, s.z - z) < r) out.push(s);
    return out;
  }

  /** Geladene Bushaltestellen im Umkreis r. */
  get chunkCount() { return this.chunks.size; }
  /** Abgestellte Dienstwagen in Bonn (`bonn/einsatz.ts`), sobald geladen. */
  bonnDienst: ((x: number, z: number, r: number) => ChunkData['parking']) | null = null;
  /** Stellplätze abgestellter Autos im Umkreis r (Weltkoordinaten). */
  parkingNear(x: number, z: number, r: number) {
    const out: ChunkData['parking'] = this.bonnDienst?.(x, z, r) ?? [];
    for (const c of this.chunks.values()) for (const k of c.parking) if (Math.hypot(k.x - x, k.z - z) < r) out.push(k);
    return out;
  }

  /** Stände des Bonner Wochenmarkts, die nächsten zuerst (`bonn/alltag.ts`), solange er aufgebaut ist. */
  bonnStaende: ((x: number, z: number, r: number) => StallInfo[]) | null = null;
  /** Haltestellen der Bonner Buslinien (`bonn/busse.ts`), sobald geladen. */
  bonnStops: ((x: number, z: number, r: number) => ChunkData['busStops']) | null = null;
  /** `alle`: auch die in Bonn (ohne sie nur Haltestellen mit Wartehäuschen aus dem Straßenbau). */
  busStopsNear(x: number, z: number, r: number, alle = false) {
    const out: ChunkData['busStops'] = alle && this.bonnStops ? [...this.bonnStops(x, z, r)] : [];
    for (const c of this.chunks.values()) for (const b of c.busStops) if (Math.hypot(b.x - x, b.z - z) < r) out.push(b);
    return out;
  }

  private colorLenses(c: LoadedChunk) {
    const col = new THREE.Color();
    if (c.heads && bonnTown.map) { const { crossings } = bonnTown.map; c.heads.forEach((s, i) => { c.lensAxes[i] = crossings.axisAt(s.x, s.z, s.dx, s.dz) ?? c.lensAxes[i]; }); c.heads = undefined; }
    c.lensAxes.forEach((ax, i) => {
      const st = ax === 'x' ? this.lightX : this.lightZ;
      for (let k = 0; k < 3; k++) for (const o of [0, 5]) c.lens.setColorAt(i * LENSES + o + k, col.setHex(st !== 'off' && LENS_ORDER[k] === st ? LIGHT_COLORS[st] : LIGHT_DARK[LENS_ORDER[k]]));
      const walk = st === 'red'; // Fußgänger dürfen, wenn der Verkehr dieser Achse steht
      c.lens.setColorAt(i * LENSES + 3, col.setHex(st !== 'off' && !walk ? LIGHT_COLORS.red : LIGHT_DARK.red));
      c.lens.setColorAt(i * LENSES + 4, col.setHex(walk ? LIGHT_COLORS.green : LIGHT_DARK.green));
    });
    if (c.lens.instanceColor) c.lens.instanceColor.needsUpdate = true;
  }

  /** Setzt die aktuellen Ampelfarben je Fahrtachse und färbt alle geladenen Signalköpfe um. */
  setSignalStates(x: LensState, z: LensState) {
    if (x === this.lightX && z === this.lightZ) return;
    this.lightX = x; this.lightZ = z;
    for (const c of this.chunks.values()) this.colorLenses(c);
  }

  /** Pro Frame wird standardmäßig nur ein Chunk gebaut (nächster zuerst), damit das Nachladen beim Fahren nicht ruckelt; Teleport und Start übergeben mehr. */
  private dropChunk(key: string) {
    const c = this.chunks.get(key);
    if (!c) return;
    this.scene.remove(c.group);
    c.extras.forEach((m) => m.geometry.dispose());
    c.meshes.forEach((m) => { m.dispose(); if (m.geometry.getAttribute('aRect')) m.geometry.dispose(); });
    this.gridRemove(c.colliders);
    this.chunks.delete(key);
    if (this.visibleKeys.has(key)) this.mergedDirty = true;
  }
  /** Wirft den Chunk an dieser Stelle weg; der nächste update() baut ihn neu (z. B. nach einer Aufstockung). */
  reloadChunkAt(x: number, z: number) { this.dropChunk(Math.floor(x / CHUNK_SIZE) + ',' + Math.floor(z / CHUNK_SIZE)); }

  /** Meshes aller geladenen Chunks je (Geometrie, Material, Schatten) zu einem einzigen InstancedMesh vereint: ein Zeichenaufruf statt einer je Chunk (auch im Schattenpass). */
  private merged = new Map<string, THREE.InstancedMesh>();
  private mergedDirty = false;
  /** Chunks, die näher als die Nebelgrenze am Spieler liegen (nur diese gehen in die verschmolzenen Meshes). */
  private visibleKeys = new Map<string, boolean>(); // Chunk -> mit Kleinteilen?
  /** Reihenfolge im Puffer: 0 = im Schattenbereich, 1 = nur im Blick, 2 = weder noch (wird nicht gezeichnet). */
  private ranks = new Map<string, number>();
  /** Blickfeld der Kamera (`cull`). Ohne Aufruf gilt alles als sichtbar. */
  private view: THREE.Frustum | null = null;
  private lastX = 0; private lastZ = 0;
  private viewMtx = new THREE.Matrix4();

  /** Unmittelbar vor dem Zeichnen aufrufen: Chunks außerhalb des Kamerablicks fallen aus dem Hauptdurchgang. */
  cull(camera: THREE.Camera) {
    camera.updateMatrixWorld();
    (this.view ??= new THREE.Frustum()).setFromProjectionMatrix(this.viewMtx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (this.settling) return;
    this.updateVisible(this.lastX, this.lastZ);
    if (this.mergedDirty) this.rebuildMerged();
  }
  /** In diesem Bild kam ein Chunk dazu: Das Vereinen wartet, höchstens `SETTLE` Bilder. */
  private settling = false;
  private settled = 0;
  /** Bis zu dieser Entfernung zeichnen Bäume die volle Form (Grafikstufe, Standard `TREE_LOD_REACH`). Ändern setzt `mergedDirty`. */
  get treeReach() { return this.treeReachM; }
  set treeReach(m: number) { if (m !== this.treeReachM) { this.treeReachM = m; this.mergedDirty = true; } }
  private treeReachM = TREE_LOD_REACH;
  /** Sondergebäude im Nahbereich (neue Liste, sobald sich etwas ändert): `SpecialScene` zeichnet sie, ihre einfachen Teile fehlen. */
  nearSpecials: readonly Special[] = [];
  /** Bis zu dieser Entfernung stehen die Modelle; 0, solange sie nicht geladen sind. */
  set specialReach(m: number) { if (m !== this.specialReachM) { this.specialReachM = m; this.mergedDirty = true; } }
  private specialReachM = 0;
  /** Schattenwerfendes Licht (Sonne). Ohne Angabe zeichnet der Schattendurchgang alle sichtbaren Chunks. */
  shadowLight: THREE.DirectionalLight | null = null;
  private shadowArea(): THREE.Frustum | null {
    const l = this.shadowLight;
    if (!l) return null;
    l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.updateMatrices(l);
    return l.shadow.getFrustum();
  }
  private visibleSig = '';
  private updateVisible(px: number, pz: number) {
    this.lastX = px; this.lastZ = pz;
    const keys: string[] = [];
    const next = new Map<string, boolean>(), ranks = new Map<string, number>(), area = this.shadowArea();
    for (const [ck, c] of this.chunks) {
      const dx = Math.max(c.ox - px, 0, px - (c.ox + CHUNK_SIZE)), dz = Math.max(c.oz - pz, 0, pz - (c.oz + CHUNK_SIZE));
      const d = Math.hypot(dx, dz);
      if (!c.wild && d >= VISIBLE_REACH) continue;
      const full = c.wild || d < DETAIL_REACH;
      next.set(ck, full);
      const rank = (!area || area.intersectsBox(c.casterBox) ? SHADOW_BIT : 0) | (!this.view || this.view.intersectsBox(c.viewBox) ? VIEW_BIT : 0);
      ranks.set(ck, rank);
      keys.push(ck + (full ? '+' : '-') + rank);
      c.lens.visible = full; // Ampellinsen gehören zu den Kleinteilen
    }
    keys.sort();
    keys.push(Math.round(px / TREE_LOD_STEP) + ',' + Math.round(pz / TREE_LOD_STEP)); // Baum-Detailstufe folgt dem Spieler
    const sig = keys.join(';');
    if (sig === this.visibleSig) return;
    this.visibleSig = sig;
    this.visibleKeys = next;
    this.ranks = ranks;
    this.mergedDirty = true;
  }
  private rebuildMerged() {
    this.mergedDirty = false;
    const picks = new Map<THREE.InstancedMesh, number[]>(); // Teilauswahl der Instanzen (Baum-Detailstufen)
    const groups = new Map<string, THREE.InstancedMesh[]>(), shadowCounts = new Map<string, number>(), drawCounts = new Map<string, number>();
    // Schattenwerfende Meshes: Chunks im Schattenbereich zuerst, dann die im Blick, dann der Rest. Der Schattendurchgang zeichnet den
    // ersten Teil, der Hauptdurchgang die ersten beiden (beides ist ein Anfangsstück desselben Puffers, also kein zusätzlicher Zeichenaufruf).
    // Meshes ohne Schatten zeichnet nur der Hauptdurchgang: dort zuerst die Chunks im Blick, Chunks nur im Schattenbereich fallen weg.
    const code = (key: string) => this.ranks.get(key) ?? 0;
    const ordered = [...this.chunks].sort((a, b) => castOrder(code(a[0])) - castOrder(code(b[0])));
    const chunkOf = new Map<THREE.InstancedMesh, string>(), special: Special[] = [];
    /** Steht statt dieser Instanz schon das feine Modell? */
    const modelStands = (m: THREE.InstancedMesh, i: number) => {
      const own = m.userData.model as Float32Array | undefined;
      return !!own && own[i * 3 + 2] > 0 && (own[i * 3] - this.lastX) ** 2 + (own[i * 3 + 1] - this.lastZ) ** 2 < Math.min(this.treeReach, own[i * 3 + 2]) ** 2;
    };
    for (const [ck, c] of ordered) {
      const full = this.visibleKeys.get(ck);
      if (full === undefined) continue; // jenseits der Nebelgrenze: nicht zeichnen
      const here = c.specials.map((s) => Math.hypot(s.x - this.lastX, s.z - this.lastZ) < this.specialReachM * specialShare(s.model)), some = here.includes(true);
      if (some) special.push(...c.specials.filter((_, i) => here[i]));
      for (const m of c.meshes) {
        if (m === c.lens || m.count === 0 || (!full && m.userData.detail)) continue;
        if (m.userData.lod !== undefined) { // Detailstufe von Bäumen und Naturformen je Instanz nach Abstand zum Spieler
          const a = m.instanceMatrix.array as Float32Array, want = m.userData.lod === 0, r2 = this.treeReach * this.treeReach, sizes = m.userData.sizes as Float32Array | undefined, idx: number[] = [];
          const reach = m.userData.round ? cylReach : nearReach;
          for (let i = 0; i < m.count; i++) {
            const d2 = (a[i * 16 + 12] - this.lastX) ** 2 + (a[i * 16 + 14] - this.lastZ) ** 2;
            const near = d2 < (sizes ? Math.min(r2, reach(sizes[i]) ** 2) : r2); // Kleines wechselt früher
            if (near === want && (!sizes || d2 < (sizes[i] * PROP_CULL) ** 2) && !modelStands(m, i)) idx.push(i);
          }
          if (!idx.length) continue;
          picks.set(m, idx);
        } else if (m.userData.sizes) { // winzige Kleinteile in der Ferne auslassen
          const a = m.instanceMatrix.array as Float32Array, sizes = m.userData.sizes as Float32Array, idx: number[] = [];
          for (let i = 0; i < m.count; i++) {
            if ((a[i * 16 + 12] - this.lastX) ** 2 + (a[i * 16 + 14] - this.lastZ) ** 2 >= (sizes[i] * PROP_CULL) ** 2) continue;
            if (!modelStands(m, i)) idx.push(i);
          }
          if (!idx.length) continue;
          if (idx.length < m.count) picks.set(m, idx);
        }
        const own = some && m.userData.special as number[] | undefined;
        if (own) { // Sondergebäude, deren Modell steht
          const idx = (picks.get(m) ?? own.map((_, i) => i)).filter((i) => i < m.count && !here[own[i]]);
          if (!idx.length) { picks.delete(m); continue; }
          picks.set(m, idx);
        }
        const key = (m.geometry.getAttribute('aRect') ? 'label' : m.geometry.uuid) + '|' + (m.material as THREE.Material).uuid + '|' + (m.userData.casts ? 1 : 0);
        const l = groups.get(key);
        if (l) l.push(m); else groups.set(key, [m]);
        chunkOf.set(m, ck);
      }
    }
    if (special.length !== this.nearSpecials.length || special.some((s, i) => s !== this.nearSpecials[i])) this.nearSpecials = special;
    for (const [key, list] of groups) {
      const casts = !!list[0].userData.casts, order = (m: THREE.InstancedMesh) => (casts ? castOrder : viewOrder)(code(chunkOf.get(m)!));
      if (!casts) list.sort((a, b) => order(a) - order(b)); // stabil: innerhalb gleicher Stufe bleibt die Reihenfolge
      let shadowN = 0, drawN = 0;
      for (const m of list) {
        const n = picks.get(m)?.length ?? m.count, o = order(m);
        if (casts && o === 0) shadowN += n;
        if (o < 2) drawN += n;
      }
      shadowCounts.set(key, shadowN); drawCounts.set(key, drawN);
    }
    for (const [key, mesh] of this.merged) {
      if (groups.has(key)) continue;
      this.scene.remove(mesh);
      mesh.dispose();
      if (mesh.userData.ownGeo) mesh.geometry.dispose();
      this.merged.delete(key);
    }
    for (const [key, list] of groups) {
      let total = 0, colored = false;
      for (const m of list) { total += picks.get(m)?.length ?? m.count; if (m.instanceColor) colored = true; }
      const label = !!list[0].geometry.getAttribute('aRect');
      let mesh = this.merged.get(key);
      if (!mesh || mesh.userData.cap < total || (colored && !mesh.instanceColor)) {
        if (mesh) { this.scene.remove(mesh); mesh.dispose(); if (mesh.userData.ownGeo) mesh.geometry.dispose(); }
        const cap = Math.ceil(total * 1.4) + 16;
        let geo = list[0].geometry;
        if (label) {
          geo = geo.clone();
          geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4));
        }
        mesh = new THREE.InstancedMesh(geo, list[0].material, cap);
        mesh.castShadow = !!list[0].userData.casts;
        mesh.receiveShadow = true;
        mesh.userData.cap = cap; mesh.userData.ownGeo = label;
        if (mesh.castShadow) limitShadowInstances(mesh);
        mesh.frustumCulled = false; // Mittelpunkt/Radius über alle Chunks ändern sich laufend; die Chunks selbst liegen ohnehin im Sichtbereich
        this.scene.add(mesh);
        this.merged.set(key, mesh);
      }
      mesh.count = drawCounts.get(key) ?? 0;
      mesh.userData.shadowCount = shadowCounts.get(key) ?? 0;
      const mat = mesh.instanceMatrix.array as Float32Array;
      const colArr = colored ? (mesh.instanceColor ?? (mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.userData.cap * 3).fill(1), 3))).array as Float32Array : null;
      const rect = label ? (mesh.geometry.getAttribute('aRect') as THREE.InstancedBufferAttribute) : null;
      let o = 0;
      const dm = new Dirty(mat), dc = colArr && new Dirty(colArr), dr = rect && new Dirty(rect.array as Float32Array);
      for (const m of list) {
        const idx = picks.get(m), n = idx?.length ?? m.count, src = m.instanceMatrix.array as Float32Array, sc = m.instanceColor?.array as Float32Array | undefined;
        if (idx) for (let k = 0; k < n; k++) { dm.put(src, idx[k] * 16, 16, (o + k) * 16); if (dc) dc.put(sc ?? WHITE, sc ? idx[k] * 3 : 0, 3, (o + k) * 3); }
        else {
          dm.put(src, 0, n * 16, o * 16);
          if (dc) { if (sc) dc.put(sc, 0, n * 3, o * 3); else for (let k = 0; k < n; k++) dc.put(WHITE, 0, 3, (o + k) * 3); }
          if (dr) dr.put(m.geometry.getAttribute('aRect').array as Float32Array, 0, n * 4, o * 4);
        }
        o += n;
      }
      dm.send(mesh.instanceMatrix);
      if (dc) dc.send(mesh.instanceColor!);
      if (dr) dr.send(rect!);
    }
  }

  /** Gesetzt, sobald die Hauptstadt geladen ist (`bonn/gate.ts`). */
  bonn: BonnSource | null = null;

  /** Erzeugte, noch nicht gebaute Daten des nächsten Chunks (im laufenden Spiel zwei Bilder je Chunk: erst Daten, dann Meshes). */
  private drafted: ChunkData | null = null;

  /** Chunks aus dem Hintergrund (`chunkFeed.ts`); fehlt im Startaufbau und in Browsertests mit `?manual`, dann rechnet der Manager selbst. */
  feed: ChunkFeed | null = null;
  /** Höchstens einen fertigen Chunk aufstellen, die nächsten bestellen. False: selbst rechnen (kein Worker, oder der Spieler steht gleich darauf). */
  private placeFromFeed(todo: readonly [number, number][], px: number, pz: number): boolean {
    if (!this.feed || !todo.length) return false;
    for (const [cx, cz] of todo.slice(0, 3)) {
      const d = this.feed.take('all', cx, cz);
      if (d) { this.place(adoptChunk(d)); return true; }
      if (d === undefined || Math.hypot(Math.max(cx * CHUNK_SIZE - px, 0, px - (cx + 1) * CHUNK_SIZE), Math.max(cz * CHUNK_SIZE - pz, 0, pz - (cz + 1) * CHUNK_SIZE)) < FEED_GAP) return false;
    }
    return true;
  }
  private place(d: ChunkData) {
    const c = buildChunk(d);
    c.ox = d.cx * CHUNK_SIZE; c.oz = d.cz * CHUNK_SIZE;
    this.gridAdd(c.colliders);
    this.colorLenses(c);
    this.scene.add(c.group);
    this.chunks.set(d.cx + ',' + d.cz, c); // vereint wird erst, wenn er in Sicht ist (`updateVisible`)
  }

  update(px: number, pz: number, maxBuildsPerFrame = 1) {
    const ccx = Math.floor(px / CHUNK_SIZE);
    const ccz = Math.floor(pz / CHUNK_SIZE);
    const wanted = new Set<string>();
    const todo: [number, number][] = [], before = this.chunks.size;
    let fromBonn = false; // je Bild höchstens eine Kachel
    // Nahbereich voll; dahinter nur Wildnis-Chunks (günstig), damit das Gelände weiter sichtbar ist
    const far = this.radius + 1;
    for (let dx = -far; dx <= far; dx++) {
      for (let dz = -far; dz <= far; dz++) {
        if ((Math.abs(dx) > this.radius || Math.abs(dz) > this.radius) && isCityChunk(ccx + dx, ccz + dz)) continue;
        const key = (ccx + dx) + ',' + (ccz + dz);
        if (isBonnChunk(ccx + dx, ccz + dz)) { // Kachel der Hauptstadt: nur Bäume und Möbel, sobald sie steht
          if (Math.abs(dx) > this.radius || Math.abs(dz) > this.radius) continue;
          wanted.add(key); const d = this.chunks.has(key) || (maxBuildsPerFrame === 1 && fromBonn) ? null : this.bonn?.take(ccx + dx, ccz + dz); if (d) { this.place(d); fromBonn = true; } continue;
        }
        wanted.add(key);
        if (!this.chunks.has(key) && terrainKnown(ccx + dx, ccz + dz) && (isCityChunk(ccx + dx, ccz + dz) ? cityReady() : wildReady())) todo.push([ccx + dx, ccz + dz]); // Wildnis erst, wenn `wild.ts` da ist
      }
    }
    for (const [key] of this.chunks) if (!wanted.has(key)) this.dropChunk(key);
    todo.sort((a, b) => Math.hypot(a[0] + 0.5 - px / CHUNK_SIZE, a[1] + 0.5 - pz / CHUNK_SIZE) - Math.hypot(b[0] + 0.5 - px / CHUNK_SIZE, b[1] + 0.5 - pz / CHUNK_SIZE));
    if (maxBuildsPerFrame > 1 || !this.placeFromFeed(todo, px, pz)) todo.slice(0, maxBuildsPerFrame).forEach(([cx, cz]) => {
      const ready = this.drafted?.cx === cx && this.drafted.cz === cz ? this.drafted : null;
      if (!ready && maxBuildsPerFrame === 1) { this.drafted = generateChunk(cx, cz); return; }
      this.drafted = null;
      this.place(ready ?? generateChunk(cx, cz));
    });
    this.lastX = px; this.lastZ = pz;
    this.settling = maxBuildsPerFrame === 1 && this.chunks.size > before && this.settled++ < SETTLE;
    if (this.settling) return; // Aufstellen und Vereinen nie im selben Bild; drei neue Chunks kosten so einen Neuaufbau statt dreier
    this.settled = 0;
    this.updateVisible(px, pz);
    if (this.mergedDirty) this.rebuildMerged();
  }

  /**
   * Zerbrechliches Straßenmöbel (Hydrant, Mülleimer, Briefkasten) im Kreis um (x, z) wird weggeschleudert: Collider erlischt,
   * die Quader verschwinden. Liefert Trümmerdaten (Position, Höhe, Farbe) für die Animation.
   */
  smashProps(x: number, z: number, reach: number, power = 99): Smashed[] {
    const out: Smashed[] = [];
    for (const c of this.chunksNear(x, z, reach + 4)) {
      if (power >= POLE_POWER) { // Laternen und Ampeln kippen erst bei hartem Aufprall um
        for (const o of c.colliders) {
          if (!o.pole || o.r < 0 || Math.hypot(o.x - x, o.z - z) > reach + o.r) continue;
          const zero = new THREE.Matrix4().makeScale(0, 0, 0), mtx = new THREE.Matrix4(), p = new THREE.Vector3();
          const saved: { m: THREE.InstancedMesh; idx: number; mat: THREE.Matrix4 }[] = [], r0 = o.r;
          const model: Smashed['model'] = [];
          for (const m of c.meshes) {
            if (m.userData.pole !== o.pole.kind) continue;
            const ids = m.userData.ids as number[] | undefined, first = ids ? ids.indexOf(o.pole.i) : o.pole.i; if (first < 0) continue; // Laterne anderer Bauform
            if (m.userData.lod === 0) { m.getMatrixAt(first, mtx); if (Math.abs(mtx.determinant()) > 0.5) model.push({ geo: m.geometry, mat: m.material as THREE.Material, ry: Math.atan2(mtx.elements[8], mtx.elements[10]) }); }
            const stride = (m.userData.stride as number | undefined) ?? 1, mine = ids ? ids.flatMap((v, k) => (v === o.pole!.i ? [k] : [])) : Array.from({ length: stride }, (_, k) => first * stride + k);
            for (const idx of mine) { m.getMatrixAt(idx, mtx); saved.push({ m, idx, mat: mtx.clone() }); p.setFromMatrixPosition(mtx); m.setMatrixAt(idx, zero.clone().setPosition(p)); }
            m.instanceMatrix.needsUpdate = true;
          }
          o.r = -1e3;
          this.mergedDirty = true;
          const restore = () => { for (const s of saved) { s.m.setMatrixAt(s.idx, s.mat); s.m.instanceMatrix.needsUpdate = true; } o.r = r0; this.mergedDirty = true; };
          out.push({ x: o.x, z: o.z, h: o.h, color: o.pole.kind === 'lamp' ? 0x6a7077 : 0x2d3238, pole: o.pole.kind, model, restore });
        }
      }
      let pm: THREE.InstancedMesh | undefined;
      for (const o of c.colliders) {
        if (!o.br || o.r < 0 || Math.hypot(o.x - x, o.z - z) > reach + o.r) continue;
        pm ??= c.meshes.find((m) => m.userData.props);
        if (!pm) continue;
        const slots = pm.userData.slots as Slot[];
        const mtx = new THREE.Matrix4(), p = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
        let color = 0xcccccc;
        const col = new THREE.Color(), whole = new THREE.Group(), base = new THREE.Vector3(o.x, 0, o.z);
        /** Instanz `k` als eigenes Mesh in den Bauraum des umfallenden Möbels übernehmen. */
        const take = (sm: THREE.InstancedMesh, k: number) => {
          const rect = sm.geometry.getAttribute('aRect') as THREE.InstancedBufferAttribute | undefined;
          let geo = sm.geometry;
          if (rect) { geo = geo.clone(); geo.setAttribute('aRect', new THREE.InstancedBufferAttribute((rect.array as Float32Array).slice(k * 4, k * 4 + 4), 4)); }
          const one = new THREE.InstancedMesh(geo, sm.material, 1);
          sm.getMatrixAt(k, mtx); p.setFromMatrixPosition(mtx).sub(base); one.setMatrixAt(0, mtx.clone().setPosition(p));
          if (sm.instanceColor) { sm.getColorAt(k, col); one.setColorAt(0, col); }
          one.userData.label = !!rect; one.frustumCulled = false; one.receiveShadow = true; one.castShadow = !rect;
          whole.add(one);
        };
        for (let i = o.br[0]; i < o.br[1]; i++) {
          const [first, k0] = slots[i][0];
          if (i === o.br[0] && first.instanceColor) { first.getColorAt(k0, col); color = col.getHex(); }
          for (const [sm, k] of slots[i]) {
            if (sm.userData.furniture) take(sm, k);
            sm.getMatrixAt(k, mtx); p.setFromMatrixPosition(mtx); sm.setMatrixAt(k, zero.clone().setPosition(p));
            sm.instanceMatrix.needsUpdate = true;
          }
        }
        if (o.bg) { // Leuchtflächen des Möbels (Vitrine) gehen mit
          const gm = c.meshes.find((m) => m.userData.glows);
          if (gm) { for (let k = o.bg[0]; k < o.bg[1]; k++) { gm.getMatrixAt(k, mtx); p.setFromMatrixPosition(mtx); gm.setMatrixAt(k, zero.clone().setPosition(p)); } gm.instanceMatrix.needsUpdate = true; }
        }
        if (o.sign !== undefined) { // Beschriftungen des Schildermasts verschwinden mit
          for (const m of c.meshes) {
            const ids = m.userData.signs as number[] | undefined;
            if (!ids) continue;
            ids.forEach((id, k) => { if (id === o.sign) { take(m, k); m.getMatrixAt(k, mtx); p.setFromMatrixPosition(mtx); m.setMatrixAt(k, zero.clone().setPosition(p)); m.instanceMatrix.needsUpdate = true; } });
          }
        }
        const solid = whole.children.some((m) => !m.userData.label); // Tafeln allein (Mast ohne feines Modell) hängen sonst in der Luft
        out.push({ x: o.x, z: o.z, h: o.h, color, ...(o.soft && { soft: o.soft }), ...(o.plate && { plate: o.plate }), ...(solid && { whole }) });
        const [b0, b1] = o.br;
        if (o.bench) c.seats = c.seats.filter((a) => Math.hypot(a.x - o.x, a.z - o.z) > 1.1); // zerstörte Bank: keine Sitzplätze mehr
        for (const q of c.colliders) if (q.br && q.br[0] === b0 && q.br[1] === b1) q.r = -1e3; // erloschen (der Kollisionsraster überspringt negative Radien); alle Pfosten des Zaunfelds
        this.mergedDirty = true;
      }
    }
    if (power >= POLE_POWER) for (const o of this.extraColliders) { // Straßenbahn-Signalmasten: wie Laternen und Ampeln
      if (!o.fell || o.r < 0 || Math.hypot(o.x - x, o.z - z) > reach + o.r) continue;
      const r0 = o.r, back = o.fell();
      o.r = -1e3;
      const mast = o.h > 4; // Signalmast kippt um, Haltestellen-Ausstattung zerfällt
      out.push({ x: o.x, z: o.z, h: o.h, color: mast ? 0x2d3238 : 0x5a6470, ...(mast && { pole: 'signal' as const }), restore: () => { back(); o.r = r0; } });
    }
    return out;
  }

  /** Liefert den Verschiebungsvektor, der einen Kreis (Fahrzeug) aus allen Gebäuden schiebt, oder null. */
  pushOutCircle(x: number, z: number, radius: number, y?: number, soft?: Set<Collider>, ghost = false): { x: number; z: number } | null {
    let px = 0, pz = 0, hit = false;
    for (const c of this.chunksNear(x, z, radius + 70)) {
      for (const b of c.boxes) {
        const hx = b.w / 2, hz = b.d / 2;
        const cx = x + px, cz = z + pz;
        if (Math.abs(cx - b.x) > hx + radius || Math.abs(cz - b.z) > hz + radius) continue;
        const nx = Math.max(b.x - hx, Math.min(cx, b.x + hx));
        const nz = Math.max(b.z - hz, Math.min(cz, b.z + hz));
        const dx = cx - nx, dz = cz - nz;
        const dist = Math.hypot(dx, dz);
        if (dist >= radius) continue;
        hit = true;
        if (dist === 0) {
          const ox = hx - Math.abs(cx - b.x), oz = hz - Math.abs(cz - b.z);
          if (ox < oz) px += (cx >= b.x ? 1 : -1) * (ox + radius);
          else pz += (cz >= b.z ? 1 : -1) * (oz + radius);
        } else {
          px += (dx / dist) * (radius - dist);
          pz += (dz / dist) * (radius - dist);
        }
      }
    }
    if (this.bonn && x < BONN_EAST) { const p = this.bonn.push(x + px, z + pz, radius, y); if (p) { px += p.x; pz += p.z; hit = true; } }
    if (!ghost) { // `ghost`: festgefahrener KI-Wagen fährt kurz durch kleine Hindernisse (Gebäude bleiben fest)
      for (const o of this.collidersAround(x, z, radius + 3)) {
        if (y !== undefined && (y < (o.y ?? SIDEWALK_H) - 2.5 || y > (o.y ?? SIDEWALK_H) + o.h + (x < BONN_EAST ? 0 : 1))) continue; // in Bonn genau: Zäune reichen bis dicht unter die Brücken
        const cx = x + px, cz = z + pz;
        const dx = cx - o.x, dz = cz - o.z;
        const min = radius + o.r;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const dist = Math.hypot(dx, dz);
        if (dist >= min) continue;
        if (soft && o.soft) { soft.add(o); continue; } // Fahrzeug fährt hindurch, das Teil wird umgeworfen (damageWiring)
        hit = true;
        if (dist < 1e-6) { px += min; continue; }
        px += (dx / dist) * (min - dist);
        pz += (dz / dist) * (min - dist);
      }
    }
    if (y !== undefined) { // massive Rampen von Überführungen, Stegen und Parkhäusern
      const p = rampPush(x + px, z + pz, y, radius) ?? deckRampPush(x + px, z + pz, y, radius);
      if (p) { px += p.x; pz += p.z; hit = true; }
    }
    return hit ? { x: px, z: pz } : null;
  }

  /** Schiebt einen Kreis (Spieler) aus allen Gebäuden heraus. */
  resolveCollisions(pos: THREE.Vector3, radius: number) {
    for (const c of this.chunksNear(pos.x, pos.z, radius + 70)) {
      for (const b of c.boxes) {
        const hx = b.w / 2, hz = b.d / 2;
        if (Math.abs(pos.x - b.x) > hx + radius || Math.abs(pos.z - b.z) > hz + radius) continue;
        if (pos.y > (b.y ?? SIDEWALK_H) + b.h) continue;
        const nx = Math.max(b.x - hx, Math.min(pos.x, b.x + hx));
        const nz = Math.max(b.z - hz, Math.min(pos.z, b.z + hz));
        const dx = pos.x - nx, dz = pos.z - nz;
        const dist = Math.hypot(dx, dz);
        if (dist >= radius) continue;
        if (dist === 0) {
          // Mittelpunkt liegt im Gebäude: zur nächsten Kante schieben
          const ox = hx - Math.abs(pos.x - b.x), oz = hz - Math.abs(pos.z - b.z);
          if (ox < oz) pos.x += (pos.x >= b.x ? 1 : -1) * (ox + radius);
          else pos.z += (pos.z >= b.z ? 1 : -1) * (oz + radius);
        } else {
          pos.x += (dx / dist) * (radius - dist);
          pos.z += (dz / dist) * (radius - dist);
        }
      }
    }
    if (this.bonn && pos.x < BONN_EAST) { const p = this.bonn.push(pos.x, pos.z, radius, pos.y); if (p) { pos.x += p.x; pos.z += p.z; } }
    for (const o of this.collidersAround(pos.x, pos.z, radius + 3)) { // Masten, Baumstämme, Hydranten, Mülleimer
      if (pos.y > (o.y ?? SIDEWALK_H) + o.h || pos.y < (o.y ?? SIDEWALK_H) - 2.5) continue; // über dem Hindernis oder weit darunter (unter der Brücke)
      const dx = pos.x - o.x, dz = pos.z - o.z, min = radius + o.r;
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const dist = Math.hypot(dx, dz);
      if (dist >= min) continue;
      if (dist < 1e-6) { pos.x += min; continue; }
      pos.x += (dx / dist) * (min - dist);
      pos.z += (dz / dist) * (min - dist);
    }
    const p = rampPush(pos.x, pos.z, pos.y, radius) ?? deckRampPush(pos.x, pos.z, pos.y, radius);
    if (p) { pos.x += p.x; pos.z += p.z; }
  }

  /**
   * Trifft ein Punkt (x, y, z) mit Radius r einen festen Körper (Gebäude, Hochhausaufbau, Mast, Baum, Zaun)?
   * Berücksichtigt die Höhe, damit man über Dächern fliegen kann.
   */
  solidAt(x: number, y: number, z: number, r: number): boolean {
    if (this.bonn && x < BONN_EAST && this.bonn.hit(x, y, z, r)) return true;
    for (const o of this.collidersAround(x, z, r + 3)) {
      if (Math.abs(x - o.x) > o.r + r || Math.abs(z - o.z) > o.r + r) continue;
      const y0 = o.y ?? SIDEWALK_H;
      if (y >= y0 - r && y <= y0 + o.h + r && Math.hypot(x - o.x, z - o.z) < o.r + r) return true;
    }
    for (const c of this.chunksNear(x, z, r + 70)) {
      for (const b of c.boxes) {
        if (Math.abs(x - b.x) > b.w / 2 + r || Math.abs(z - b.z) > b.d / 2 + r) continue;
        const y0 = b.y ?? SIDEWALK_H;
        if (y >= y0 - r && y <= y0 + b.h + r) return true;
      }
      for (const b of c.towers) {
        if (Math.abs(x - b.x) > b.w / 2 + r || Math.abs(z - b.z) > b.d / 2 + r) continue;
        if (y >= b.y - r && y <= b.y + b.h + r) return true;
      }
    }
    return false;
  }

  /** Alle geladenen runden Hindernisse im Umkreis r (für die Trefferkörper-Anzeige). */
  collidersNear(x: number, z: number, r: number) {
    const out: Collider[] = [];
    for (const o of this.collidersAround(x, z, r)) if (Math.hypot(o.x - x, o.z - z) < r) out.push(o);
    return out;
  }

  /** Alle geladenen Gebäudequader im Umkreis r (für die Trefferkörper-Anzeige). */
  boxesNear(x: number, z: number, r: number) {
    const out: Box[] = [];
    for (const c of this.chunks.values()) for (const b of c.boxes) if (Math.hypot(b.x - x, b.z - z) < r + Math.max(b.w, b.d)) out.push(b);
    return out;
  }

  /**
   * Strahl gegen Gebäude, Stufentürme und runde Hindernisse. Gibt den kleinsten Abstand t (<= maxT) und die Art zurück.
   * Der Boden (y = 0) wird nicht geprüft.
   */
  /** Mit `wall` steht bei einer Hauswand der getroffene Quader dabei (Ausrichtung eines Einschusslochs). */
  rayHit(r: Ray, maxT: number, only?: 'building'): RayHit | null {
    let best: RayHit | null = null;
    const upd = (t: number | null, kind: 'building' | 'prop', wall?: RayHit['wall']) => { if (t !== null && (!best || t < best.t)) best = { t, kind, wall }; };
    // Grobe Vorauswahl: Strahlsegment gegen Kreis um das Objekt
    const ex = r.ox + r.dx * maxT, ez = r.oz + r.dz * maxT;
    const segNear = (x: number, z: number, rad: number) => {
      const sx = ex - r.ox, sz = ez - r.oz, l2 = sx * sx + sz * sz || 1;
      const k = Math.max(0, Math.min(1, ((x - r.ox) * sx + (z - r.oz) * sz) / l2));
      return Math.hypot(r.ox + sx * k - x, r.oz + sz * k - z) <= rad;
    };
    if (this.bonn && r.ox < BONN_EAST) upd(this.bonn.ray(r, maxT), 'building');
    for (const c of this.chunks.values()) {
      for (const b of c.boxes) {
        if (!segNear(b.x, b.z, Math.hypot(b.w, b.d) / 2)) continue;
        upd(rayAabb(r, b.x - b.w / 2, b.y ?? SIDEWALK_H, b.z - b.d / 2, b.x + b.w / 2, (b.y ?? SIDEWALK_H) + b.h, b.z + b.d / 2, best ? (best as { t: number }).t : maxT), 'building', b);
      }
      for (const t of c.towers) {
        if (!segNear(t.x, t.z, Math.hypot(t.w, t.d) / 2)) continue;
        upd(rayAabb(r, t.x - t.w / 2, t.y, t.z - t.d / 2, t.x + t.w / 2, t.y + t.h, t.z + t.d / 2, best ? (best as { t: number }).t : maxT), 'building', t);
      }
      if (only === 'building') continue; // Sichtlinie: Laternen und Bäume zählen nicht
      for (const o of c.colliders) {
        if (!segNear(o.x, o.z, o.r + 0.1)) continue;
        upd(rayCylinder(r, o.x, o.z, o.r, o.y ?? SIDEWALK_H, (o.y ?? SIDEWALK_H) + o.h, best ? (best as { t: number }).t : maxT), 'prop');
      }
    }
    return best;
  }
}
