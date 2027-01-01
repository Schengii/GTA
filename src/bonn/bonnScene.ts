/**
 * Hauptstadt Bonn im Spiel: bestellt die Kacheln rund um den Spieler im Hintergrund (`bonn.worker.ts`), stellt Boden, Häuser und Bauteile auf und
 * beantwortet Kollisionsfragen. Bäume, Laternen und Möbel gibt sie als Chunk-Daten an den `ChunkManager` weiter. Nachgeladen über `gate.ts`.
 */
import * as THREE from 'three';
import { CHUNK_SIZE } from '../world/dims';
import type { ChunkData } from '../world/city';
import type { Ray } from '../combat/hitbox';
import type { BonnBuilt } from './build';
import { deckAt } from './buildParts';
import { bonnMaterials, groundMat, markMat, partDepth, partMat, roofMat, setLight, wallMat } from './materials';
import { BonnFern, fernMuster } from './fern';
import { LANDMARKS, frame } from './landmarks';
import { MALE } from './mal';
import { FORMEN, TAGS } from './park';
import { hausMuster, HausScene } from './hausScene';
import { nightUniform } from '../render/daynight';
import { Rheinschiffe, rheinStrom } from './rhein';
import { Faehren } from './faehren';
import { Freileitungen, seilMat } from './strom';
import type { Geo } from './mesh';
import { BonnFassaden, loadFassaden } from './fassadenScene';
import type { Tuer } from './fassaden';
import { schilder, wohnungstueren } from './wohnungen';
import { SHOPS } from './format';
import { gestalt } from './laden';
import { SHOP_SIGNS } from './names';
import { BONN_ROOM } from '../gameplay/bonnShops';
import { loadBonnShops } from '../world/furnishing';
import { loadStrasse } from './strassenteile';
import { bonnBase, bonnDist, bonnTown, isBonnChunk, setBonnGround } from './region';
import { brandhaus } from './brand';
import { solidHit, solidPush, solidRay } from './solids';
import { carModel, loadModels } from '../vehicles/carData';
import type { Special } from '../world/specials';
import { SpecialScene } from '../world/specialScene';
import { Scheiben, klarMat } from './durchsicht';
import marktUrl from './markt.bin?url';
import schlossUrl from './schloss.bin?url';
import bundUrl from './bund.bin?url';
import aueUrl from './aue.bin?url';
import malUrl from './mal.bin?url';
import zollUrl from './zoll.bin?url';
import brueckenUrl from './bruecken.bin?url';
import aussenUrl from './aussen.bin?url';
import parkUrl from './park.bin?url';
import rheinUrl from './rhein.bin?url';
import halteUrl from './halte.bin?url';
import bushofUrl from './bushof.bin?url';
import ubahnUrl from './ubahn.bin?url';
import unterwegeUrl from './unterwege.bin?url';
import bahnsteigUrl from './bahnsteig.bin?url';
import grossUrl from './gross.bin?url';
import skylineUrl from './skyline.bin?url';
import innenstadtUrl from './innenstadt.bin?url';
import suedstadtUrl from './suedstadt.bin?url';
import bundesviertelUrl from './bundesviertel.bin?url';
import godesbergUrl from './godesberg.bin?url';
import beuelUrl from './beuel.bin?url';
import westUrl from './west.bin?url';
import siebengebirgeUrl from './siebengebirge.bin?url';
import stadionUrl from './stadion.bin?url';
import stegUrl from './steg.bin?url';
import stromUrl from './strom.bin?url';
import faehrenUrl from './faehren.bin?url';
import friesdorfUrl from './friesdorf.bin?url';

/** Modelldateien der Wahrzeichen; jede wird erst geladen, wenn eines davon in der Nähe steht. */
const FILES = { markt: marktUrl, schloss: schlossUrl, bund: bundUrl, aue: aueUrl, mal: malUrl, zoll: zollUrl, bruecken: brueckenUrl, aussen: aussenUrl, halte: halteUrl, bushof: bushofUrl, steg: stegUrl, strom: stromUrl, faehren: faehrenUrl, stadion: stadionUrl, gross: grossUrl, skyline: skylineUrl, innenstadt: innenstadtUrl, suedstadt: suedstadtUrl, bundesviertel: bundesviertelUrl, godesberg: godesbergUrl, beuel: beuelUrl, west: westUrl, siebengebirge: siebengebirgeUrl, ubahn: ubahnUrl, unterwege: unterwegeUrl, bahnsteig: bahnsteigUrl, park: parkUrl, rhein: rheinUrl, friesdorf: friesdorfUrl };

