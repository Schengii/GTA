/**
 * Fernsicht der Hauptstadt: Blöcke aus 4 × 4 Kacheln bis zum Dunst, dahinter grobes Gelände bis zum Horizont (Siebengebirge, Ville). Rechnet im
 * Hintergrund (`fern.worker.ts`); was nah in voller Güte steht, blenden die Materialien je Kachel aus (`fernMat.ts`).
 */
import * as THREE from 'three';
import { nightUniform } from '../render/daynight';
import { CHUNK_SIZE } from '../world/dims';
import { type FernGebaut, type FernGeo, FERN_E, FERN_Y, HORIZONT } from './buildFern';
import type { FernAuftrag } from './fern.worker';
import { BLOCK } from './fernFormat';
import { fernLage, fernMat, lampenMat, standData, standNeu, waldMat } from './fernMat';
import { BONN, UMLAND, isBonnChunk } from './region';

const SEITE = BLOCK * CHUNK_SIZE;
/** Reichweite der Blöcke (m) mit Bonner Kacheln und in reinem Umland. */
const STADT = 5000, LAND = 3000;
/** Anteil der Bäume und ob mit Stamm, je nach Abstand des Blocks (m). */
const WALD: readonly [number, number, boolean][] = [[700, 1, true], [1500, 0.62, true], [2600, 0.36, false], [4000, 0.18, false], [Infinity, 0, false]];
interface Block { bx: number; bz: number; netz: THREE.Mesh; wald: THREE.Mesh | null; lampen: THREE.Points | null; baeume: number }
export interface FernWorker { postMessage(m: FernAuftrag): void; onmessage: ((e: MessageEvent) => void) | null; onerror: ((e: ErrorEvent) => void) | null }
/** Was an einer Kachel in voller Güte steht: 0 nichts, 1 Boden und Häuser, 2 auch Bäume und Laternen. */
export type Stand = (cx: number, cz: number) => 0 | 1 | 2;

const tafel = (() => { // Krone und Stamm; `uv.x` unterscheidet sie
  const P: number[] = [], U: number[] = [], N: number[] = []; for (const l of [1, 0]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, 0); U.push(l, 0); N.push(0, 0, 1); }
  return { position: new THREE.Float32BufferAttribute(P, 3), normal: new THREE.Float32BufferAttribute(N, 3), uv: new THREE.Float32BufferAttribute(U, 2), index: new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]), 1) };
})();
function netz(g: FernGeo): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('aArt', new THREE.BufferAttribute(g.art, 4)); b.setAttribute('aWand', new THREE.BufferAttribute(g.wand, 4, true)); b.setAttribute('aDach', new THREE.BufferAttribute(g.dach, 4, true)); b.setAttribute('aHaus', new THREE.BufferAttribute(g.haus, 2)); b.setIndex(new THREE.BufferAttribute(g.index, 1)); return b;
}
const waldNetz = (ort: Uint16Array, wuchs: Uint8Array, ton: Uint8Array) => { const b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', tafel.position); b.setAttribute('normal', tafel.normal); b.setAttribute('uv', tafel.uv); b.setIndex(tafel.index); b.setAttribute('aOrt', new THREE.InstancedBufferAttribute(ort, 4)); b.setAttribute('aWuchs', new THREE.InstancedBufferAttribute(wuchs, 4)); b.setAttribute('aTon', new THREE.InstancedBufferAttribute(ton, 4)); return b; };
/** Winzige Netze zum Vorbereiten der Shader. */
export function fernMuster(): THREE.Object3D[] {
  const leer = netz({ pos: new Uint16Array(9), nor: new Int8Array(12), art: new Uint8Array(12), wand: new Uint8Array(12), dach: new Uint8Array(12), haus: new Uint16Array(6), index: new Uint32Array([0, 1, 2]), kugel: [0, 0, 0, 0] }), p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); p.setAttribute('aOrt', new THREE.BufferAttribute(new Uint16Array(4), 4));
  return [new THREE.Mesh(leer, fernMat), new THREE.Mesh(waldNetz(new Uint16Array(4), new Uint8Array(4), new Uint8Array(4)), waldMat), new THREE.Points(p, lampenMat)];
}

