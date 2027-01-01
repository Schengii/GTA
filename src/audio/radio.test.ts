import { describe, expect, it } from 'vitest';
import { SENDER } from './radio';
import { komponiere, midi, sekunden, zufall, type Stil } from './musik';
import { FRIST, Redaktion, uhrzeit, type Beitrag, type RadioLage, type Vorfall } from './redaktion';
import { sprechtext } from './stimme';
import { RATE, rechne } from './klang';
import { falschfahrt } from './radioLage';

const RUHE: RadioLage = { stunde: 14.5, bonn: true, regen: 0, nebel: 0, sand: 0, jahr: 1, flut: false, sterne: 0, sicht: false, ort: 'Reuterstraße, Höhe Kaiserstraße', richtung: 'Süden', wagen: 'Kombi, Farbe silbern', ende: 'frei', vorfaelle: [], blitzer: [], falsch: null };
const text = (b: Beitrag | null) => b?.saetze.join(' ') ?? '';
/** Lässt die Redaktion `s` Sekunden zusehen und sammelt alles Dringende. */
function schau(r: Redaktion, l: RadioLage, s: number): Beitrag[] { const out: Beitrag[] = []; for (let t = 0; t < s; t += 0.5) { r.update(0.5, l); const b = r.dringend(); if (b) out.push(b); } return out; }

describe('Radio: Musik', () => {
  it('jeder Sender hat Stücke mit hörbaren Tönen, die in ihren Abschnitt passen', () => {
    for (const { stil } of SENDER) for (let seed = 0; seed < 12; seed++) {
      const s = komponiere(stil, seed); expect(s.titel.length).toBeGreaterThan(4); expect(s.bpm).toBeGreaterThan(50);
      for (const a of s.abschnitte) {
        expect(a.noten.length, `${s.titel} ${a.id}`).toBeGreaterThan(3); expect(sekunden(s, a)).toBeLessThan(28);
        for (const n of a.noten) { expect(n.t).toBeGreaterThanOrEqual(-1e-6); expect(n.t).toBeLessThan(a.schlaege); expect(n.d).toBeGreaterThan(0); if (n.n) { expect(n.n, `${s.titel} ${a.id} ${n.i}`).toBeGreaterThan(23); expect(n.n).toBeLessThan(104); } }
      }
      if (stil !== 'bett') { const dauer = s.abschnitte.reduce((t, a) => t + sekunden(s, a), 0); expect(dauer, s.titel).toBeGreaterThan(50); expect(dauer).toBeLessThan(260); }
    }
  });
  it('gleicher Startwert ergibt dasselbe Stück, ein anderer ein anderes', () => {
    expect(komponiere('pop', 5)).toEqual(komponiere('pop', 5)); expect(komponiere('pop', 5)).not.toEqual(komponiere('pop', 6)); expect(new Set(Array.from({ length: 30 }, (_, i) => komponiere('rock', i).titel)).size).toBeGreaterThan(15);
  });
  it('Refrains sind gleich, damit man sie wiedererkennt; Melodietöne liegen in der Tonleiter', () => {
    const s = komponiere('synth', 4), ref = s.abschnitte.filter((a) => a.id === 'refrain'); expect(ref.length).toBeGreaterThan(1); expect(ref[0]).toBe(ref[1]);
    for (const stil of ['pop', 'lofi', 'synth', 'rock'] as Stil[]) { const q = komponiere(stil, 9), toene = new Set(q.abschnitte.flatMap((a) => a.noten).filter((n) => ['melodie', 'zupf', 'flaeche', 'epiano'].includes(n.i)).map((n) => n.n % 12)); expect(toene.size).toBeLessThanOrEqual(7); }
  });
  it('Klassik: Themen wie notiert', () => {
    const ode = komponiere('klassik', 0), oben = ode.abschnitte.flatMap((a, i) => a.noten.map((n) => ({ ...n, t: n.t + i * 32 }))).filter((n) => n.t < 64);
    expect(oben.slice(0, 15).map((n) => n.n + 12)).toEqual(['F#4', 'F#4', 'G4', 'A4', 'A4', 'G4', 'F#4', 'E4', 'D4', 'D4', 'E4', 'F#4', 'F#4', 'E4', 'E4'].map(midi)); expect(ode.abschnitte.reduce((n, a) => n + a.schlaege, 0)).toBe(192);
    expect(komponiere('klassik', 1).titel).toBe('Für Elise'); expect([midi('A4'), midi('C4'), midi('Bb3'), midi('H3')]).toEqual([69, 60, 58, 59]); expect(() => midi('X1')).toThrow();
  });
});