/** Wahrzeichen in einer Kachel: Modell, seine einfache Fassung und der Abstand, ab dem sie gilt. */
interface Sight { s: Special; file: keyof typeof FILES; reach: number; far: THREE.Mesh[]; /** Eins von vielen gleichen Stücken */ viele?: true; /** Nur am Tag (Picknick, Boote) */ tags?: boolean; /** Erscheint erst ab diesem Abstand (einfache Fassung für die Ferne) */ ab?: number }
interface Tile { cx: number; cz: number; sights: Sight[]; group: THREE.Group; built: BonnBuilt; given: boolean }
export interface TileWorker { postMessage(m: [string, number, number]): void; onmessage: ((e: MessageEvent) => void) | null; onerror: ((e: ErrorEvent) => void) | null }
const keyOf = (cx: number, cz: number) => `${cx},${cz}`;
/** So viele Kacheln je Seite stehen um den Spieler (der Nebel endet bei 340 m). */
const RING = 2;
/** Gleichzeitige Bestellungen. */
const OPEN = 3;

export function toGeometry(g: Geo): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attrs)) b.setAttribute(name, new THREE.BufferAttribute(a.array, a.size, a.normalized));
  b.setIndex(new THREE.BufferAttribute(g.index, 1)); b.computeBoundingSphere(); return b;
}

/** Je ein winziges Netz mit jedem Material, nur zum Vorbereiten der Shader. */
export function sampleMeshes(): THREE.Group {
  const g = new THREE.Group(), sizes: Record<string, number> = { position: 3, normal: 3, color: 3, aKind: 4, aMark: 2, aWall: 4, aLook: 4, aMore: 4, aRoof: 2, aSort: 4, aPart: 4, aUv: 2 };
  const b = new THREE.BufferGeometry(); for (const [n, s] of Object.entries(sizes)) b.setAttribute(n, new THREE.Float32BufferAttribute(new Array(3 * s).fill(0), s));
  // Kacheln haben Farben zu vier Bytes (`MeshOut`): Three.js wählt danach ein eigenes Programm, mit drei Werten wäre die Vorbereitung vergebens
  const kachel = b.clone(); kachel.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(0), 4));
  for (const m of [...bonnMaterials, klarMat]) { const q = new THREE.Mesh(m === klarMat ? b : kachel, m); q.receiveShadow = true; if (m === partMat) { q.castShadow = true; q.customDepthMaterial = partDepth; } g.add(q); } g.add(hausMuster(b), ...fernMuster(), new THREE.LineSegments(b, seilMat)); return g;
}

