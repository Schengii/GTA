import { generateChunk, type ChunkData } from './city';
import { propertyFloors } from '../gameplay/home';
import { briefOf, type ChunkBrief, type FarData, type FeedKind, type FeedOrder, type FeedReply } from './farData';

/**
 * Chunk-Daten aus dem Hintergrund: Ein Web Worker (`chunk.worker.ts`) rechnet `generateChunk`, das Hauptprogramm baut daraus nur
 * noch die Netze. Drei Arten: `chunk` (vollständig, für den `ChunkManager`), `far` (Häuser für die Fernstadt) und `brief`
 * (Haltestellen und Ladentüren, für Fahrplan und Schnellreise). Es ist immer nur ein Auftrag unterwegs, vollständige Chunks gehen vor.
 * Der Worker startet mit dem ersten Auftrag. Fällt er aus (alter Browser, gesperrt), ist `alive` false und das Hauptprogramm rechnet selbst.
 */

/** Was die Warteschlange vom Worker braucht (im Test ein Ersatz). */
export interface FeedWorker { postMessage(o: FeedOrder): void; terminate(): void; onmessage: ((e: MessageEvent<FeedReply>) => void) | null; onerror: ((e: ErrorEvent) => void) | null }

interface Job { kind: FeedKind; cx: number; cz: number; done: (d: never) => void; failed: () => void }
const RANK: Record<FeedKind, number> = { chunk: 0, far: 1, brief: 2 };

export class ChunkFeed {
  private worker: FeedWorker | null = null;
  private dead = false;
  private queue: Job[] = [];
  private active: { id: number; job: Job; floors: string } | null = null;
  private lastId = 0;

  constructor(private make: () => FeedWorker = () => new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module' }) as unknown as FeedWorker) {}

  /** False: Der Worker ist ausgefallen, bitte selbst rechnen. */
  get alive() { return !this.dead; }

  order(kind: 'chunk', cx: number, cz: number, done: (d: ChunkData) => void, failed?: () => void): void;
  order(kind: 'far', cx: number, cz: number, done: (d: FarData) => void, failed?: () => void): void;
  order(kind: 'brief', cx: number, cz: number, done: (d: ChunkBrief) => void, failed?: () => void): void;
  order(kind: FeedKind, cx: number, cz: number, done: (d: never) => void, failed: () => void = () => {}) {
    const job: Job = { kind, cx, cz, done, failed };
    if (!this.dead && !this.worker) this.start();
    if (this.dead) { failed(); return; }
    const at = this.queue.findIndex((q) => RANK[q.kind] > RANK[kind]);
    if (at < 0) this.queue.push(job); else this.queue.splice(at, 0, job);
    this.next();
  }

  private start() {
    try {
      const w = this.worker = this.make();
      w.onmessage = (e) => this.reply(e.data);
      w.onerror = () => this.fail();
    } catch { this.dead = true; }
  }

  private next() {
    if (this.active || !this.worker) return;
    const job = this.queue.shift();
    if (!job) return;
    const id = ++this.lastId;
    this.active = { id, job, floors: JSON.stringify(propertyFloors) };
    this.worker.postMessage({ id, kind: job.kind, cx: job.cx, cz: job.cz, floors: { ...propertyFloors } });
  }

  private reply(r: FeedReply) {
    const a = this.active;
    if (!a || a.id !== r.id) return;
    this.active = null;
    // Inzwischen wurde ein Haus aufgestockt: Die Daten könnten veraltet sein, also noch einmal rechnen
    if (a.job.kind !== 'brief' && a.floors !== JSON.stringify(propertyFloors)) this.queue.unshift(a.job);
    else a.job.done(r.data as never);
    this.next();
  }

  private fail() {
    this.dead = true;
    this.worker?.terminate(); this.worker = null;
    const open = this.active ? [this.active.job, ...this.queue] : this.queue;
    this.active = null; this.queue = [];
    for (const j of open) j.failed();
  }
}

/** Die eine Warteschlange des Spiels. */
export const chunkFeed = new ChunkFeed();

const briefs = new Map<string, ChunkBrief>(), ordered = new Set<string>();
export const hasBrief = (cx: number, cz: number) => briefs.has(cx + ',' + cz);
/** Haltestellen und Ladentüren eines Chunks; fehlen sie noch, werden sie sofort gerechnet. */
export function chunkBrief(cx: number, cz: number): ChunkBrief {
  const k = cx + ',' + cz;
  let b = briefs.get(k);
  if (!b) briefs.set(k, b = briefOf(generateChunk(cx, cz)));
  return b;
}
/** Im Hintergrund besorgen (mehrfaches Bestellen schadet nicht). */
export function orderBrief(cx: number, cz: number) {
  const k = cx + ',' + cz;
  if (briefs.has(k) || ordered.has(k) || !chunkFeed.alive) return;
  ordered.add(k);
  chunkFeed.order('brief', cx, cz, (b) => { ordered.delete(k); if (!briefs.has(k)) briefs.set(k, b); }, () => ordered.delete(k));
}
/** Chunks der Innenstadt, deren Ladentüren Schnellreise und Kopfgeldbüro absuchen. */
export const TOWN_CHUNKS: [number, number][] = [];
for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) TOWN_CHUNKS.push([cx, cz]);
