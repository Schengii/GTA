import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PoliceManager } from '../npc/police';
import { kraefte } from '../npc/ortsKraefte';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import { Behoerden, FRIST } from './behoerden';
import { dauerVon, folge, Funk, gespraech, type Spruch } from './funk';
import { FEST, HUBSCHRAUBER, klinikName } from './funklage';
import { anfahrt, buchstabiert, farbname, meter, ortsangabe, querstrasse, wagenText, zahl } from './funksprache';
import { FunkVerkehr, type FunkLage } from './funkverkehr';
import { Lagebild } from './lagebild';
import { bonnTown, setBonnBase } from './region';
import { bonnDatei as load } from './testdaten';
import { BonnTown } from './town';

let town: BonnTown;
beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); bonnTown.map = town; });
const s = (text: string, m: Partial<Spruch> = {}): Spruch => ({ kanal: 'polizei', von: 'a', an: 'b', text, ...m });
const stelle = () => { const e = town.drive.edges.find((q) => town.data.ways[q.way].name === 'Adenauerallee' && q.len > 60)!; return { x: e.pts[0], z: e.pts[1] }; };

describe('Gespräch', () => {
  it('Antwort kommt vor allem anderen, nur ein Notruf geht dazwischen', () => {
    const f = new Funk(), gehoert: string[] = [], lauf = () => { for (let i = 0; i < 600; i++) { f.update(0.1); const a = f.aktiv?.s.text; if (a && gehoert[gehoert.length - 1] !== a) gehoert.push(a); } };
    f.sende(gespraech(s('Frage'), s('Antwort'), s('Verstanden'))); f.sende(s('wichtig', { rang: 1 })); f.sende(s('Alltag')); f.update(0.1); expect(f.aktiv?.s.text).toBe('wichtig'); lauf(); expect(gehoert).toEqual(['wichtig', 'Frage', 'Antwort', 'Verstanden', 'Alltag']);
    gehoert.length = 0; f.sende(gespraech(s('Frage'), s('Antwort'))); f.update(0.1); f.sende(s('Notruf', { rang: 2 })); lauf(); expect(gehoert).toEqual(['Notruf', 'Antwort']);
  });
  it('fällt ein Gespräch aus, treten alle Folgen trotzdem ein', () => {
    const f = new Funk(), n: number[] = [], kette = () => gespraech(s('1', { los: () => n.push(1) }), s('2', { los: () => n.push(2) }), s('3', { los: () => n.push(3) })); folge(kette()); expect(n).toEqual([1, 2, 3]);
    n.length = 0; f.sende(s('lang'.repeat(30))); f.update(0.1); f.sende({ ...kette(), frist: 1 }); f.update(1.5); expect(n).toEqual([1, 2, 3]);
  });
});

describe('Funksprache', () => {
  it('Ort mit Querstraße: Beide Straßen treffen sich wirklich dort', () => {
    const p = stelle(), q = querstrasse(town, 'Adenauerallee', p.x, p.z)!; expect(q.d).toBeLessThan(140); expect(ortsangabe(town, p.x, p.z)).toMatch(/^Adenauerallee, (Ecke|Höhe) /); expect(town.data.ways.some((w) => w.name === q.name)).toBe(true); expect(q.name).not.toBe('Adenauerallee');
    expect(ortsangabe(null, 0, 0)).toBe('Stadtgebiet');
  });
  it('Farben, Entfernung, Anfahrt', () => {
    expect([0x101114, 0xc3c7cb, 0xf2f2f2, 0xc9302c, 0x2f6fb5, 0x3c8d4f, 0xf2c200, 0x8a5a2c].map(farbname)).toEqual(['schwarz', 'silbern', 'weiß', 'rot', 'blau', 'grün', 'gelb', 'braun']);
    expect(meter(43)).toBe('40 Meter'); expect(meter(260)).toBe('250 Meter'); expect(meter(1240)).toBe('1,2 Kilometer'); expect(anfahrt(0, -200, 0, 0)).toBe('kommen von Norden, noch 250 Meter'); expect(anfahrt(10, 0, 0, 0)).toBe('sind gleich da'); expect(anfahrt(0, 1500, 0, 0)).toContain('3 Minuten');
    expect(zahl(1, 'Person', 'Personen')).toBe('eine Person'); expect(zahl(3, 'Person', 'Personen')).toBe('drei Personen');
    const v = new Vehicle(VEHICLE_SPECS.wagon, -9800, -140, 0); expect(wagenText(v, 0xc3c7cb, true)).toMatch(/^Kombi, Farbe silbern, Kennzeichen BN-/); expect(wagenText(v, 0xc3c7cb, false)).not.toContain('BN-');
  });
});