/** Ladentür einer Kachel als Eingang des Spiels, mit dem Namen auf ihrem Schild. */
const ladentuer = ({ x, z, nx, nz, y, art, va }: Tuer): ChunkData['shops'][number] => { const a = SHOPS[art - 1]; return { x, z, nx, nz, y, kind: BONN_ROOM[a], name: SHOP_SIGNS[a][gestalt(art, va).name] }; };
export class BonnScene {
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private asked = new Set<string>();
  private failed = new Map<string, number>();
  private waiting: BonnBuilt[] = [];
  private worker: TileWorker;
  /** Modelle der Wahrzeichen: gemeinsame Szene, bestellte Dateien, gerade gezeigte. */
  private models: SpecialScene | null = null; private scheiben: Scheiben | null = null; private files = new Set<string>(); private shown: Special[] = [];
  /** Stuck, Balkone, Erker und Gauben, sobald die Modelle geladen sind. */
  private fassaden: BonnFassaden | null = null;
  /** Leuchten und Haltestellen sind geladen: Vorher steht keine Kachel, ihre Dinge kämen sonst ohne Modell. */
  private bereit = false;
  /** Schiffe und Tonnen auf dem Rhein, unabhängig von den Kacheln: Man sieht sie weiter, als diese reichen. */
  readonly schiffe = new Rheinschiffe();
  readonly faehren = new Faehren(this.schiffe);
  /** Hochspannungsmasten und Seile, ebenso. */
  readonly strom = new Freileitungen(this.group);
  /** Gauben, Balkone, Vorgärten der Wohnhäuser. */
  readonly haus = new HausScene(this.group);
  /** Fernsicht (`fern.ts`), ab dem ersten Bedarf. */
  fern: BonnFern | null = null;
  constructor(private scene: THREE.Object3D, private url: (cx: number, cz: number) => string, make: () => TileWorker = () => new Worker(new URL('./bonn.worker.ts', import.meta.url), { type: 'module' }) as unknown as TileWorker) {
    scene.add(this.group); this.worker = make();
    void loadStrasse().then(() => { this.bereit = true; });
    void loadBonnShops().catch(() => { /* beim Betreten noch einmal */ });
    loadFassaden().then(() => { this.fassaden = new BonnFassaden(this.group); for (const [k, t] of this.tiles) this.fassaden.add(k, t.built.fassaden); }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Fassadenteile:', e); });
    this.worker.onmessage = (e: MessageEvent<[number, number, BonnBuilt | null, string?]>) => {
      const [cx, cz, d, err] = e.data, k = keyOf(cx, cz); this.asked.delete(k);
      if (d) this.waiting.push(d); else { this.failed.set(k, (this.failed.get(k) ?? 0) + 1); if (import.meta.env.DEV) console.warn('Bonn-Kachel', k, err); }
    };
  }
  private wants(px: number, pz: number): [number, number, number][] {
    const cx = Math.floor(px / CHUNK_SIZE), cz = Math.floor(pz / CHUNK_SIZE), out: [number, number, number][] = [];
    for (let i = -RING; i <= RING; i++) for (let j = -RING; j <= RING; j++) if (isBonnChunk(cx + i, cz + j)) out.push([cx + i, cz + j, Math.hypot(cx + i + 0.5 - px / CHUNK_SIZE, cz + j + 0.5 - pz / CHUNK_SIZE)]);
    return out.sort((a, b) => a[2] - b[2]);
  }
  /** Stehen alle Kacheln direkt um diese Stelle (3 × 3)? Für Schnellreise und Tests. */
  ready(px: number, pz: number) { return this.wants(px, pz).every(([cx, cz, d]) => d > 1.5 || this.tiles.has(keyOf(cx, cz))); }
  /** Je Bild: Fehlendes bestellen, höchstens `builds` fertige Kacheln aufstellen, Fernes wegräumen. */
  update(px: number, pz: number, builds = 1, dt = 0) {
    const list = this.wants(px, pz), wanted = new Set(list.map(([a, b]) => keyOf(a, b)));
    for (const [k, t] of this.tiles) if (Math.abs(t.cx + 0.5 - px / CHUNK_SIZE) > RING + 1 || Math.abs(t.cz + 0.5 - pz / CHUNK_SIZE) > RING + 1) this.drop(k); // etwas später als nötig, damit Hin- und Herfahren nichts neu baut
    this.waiting = this.waiting.filter((d) => wanted.has(keyOf(d.cx, d.cz)));
    this.waiting.sort((a, b) => list.findIndex((l) => l[0] === a.cx && l[1] === a.cz) - list.findIndex((l) => l[0] === b.cx && l[1] === b.cz));
    for (let n = 0; this.bereit && n < builds && this.waiting.length; n++) this.place(this.waiting.shift()!);
    this.swap(px, pz, dt); this.haus.update(px, pz, [...this.tiles.values()].map((t) => ({ x: t.cx * CHUNK_SIZE, z: t.cz * CHUNK_SIZE, size: CHUNK_SIZE, teile: t.built.haus })));
    for (const [cx, cz] of list) { const k = keyOf(cx, cz); if (this.asked.size >= OPEN) break; if (this.tiles.has(k) || this.asked.has(k) || (this.failed.get(k) ?? 0) > 2 || this.waiting.some((d) => d.cx === cx && d.cz === cz)) continue; this.asked.add(k); this.worker.postMessage([this.url(cx, cz), cx, cz]); }
  }
  /** Wahrzeichen: in der Nähe das Modell, sonst das einfache Haus. */
  private swap(px: number, pz: number, dt: number) {
    const all = [...this.tiles.values()].flatMap((t) => t.sights); for (const s of this.schiffe.update(dt, px, pz)) all.push({ s, file: 'rhein', reach: 1e4, far: [], viele: true }); for (const s of this.faehren.update(dt, px, pz)) all.push({ s, file: 'faehren', reach: 1e4, far: [], viele: true }); for (const s of this.strom.update(px, pz)) all.push({ s, file: 'strom', reach: 1e4, far: [], viele: true }); if (!all.length && !this.shown.length) return;
    for (const { file } of all) if (!this.files.has(file)) { this.files.add(file); loadModels(FILES[file]).catch((e) => { this.files.delete(file); if (import.meta.env.DEV) console.warn('Bonner Wahrzeichen:', e); }); }
    const near = new Map<string | Special, Special>(); for (const q of all) { const weit = Math.hypot(q.s.x - px, q.s.z - pz), on = weit < q.reach && weit >= (q.ab ?? 0) && !(q.tags && nightUniform.value > 0.5) && !!carModel(q.s.model); for (const m of q.far) m.visible = !on; const k = q.viele ? q.s : q.s.model; if (on && !near.has(k)) near.set(k, q.s); }
    const list = [...near.values()]; if (list.length) this.models ??= new SpecialScene(this.group);
    if (list.length !== this.shown.length || list.some((s, i) => s !== this.shown[i])) { this.shown = list; (this.scheiben ??= new Scheiben(this.group)).update(list.filter((s): s is Special => !!s)); } this.models?.update(this.shown, dt);
  }
  private place(d: BonnBuilt) {
    const k = keyOf(d.cx, d.cz); if (this.tiles.has(k)) return; const group = new THREE.Group(), g = d.geos;
    const add = (geo: Geo, mat: THREE.Material, cast: boolean, receive = true) => { if (!geo.index.length) return null; const m = new THREE.Mesh(toGeometry(geo), mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; group.add(m); return m; };
    add(g.ground, groundMat, false); add(g.marks, markMat, false); add(g.walls, wallMat, true); add(g.roofs, roofMat, true); const teile = add(g.parts, partMat, true); if (teile) teile.customDepthMaterial = partDepth;
    const sights = d.far.map((q): Sight => { const l = LANDMARKS.find((o) => o.model === q.model)!, f = frame(l); return { s: { model: l.model, x: f.x, y: f.y, z: f.z, ry: f.ry, color: 0xffffff }, file: l.file ?? 'markt', reach: l.reach, far: [add(q.walls, wallMat, true), add(q.roofs, roofMat, true)].filter((m) => m !== null) }; });
    for (const m of d.male) { const [model, , , reach] = MALE[m.form]; sights.push({ s: { model, x: m.x, y: m.y, z: m.z, ry: m.ry, sx: m.s, sy: m.s, sz: m.s, color: 0xffffff }, file: 'mal', reach, far: [], viele: true }); }
    for (const m of d.park) { const [model, reach, , , ab] = FORMEN[m.form]; sights.push({ s: { model, x: m.x, y: m.y, z: m.z, ry: m.ry, sx: m.s, sy: m.s, sz: m.s, color: 0xffffff, ...(m.drift && { drift: m.drift }) }, file: 'park', reach, far: [], viele: true, ab, tags: TAGS.has(m.form) }); }
    d.things.shops = [...d.tueren.map(ladentuer), ...wohnungstueren(d.cx, d.cz)]; if (typeof document !== 'undefined') for (const s of schilder(d.cx, d.cz)) group.add(s);
    setLight(d.cx, d.cz, d.light); this.group.add(group); this.tiles.set(k, { cx: d.cx, cz: d.cz, sights, group, built: d, given: false }); this.fassaden?.add(k, d.fassaden); this.haus.auffrischen();
    const ox = d.cx * CHUNK_SIZE, oz = d.cz * CHUNK_SIZE; setBonnGround(d.cx, d.cz, { h: d.h, raise: d.raise, ...(d.wasser.length && { wasser: d.wasser }), ...(d.cuts.length && { cuts: d.cuts }), ...(d.decks.length && { deck: (x: number, z: number, y: number) => deckAt(d.decks, x - ox, z - oz, y) }) });
  }
  private drop(k: string) { const t = this.tiles.get(k); if (!t) return; this.group.remove(t.group); t.group.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); setBonnGround(t.cx, t.cz, null); this.tiles.delete(k); this.fassaden?.drop(k); this.haus.auffrischen(); }
  /** Vor dem Zeichnen: Fassadenteile im Blick der Kamera wählen; `scale` streckt die Sichtweiten mit der Grafikstufe. */
  cull(camera: THREE.PerspectiveCamera, scale: number) { if (this.tiles.size) this.fassaden?.update(camera, scale); }

  /** Fernsicht fortführen; `has` = Chunk steht mit allen Dingen. */
  far(x: number, z: number, weite: number, has: (key: string) => boolean, url: (name: string) => string): BonnFern {
    if (!this.fern) this.fern = new BonnFern(this.scene, url, bonnBase()!, (cx, cz) => (has(keyOf(cx, cz)) ? 2 : this.tiles.has(keyOf(cx, cz)) ? 1 : 0));
    this.fern.update(x, z, weite); return this.fern;
  }

  /** Dinge einer fertigen Kachel für den `ChunkManager`, null solange sie fehlt. */
  take(cx: number, cz: number): ChunkData | null { return this.tiles.get(keyOf(cx, cz))?.built.things ?? null; }
  private around(x: number, z: number, r: number) { const out: Tile[] = []; for (const t of this.tiles.values()) { const ox = t.cx * CHUNK_SIZE, oz = t.cz * CHUNK_SIZE; if (x > ox - r && x < ox + CHUNK_SIZE + r && z > oz - r && z < oz + CHUNK_SIZE + r) out.push(t); } return out; }
  push(x: number, z: number, r: number, y?: number): { x: number; z: number } | null {
    if (y !== undefined && bonnTown.unten) { const s = bonnTown.unten.stoss(x, z, r, y); if (s !== undefined) return s; } // unter der Erde zählen nur die Wände der Station
    let px = 0, pz = 0, hit = false; for (const t of this.around(x, z, r + 60)) { const p = solidPush(t.built.solids, x + px, z + pz, r, y); if (p) { px += p.x; pz += p.z; hit = true; } } for (const w of [this.schiffe, this.faehren]) { const b = w.push(x + px, z + pz, r, y); if (b) { px += b.x; pz += b.z; hit = true; } } return hit ? { x: px, z: pz } : null;
  }
  hit(x: number, y: number, z: number, r: number) { return !bonnTown.unten?.innen(x, y, z) && this.around(x, z, r + 60).some((t) => solidHit(t.built.solids, x, y, z, r)); }
  ray(r: Ray, maxT: number): number | null { const u = bonnTown.unten?.strahl(r, maxT) ?? null; let best = u ?? maxT, any = u !== null; for (const t of this.tiles.values()) { const h = solidRay(t.built.solids, r, best); if (h !== null) { best = h; any = true; } } return any ? best : null; }
  /** Strömung des Rheins an dieser Stelle. */
  readonly stroemung = rheinStrom;
  /** Brennbares Haus im Umkreis (`brand.ts`). */
  brandhaus(x: number, z: number, r: number, maxH?: number) { return brandhaus(this.around(x, z, r + 60).map((t) => t.built.solids), x, z, r, maxH); }
  /** Grundrisse einer geladenen Kachel (Karte). */
  solids(cx: number, cz: number) { return this.tiles.get(keyOf(cx, cz))?.built.solids ?? null; }
  get count() { return this.tiles.size; }
  /** Nur zeichnen, wenn der Spieler in der Nähe ist. */
  near(px: number, pz: number) { this.group.visible = bonnDist(px, pz) < 600; }
}
