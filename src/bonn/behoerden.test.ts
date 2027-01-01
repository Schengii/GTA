import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { VehicleSpec } from '../vehicles/vehicle';
import { PoliceManager } from '../npc/police';
import { kraefte } from '../npc/ortsKraefte';
import { spawnOnRoad } from '../traffic/responder';
import { amTau } from './abseilen';
import { Behoerden, BEREIT_R, kripo, naechsterWagen, WAGEN } from './behoerden';
import { dauerVon, Funk, richtung, SCHLANGE } from './funk';
import { sperrOrt, sperrTeile } from './sperre';
import { bonnTown, inBonn, setBonnBase } from './region';
import { bonnDatei as load } from './testdaten';
import { bonnDrive, bonnSpawn, bonnSpot, BonnTown } from './town';
import { createHuman } from '../npc/human';
import type { Officer } from '../npc/police';
import { FAECHER, naechstePhase, platz, Zugriff } from './zugriff';

let town: BonnTown, b: Behoerden;
beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); bonnTown.map = town; bonnTown.drive = bonnDrive; bonnTown.spawn = bonnSpawn; bonnTown.spot = bonnSpot; b = new Behoerden(); kraefte.bonn = b; });
/** Eine Hauptstraße mitten in Bonn mit Fahrtrichtung. */
const strasse = () => { const e = town.drive.edges.find((q) => town.data.ways[q.way].name === 'Adenauerallee' && q.len > 60)!, p = e.pts, l = Math.hypot(p[2] - p[0], p[3] - p[1]); return { x: p[0], z: p[1], dx: (p[2] - p[0]) / l, dz: (p[3] - p[1]) / l }; };

describe('Bonner Behörden', () => {
  it('4 Sterne: zwei Wagen des SEK, 5 Sterne: dazu die GSG 9, nie FBI oder Militär', () => {
    const da: VehicleSpec[] = []; for (let w; (w = naechsterWagen(4, da));) da.push(w); expect(da.map((d) => d.kraft)).toEqual(['sek', 'sek']);
    expect(naechsterWagen(5, da)?.kraft).toBe('gsg9'); expect(naechsterWagen(3, [])).toBeNull();
    for (const w of Object.values(WAGEN)) expect(w.name).not.toMatch(/FBI|Militär/);
  });
  it('BKA ermittelt bei getöteten Beamten, sonst das LKA', () => { expect(kripo(true).banner).toContain('BUNDES'); expect(kripo(false).banner).toContain('LANDES'); });
  it('Fahndung mit 5 Sternen in Bonn: Spezialkräfte steigen aus, keine Soldaten, keine Panzer', () => {
    const s = strasse(), vehicles: never[] = [], p = new PoliceManager(new THREE.Scene(), vehicles); let schuesse = 0, militaer = 0; p.onOfficerFire.push(() => schuesse++); p.onMilitary.push(() => militaer++);
    const phasen = new Set<string>(); for (let i = 0; i < 1600; i++) { p.update(0.05, 5, s.x, s.z, 0, null); for (const t of b.zugriff.trupps.values()) phasen.add(t.phase); }
    expect(p.officers.some((o) => o.army || o.soldier)).toBe(false); expect(p.cops.some((c) => c.vehicle.spec.kind === 'tank' || c.military)).toBe(false); expect(militaer).toBe(0);
    expect(p.officers.filter((o) => o.kraft === 'sek').length).toBeGreaterThan(1); expect(phasen.has('faechern') || phasen.has('zugriff')).toBe(true); expect(schuesse).toBeGreaterThan(0);
    for (const o of p.officers) expect(Number.isFinite(o.x) && Number.isFinite(o.z)).toBe(true); p.clear();
  }, 60000);
  it('Ermittler starten auf einer Bonner Straße nahe dem Tatort', () => { const s = strasse(), r = spawnOnRoad(new THREE.Scene(), [], WAGEN.LKA, s.x, s.z, s.x, s.z, undefined, [65, 95]); expect(r && Math.hypot(r.v.x - s.x, r.v.z - s.z)).toBeLessThan(400); });
});