export class BonnFern {
  readonly group = new THREE.Group();
  private blocks = new Map<string, Block>(); private asked = new Set<string>(); private failed = new Map<string, number>(); private waiting: FernGebaut[] = []; private horizont: THREE.Mesh | null = null; private worker: FernWorker; private rot = new Set<number>();
  constructor(scene: THREE.Object3D, private url: (name: string) => string, basis: Uint8Array, private stand: Stand, make: () => FernWorker = () => new Worker(new URL('./fern.worker.ts', import.meta.url), { type: 'module' }) as unknown as FernWorker) {
    this.group.visible = false; scene.add(this.group); this.worker = make();
    this.worker.onmessage = (e: MessageEvent<['block', FernGebaut] | ['horizont', FernGeo] | ['fehler', [number, number] | null, string]>) => {
      const d = e.data; if (d[0] === 'block') { this.asked.delete(d[1].bx + ',' + d[1].bz); this.waiting.push(d[1]); } else if (d[0] === 'horizont') this.setHorizont(d[1]);
      else { if (d[1]) { const k = d[1].join(); this.asked.delete(k); this.failed.set(k, (this.failed.get(k) ?? 0) + 1); } if (import.meta.env.DEV) console.warn('Bonner Fernsicht:', d[1], d[2]); }
    };
    this.worker.postMessage(['basis', basis]); this.worker.postMessage(['horizont', BONN.cx0 - UMLAND, BONN.cz0 - UMLAND, -4 - BONN.cx0 + UMLAND, BONN.cz1 - BONN.cz0 + 1 + 2 * UMLAND, url('farben')]);
  }
  private setHorizont(g: FernGeo) { const m = this.horizont = new THREE.Mesh(netz(g), fernMat); m.position.set((BONN.cx0 - UMLAND) * CHUNK_SIZE, -HORIZONT.y, (BONN.cz0 - UMLAND) * CHUNK_SIZE); m.scale.setScalar(1 / HORIZONT.e); m.frustumCulled = false; m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m); }
  private static dist(bx: number, bz: number, x: number, z: number) { return Math.hypot(Math.max(bx * SEITE - x, 0, x - (bx + 1) * SEITE), Math.max(bz * SEITE - z, 0, z - (bz + 1) * SEITE)); }
  private static stadt(bx: number, bz: number) { for (let i = 0; i < BLOCK; i++) for (let j = 0; j < BLOCK; j++) if (isBonnChunk(bx * BLOCK + i, bz * BLOCK + j)) return true; return false; }
  private wants(x: number, z: number, weite: number) {
    const cx = Math.floor(x / SEITE), cz = Math.floor(z / SEITE), n = Math.ceil((STADT * weite) / SEITE), out: { bx: number; bz: number; d: number; stadt: boolean }[] = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const bx = cx + i, bz = cz + j, d = BonnFern.dist(bx, bz, x, z); if (d > STADT * weite || bx * BLOCK > -8) continue; const stadt = BonnFern.stadt(bx, bz); if (stadt || d < LAND * weite) out.push({ bx, bz, d, stadt }); }
    return out.sort((a, b) => a.d - b.d);
  }
  /** Steht alles bis 900 m und der Horizont? Erst dann öffnet sich die Sicht. */
  ready = false;
  /** Je Bild: Fehlendes bestellen, einen fertigen Block aufstellen, Fernes wegräumen. `weite` = Faktor der Grafikstufe. */
  update(x: number, z: number, weite = 1) {
    const list = this.wants(x, z, weite), da = new Set(list.map((l) => l.bx + ',' + l.bz)); this.ready = !!this.horizont && list.every((l) => l.d > 900 || this.blocks.has(l.bx + ',' + l.bz) || (this.failed.get(l.bx + ',' + l.bz) ?? 0) > 2);
    for (const [k, b] of this.blocks) if (BonnFern.dist(b.bx, b.bz, x, z) > (STADT + 700) * weite) this.drop(k);
    this.waiting = this.waiting.filter((d) => da.has(d.bx + ',' + d.bz)); const neu = this.waiting.shift(); if (neu) this.place(neu);
    for (const l of list) { const k = l.bx + ',' + l.bz; if (this.asked.size > 1) break; if (this.blocks.has(k) || this.asked.has(k) || (this.failed.get(k) ?? 0) > 2 || this.waiting.some((d) => d.bx === l.bx && d.bz === l.bz)) continue; this.asked.add(k); this.worker.postMessage(['block', l.stadt ? this.url(`${l.bx}_${l.bz}`) : null, l.bx, l.bz]); }
    const nacht = nightUniform.value > 0.12;
    for (const b of this.blocks.values()) {
      const d = BonnFern.dist(b.bx, b.bz, x, z) / weite, [, teil, stamm] = WALD.find((w) => d < w[0])!; if (b.lampen) b.lampen.visible = nacht && d < 4000;
      if (b.wald) { const g = b.wald.geometry as THREE.InstancedBufferGeometry; g.instanceCount = Math.round(b.baeume * teil); g.setDrawRange(0, stamm ? 12 : 6); b.wald.visible = g.instanceCount > 0; }
    }
    this.zeichne(x, z);
  }
  /** Zustand der Kacheln rings um den Spieler in die Textur schreiben. */
  private zeichne(x: number, z: number) {
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), jetzt = new Set<number>(); let neu = false;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const s = this.stand(cx + i, cz + j), k = (((cz + j) & 127) * 128 + ((cx + i) & 127)) * 2; if (!s) continue; jetzt.add(k); const v = s === 2 ? 255 : 128; if (standData[k] !== v) { standData[k] = v; neu = true; } }
    for (const k of this.rot) if (!jetzt.has(k) && standData[k]) { standData[k] = 0; neu = true; } this.rot = jetzt; if (neu) standNeu();
  }
  private gruen(b: { bx: number; bz: number }, v: number) { for (let i = 0; i < BLOCK; i++) for (let j = 0; j < BLOCK; j++) standData[(((b.bz * BLOCK + j) & 127) * 128 + ((b.bx * BLOCK + i) & 127)) * 2 + 1] = v; standNeu(); }
  private place(d: FernGebaut) {
    const k = d.bx + ',' + d.bz; if (this.blocks.has(k)) return; const [mx, my, mz, r] = d.netz.kugel, x = fernLage(d.bx), z = fernLage(d.bz), kugel = (e: number, rand: number) => new THREE.Sphere(new THREE.Vector3(mx + 40, my + FERN_Y, mz + 40).multiplyScalar(e), (r + rand) * e);
    const stelle = (m: THREE.Object3D, y: number, s: number) => { m.position.set(x, y, z); m.scale.setScalar(s); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m); };
    const g = netz(d.netz); g.boundingSphere = kugel(FERN_E, 0); const m = new THREE.Mesh(g, fernMat); stelle(m, -FERN_Y, 1 / FERN_E); let wald: THREE.Mesh | null = null, lampen: THREE.Points | null = null;
    if (d.wald.n) { const w = waldNetz(d.wald.ort, d.wald.wuchs, d.wald.ton); w.boundingSphere = kugel(1, 25); wald = new THREE.Mesh(w, waldMat); stelle(wald, -FERN_Y, 1); }
    if (d.lampen.length) { const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.BufferAttribute(new Uint8Array((d.lampen.length / 4) * 3), 3)); p.setAttribute('aOrt', new THREE.BufferAttribute(d.lampen, 4)); p.boundingSphere = kugel(1, 10); lampen = new THREE.Points(p, lampenMat); stelle(lampen, -FERN_Y, 1); }
    this.blocks.set(k, { bx: d.bx, bz: d.bz, netz: m, wald, lampen, baeume: d.wald.n }); this.gruen(d, 255);
  }
  private drop(k: string) { const b = this.blocks.get(k); if (!b) return; for (const o of [b.netz, b.wald, b.lampen]) if (o) { this.group.remove(o); if (o !== b.wald) o.geometry.dispose(); else { for (const n of ['position', 'normal', 'uv']) o.geometry.deleteAttribute(n); o.geometry.setIndex(null); o.geometry.dispose(); /* Tafel und Punktfolge teilen sich alle Blöcke */ } } this.blocks.delete(k); this.gruen(b, 0); }
  /** Deckt die Fernfassung diese Kachel ab? */
  covers(cx: number, cz: number) { return this.group.visible && this.blocks.has(Math.floor(cx / BLOCK) + ',' + Math.floor(cz / BLOCK)); }
  get count() { return this.blocks.size; }
}
