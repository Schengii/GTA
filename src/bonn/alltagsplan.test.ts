import { describe, expect, it } from 'vitest';
import { ortszeit } from '../world/wochentag';
import { THEATERPLATZ, GAERTEN, WIESE, aueGarten, biergarten, drin, hofgarten, kurve, markt, offen, schultor, theaterplatz } from './alltagsplan';

const ja = () => true;
describe('Alltag in Bonn', () => {
  it('Öffnungszeiten gelten auch über Mitternacht', () => { expect(offen(12, 11, 23)).toBe(true); expect(offen(23, 11, 23)).toBe(false); expect(offen(0.5, 17, 25)).toBe(true); expect(offen(2, 17, 25)).toBe(false); expect(kurve([[0, 0], [2, 4]], 1)).toBe(2); });
  it('Wochenmarkt: Stände in Paaren mit freier Gasse, abends und nachts leer', () => {
    const m = markt(ja); expect(m.staende.length).toBeGreaterThan(22);
    for (const a of m.staende) { expect(a.von).toBeLessThan(8); expect(a.bis).toBeGreaterThan(18); for (const b of m.staende) if (a !== b) expect(Math.abs(a.x - b.x) > 5 || Math.abs(a.z - b.z) > 4.2).toBe(true); }
    for (const p of m.plaetze) for (const s of m.staende) expect(Math.abs(p.x - s.x) < 1.8 && Math.abs(p.z - s.z) < 1.2).toBe(false);
    expect(m.andrang(ortszeit(17.5, m.woche, 0), 0)).toBeGreaterThan(0); expect(m.andrang(ortszeit(17.5, m.woche, 5), 0)).toBe(0); expect(m.andrang(ortszeit(11, m.woche, 5), 0)).toBe(1); expect(m.andrang(ortszeit(11, m.woche, 6), 0)).toBe(0); // samstags bis 17 Uhr, sonntags zu
    expect(m.andrang(11, 0)).toBe(1); expect(m.andrang(11, 1)).toBeLessThan(0.6); expect(m.andrang(21, 0)).toBe(0); expect(m.andrang(3, 0)).toBe(0);
  });
  it('Biergärten: Tische liegen im Garten, überlappen nicht, und jeder Garten hat einen Ausschank', () => {
    for (const g of GAERTEN) {
      const o = biergarten(g, ja), t = o.dinge.filter((d) => d.m === 'AL-garnitur'); expect(t.length, g.name).toBeGreaterThan(2); expect(o.dinge.filter((d) => d.m === 'AL-ausschank').length, g.name).toBe(1);
      for (const d of o.dinge) expect(drin(g.ring, d.x, d.z), `${g.name} ${d.m}`).toBe(true);
      for (const a of t) for (const b of t) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.7);
      expect(o.andrang(g.zeit[0] - 0.5, 0), g.name).toBe(0); expect(o.andrang(19.5, 0), g.name)[g.zeit[1] > 19.5 ? 'toBeGreaterThan' : 'toBe'](g.zeit[1] > 19.5 ? 0.5 : 0); expect(o.andrang(17.6, 1)).toBeLessThan(0.1);
    }
  });
  it('Theaterplatz: Tische in den Flächen des Lageplans, eigene Nummern je Gaststätte, bedient wird aus dem Haus', () => {
    const o = theaterplatz(ja), t = o.dinge.filter((d) => d.m === 'AL-garnitur'); expect(t.length).toBeGreaterThan(7); expect(new Set(t.map((d) => d.tisch)).size).toBe(t.length); expect(o.dinge.some((d) => d.m === 'AL-ausschank')).toBe(false);
    for (const d of t) expect(THEATERPLATZ.flaechen.some((r) => drin(r, d.x, d.z))).toBe(true); for (const p of o.plaetze) expect(t.some((d) => d.tisch === p.gruppe && Math.hypot(d.x - p.x, d.z - p.z) < 1.5)).toBe(true); expect(o.andrang(9, 0)).toBe(0); expect(o.andrang(19, 0)).toBeGreaterThan(0.9); expect(o.andrang(23, 0)).toBe(0);
  });
  it('Wer sitzt, schaut zum Tisch', () => { const w = 0.7, o = aueGarten([[10, 20, w]]); expect(o.plaetze.length).toBe(6); for (const p of o.plaetze) { const nx = p.x + Math.sin(p.ry) * 0.66, nz = p.z + Math.cos(p.ry) * 0.66; expect(Math.abs((nx - 10) * Math.sin(w) + (nz - 20) * Math.cos(w))).toBeLessThan(0.05); } });
  it('Hofgarten: Gruppen auf der Wiese, bei Regen und nachts niemand', () => { const o = hofgarten(ja); expect(o.dinge.length).toBeGreaterThan(12); for (const d of o.dinge) expect(drin(WIESE, d.x, d.z)).toBe(true); expect(o.andrang(18, 0)).toBe(1); expect(o.andrang(18, 0.5)).toBe(0); expect(o.andrang(2, 0)).toBe(0); expect(o.andrang(23, 0)).toBe(0); });
  it('Schultor: morgens und mittags Betrieb, dazwischen und am Wochenende leer; verstellte Stellen bleiben frei', () => { const o = schultor(0, 0, 0, false, ja); expect(o.andrang(ortszeit(7.8, o.woche, 5), 0)).toBe(0); expect(o.andrang(ortszeit(7.8, o.woche, 4), 0)).toBe(1); expect(o.plaetze.length).toBe(6); expect(o.andrang(7.8, 0)).toBe(1); expect(o.andrang(10, 0)).toBe(0); expect(o.andrang(13, 0)).toBeGreaterThan(0.8); expect(schultor(0, 0, 0, false, () => false).plaetze.length).toBe(0); });
});
