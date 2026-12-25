import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PropShape } from './city';
import { carModel } from '../vehicles/carData';
import { repeated } from '../binFile';

/**
 * Einheitsformen für Straßenmöbel: Grundfläche 1 × 1 (x, z um 0), Höhe 0..1. Die Instanzmatrix skaliert auf w, h, d,
 * genau wie beim Quader. Alle Teile ohne Index, damit sie sich zusammenfassen lassen.
 */
const flat = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.deleteAttribute('uv'); return n; };
/** Dreiecke ohne Fläche entfernen (Drehkörper mit Radius 0 erzeugen an der Spitze je Segment eines). */
function solid(g: THREE.BufferGeometry) {
  const p = g.attributes.position, keep: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-12) keep.push(i, i + 1, i + 2);
  }
  for (const n of Object.keys(g.attributes)) g.setAttribute(n, new THREE.Float32BufferAttribute(keep.flatMap((i) => [0, 1, 2].map((k) => g.attributes[n].getComponent(i, k))), 3));
  return g;
}
const lathe = (pts: [number, number][], seg = 10) => solid(flat(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)));

/** Hydrant: Fußflansch, Säule, Ring, gewölbte Kappe und zwei seitliche Anschlüsse. */
function hydrant() {
  const body = lathe([[0.5, 0], [0.5, 0.07], [0.33, 0.1], [0.33, 0.7], [0.42, 0.74], [0.3, 0.84], [0, 1.0]], 6);
  const nozzle = flat(new THREE.CylinderGeometry(0.11, 0.11, 0.9, 6, 1, true).rotateZ(Math.PI / 2).translate(0, 0.55, 0));
  const front = flat(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 6).rotateX(Math.PI / 2).translate(0, 0.5, 0.3));
  return mergeGeometries([body, nozzle, front])!;
}

/** Leitkegel: quadratischer Fuß, Kegel mit abgerundeter Spitze. */
function cone() {
  const base = flat(new THREE.BoxGeometry(1, 0.08, 1).translate(0, 0.04, 0));
  const c = lathe([[0.36, 0.08], [0.07, 0.97], [0, 1.0]], 8);
  return mergeGeometries([base, c])!;
}

/**
 * Pflanzen, Felsen, Dünen, Obst und Blumen aus Blender (`scripts/blender/natur.py`): Modellnamen je Form. Mehrere Fassungen
 * wechseln nach der Lage des Props ab. Jede hat eine grobe Fernfassung (`<Name>-fern`).
 */
export type NatureShape = 'rock' | 'cactus' | 'palm' | 'fronds' | 'bush' | 'dune' | 'fruit' | 'flowers';
export const NATURE: Record<NatureShape, readonly string[]> = {
  rock: ['Fels-1', 'Fels-2', 'Fels-3'], cactus: ['Kaktus-1', 'Kaktus-2'], palm: ['Palme'], fronds: ['Wedel'], bush: ['Busch'], dune: ['Duene'], fruit: ['Obst'], flowers: ['Blumen'],
};
export const isNature = (s: PropShape | 'box'): s is NatureShape => s in NATURE;
/** Geteilte Einheitsgeometrie (nie verändern oder freigeben). */
export const natureGeometry = (model: string, far: boolean) => carModel(far ? `${model}-fern` : model)!.parts[0].g;

/**
 * Straßenmöbel, Laternen und Ampeln aus Blender (`scripts/blender/moebel.py`) in echten Maßen, Fuß bei y = 0, Vorderseite nach +z:
 * Teile je Farbe zu einer Geometrie mit Vertexfarben zusammengefasst (geteilt, nie verändern oder freigeben).
 */
