/**
 * Anzeige oben rechts (Sterne, Geld, Leben, Weste, Level) und der Tacho unten rechts. Schreibt nur bei Änderung in die Seite
 * (vorher jedes Bild, auch `innerHTML`). Elemente kommen von außen, daher ohne DOM testbar.
 */
import { money } from './html';

export interface HudEl {
  textContent: string | null;
  innerHTML: string;
  style: { setProperty(k: string, v: string): void };
  classList: { toggle(c: string, on: boolean): unknown };
}
export interface HudStats { stars: number; searching: boolean; money: number; health: number; maxHealth: number; armor: number; level: number; into: number; need: number; fraction: number }
export interface Drive { kmh: number; top: number; gear: string; rpm: number; fuel: number }

/** So lange werden Geldbewegungen zusammengezählt und angezeigt (s); solange bleibt der Levelbalken nach neuen XP hell. */
export const DELTA_SHOW = 2.6, XP_SHOW = 5;
export const LOW_HEALTH = 0.3, LOW_FUEL = 15;
/** Länge des Tachobogens in Prozent (`pathLength` 100 = voller Kreis): 270 Grad, unten offen. */
export const ARC = 75;

/** Skalenende des Tachos: Höchsttempo auf 20 km/h aufgerundet, mindestens 60. */
export const dialTop = (maxSpeed: number) => Math.max(60, Math.ceil((maxSpeed * 3.6) / 20) * 20);
export const starsHtml = (n: number, searching: boolean) => '★'.repeat(n) + `<span class="off">${'★'.repeat(5 - n)}</span>` + (searching ? ' <span class="srch">POLIZEI SUCHT</span>' : '');

/**
 * Zielzeile, in die mehrere Stellen je Bild schreiben (Story, Mission, Taxi, Einsatz, Karte). Gesammelt wird hier, `show` bringt einmal je Bild
 * das Ergebnis in die Seite, und nur wenn es sich geändert hat: Auch gleicher Text baut das Element sonst jedes Mal neu auf.
 */
export function createLine(el: Pick<HudEl, 'textContent'>) {
  let shown: string | null = null;
  return {
    textContent: '' as string | null,
    show() { if (this.textContent !== shown) el.textContent = shown = this.textContent; },
  };
}
/** Die Zeile zur Kartenmarkierung verdrängt nur das Angebot (Gelber Marker), nie ein laufendes Ziel. */
export const wayBeats = (line: string | null) => !line || line.startsWith('Gelber Marker');

export function createHud(get: (id: string) => HudEl) {
  const last = new Map<string, string>();
  const changed = (key: string, v: string) => last.get(key) !== v && (last.set(key, v), true);
  const text = (id: string, v: string) => { if (changed(id, v)) get(id).textContent = v; };
  const prop = (id: string, k: string, v: string) => { if (changed(id + k, v)) get(id).style.setProperty(k, v); };
  const flag = (id: string, c: string, on: boolean) => { if (changed(id + '.' + c, String(on))) get(id).classList.toggle(c, on); };
  const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 1000) / 10}%`;
  let shown = NaN, cash = NaN, delta = 0, deltaT = 0, xp = '', xpT = 0;

  return {
    stats(dt: number, s: HudStats) {
      const stars = starsHtml(s.stars, s.searching);
      if (changed('stars', stars)) get('stars').innerHTML = stars;
      if (s.money !== shown) text('money', money(shown = s.money)); // Zahlen formatieren ist teuer
      // Geldbewegung: schnell aufeinanderfolgende Beträge werden zusammengezählt
      const now = Math.round(s.money);
      if (!Number.isNaN(cash) && now !== cash) { delta = (deltaT > 0 ? delta : 0) + now - cash; deltaT = DELTA_SHOW; }
      cash = now;
      if (deltaT > 0) {
        deltaT -= dt;
        text('cash', (delta < 0 ? '−' : '+') + money(Math.abs(delta)));
        flag('cash', 'minus', delta < 0);
      }
      flag('cash', 'on', deltaT > 0 && delta !== 0);
      const hp = s.health / s.maxHealth;
      prop('hp', 'width', pct(hp));
      prop('hpghost', 'width', pct(hp));
      flag('hpbar', 'low', hp > 0 && hp < LOW_HEALTH);
      prop('armor', 'width', pct(s.armor / 100));
      flag('armorbar', 'none', s.armor <= 0);
      text('lvltxt', s.need ? `Level ${s.level} · ${s.into}/${s.need} XP` : `Level ${s.level} (Höchststufe)`);
      prop('lvlfill', 'width', pct(s.fraction));
      const x = `${s.level}/${s.into}`;
      if (x !== xp) { xpT = xp ? XP_SHOW : 0; xp = x; } else xpT -= dt;
      flag('lvl', 'on', xpT > 0);
    },
    clock(t: string) { text('clock', t); },
    /** Tacho; `null` zu Fuß. */
    drive(d: Drive | null) {
      flag('speed', 'on', !!d);
      if (!d) return;
      const arc = (id: string, x: number) => prop(id, 'stroke-dasharray', `${Math.round(Math.max(0, Math.min(1, x)) * ARC * 10) / 10} 100`);
      text('kmh', String(Math.round(d.kmh)));
      text('gear', d.gear);
      arc('arcspeed', d.kmh / d.top);
      arc('arcrpm', d.rpm);
      flag('arcrpm', 'red', d.rpm > 0.9);
      prop('tank', 'width', pct(d.fuel / 100));
      text('tanktxt', `Tank ${Math.round(d.fuel)} %`);
      flag('speed', 'lowfuel', d.fuel < LOW_FUEL);
    },
  };
}