describe('Zugriff', () => {
  it('sammeln, vorrücken, auffächern, zugreifen; bei Flucht zurück in die Reihe', () => {
    expect(naechstePhase({ phase: 'sammeln', t: 1 }, 2, 4, 30, true)).toBe('sammeln'); expect(naechstePhase({ phase: 'sammeln', t: 1 }, 4, 4, 30, true)).toBe('vor'); expect(naechstePhase({ phase: 'sammeln', t: 8 }, 1, 4, 30, true)).toBe('vor');
    expect(naechstePhase({ phase: 'vor', t: 1 }, 0, 4, FAECHER - 1, true)).toBe('faechern'); expect(naechstePhase({ phase: 'faechern', t: 3 }, 0, 4, 6, true)).toBe('zugriff'); expect(naechstePhase({ phase: 'zugriff', t: 3 }, 0, 4, 30, true)).toBe('vor');
  });
  it('Fächer: niemand steht in der Schusslinie eines anderen', () => {
    const p = [0, 1, 2, 3].map((i) => platz(i, 0.3, 0, 0)); for (const a of p) for (const c of p) if (a !== c) expect(Math.abs(Math.atan2(a.x, a.z) - Math.atan2(c.x, c.z))).toBeGreaterThan(0.4);
  });
  it('Blendgranate: fliegt auch ohne ihren Werfer zu Ende, zwei Trupps werfen zugleich, mit der Fahndung ist sie weg', () => {
    const scene = new THREE.Scene(), z = new Zugriff(); let knall = 0; z.onBlend = () => knall++;
    const trupp = (x: number) => { const k = {}; return [0, 1, 2].map((i) => { const human = createHuman({ shirt: 0, pants: 0, skin: 0xe8be96, scale: 1, hair: 0 }); scene.add(human.group); human.group.position.set(x + i, 0, 8); return { kraft: 'sek', trupp: k, state: 'run', hp: 100, x: x + i, z: 8, human } as unknown as Officer; }); };
    const a = trupp(0), c = trupp(-4), p = { officers: [...a, ...c] } as unknown as PoliceManager, lauf = (sek: number, stars = 4) => { for (let i = 0; i < sek * 20; i++) z.update(p, 0.05, stars, 0, 0, 0); }, luft = () => [...z.trupps.values()].map((t) => t.wurf?.m).filter((m) => m?.parent);
    lauf(1.5); expect(luft()).toHaveLength(2); expect(luft()[0]).not.toBe(luft()[1]);
    const t = [...z.trupps.values()][0], m = t.wurf!.m!; t.wurf!.wer.state = 'down'; lauf(2); expect(knall).toBe(2); expect(m.parent).toBeNull(); expect(luft()).toHaveLength(0);
    for (const q of z.trupps.values()) q.blend = 0; for (const o of p.officers) o.state = 'run'; for (const q of z.trupps.values()) { q.phase = 'faechern'; q.t = 0.6; } lauf(0.9); const da = luft(); expect(da.length).toBeGreaterThan(0); lauf(0.1, 0); expect(da.every((q) => !q!.parent)).toBe(true);
  });
  it('am Tau: gleitet abwärts und bremst vor dem Boden', () => { let v = 17; for (let t = 0.05; t < 8; t += 0.05) { const y = amTau(t, 17); expect(y).toBeLessThanOrEqual(v + 1e-9); expect(v - y).toBeLessThan(0.32); v = y; } expect(v).toBe(0); });
});

