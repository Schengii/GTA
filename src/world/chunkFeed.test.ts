import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { propertyFloors } from '../gameplay/home';
import { BusService } from '../traffic/busService';
import { ChunkFeed, type FeedOrder, type FeedWorker } from './chunkFeed';
import { ChunkManager } from './chunkManager';
import { adoptChunk, decksIn, generateChunk } from './city';
import { CHUNK_SIZE } from './dims';

/** Nachgebildeter Worker: antwortet erst auf `run()`, mit Kopien wie bei der echten Übertragung. */
function fake() {
  const orders: FeedOrder[] = [], w: FeedWorker = { postMessage: (m) => { orders.push(m as FeedOrder); }, terminate: () => { state.dead = true; }, onmessage: null, onerror: null };
  const state = { dead: false, orders, run() { for (const [k, kind, cx, cz] of orders.splice(0)) { const d = generateChunk(cx, cz); w.onmessage?.({ data: structuredClone([k, kind === 'all' ? d : d.busStops]) } as MessageEvent); } }, fail() { w.onerror?.({} as ErrorEvent); } };
  return { w, state };
}

describe('Chunks aus dem Hintergrund', () => {
  it('bestellt einmal, liefert einmal', () => {
    const { w, state } = fake(), f = new ChunkFeed(() => w, () => 0);
    expect(f.take('all', 1, 0)).toBeNull(); expect(f.take('all', 1, 0)).toBeNull();
    expect(state.orders.length).toBe(1);
    state.run();
    expect(f.take('all', 1, 0)).toEqual(generateChunk(1, 0));
    expect(f.take('all', 1, 0)).toBeNull(); // abgeholt: nächstes Mal neu
  });
  it('kein Worker, Ausfall und Schweigen: undefined, dann rechnet jeder selbst; offene Aufträge melden sich', () => {
    expect(new ChunkFeed(() => { throw new Error('gesperrt'); }).take('all', 0, 0)).toBeUndefined();
    const a = fake(), f = new ChunkFeed(() => a.w, () => 0); let lost = 0;
    f.order('stops', 0, 0, () => {}, () => { lost++; }); a.state.fail();
    expect([lost, f.alive, f.take('stops', 0, 0)]).toEqual([1, false, undefined]);
    let t = 0; const b = fake(), g = new ChunkFeed(() => b.w, () => t);
    expect(g.take('all', 0, 0)).toBeNull(); t = 60000;
    expect(g.take('all', 0, 0)).toBeUndefined(); expect(b.state.dead).toBe(true);
  });
  it('nach dem Aufstocken eines eigenen Hauses gilt eine ältere Antwort nicht mehr', () => {
    const { w, state } = fake(), f = new ChunkFeed(() => w, () => 0), id = Object.keys(propertyFloors)[0] ?? 'haus';
    f.take('all', 0, 0); state.run();
    const before = propertyFloors[id]; propertyFloors[id] = 2;
    expect(f.take('all', 0, 0)).toBeNull(); expect(state.orders[0][4][id]).toBe(2);
    if (before === undefined) delete propertyFloors[id]; else propertyFloors[id] = before;
  });
  it('übernommene Chunks: Bauten über mehrere Chunks sind wieder dasselbe Haus, Parkhäuser tragen', () => {
    const own = new Map<string, unknown>(); let shared = 0, decks = 0;
    for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
      const real = generateChunk(cx, cz), d = adoptChunk(structuredClone(real));
      expect(d).toEqual(real);
      decks += d.decks?.length ?? 0; for (const o of d.decks ?? []) expect(decksIn(cx, cz)).toContainEqual(o);
      for (const o of [...d.props, ...d.buildings, ...d.trims]) if (o.sp) expect(d.specials.includes(o.sp) || !real.specials.some((s) => s.model === o.sp!.model && s.x === o.sp!.x && s.z === o.sp!.z)).toBe(true);
      for (const s of d.specials) if (s.many) { const k = `${s.model}|${s.x}|${s.z}`; if (own.has(k)) { shared++; expect(own.get(k)).toBe(s); } own.set(k, s); }
    }
    expect(shared).toBeGreaterThan(0); expect(decks).toBeGreaterThan(0);
  });
  it('ChunkManager baut mit Vorrat dieselbe Stadt wie ohne, wartet aber nicht am Rand', () => {
    const { w, state } = fake(), scene = new THREE.Scene(), city = new ChunkManager(scene, 1);
    city.update(CHUNK_SIZE / 2, CHUNK_SIZE / 2, 9);
    city.feed = new ChunkFeed(() => w, () => 0);
    const x = CHUNK_SIZE * 1.02; // gerade über die Grenze: drei neue Chunks, der nächste liegt 243 m weg
    city.update(x, CHUNK_SIZE / 2); expect(state.orders.length).toBe(3); expect(city.has('2,0')).toBe(false);
    state.run(); for (let i = 0; i < 3; i++) city.update(x, CHUNK_SIZE / 2);
    for (const k of ['2,-1', '2,0', '2,1']) expect(city.has(k), k).toBe(true);
    // Sprung weit weg: Dort, wo der Spieler steht, wird nicht gewartet
    city.update(CHUNK_SIZE * -1.5, CHUNK_SIZE / 2); city.update(CHUNK_SIZE * -1.5, CHUNK_SIZE / 2);
    expect(city.has('-2,0')).toBe(true);
  });
  it('Busfahrplan: mit Vorrat entstehen dieselben Linien', () => {
    const { w, state } = fake(), a = new BusService(), b = new BusService();
    b.feed = new ChunkFeed(() => w, () => 0);
    for (let i = 0; i < 400; i++) { a.ensureNear(60, 60, true); b.ensureNear(60, 60, true); state.run(); }
    expect(a.lines.size).toBeGreaterThan(3);
    expect([...b.lines.keys()]).toEqual([...a.lines.keys()]);
    expect([...b.lines.values()].map((l) => l.stops)).toEqual([...a.lines.values()].map((l) => l.stops));
  });
});