describe('Radio: Klang', () => {
  /** Anteil der Frequenz `f` am Signal (Goertzel). */
  const anteil = (x: Float32Array, f: number) => { const w = 2 * Math.PI * f / RATE, c = 2 * Math.cos(w), n = 16384, a0 = 4000; let a = 0, b = 0; for (let i = 0; i < n; i++) { const s = x[a0 + i] + c * a - b; b = a; a = s; } return Math.sqrt(a * a + b * b - c * a * b) / n; };
  it('jedes Tonhöhen-Instrument klingt auf der notierten Höhe und verstummt am Ende', () => {
    for (const [i, stil] of [['bass', 'pop'], ['sub', 'lofi'], ['flaeche', 'synth'], ['zupf', 'pop'], ['epiano', 'lofi'], ['melodie', 'pop'], ['melodie', 'synth'], ['chor', 'pop'], ['klavier', 'klassik'], ['streicher', 'klassik'], ['gitarre', 'rock']] as const) {
      const { l } = rechne({ stil, titel: '', interpret: '', bpm: 60, abschnitte: [] }, { id: 'x', schlaege: 2, noten: [{ t: 0, d: 1.2, i, n: 57, v: 0.8 }] }), f = 220; expect(anteil(l, f), i).toBeGreaterThan(3 * anteil(l, f * 1.06)); expect(anteil(l, f), i).toBeGreaterThan(3 * anteil(l, f / 1.06)); expect(Math.abs(l[l.length - 1]), i).toBeLessThan(0.02);
    }
  });
  it('alle Sender sind ähnlich laut, nichts übersteuert', () => {
    for (const { stil } of SENDER) { const s = komponiere(stil, 1), a = s.abschnitte[1], { l, r } = rechne(s, a), n = Math.floor(sekunden(s, a) * RATE); let e = 0, spitze = 0; for (let i = 0; i < n; i++) { e += l[i] ** 2 + r[i] ** 2; spitze = Math.max(spitze, Math.abs(l[i])); } const rms = Math.sqrt(e / 2 / n); expect(rms, stil).toBeGreaterThan(0.08); expect(rms, stil).toBeLessThan(0.2); expect(spitze, stil).toBeLessThan(0.97); }
  }, 20000);
});

