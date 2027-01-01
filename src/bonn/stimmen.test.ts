import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Ped } from '../npc/pedestrians';
import type { Stimme } from '../audio/stimme';
import { alleSprueche, gruesse, spruch, type Umstand } from './sprueche';
import { PassantenStimmen, anlass, merk, type StimmenLage } from './stimmen';

const u: Umstand = { stunde: 9, tag: 1, regen: 0, schnee: 0 };
const ped = (x = 0, mehr: object = {}) => ({ hp: 35, panic: 0, state: 'walk', angry: false, human: { group: { position: new THREE.Vector3(x, 0, 0) }, wave: () => {} }, ...mehr }) as unknown as Ped;
const stumm = () => { const gesagt: string[] = []; return { gesagt, laut: 1, update() {}, stumm() {}, sage(t: string) { gesagt.push(t); } }; };
const lage = (peds: Ped[], mehr: Partial<StimmenLage> = {}): StimmenLage => ({ ...u, peds, px: 0, py: 0, pz: 0, fuss: true, kamera: new THREE.PerspectiveCamera(), radio: false, laut: 1, ...mehr });

describe('Sprüche der Passanten', () => {
  it('passen zu Uhrzeit, Wetter und Wochentag', () => {
    expect(gruesse(u)).toContain('Guten Morgen.'); expect(gruesse({ ...u, stunde: 20 })).toContain('Guten Abend.'); expect(gruesse({ ...u, stunde: 20 })).not.toContain('Guten Morgen.');
    expect(gruesse({ ...u, regen: 0.8 })).toContain('Was für ein Wetter.'); expect(gruesse({ ...u, tag: 5 })).toContain('Schönes Wochenende.'); expect(gruesse({ ...u, schnee: 0.8 })).toContain('Vorsicht, ist glatt heute.');
  });
  it('wiederholen sich nicht sofort und sind kurz genug für eine Blase', () => {
    for (let i = 0; i < 50; i++) { const a = spruch('panik', false, u, Math.random); expect(spruch('panik', false, u, Math.random, [a])).not.toBe(a); } expect(alleSprueche().every((t) => t.length > 2 && t.length < 48)).toBe(true);
  });
  it('reden nur bei Regen vom Regen', () => { for (let i = 0; i < 200; i++) expect(spruch('telefon', true, u, Math.random)).not.toContain('rejnet'); });
});

describe('Anlass zum Reden', () => {
  it('meldet jede neue Lage genau einmal', () => {
    const p = ped(5), m = merk(); expect(anlass(p, m, 5, 1)).toBeNull(); p.panic = 5; expect(anlass(p, m, 5, 1)).toBe('panik'); expect(anlass(p, m, 5, 1)).toBeNull();
    p.panic = 0; p.help = { x: 0, z: 0, mode: 'report', t: 5 }; expect(anlass(p, m, 5, 1)).toBe('ruft110'); expect(anlass(p, m, 5, 1)).toBeNull(); p.help = undefined; p.dodge = { vx: 1, vz: 0, t: 1, fx: 0, fz: 0 }; expect(anlass(p, m, 5, null)).toBe('knapp');
  });
  it('grüßt beim Vorbeigehen, schimpft beim Anrempeln, schweigt zu Autofahrern und als Toter', () => {
    const neu = () => { const m = merk(); anlass(ped(), m, 9, 1); return m; }; expect(anlass(ped(), neu(), 2, 1.4)).toBe('gruss'); expect(anlass(ped(), neu(), 0.9, 6)).toBe('rempel'); expect(anlass(ped(), neu(), 2, null)).toBeNull(); expect(anlass(ped(0, { hp: 0, panic: 3 }), neu(), 2, 1)).toBeNull();
  });
});

describe('PassantenStimmen', () => {
  it('lässt einen reden, Dringendes unterbricht, Radio schaltet auf Text', () => {
    const s = stumm(), v = new PassantenStimmen(s as unknown as Stimme, () => 0), a = ped(4), b = ped(6); v.update(0.2, lage([a, b])); expect(v.jetzt).toBeNull();
    a.panic = 5; v.update(0.2, lage([a, b])); expect(v.jetzt?.p).toBe(a); expect(s.gesagt).toHaveLength(1); b.freezeT = 3; v.update(0.2, lage([a, b])); expect(v.jetzt?.p).toBe(b); expect(s.gesagt).toHaveLength(2);
    for (let i = 0; i < 60; i++) v.update(0.1, lage([a, b])); expect(v.jetzt).toBeNull(); a.angry = true; v.update(0.2, lage([a, b], { radio: true })); expect(v.jetzt?.lage).toBe('wut'); expect(s.gesagt).toHaveLength(2);
  });
  it('hört niemanden aus der Ferne und vergisst, wer verschwindet', () => {
    const v = new PassantenStimmen(stumm() as unknown as Stimme, () => 0), a = ped(40); v.update(0.2, lage([a])); a.panic = 5; v.update(0.2, lage([a])); expect(v.jetzt).toBeNull();
    const b = ped(4); v.update(0.2, lage([b])); b.panic = 5; v.update(0.2, lage([b])); expect(v.jetzt).not.toBeNull(); v.update(0.1, lage([])); expect(v.jetzt).toBeNull();
  });
});