/** Spielgeräte und Parkmöbel (`scripts/blender/park.py`, gesetzt in `playground.ts`, `parkDesign.ts`, `hub.ts`, `civic.ts`). */
export type ParkModel = 'Spielturm' | 'Schaukel' | 'Wippe' | 'Sandkasten' | 'Tor' | 'Basketballkorb' | 'Brunnen' | 'Brunnen-gross' | 'Teich' | 'Seerose' | 'Schilf' | 'Ente' | 'Steg' | 'Spielsand' | 'Brunnenplatz' | 'Beet' | 'Rundbeet' | 'Pergola' | 'Mittelkreis';
/** Raststätte (`scripts/blender/raststaette.py`, gesetzt in `restStop.ts`). */
export type RestModel = 'Rasthaus' | 'Tankdach' | 'Zapfsaeule-Rast' | 'Motelbau' | 'Picknicktisch' | 'Hofleuchte' | 'Rasthofmast';
/** Wochenmarkt (`scripts/blender/markt.py`, gesetzt in `addMarket` in `civic.ts`). */
export type MarketModel = 'Stand-Obst' | 'Stand-Gemuese' | 'Stand-Blumen' | 'Stand-Brot' | 'Stand-Dach' | 'Stand-Dach-Pult' | 'Marktportal' | 'Standuhr' | 'Marktkarre' | 'Steigen-1' | 'Steigen-2' | 'Fasstisch' | 'Imbisswagen';
/** Gehwege und Fahrbahnrand (`scripts/blender/gehweg.py`, gesetzt in `walkways.ts`, `roadMarks.ts`). */
export type WalkModel = 'Baumscheibe' | 'Baumgitter' | 'Kanaldeckel' | 'Strassenablauf' | 'Stadtplan' | 'Paketstation' | 'Altglas' | 'Ladesaeule' | 'Zeitungskasten' | 'E-Roller' | 'Schwengelpumpe' | 'Pollerkette' | 'Pflasterarbeiten' | 'Stadtrad' | 'Stadtrad-blau';
/** Autobahn aus Blender (`scripts/blender/autobahn.py`), aufgestellt in `highway.ts`. */
export type HighwayModel = 'Schutzwand' | 'Schutzwand-Ende' | 'Schutzplanke' | 'Planke-Ende-R' | 'Planke-Ende-L' | 'Schilderbruecke' | 'Leitpfosten' | 'Notrufsaeule';
/** Strand, Pier und Promenade aus Blender (`scripts/blender/strand.py`); `-Farbe` = weiße Teile, die `Furniture.tint` einfärbt. */
export type BeachModel = 'Strandschirm' | 'Strandschirm-Farbe' | 'Handtuch-Farbe' | 'Strandliege' | 'Volleyballnetz' | 'Rettungsturm' | 'Strandkiosk' | 'Kioskwand-Farbe' | 'Kioskmarkise' | 'Kioskmarkise-Farbe' | 'Kiosktisch' | 'Pierstueck' | 'Pierlaterne' | 'Laternenring' | 'Pierende' | 'Steg-Ruderboot' | 'Angelplatz' | 'Bohlenweg';
/** Stadttechnik (`scripts/blender/stadttechnik.py`): Abfall, Schildermasten, Bremsschwelle. */
export type TechModel = 'Muelleimer' | 'Muelleimer-alt' | 'Trennstation' | 'Muelltonnen' | 'Schildmast' | 'Strassenmast' | 'Strassenmast-alt' | 'Bremsschwelle';
/** Weitere Teile aus derselben Datei, die eigene Meshes bekommen (`chunkManager.ts`, `cameraMesh.ts`, `tramTrack.ts`, `refuse.ts`). */
export type FixtureModel = 'Laterne' | 'Laterne-zentrum' | 'Laterne-alt' | 'Ampelmast' | 'Ampelkopf' | 'Ampelarm' | 'Kameramast' | 'Kamerawand' | 'Kamerakopf' | 'Fahrleitung' | 'Tonne-Rumpf' | 'Tonne-Deckel' | 'Stunt-Rampe';
/** Bonner Straßenraum (`scripts/blender/bonn_strasse.py`, geladen über `src/bonn/strassenteile.ts`). */
export type BonnModel = 'Haltestellenmast' | 'Wartehalle' | 'Poller-Bonn' | 'Zeigermast';
export type StreetModel = BonnModel | MarketModel | WalkModel | TechModel | 'Bank' | 'Briefkasten' | 'Hydrant' | 'Litfass' | 'Verteiler' | 'Parkautomat' | 'Radbuegel' | 'Kuebel' | 'Haltestelle' | 'Wartehaus' | 'Vitrine' | 'Leitkegel' | ParkModel | RestModel | HighwayModel | BeachModel;
const street = new Map<string, THREE.BufferGeometry>();
export function streetGeometry(model: StreetModel | FixtureModel) {
  let g = street.get(model);
  if (!g) {
    g = mergeGeometries(carModel(model)!.parts.map((p) => {
      const c = p.g.clone(), n = c.attributes.position.count, rgb = new THREE.Color(p.mat as unknown as number).toArray();
      c.deleteAttribute('uv');
      c.setAttribute('color', new THREE.BufferAttribute(repeated(n, rgb), 3));
      return c;
    }))!;
    g.computeBoundingBox();
    street.set(model, g);
  }
  return g;
}