describe('Funk', () => {
  const s = (text: string, m = {}) => ({ kanal: 'polizei' as const, von: 'a', an: 'b', text, ...m });
  it('Folge tritt erst nach dem Durchsprechen ein', () => { const f = new Funk(); let da = false; f.sende(s('Stelle ist gesichert.', { los: () => { da = true; } })); f.update(0.1); expect(f.aktiv?.s.text).toBe('Stelle ist gesichert.'); expect(da).toBe(false); f.update(dauerVon('Stelle ist gesichert.')); expect(da).toBe(true); });
  it('Notruf unterbricht, gleiche Schlüssel ersetzen einander, volle Schlange löst die Folge trotzdem aus', () => {
    const f = new Funk(); f.sende(s('Alltag')); f.update(0.1); f.sende(s('alt', { schluessel: 'ort' })); f.sende(s('neu', { schluessel: 'ort' })); expect(f.wartend).toBe(1); f.sende(s('Beamter verletzt', { rang: 2 })); f.update(0.1); expect(f.aktiv?.s.text).toBe('Beamter verletzt');
    let n = 0; for (let i = 0; i < SCHLANGE + 3; i++) f.sende(s(`m${i}`, { los: () => n++ })); expect(n).toBeGreaterThan(0); expect(f.wartend).toBe(SCHLANGE);
  });
  it('Ende der Fahndung: Polizeifunk fällt weg, seine Folgen treten ein, die anderen Dienste reden weiter', () => {
    const f = new Funk(), da: string[] = [], m = (text: string, kanal: 'polizei' | 'gemeinsam' | 'abschlepp') => ({ ...s(text, { los: () => { da.push(text); } }), kanal }); f.sende(m('spricht', 'polizei')); f.update(0.1); f.sende(m('sucht', 'polizei')); f.sende({ ...m('Auftrag', 'abschlepp'), antwort: m('fährt', 'abschlepp') });
    f.leeren(['polizei', 'zugriff']); expect(da).toEqual(['spricht', 'sucht']); expect(f.aktiv).toBeNull(); expect(f.wartend).toBe(1); f.leeren(); expect(da).toEqual(['spricht', 'sucht', 'Auftrag', 'fährt']); expect(f.wartend).toBe(0);
  });
  it('Himmelsrichtungen', () => { expect(richtung(0, -1)).toBe('Norden'); expect(richtung(1, 0)).toBe('Osten'); expect(richtung(-1, 1)).toBe('Südwesten'); });
  it('Rettungsdienst wartet neben dem Gesuchten und fährt nach der Freigabe vor', () => {
    const k = {}, p = new PoliceManager(new THREE.Scene(), []), o = strasse(); b.lage(p, 0.05, 2, o.x, o.z, 0, null); expect(b.bereitstellung(k, o.x + 5, o.z)).toBe(BEREIT_R); b.wartend.get(k)!.frei = true; expect(b.bereitstellung(k, o.x + 5, o.z)).toBe(0); expect(b.bereitstellung({}, o.x + 200, o.z)).toBe(0);
  });
});

describe('Straßensperre', () => {
  it('liegt auf der befahrenen Straße voraus und schaut in Fahrtrichtung', () => {
    let n = 0; for (const e of town.drive.edges.filter((q) => q.len > 260 && town.data.ways[q.way].cls >= 2 && town.data.ways[q.way].cls <= 4).slice(0, 25)) {
      const p = e.pts, l = Math.hypot(p[2] - p[0], p[3] - p[1]), r = sperrOrt(p[0], p[1], ((p[2] - p[0]) / l) * 15, ((p[3] - p[1]) / l) * 15, 150); if (!r) continue; n++; expect(inBonn(r.x, r.z)).toBe(true); expect(town.drive.snap(r.x, r.z, 5)).not.toBeNull(); expect(Math.hypot(r.dx, r.dz)).toBeCloseTo(1); expect((r.x - p[0]) * r.dx + (r.z - p[1]) * r.dz).toBeGreaterThan(0);
    } expect(n).toBeGreaterThan(5);
  });
  it('lässt eine Spur als Durchfahrt frei', () => { for (const w of [6, 8, 12]) for (const b2 of sperrTeile(w, 1).boxes) if (b2.h > 0.5 && b2.z > -5) expect(b2.x - b2.w / 2).toBeGreaterThan(-w / 2 + 2.2); });
});
