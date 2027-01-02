import { describe, expect, it } from 'vitest';
import { ARC, createHud, createLine, DELTA_SHOW, dialTop, starsHtml, wayBeats, XP_SHOW, type HudStats } from './hud';

function setup() {
  let writes = 0;
  const els = new Map<string, { text: string; html: string; css: Record<string, string>; cls: Set<string> }>();
  const of = (id: string) => { if (!els.has(id)) els.set(id, { text: '', html: '', css: {}, cls: new Set() }); return els.get(id)!; };
  const hud = createHud((id) => {
    const e = of(id);
    return {
      get textContent() { return e.text; }, set textContent(v) { writes++; e.text = v ?? ''; },
      get innerHTML() { return e.html; }, set innerHTML(v) { writes++; e.html = v; },
      style: { setProperty: (k, v) => { writes++; e.css[k] = v; } },
      classList: { toggle: (c, on) => { writes++; if (on) e.cls.add(c); else e.cls.delete(c); } },
    };
  });
  return { hud, of, writes: () => writes };
}
const S: HudStats = { stars: 0, searching: false, money: 500, health: 200, maxHealth: 200, armor: 0, level: 1, into: 0, need: 100, fraction: 0 };

describe('HUD', () => {
  it('schreibt nur bei Änderung in die Seite', () => {
    const { hud, writes } = setup();
    hud.stats(0.02, S); hud.clock('10:00'); hud.drive(null);
    const n = writes();
    for (let i = 0; i < 50; i++) { hud.stats(0.02, { ...S }); hud.clock('10:00'); hud.drive(null); }
    expect(writes()).toBe(n);
  });
  it('zählt Geldbewegungen zusammen, zeigt den Startbetrag nicht als Gewinn und blendet aus', () => {
    const { hud, of } = setup();
    hud.stats(0.1, S);
    expect(of('cash').cls.has('on')).toBe(false);
    hud.stats(0.1, { ...S, money: 550 }); hud.stats(0.1, { ...S, money: 620 });
    expect(of('cash').text).toBe('+120 €');
    expect(of('cash').cls.has('on')).toBe(true);
    hud.stats(DELTA_SHOW + 0.1, { ...S, money: 620 });
    expect(of('cash').cls.has('on')).toBe(false);
    hud.stats(0.1, { ...S, money: 600 });
    expect(of('cash').text).toBe('−20 €');
    expect(of('cash').cls.has('minus')).toBe(true);
  });
  it('warnt bei wenig Leben und blendet die leere Weste aus', () => {
    const { hud, of } = setup();
    hud.stats(0.1, { ...S, health: 40, armor: 50 });
    expect(of('hp').css.width).toBe('20%');
    expect(of('hpbar').cls.has('low')).toBe(true);
    expect(of('armorbar').cls.has('none')).toBe(false);
    hud.stats(0.1, { ...S, health: 0 });
    expect(of('hpbar').cls.has('low')).toBe(false);
    expect(of('armorbar').cls.has('none')).toBe(true);
  });
  it('hebt den Levelbalken nur nach neuen XP hervor', () => {
    const { hud, of } = setup();
    hud.stats(0.1, S);
    expect(of('lvl').cls.has('on')).toBe(false);
    hud.stats(0.1, { ...S, into: 10 });
    expect(of('lvl').cls.has('on')).toBe(true);
    hud.stats(XP_SHOW, { ...S, into: 10 }); hud.stats(0.1, { ...S, into: 10 });
    expect(of('lvl').cls.has('on')).toBe(false);
  });
  it('Tacho: Bogen bleibt in der Skala, Tankwarnung', () => {
    const { hud, of } = setup();
    hud.drive({ kmh: 400, top: 140, gear: '5', rpm: 1.2, fuel: 8 });
    expect(of('arcspeed').css['stroke-dasharray']).toBe(`${ARC} 100`);
    expect(of('speed').cls.has('lowfuel')).toBe(true);
    expect(of('speed').cls.has('on')).toBe(true);
    hud.drive(null);
    expect(of('speed').cls.has('on')).toBe(false);
    expect(dialTop(38)).toBe(140);
    expect(dialTop(5)).toBe(60);
  });
  it('Sterne', () => { expect(starsHtml(2, true)).toContain('★★<span class="off">★★★</span>'); });
});

describe('Zielzeile', () => {
  it('kommt einmal je Bild in die Seite und nur bei neuem Text', () => {
    const writes: (string | null)[] = [], line = createLine({ get textContent() { return ''; }, set textContent(v) { writes.push(v); } });
    for (const t of ['Fahr hin · 9 m', 'Fahr hin · 9 m', 'Fahr hin · 8 m']) { line.textContent = ''; line.textContent = t; line.show(); }
    expect(writes).toEqual(['Fahr hin · 9 m', 'Fahr hin · 8 m']);
  });
  it('Kartenmarkierung verdrängt nur das Angebot', () => {
    expect([null, '', 'Gelber Marker: Botenfahrt · 40 m', 'Taxi: Fahrgast abholen · 12 m', 'Botenfahrt: Abholen · 40 m · 90 s'].map(wayBeats)).toEqual([true, true, true, false, false]);
  });
});
