import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BONN_DEFS, BONN_KINDS, BONN_ROOM, FASHION, buyBonn } from '../gameplay/bonnShops';
import { OUTFITS } from '../gameplay/home';
import { SHOPS as DEFS, type ShopCtx, type ShopKind } from '../gameplay/shops';
import { PlayerStats } from '../gameplay/health';
import { SHOPS } from '../bonn/format';
import { carModel } from '../vehicles/carData';
import { BONN_GUESTS, EINRICHTUNG, FUSS, type LadenMoebel, bonnBoxes } from './bonnShopLayout';
import { ROOM } from './interiorLayout';

describe('Bonner Läden: Einrichtung', () => {
  it('die Grundrisse stimmen mit den Modellen überein', () => {
    const falsch: string[] = []; // Pflanze: nur der Kübel versperrt den Weg, Blätter ragen darüber
    for (const [name, f] of Object.entries(FUSS)) { if (name === 'Pflanze') continue;
      const m = carModel(name as LadenMoebel); expect(m, name).toBeTruthy(); const b = new THREE.Box3(); for (const { g } of m!.parts) b.union(new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute));
      const ist = [b.min.x, b.max.x, b.min.z, b.max.z]; if (ist.some((v, i) => Math.abs(v - f[i]) > 0.06)) falsch.push(`${name}: ${ist.map((v) => v.toFixed(2))} statt ${f}`);
    }
    expect(falsch).toEqual([]);
  });
  it('jeder Raum hat Möbel im Raum, einen freien Gang von der Tür zum Tresen und erreichbare Ecken', () => {
    for (const kind of BONN_KINDS) {
      expect(EINRICHTUNG[kind].length, kind).toBeGreaterThan(5); const boxes = bonnBoxes(kind), r = 0.3;
      for (const b of boxes) { expect(Math.abs(b.x) + b.hx, `${kind} ${b.x}/${b.z}`).toBeLessThan(ROOM.hx + 0.08); expect(Math.abs(b.z) + b.hz, `${kind} ${b.x}/${b.z}`).toBeLessThan(ROOM.hz + 0.08); }
      const frei = (x: number, z: number) => Math.abs(x) < ROOM.hx - r && z < ROOM.hz - r && z > -1.0 && !boxes.some((b) => Math.abs(x - b.x) < b.hx + r && Math.abs(z - b.z) < b.hz + r);
      for (let z = ROOM.hz - 1.8; z > -0.3; z -= 0.1) expect(frei(0, z), `${kind}: Gang bei z=${z.toFixed(1)}`).toBe(true);
      const S = 0.2, da = new Set<string>(), offen: [number, number][] = [[0, 15]]; let alle = 0; for (let i = -40; i <= 40; i++) for (let j = -5; j <= 28; j++) if (frei(i * S, j * S)) alle++;
      while (offen.length) { const [i, j] = offen.pop()!, k = `${i},${j}`; if (da.has(k) || !frei(i * S, j * S)) continue; da.add(k); offen.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
      expect(da.size / alle, `${kind}: erreichbar`).toBeGreaterThan(0.85); expect(da.size * S * S, `${kind}: freie Fläche`).toBeGreaterThan(20);
      for (const g of BONN_GUESTS[kind] ?? []) if (g.seat === undefined) expect(boxes.some((b) => Math.abs(g.x - b.x) < b.hx + 0.1 && Math.abs(g.z - b.z) < b.hz + 0.1), `${kind}: Gast ${g.x}/${g.z} steht in einem Möbel`).toBe(false);
    }
  });
});

describe('Bonner Läden: Waren', () => {
  const kauf = (over: Partial<ShopCtx> = {}) => { const stats = new PlayerStats(); stats.money = 5000; return { stats, ctx: { stats, ...over } as unknown as ShopCtx }; };
  it('jede Ladenfront der Karte führt in einen Raum mit Waren', () => {
    for (const a of SHOPS) { const kind: ShopKind = BONN_ROOM[a]; expect(DEFS[kind], a).toBeTruthy(); }
    expect(BONN_DEFS.clothes.items).toHaveLength(FASHION.length); for (const o of FASHION) expect(OUTFITS[o]).toBeTruthy();
  });
  it('Essen und Verbände heilen und kosten, wer gesund ist zahlt nichts', () => {
    const { stats, ctx } = kauf(); expect(buyBonn('bakery', 0, 5, ctx).ok).toBe(false); expect(stats.money).toBe(5000);
    stats.health = 20; expect(buyBonn('bakery', 0, 5, ctx).ok).toBe(true); expect(stats.health).toBe(60); expect(stats.money).toBe(4995);
    expect(buyBonn('pharmacy', 1, 48, ctx).ok).toBe(true); expect(stats.health).toBe(stats.maxHealth);
  });
  it('jede Ware jedes Ladens wirkt oder nennt einen Grund, ohne Geld gibt es nichts', () => {
    for (const kind of BONN_KINDS) BONN_DEFS[kind].items.forEach((it, i) => {
      const gear = { nvg: false } as ShopCtx['gear'], { stats, ctx } = kauf({ gear, dress: () => true, visit: () => ({ ok: true, msg: 'x' }) }); stats.health = 10;
      const r = buyBonn(kind, i, it.price, ctx); expect(r.ok, `${kind} ${i}: ${r.msg}`).toBe(true);
      if (it.price && !['books', 'flowers'].includes(kind) && !(kind === 'tech' && i === 1)) { stats.money = 0; if (gear) gear.nvg = false; stats.health = 10; expect(buyBonn(kind, i, it.price, ctx).ok, `${kind} ${i} ohne Geld`).toBe(false); expect(stats.money).toBe(0); }
    });
  });
  it('dieselbe Kleidung und ein zweites Nachtsichtgerät verkauft niemand', () => {
    const { stats, ctx } = kauf({ dress: () => false, gear: { nvg: true } as ShopCtx['gear'] }); expect(buyBonn('clothes', 1, 260, ctx).ok).toBe(false); expect(buyBonn('tech', 0, 900, ctx).ok).toBe(false); expect(stats.money).toBe(5000);
  });
});
