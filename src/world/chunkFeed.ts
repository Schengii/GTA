import { propertyFloors } from '../gameplay/home';
import type { ChunkData } from './city';
import type { FarData } from './farData';
import { bonnBase } from '../bonn/region';

/**
 * Stadtteile aus dem Hintergrund: Ein Web Worker (`chunk.worker.ts`) erzeugt sie, das Hauptprogramm baut nur noch die Netze daraus. Erzeugen
 * hielt das Bild beim Fahren sonst alle paar Sekunden bis 100 ms an. Genutzt vom `ChunkManager` (`all`), vom Busfahrplan (`stops`) und von der
 * Fernstadt (`far`). Was `generateChunk` aus dem Spielstand liest (Stockwerke eigener Häuser), geht mit dem Auftrag hinüber; was es nebenbei
 * einträgt (Parkhausebenen, Bauten über mehrere Chunks), holt `adoptChunk` nach. Fällt der Worker aus (alter Browser, gesperrt, keine Antwort), rechnet jeder wieder selbst.
 */
interface Answer { all: ChunkData; far: FarData; stops: ChunkData['busStops'] }
export type FeedKind = keyof Answer;
/** Auftrag: Kennung (kommt mit der Antwort zurück), Art, Chunk, Stockwerke der eigenen Häuser. */
export type FeedOrder = [key: string, kind: FeedKind, cx: number, cz: number, floors: Record<string, number>];
/** Höhenraster von Bonn (`basis.bin`): Das Umland dort richtet sich danach. */
export type FeedBase = [key: '', kind: 'bonn', base: Uint8Array];
/** Mit den Stockwerken in der Kennung passt eine Antwort von vor dem Aufstocken nicht mehr. */
const keyOf = (kind: FeedKind, cx: number, cz: number) => `${kind},${cx},${cz},${Object.values(propertyFloors).join('')}`;
/** Der Teil von `Worker`, den der Vorrat braucht (im Test nachgebildet). */
export interface FeedWorker { postMessage(m: FeedOrder | FeedBase): void; terminate(): void; onmessage: ((e: MessageEvent) => void) | null; onerror: ((e: ErrorEvent) => void) | null }

/** So lange (ms) darf eine Antwort ausbleiben; der erste Auftrag wartet mit, bis der Worker geladen ist. */
const SILENT = 6000;
/** So viele Antworten warten höchstens auf Abholung (die älteste entfällt, z. B. nach dem Umkehren). */
const KEEP = 12;

export class ChunkFeed {
  private worker: FeedWorker | null = null;
  private asked = new Map<string, { t: number; done: (d: never) => void; lost?: () => void }>();
  private got = new Map<string, Answer[FeedKind]>();
  private based = false;

  constructor(make: () => FeedWorker = () => new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module' }) as unknown as FeedWorker, private now: () => number = () => performance.now()) {
    try {
      this.worker = make();
      this.worker.onmessage = (e: MessageEvent<[string, never]>) => { const [k, d] = e.data, q = this.asked.get(k); this.asked.delete(k); q?.done(d); };
      this.worker.onerror = () => this.stop();
    } catch { this.worker = null; }
  }

  /** Antwortet der Worker? */
  get alive() { return !!this.worker; }

  private stop() {
    const open = [...this.asked.values()];
    this.worker?.terminate(); this.worker = null; this.asked.clear();
    for (const q of open) q.lost?.();
  }

  /** Bestellt einen Chunk; false = kein Worker, selbst rechnen. `lost`: Der Worker fiel aus, bevor er geantwortet hat. */
  order<K extends FeedKind>(kind: K, cx: number, cz: number, done: (d: Answer[K]) => void, lost?: () => void): boolean {
    if (!this.worker) return false;
    const k = keyOf(kind, cx, cz), base = this.based ? null : bonnBase(); if (base) { this.based = true; this.worker.postMessage(['', 'bonn', base]); }
    this.asked.set(k, { t: this.now(), done: done as (d: never) => void, lost });
    this.worker.postMessage([k, kind, cx, cz, { ...propertyFloors }]);
    return true;
  }

  /** Fertigen Chunk abholen; null = bestellt, noch nicht da; undefined = kein Worker, selbst rechnen. */
  take<K extends FeedKind>(kind: K, cx: number, cz: number): Answer[K] | null | undefined {
    const k = keyOf(kind, cx, cz), d = this.got.get(k) as Answer[K] | undefined;
    if (d) { this.got.delete(k); return d; }
    const q = this.asked.get(k);
    if (q && this.now() - q.t > SILENT) this.stop();
    if (!this.worker) return undefined;
    if (!q) this.order(kind, cx, cz, (v) => { this.got.set(k, v); if (this.got.size > KEEP) this.got.delete(this.got.keys().next().value!); });
    return null;
  }
}
