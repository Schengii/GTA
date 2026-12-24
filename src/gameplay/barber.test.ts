import { describe, expect, it } from 'vitest';
import { BARBER_ITEMS, BEARDS, CUTS, TINTS, parseHair, restyled, type HairChoice } from './barber';
import { buy } from './shopBuy';
import { SHOPS } from './shops';
import { PlayerStats } from './health';
import { OUTFITS, emptyHome, parseHome } from './home';
import { playerLook } from './playerLook';
import { shopMenuHtml } from '../ui/shopMenu';
import { generateChunk } from '../world/city';

const at = (label: string) => BARBER_ITEMS.findIndex((i) => i.label.endsWith(label));

describe('Friseur', () => {
  it('hat höchstens 20 Posten (Zifferntasten mit Umschalt) in der Reihenfolge Frisur, Bart, Farbe', () => {
    expect(SHOPS.barber.items).toHaveLength(CUTS.length + BEARDS.length + TINTS.length);
    expect(SHOPS.barber.items.length).toBeLessThanOrEqual(20);
    expect(new Set(CUTS.map((c) => c.cut)).size).toBe(CUTS.length);
    expect(CUTS.some((c) => c.cut === 3 || c.cut === 9 || c.cut === 11)).toBe(false); // keine Kopfbedeckungen
  });

  it('kauft Frisur, Bart und Farbe unabhängig voneinander, Getragenes kostet nichts', () => {
    const stats = new PlayerStats(); stats.money = 500;
    let hair: HairChoice | undefined;
    const go = (label: string) => buy('barber', at(label), { stats, repair: () => 'none', recolor: () => false, hair, restyle: (h) => { hair = h; } });
    expect(go('Kurzhaarschnitt').ok).toBe(false); // so fängt man an
    expect(go('glatt rasiert').ok).toBe(false);
    expect(go('Naturton').ok).toBe(false);
    expect(stats.money).toBe(500);
    expect(go('Rastazöpfe').ok).toBe(true);
    expect(go('Vollbart').ok).toBe(true);
    expect(go('Blau').ok).toBe(true);
    expect(hair).toEqual({ cut: 14, beard: 2, tint: 0x2456a8 });
    expect(stats.money).toBe(500 - 150 - 35 - 95);
    expect(go('Blau').ok).toBe(false);
    expect(go('Naturton').ok).toBe(true);
    expect(hair).toEqual({ cut: 14, beard: 2 });
    stats.money = 10;
    expect(go('Glatze')).toEqual({ ok: false, msg: 'Nicht genug Geld.' });
    expect(hair?.cut).toBe(14);
  });

  it('sagt es, wenn eine Mütze die Frisur verdeckt', () => {
    const stats = new PlayerStats(); stats.money = 500;
    const ctx = { stats, repair: () => 'none' as const, recolor: () => false, capped: true, restyle: () => {} };
    expect(buy('barber', at('Locken'), ctx).msg).toContain('Mütze');
    expect(buy('barber', at('Vollbart'), ctx).msg).not.toContain('Mütze');
  });

  it('übersteht Speichern und Laden, Unbekanntes entfällt', () => {
    const h = { ...emptyHome(), hair: { cut: 8 as const, tint: 0xd2a860, beard: 1 as const } };
    expect(parseHome(JSON.parse(JSON.stringify(h))).hair).toEqual(h.hair);
    expect(parseHome(JSON.parse(JSON.stringify({ ...h, hair: { cut: 0, beard: 0 } }))).hair).toEqual({ cut: 0, beard: 0 });
    expect(parseHair({ cut: 99, tint: 'x', beard: -1 })).toBeUndefined();
    expect('hair' in parseHome({})).toBe(false);
  });

  it('gilt für jedes Outfit und in Haft, nur nicht unter der Mütze', () => {
    const parka = OUTFITS.findIndex((o) => o.hairStyle === 3), hair: HairChoice = { cut: 6, tint: 0xc2447e, beard: 2 };
    expect(playerLook({ outfit: 0 })).toMatchObject({ shirt: OUTFITS[0].shirt, hair: 0x2a1c12 });
    expect(playerLook({ outfit: 0 }).beard).toBeUndefined();
    for (const outfit of OUTFITS.keys()) {
      const l = playerLook({ outfit, hair });
      expect(l.beard).toBe(true);
      expect([l.hairStyle, l.hair]).toEqual(outfit === parka ? [3, OUTFITS[parka].hair] : [6, 0xc2447e]);
    }
    expect(playerLook({ outfit: parka, hair }, true)).toMatchObject({ hairStyle: 6, hair: 0xc2447e, shirt: 0xe0691a });
    expect(playerLook({ outfit: parka }, true)).toMatchObject({ hairStyle: 1, hair: 0x2a1c12 }); // Haft: Mütze ab
    const seed = (beard: 1 | 2) => playerLook({ outfit: 0, hair: { beard } }).seed! * 0.97 > 0.45; // Grenze Stoppeln/Vollbart, siehe humanBody.ts
    expect([seed(1), seed(2)]).toEqual([false, true]);
  });

  it('das Menü markiert, was man trägt', () => {
    const html = shopMenuHtml({ kind: 'barber', priceFactor: 1, fuelDebt: 0, msg: '', hair: { cut: 0 } });
    expect(html.match(/trägst du/g)).toHaveLength(3); // Glatze, glatt rasiert, Naturton
    expect(html).toContain('sh-long');
    expect(restyled({ cut: 0 }, CUTS.findIndex((c) => c.cut === 0))).toBeNull();
  });
});

describe('Friseure in der Stadt', () => {
  const chunks: ReturnType<typeof generateChunk>[] = []; for (let x = -4; x < 4; x++) for (let z = -4; z < 4; z++) chunks.push(generateChunk(x, z));
  const shops = chunks.flatMap((c) => c.shops);
  it('es gibt genug davon, einer liegt nahe am Start', () => {
    const b = shops.filter((s) => s.kind === 'barber');
    expect(b.length).toBeGreaterThan(18);
    expect(b.length).toBeLessThan(80);
    expect(Math.min(...b.map((s) => Math.hypot(s.x - 12, s.z - 62)))).toBeLessThan(350);
  });
  it('verdrängen keinen anderen Laden: je Haus höchstens ein Eingang', () => {
    for (const s of shops.filter((q) => q.kind === 'barber')) expect(shops.filter((q) => q !== s && Math.hypot(q.x - s.x, q.z - s.z) < 9), `${s.x},${s.z}`).toEqual([]);
  });
  it('mit Schild und Türen auf dem Gehweg', () => {
    for (const c of chunks) for (const s of c.shops) if (s.kind === 'barber') expect(c.labels.some((l) => l.style === 'shopbarber' && Math.hypot(l.x - s.x, l.z - s.z) < 1)).toBe(true);
  });
});
