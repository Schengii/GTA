import { describe, expect, it } from 'vitest';
import { buy } from './shopBuy';
import type { ShopCtx } from './shops';
import { PlayerStats } from './health';

describe('FBI-Lagebesprechung', () => {
  const ctx = (wantedStars: number) => ({ stats: { money: 0 }, wantedStars } as unknown as ShopCtx);

  it('meldet eine aktive Fahndungsstufe ohne Gebühren', () => {
    expect(buy('fbi', 0, ctx(3))).toEqual({ ok: true, msg: 'Agent: Fahndungsstufe 3. Die Einsatzlage ist an alle Streifen gemeldet.' });
  });

  it('gibt ohne Fahndung einen neutralen Lagehinweis', () => {
    expect(buy('fbi', 0, ctx(0))).toEqual({ ok: true, msg: 'Agent: Keine offene Fahndung. Aktive Ermittlungsakten bleiben unter Verschluss.' });
  });
});

describe('Obere Stockwerke des FBI', () => {
  const shop = (over: Partial<ShopCtx> = {}, money = 1000) => { const stats = new PlayerStats(); stats.money = money; return { stats, repair: () => 'ok', recolor: () => true, wantedStars: 0, ...over } as unknown as ShopCtx; };
  it('Ermittlungsabteilung: Lage gratis, Hinweis aufs nächste Päckchen kostet nur, wenn es noch eins gibt', () => {
    const a = shop({ tipPackage: () => true });
    expect(buy('fbi2', 0, a).ok).toBe(true); expect(a.stats.money).toBe(1000);
    expect(buy('fbi2', 1, a).ok).toBe(true); expect(a.stats.money).toBe(650);
    const none = shop({ tipPackage: () => false });
    expect(buy('fbi2', 1, none).ok).toBe(false); expect(none.stats.money).toBe(1000);
  });
  it('Asservatenkammer: Munition und Weste nur bei Bedarf', () => {
    const full = shop({ loadout: { addAmmoAll: () => false } as never }), need = shop({ loadout: { addAmmoAll: () => true } as never });
    expect(buy('fbi3', 0, full).ok).toBe(false); expect(full.stats.money).toBe(1000);
    expect(buy('fbi3', 0, need).ok).toBe(true); expect(need.stats.money).toBe(940);
    expect(buy('fbi3', 1, need).ok).toBe(true); expect(need.stats.armor).toBe(100);
    expect(buy('fbi3', 1, need).ok).toBe(false);
  });
});