describe('Radio: Redaktion', () => {
  const stau = (k: object, mehr: Partial<Vorfall> = {}): Vorfall => ({ k, art: 'stau', ort: 'A 565, Höhe Poppelsdorf', name: 'A 565', laenge: 640, d: 300, ...mehr });
  it('ohne Ereignisse bleibt das Programm ungestört', () => { expect(schau(new Redaktion(), RUHE, 200)).toEqual([]); });
  it('Stau: einmal gemeldet mit Länge und Rettungsgasse, später aufgehoben', () => {
    const r = new Redaktion(zufall(1)), k = {}, an = schau(r, { ...RUHE, vorfaelle: [stau(k)] }, 120); expect(an.length).toBe(1); expect(an[0].art).toBe('verkehr'); expect(text(an[0])).toContain('600 Meter Stau'); expect(text(an[0])).toContain('Rettungsgasse');
    const weg = schau(r, RUHE, 60); expect(weg.length).toBe(1); expect(text(weg[0])).toContain('A 565: Die Störung ist vorbei');
  });
  it('kurze Störungen meldet niemand, neue frühestens nach der Pause', () => {
    const r = new Redaktion(); expect(schau(r, { ...RUHE, vorfaelle: [stau({})] }, FRIST.vorfall - 1)).toEqual([]); expect(schau(r, RUHE, 30)).toEqual([]);
    const a = stau({}), b = stau({}, { art: 'brand', name: 'B 9', ort: 'B 9' }); expect(schau(r, { ...RUHE, vorfaelle: [a] }, 10).length).toBe(1); const l = { ...RUHE, vorfaelle: [a, b] }; expect(schau(r, l, 20)).toEqual([]); expect(text(schau(r, l, 40)[0])).toContain('brennt');
  });
  it('Verfolgung: Eilmeldung, Ausweitung, verlorener Sichtkontakt, Festnahme', () => {
    const r = new Redaktion(), l = { ...RUHE, sterne: 2, sicht: true }, erste = schau(r, l, 12); expect(erste.length).toBe(1); expect(erste[0].rang).toBe(2); expect(text(erste[0])).toContain('Kombi, Farbe silbern');
    expect(text(schau(r, { ...l, sterne: 4 }, 1)[0])).toContain('GSG 9'); const weg = { ...l, sterne: 4, sicht: false }; expect(text(schau(r, weg, 20)[0])).toContain('Sichtkontakt verloren'); expect(text(r.nachrichten('Info 24'))).toContain('dauert die Verfolgung');
    const ende = schau(r, { ...RUHE, ende: 'gefasst' }, 5); expect(text(ende[0])).toContain('festgenommen'); expect(text(r.nachrichten('Info 24'))).toContain('festgenommen');
  });
  it('ein Stern reicht nicht, kurze Fahndungen bleiben unbemerkt; außerhalb von Bonn keine GSG 9', () => {
    const r = new Redaktion(); expect(schau(r, { ...RUHE, sterne: 1, sicht: true }, 60)).toEqual([]); schau(r, { ...RUHE, sterne: 2, sicht: true }, 4); expect(schau(r, RUHE, 10)).toEqual([]);
    const l = { ...RUHE, bonn: false, sterne: 3, sicht: true }; schau(r, l, 10); expect(text(schau(r, { ...l, sterne: 4 }, 1)[0])).not.toContain('GSG');
  });
  it('Falschfahrer: sofort Warnung, später Entwarnung', () => {
    const r = new Redaktion(), b = schau(r, { ...RUHE, falsch: 'A 562' }, 6); expect(b.length).toBe(1); expect(b[0].rang).toBe(2); expect(text(b[0])).toContain('Falschfahrer'); expect(text(schau(r, RUHE, 10)[0])).toContain('besteht nicht mehr');
  });
  it('Warnungen vor Gewitter, Nebel und Hochwasser je einmal', () => {
    const r = new Redaktion(); expect(schau(r, { ...RUHE, regen: 1 }, 60).map((b) => b.art)).toEqual(['warnung']); expect(text(schau(r, { ...RUHE, nebel: 1 }, 60)[0])).toContain('Nebel'); expect(schau(r, { ...RUHE, flut: true }, 60).map((b) => b.saetze[0])).toEqual(['Hochwasserwarnung für Bonn.']);
  });
  it('Nachrichten, Wetter, Blitzer, Moderation', () => {
    const r = new Redaktion(zufall(3)); r.update(1, { ...RUHE, blitzer: ['Kaiserstraße', 'Reuterstraße', 'Kaiserstraße'] }); expect(text(r.nachrichten('Rock 99'))).toContain('14 Uhr 30. Rock 99'); expect(text(r.blitzer())).toMatch(/Kaiserstraße und Reuterstraße|Reuterstraße und Kaiserstraße/); expect(text(r.wetterbericht())).toMatch(/27 Grad/); expect(text(r.verkehr())).toContain('keine Störungen');
    r.update(1, { ...RUHE, jahr: 3, stunde: 2 }); expect(text(r.wetterbericht())).toContain('2 Grad unter null'); expect(r.blitzer()).toBeNull(); expect(text(r.moderation('Rock 99', 'Laut.', { titel: 'A', interpret: 'B' }, null))).toContain('„A“'); r.melde('Überfall: Juwelier.'); expect(text(r.dringend())).toContain('Juwelier'); expect(uhrzeit(0)).toBe('0 Uhr');
  });
  it('Aussprache: Notruf und Kürzel', () => { expect(sprechtext('Wählen Sie die 110. „GSG 9“ und SEK')).toBe('Wählen Sie die eins eins null. G S G neun und S E K'); });
  it('Falschfahrt nur auf Autobahnen und nur gegen die Richtung', () => {
    const t = (cls: number) => ({ data: { ways: [{ cls, flags: 1, w: 80, name: 'A 562' }] }, drive: { near: () => [0], edges: [{ way: 0, pts: [0, 0, 0, 100], go: 1, back: Infinity }], project: (_: number, x: number, z: number) => ({ d: Math.abs(x), s: z }) } }) as never;
    expect(falschfahrt(t(0), 1, 50, 0, -20)).toBe('A 562'); expect(falschfahrt(t(0), 1, 50, 0, 20)).toBeNull(); expect(falschfahrt(t(0), 1, 50, 0, -3)).toBeNull(); expect(falschfahrt(t(3), 1, 50, 0, -20)).toBeNull(); expect(falschfahrt(t(0), 12, 50, 0, -20)).toBeNull();
  });
});
