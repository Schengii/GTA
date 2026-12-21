import { describe, expect, it } from 'vitest';
import { buy } from './shopBuy';
import type { ShopCtx } from './shops';

describe('FBI-Lagebesprechung', () => {
  const ctx = (wantedStars: number) => ({ stats: { money: 0 }, wantedStars } as unknown as ShopCtx);

  it('meldet eine aktive Fahndungsstufe ohne Gebühren', () => {
    expect(buy('fbi', 0, ctx(3))).toEqual({ ok: true, msg: 'Agent: Fahndungsstufe 3. Die Einsatzlage ist an alle Streifen gemeldet.' });
  });

  it('gibt ohne Fahndung einen neutralen Lagehinweis', () => {
    expect(buy('fbi', 0, ctx(0))).toEqual({ ok: true, msg: 'Agent: Keine offene Fahndung. Aktive Ermittlungsakten bleiben unter Verschluss.' });
  });
});