/** Zylinder im Einheitsmaß ohne Mittelpunkte in den Deckeln; die Fernfassung hat fünf Seiten und keinen Boden. */
function cylinder(n: number, floor: boolean) {
  const pos: number[] = [], nor: number[] = [];
  /** Ecke `k` in Höhe `y`; `cap` = Normale des Deckels (0: Mantel, rund schattiert). */
  const p = (k: number, y: number, cap = 0) => { const x = Math.sin((k / n) * Math.PI * 2), z = Math.cos((k / n) * Math.PI * 2); pos.push(x * 0.5, y, z * 0.5); nor.push(cap ? 0 : x, cap, cap ? 0 : z); };
  for (let k = 0; k < n; k++) { p(k, 0); p(k + 1, 0); p(k + 1, 1); p(k, 0); p(k + 1, 1); p(k, 1); }
  for (let k = 1; k < n - 1; k++) { p(0, 1, 1); p(k, 1, 1); p(k + 1, 1, 1); if (floor) { p(0, 0, -1); p(k + 1, 0, -1); p(k, 0, -1); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
export const cylFarGeo = cylinder(5, false);
/** Nur die Oberseite des Einheitswürfels: für alles, was flach am Boden liegt (Markierungen, Beläge, Deckel). */
export const topGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 1, 0);

export const PROP_SHAPES: Record<Exclude<PropShape, NatureShape>, THREE.BufferGeometry> = {
  cyl: cylinder(8, true),
  round: flat(new RoundedBoxGeometry(1, 1, 1, 1, 0.12).translate(0, 0.5, 0)),
  hydrant: hydrant(),
  cone: cone(),
  glass: flat(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
};

/** Glasscheiben (Wartehäuschen): leicht getönt, durchscheinend, glänzend. */
export const propGlassMat = new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.32, depthWrite: false, specular: 0x9ab0c0, shininess: 90 });

/**
 * Straßenlaterne: konischer Mast mit Sockel und geschwungenem Ausleger, der 1,6 m über die Fahrbahn reicht (in +x),
 * Leuchtenkopf als flacher Kasten. Fernfassung, nah steht `Laterne` aus Blender. Ursprung am Mastfuß; der Leuchtkörper (Glas) liegt bei LAMP_HEAD.
 */
export const LAMP_HEAD = { x: 1.55, y: 6.05 };
export const lampPostGeo = (() => {
  const mast = lathe([[0.12, 0], [0.07, 6.1]], 4); // steht erst ab rund 55 m: dort ist der Mast zwei Bildpunkte breit
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 5.8, 0), new THREE.Vector3(0.1, 6.35, 0), new THREE.Vector3(1.2, 6.3, 0));
  const arm = flat(new THREE.TubeGeometry(curve, 3, 0.05, 3));
  const head = flat(new THREE.BoxGeometry(0.75, 0.16, 0.34).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.15, 0));
  return mergeGeometries([mast, arm, head])!;
})();
/** Laterne der Altstadt (Fernfassung): gusseiserner Mast mit Ringen, Querarm mit Strebe, hängende Glocke; Leuchte an derselben Stelle wie LAMP_HEAD. */
export const oldLampPostGeo = (() => {
  const mast = lathe([[0.24, 0], [0.2, 0.5], [0.1, 0.75], [0.07, 5.9], [0.13, 6.5], [0, 6.8]], 6);
  const arm = flat(new THREE.BoxGeometry(LAMP_HEAD.x + 0.1, 0.07, 0.07).translate(LAMP_HEAD.x / 2, 6.45, 0));
  const strut = flat(new THREE.BoxGeometry(0.9, 0.05, 0.05).rotateZ(0.75).translate(0.36, 6.12, 0));
  const bell = lathe([[0.36, 0], [0.2, 0.22], [0, 0.36]], 6).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.07, 0);
  return mergeGeometries([mast, arm, strut, bell])!;
})();
/** Leuchtfläche unter dem Laternenkopf. */
export const lampGlowGeo = flat(new THREE.BoxGeometry(0.6, 0.05, 0.26).translate(LAMP_HEAD.x, LAMP_HEAD.y + 0.05, 0));

/** Weitere Bauformen von Laternen (`ChunkData.lamps[].form`), eingetragen vom nachgeladenen Gebiet, das sie aufstellt: Mast nah und fern, leuchtendes Glas, Lichtpunkte [x, y] mit Kegel. */
export interface LampKit { near: THREE.BufferGeometry; far: THREE.BufferGeometry; glow: THREE.BufferGeometry; cones: readonly (readonly [number, number])[] }
export const LAMP_KITS = new Map<string, LampKit>();

