import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHUNK_SIZE, generateChunk } from './city';
import { ChunkFeed, chunkFeed, type FeedWorker } from './chunkFeed';
import { ChunkManager } from './chunkManager';
import { briefOf, farData, type FeedOrder } from './farData';
import { PROPERTY_IDS, propertyFloors } from '../gameplay/home';
import './wild';

/** Worker-Ersatz: antwortet erst auf Befehl, mit kopierten Daten wie beim echten Nachrichtenweg. */
class FakeWorker implements FeedWorker {
  onmessage: FeedWorker['onmessage'] = null;
  onerror: FeedWorker['onerror'] = null;
  orders: FeedOrder[] = [];
  ended = false;
  postMessage(o: FeedOrder) { this.orders.push(structuredClone(o)); }
  terminate() { this.ended = true; }
  answer() {
    const o = this.orders.shift();
    if (!o) return false;
    const d = generateChunk(o.cx, o.cz);
    this.onmessage?.({ data: structuredClone({ id: o.id, data: o.kind === 'chunk' ? d : o.kind === 'far' ? farData(d) : briefOf(d) }) } as MessageEvent);
    return true;
  }
}
const setup = () => { const w = new FakeWorker(); return { w, feed: new ChunkFeed(() => w) }; };
const keepFloors = { ...propertyFloors };
afterEach(() => { for (const k of Object.keys(propertyFloors)) delete propertyFloors[k]; Object.assign(propertyFloors, keepFloors); });

describe('Chunk-Daten aus dem Hintergrund', () => {
  it('liefert dieselben Daten wie das Hauptprogramm, Stadt und Umland', () => {
    const { w, feed } = setup();
    for (const [cx, cz] of [[0, 0], [2, -1], [9, 3]]) {
      let got: unknown = null;
      feed.order('chunk', cx, cz, (d) => { got = d; });
      w.answer();
      expect(got).toEqual(generateChunk(cx, cz));
    }
  });
  it('hat immer nur einen Auftrag unterwegs und zieht vollständige Chunks vor', () => {
    const { w, feed } = setup(), seq: string[] = [];
    feed.order('brief', 0, 0, () => seq.push('kurz 0'));
    feed.order('brief', 1, 0, () => seq.push('kurz 1'));
    feed.order('far', 2, 0, () => seq.push('fern'));
    feed.order('chunk', 3, 0, () => seq.push('voll'));
    expect(w.orders).toHaveLength(1);
    while (w.answer()) expect(w.orders.length).toBeLessThanOrEqual(1);
    expect(seq).toEqual(['kurz 0', 'voll', 'fern', 'kurz 1']);
  });
  it('rechnet neu, wenn inzwischen ein Haus aufgestockt wurde', () => {
    const { w, feed } = setup();
    let got = 0;
    feed.order('chunk', 0, 0, () => got++);
    propertyFloors[PROPERTY_IDS[0]] = (propertyFloors[PROPERTY_IDS[0]] ?? 0) + 1;
    w.answer();
    expect(got).toBe(0);
    expect(w.orders[0].floors[PROPERTY_IDS[0]]).toBe(propertyFloors[PROPERTY_IDS[0]]);
    w.answer();
    expect(got).toBe(1);
  });
  it('meldet offene Aufträge als gescheitert, wenn der Worker ausfällt', () => {
    const { w, feed } = setup();
    let failed = 0;
    feed.order('chunk', 0, 0, () => {}, () => failed++);
    feed.order('brief', 1, 0, () => {}, () => failed++);
    w.onerror?.({} as ErrorEvent);
    expect([failed, feed.alive, w.ended]).toEqual([2, false, true]);
    feed.order('chunk', 0, 0, () => {}, () => failed++);
    expect(failed).toBe(3);
    const broken = new ChunkFeed(() => { throw new Error('gesperrt'); });
    broken.order('far', 0, 0, () => {}, () => failed++);
    expect([failed, broken.alive]).toEqual([4, false]);
  });
});

describe('ChunkManager mit Web Worker', () => {
  /** Der Manager benutzt die gemeinsame Warteschlange; hier bekommt sie den Ersatz untergeschoben. */
  const w = new FakeWorker();
  (chunkFeed as unknown as { make: () => FeedWorker }).make = () => w;
  const make = () => { const c = new ChunkManager(new THREE.Scene(), 1); c.background = true; c.update(60, 60, 99); return c; };

  it('wartet auf die Daten, baut dann je Bild höchstens einen Chunk und am Ende alle', () => {
    const c = make(), x = 60 + CHUNK_SIZE;
    expect(c.has('2,0')).toBe(false);
    for (let i = 0; i < 5; i++) c.update(x, 60);
    expect(c.has('2,0')).toBe(false); // noch 188 m entfernt: nicht selbst rechnen
    for (let i = 0; i < 40; i++) {
      const before = [-1, 0, 1].filter((z) => c.has('2,' + z)).length;
      w.answer(); c.update(x, 60);
      expect([-1, 0, 1].filter((z) => c.has('2,' + z)).length - before).toBeLessThanOrEqual(1);
    }
    expect([-1, 0, 1].every((z) => c.has('2,' + z))).toBe(true);
  });
  it('rechnet sofort selbst, wenn der Chunk schon dicht vor dem Spieler liegt', () => {
    const c = make();
    c.update(CHUNK_SIZE * 3 + 20, 60);
    expect(c.has('3,0')).toBe(true);
    while (w.answer()) { /* verspätete Antworten dürfen nicht stören */ }
    c.update(CHUNK_SIZE * 3 + 20, 60);
    expect(c.has('3,0')).toBe(true);
  });
  it('baut einen neu geladenen Chunk sofort wieder auf', () => {
    const c = make();
    c.reloadChunkAt(60, 60);
    expect(c.has('0,0')).toBe(false);
    c.update(60, 60);
    expect(c.has('0,0')).toBe(true);
  });
});