describe('Lagebild und Absprachen', () => {
  it('Stellen erscheinen auf der Karte und verschwinden, wenn es sie nicht mehr gibt', () => { const l = new Lagebild(), a = {}, b = {}; l.melde(a, 'brand', 1, 2, 'x', 0); l.melde(b, 'stau', 3, 4, 'y', 0); l.melde(a, 'unfall', 1, 2, 'x', 5); expect(l.punkte().map((p) => p.glyph)).toEqual(['A', 'S']); l.raeume((k) => k === b); expect(l.stellen.size).toBe(1); });
  it('ohne Funkspruch gibt eine Frist den Schritt frei', () => { const b = new Behoerden(), e = {}; expect(b.freigabe(e, 'abschleppen')).toBe(false); b.erteile(e, 'rettung'); expect(b.freigabe(e, 'rettung')).toBe(true); expect(b.freigabe(e, 'abschleppen')).toBe(false); b.uhr = FRIST.abschleppen + 1; expect(b.freigabe(e, 'abschleppen')).toBe(true); });
  /** Ein Fahrzeugbrand von der Alarmierung bis zur Räumung; die Phasen setzt der Test wie `rescue.ts`. */
  it('Unfallstelle: Alarm, Absperrung, Freigabe, Abschleppauftrag, Reinigung, Freigabe der Straße', () => {
    const b = new Behoerden(); kraefte.bonn = b; const f = new FunkVerkehr(b), p = stelle(), wagen = (d: number) => ({ v: new Vehicle(VEHICLE_SPECS.van, p.x + d, p.z, 0), leaving: false }), police = new PoliceManager(new THREE.Scene(), []);
    const n: any = { wreck: new Vehicle(VEHICLE_SPECS.sedan, p.x, p.z, 0), phase: 'burn', fire: null, tow: null, cop: null, amb: null, copState: 'drive', ambState: 'pending', injured: {} }, auftrag: any = { einsatz: n, x: p.x, z: p.z, phase: 'bestellt', los: false, r: null, sauber: false }; let liegt = false;
    const raeum: any = { get auftraege() { return liegt ? [auftrag] : []; }, auftrag: () => (liegt ? auftrag : null), verschmutzt: () => { liegt = true; }, bestelle: () => { auftrag.los = true; } }, l: any = { police, stars: 0, x: p.x + 60, z: p.z, driving: null, sichtbar: false, medics: [], rescue: [n], fall: null, notrufe: [], bau: { jobs: [], active: null }, raeum, staus: [], kontrolle: null, an: true, ton: null, ende: 'frei', gross: null, regen: 0, glatt: false, eigen: false, vorlesen: false } satisfies Record<keyof FunkLage, unknown>;
    const lauf = (sek: number) => { for (let i = 0; i < sek * 20; i++) f.update(0.05, l); }, texte = () => f.funk.verlauf.map((q) => q.text).join('\n');
    lauf(7); expect(texte()).toContain('Fahrzeugbrand, Limousine, Adenauerallee'); expect(f.punkte()).toHaveLength(1); n.fire = wagen(70); n.cop = wagen(-70); n.phase = 'fireArrive'; lauf(6); expect(texte()).toContain('Einsatz übernommen, kommen von Osten');
    n.amb = wagen(70); n.ambState = 'wait'; n.copState = 'scene'; expect(b.freigabe(n, 'rettung')).toBe(false); n.cordon = { build: { done: true }, officers: [] }; lauf(12); expect(b.freigabe(n, 'rettung')).toBe(true); expect(texte()).toContain('Verstanden, gehen ran.');
    n.phase = 'spray'; n.ambState = 'treat'; lauf(12); n.ambState = 'done'; n.amb = null; lauf(22); expect(texte()).toMatch(/Wer hat Platz\?[\s\S]*nächste mit freiem Bett[\s\S]*Voranmeldung: eine verletzte Person, sind in etwa/); expect(b.freigabe(n, 'abschleppen')).toBe(false);
    n.phase = 'towWait'; lauf(18); expect(b.freigabe(n, 'abschleppen')).toBe(true); expect(texte()).toMatch(/Bitte abholen: Limousine/); n.tow = wagen(80); n.phase = 'towArrive'; lauf(6); n.phase = 'hook'; lauf(20); n.phase = 'haul'; lauf(1); expect(liegt).toBe(true); lauf(6); expect(auftrag.los).toBe(true); expect(b.freigabe(n, 'abbau')).toBe(false);
    l.rescue = []; auftrag.r = wagen(60); auftrag.phase = 'fahrt'; lauf(6); auftrag.phase = 'arbeit'; lauf(6); expect(f.handy()!.einheiten.map((e) => e.tut)).toContain('reinigt die Fahrbahn'); auftrag.phase = 'zurueck'; auftrag.sauber = true; lauf(12); expect(b.freigabe(n, 'abbau')).toBe(true); liegt = false; lauf(1); expect(f.punkte()).toHaveLength(0);
    const von = new Set(f.funk.verlauf.map((q) => q.kanal)); for (const k of ['gemeinsam', 'feuerwehr', 'rettung', 'abschlepp', 'stadt', 'polizei']) expect(von.has(k as never), k).toBe(true); expect(dauerVon('x')).toBeLessThan(2); kraefte.bonn = null;
  });
  it('fällt der Wagen der Stadt aus, geht die Straße trotzdem gleich wieder auf; Rufnamen wiederholen sich nicht', () => {
    const b = new Behoerden(), f = new FunkVerkehr(b), p = stelle(), n = {}, a: any = { einsatz: n, x: p.x, z: p.z, phase: 'fahrt', los: true, r: null, sauber: false }, auftraege: any[] = [a];
    const l: any = { police: new PoliceManager(new THREE.Scene(), []), stars: 0, x: p.x, z: p.z, driving: null, sichtbar: false, medics: [], rescue: [], fall: null, notrufe: [], bau: { jobs: [], active: null }, raeum: { auftraege }, staus: [], kontrolle: null, an: true, ton: null, ende: 'frei', gross: null, regen: 0, glatt: false, eigen: false, vorlesen: false }, lauf = (sek: number) => { for (let i = 0; i < sek * 20; i++) f.update(0.05, l); };
    lauf(1); expect(b.freigabe(n, 'abbau')).toBe(false); auftraege.length = 0; lauf(10); expect(b.freigabe(n, 'abbau')).toBe(true); expect(f.funk.verlauf.map((q) => q.text).join()).toContain('bauen die Absperrung ab');
    const namen = Array.from({ length: 20 }, () => (f as any).name({}, 'Streife')); expect(new Set(namen).size).toBe(20); expect(namen).not.toContain('Bonn 14');
  });
  const grund = () => { const p = stelle(); return { police: new PoliceManager(new THREE.Scene(), []), stars: 0, x: p.x, z: p.z, driving: null, sichtbar: false, medics: [], rescue: [], fall: null, notrufe: [], bau: { jobs: [], active: null }, raeum: null, staus: [], kontrolle: null, an: true, ton: null, ende: 'frei', gross: null, regen: 0, glatt: false, eigen: false, vorlesen: false } as any; };
  const wagen = (x: number, z: number) => ({ v: new Vehicle(VEHICLE_SPECS.van, x, z, 0), leaving: false }) as any, wrack = (p: { x: number; z: number }, m = {}): any => ({ wreck: new Vehicle(VEHICLE_SPECS.sedan, p.x, p.z, 0), phase: 'fireArrive', fire: null, tow: null, cop: null, amb: null, copState: 'drive', ambState: 'pending', injured: {}, ...m });
  const spiel = (l: any) => { const b = new Behoerden(), f = new FunkVerkehr(b); return { b, f, lauf: (s: number) => { for (let i = 0; i < s * 20; i++) { b.uhr += 0.05; f.update(0.05, l); } }, texte: () => f.funk.verlauf.map((q) => q.text).join('\n') }; };
  it('Rettungshubschrauber landet erst, wenn die Streife den Platz freigibt', () => {
    const l = grund(), op: any = { heli: { phase: 'hold' }, lz: { x: l.x + 40, z: l.z }, cop: wagen(l.x + 150, l.z), copState: 'drive' }, n = wrack(l, { heliOp: op, ambState: 'heli' }); l.rescue = [n]; const { b, f, lauf, texte } = spiel(l);
    lauf(24); expect(texte()).toContain('Wer sichert uns den Landeplatz?'); expect(f.punkte().some((p) => p.glyph === 'H')).toBe(true); expect(b.freigabe(n, 'landung')).toBe(false);
    op.copState = 'scene'; op.cordon = { build: { done: true } }; lauf(1); expect(b.freigabe(n, 'landung')).toBe(false); lauf(14); expect(b.freigabe(n, 'landung')).toBe(true); op.heli.phase = 'load'; lauf(8); op.heli.phase = 'lift'; lauf(16); expect(texte()).toContain('Schockraum ist frei'); expect(f.funk.verlauf.some((q) => q.von === HUBSCHRAUBER)).toBe(true);
    n.heliOp = undefined; lauf(2); expect(f.punkte().some((p) => p.glyph === 'H')).toBe(false);
  });
  it('ein festsitzender Wagen wird abgelöst, ein zerstörter vermisst gemeldet', () => {
    const l = grund(), n = wrack(l, { fire: wagen(l.x + 160, l.z) }); l.rescue = [n]; l.staus = [{ x: l.x + 180, z: l.z, laenge: 120, name: 'Adenauerallee' }]; const { b, f, lauf, texte } = spiel(l), r = n.fire; lauf(FEST.sekunden - 2); expect(texte()).not.toContain('Stehen im Stau'); lauf(40); expect(texte()).toContain('Stehen im Stau'); expect(b.umleiten(r.v)).toBe(true); expect(b.umleiten(r.v)).toBe(false);
    r.v.wrecked = true; n.fire = null; lauf(12); expect(texte()).toContain(`${f.name(r.v, 'Florian Bonn')}, bitte melden!`); expect(texte()).toContain('Ersatz rückt aus');
  });
  it('Halterabfrage: einmal je Wagen, mit Buchstabiertafel; die Antwort hängt davon ab, wem er gehört', () => {
    expect(buchstabiert('BN-K 123')).toBe('Berta Nordpol, Kaufmann, eins zwo drei');
    for (const eigen of [true, false]) {
      const l = grund(), v = new Vehicle(VEHICLE_SPECS.sedan, l.x, l.z, 0), cop = { vehicle: new Vehicle(VEHICLE_SPECS.sedan, l.x + 12, l.z, 0) }; Object.assign(l, { stars: 2, driving: v, sichtbar: true, eigen }); l.police.cops.push(cop); const { f, lauf } = spiel(l); lauf(60);
      const a = f.funk.verlauf.filter((q) => q.text.startsWith('Halterabfrage')); expect(a).toHaveLength(1); expect(f.funk.verlauf.some((q) => q.text.includes(eigen ? 'nicht als gestohlen gemeldet' : 'ist als gestohlen gemeldet'))).toBe(true);
    }
  });
  it('Großschadenslage, Gefahrenbereich und Wetter erreichen alle Dienste; Kliniken haben Namen', () => {
    const l = grund(); l.gross = { x: l.x, z: l.z }; l.rescue = [wrack(l, { fire: wagen(l.x + 30, l.z) }), wrack({ x: l.x + 20, z: l.z })]; l.regen = 0.8; l.stars = 3; l.sichtbar = true; const { f, lauf, texte } = spiel(l); lauf(70); for (const t of ['Großschadenslage', 'zweiter Zug rückt aus', 'bewaffneter Täter in der Nähe']) expect(texte()).toContain(t); expect(f.punkte().some((p) => p.glyph === '!')).toBe(true);
    l.gross = null; l.stars = 0; l.rescue = []; lauf(40); expect(texte()).toContain('Großschadenslage ist beendet'); const r = grund(); r.regen = 0.8; const q = spiel(r); q.lauf(8); expect(q.texte()).toContain('Fahrbahnen sind nass'); expect(klinikName(-9997, 3350)).toBe('Uniklinik Venusberg');
  });
  it('solange die Stimme spricht, wartet der nächste Spruch, aber nicht ewig', () => { const f = new Funk(); let redet = true; f.redet = () => redet; f.sende(s('eins')); f.sende(s('zwei')); f.update(0.1); f.update(dauerVon('eins') + 0.1); expect(f.aktiv?.s.text).toBe('eins'); redet = false; f.update(0.1); f.update(0.4); expect(f.aktiv?.s.text).toBe('zwei'); redet = true; f.update(99); expect(f.aktiv).toBeNull(); });
  it('am Handy: Filter wechselt, außerhalb Bonns gibt es keinen Funk', () => { const f = new FunkVerkehr(new Behoerden()); expect(f.handy()).toBeNull(); expect(f.anzeige.hoert(s('x', { kanal: 'stadt' }))).toBe(true); f.anzeige.filter = 1; expect(f.anzeige.hoert(s('x', { kanal: 'stadt' }))).toBe(false); expect(f.anzeige.hoert(s('x', { kanal: 'gemeinsam' }))).toBe(true); });
});

describe('Wegsuche der Einsatzwagen', () => {
  it('ist das Stück gesperrt, auf dem der Wagen steht, geht es andersherum weiter', () => {
    const g = town.drive, e = g.edges.find((q) => g.ways[q.way].name === 'Lennéstraße' && q.back < Infinity && q.go < Infinity && q.len > 100 && q.len < 130)!, m = g.cut(e, e.len / 2, e.len / 2)[0], p = { x: m.x, z: m.z }, z = { x: p.x + 500, z: p.z + 500 }, erst = g.spur(p, z, null)!.lanes[0], um = g.spur(p, z, null, (l) => (l === erst ? 60 : 0))!;
    expect(um.lanes[0]).toBe(erst ^ 1); expect(g.spur(p, z, null, () => 0)!.lanes[0]).toBe(erst);
  });
});