/** Lichtkegel unter dem Laternenkopf (offener Kegelstumpf bis zum Boden, Material `makeLampConeMaterial`). */
export const lampConeGeo = flat(new THREE.CylinderGeometry(0.2, 2.5, LAMP_HEAD.y, 14, 1, true).translate(LAMP_HEAD.x, LAMP_HEAD.y / 2, 0));

/** Ampelmast (Fernfassung) mit Sockel; Gehäuse sitzen am Mastkopf. */
export const signalMastGeo = (() => {
  const mast = lathe([[0.16, 0], [0.16, 0.4], [0.1, 0.48], [0.085, 4.6], [0, 4.7]], 6);
  const box = flat(new THREE.BoxGeometry(0.2, 0.32, 0.14).translate(0, 1.1, 0.12)); // Taster-Kasten für Fußgänger
  return mergeGeometries([mast, box])!;
})();

/**
 * Signalköpfe eines Ampelmasts, Fernfassung (Ursprung am Mastfuß, Blick zum Autofahrer nach +z, Fußgängerkopf nach -x): Gehäuse, Schuten über
 * den Linsen, Kontrastblende mit weißem Rand. Vertexfarben, damit ein Mesh reicht.
 */
export const signalHeadGeo = (() => {
  const pos: number[] = [], col: number[] = [], DARK = new THREE.Color(0x1c1f23), WHITE = new THREE.Color(0xe8e8e2);
  const quad = (p: number[][], c = DARK) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(c.r, c.g, c.b); } };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed(), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(DARK.r, DARK.g, DARK.b); }
  };
  box(0, 3.12, 0.05, 0.44, 1.3, 0.34); box(-0.05, 2.3, 0, 0.26, 0.72, 0.32);
  const board = (w: number, h: number, z: number, c: THREE.Color) => quad([[-w, 3.77 - h, z], [w, 3.77 - h, z], [w, 3.77 + h, z], [-w, 3.77 + h, z]], c);
  board(0.36, 0.79, -0.06, WHITE); board(0.31, 0.74, -0.05, DARK);
  quad([[0.36, 2.98, -0.07], [-0.36, 2.98, -0.07], [-0.36, 4.56, -0.07], [0.36, 4.56, -0.07]]); // Rückseite
  for (let k = 0; k < 3; k++) { // Schuten: Dach beidseitig, Wangen außen
    const y = 4.26 - k * 0.4, w = 0.17, a = 0.22, b = 0.44, l = 0.24;
    quad([[-w, y, b], [w, y, b], [w, y + 0.03, a], [-w, y + 0.03, a]]); quad([[-w, y + 0.03, a], [w, y + 0.03, a], [w, y, b], [-w, y, b]]);
    quad([[w, y - l, a], [w, y - l * 0.35, b], [w, y, b], [w, y, a]]); quad([[-w, y, a], [-w, y, b], [-w, y - l * 0.35, b], [-w, y - l, a]]);
  }
  for (let k = 0; k < 2; k++) { const y = 2.91 - k * 0.3, w = 0.13, a = -0.18, b = -0.32; quad([[b, y, -w], [b, y, w], [a, y + 0.02, w], [a, y + 0.02, -w]]); quad([[a, y + 0.02, -w], [a, y + 0.02, w], [b, y, w], [b, y, -w]]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
})();
/** Ausleger über der Fahrspur mit zweitem Signalkopf: Linsenmitte oben (Bauraum des Signalkopfs, y über dem Gehweg). */
export const ARM_HEAD = { x: -4.2, y: 5.55 };
/** Ausleger (Fernfassung): Mastaufsatz, Arm, Kopf. */
export const signalArmGeo = (() => {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(0x24282d);
  for (const [w, h, d, x, y, z] of [[0.13, 2.1, 0.13, 0, 5.6, 0], [4.4, 0.1, 0.1, -2.2, 6.25, 0], [0.74, 1.62, 0.02, ARM_HEAD.x, ARM_HEAD.y - 0.4, -0.05], [0.37, 1.2, 0.26, ARM_HEAD.x, ARM_HEAD.y - 0.4, 0.08]] as const) {
    const p = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed().getAttribute('position');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
})();
/** Runde Linse im Einheitsmaß (Vorderseite bei z = 0,5, Unterkante y = 0). */
export const signalLensGeo = flat(new THREE.CircleGeometry(0.5, 10).translate(0, 0.5, 0.5));
