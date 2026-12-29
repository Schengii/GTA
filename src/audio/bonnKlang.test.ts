import { describe, expect, it } from 'vitest';
import { BonnKlang, glockeLaut, gong, type OrtsLage, pausenhof, schlag, vogelZeit, wellen, zumWasser } from './bonnKlang';
import { KIRCHEN } from '../bonn/klang';

/** Attrappe des Audiokontexts: zählt Töne und merkt sich die zuletzt gesetzten Lautstärken. */
function attrappe() {
  const toene: number[] = [], param = () => { const p = { value: 0, setTargetAtTime: (v: number) => { p.value = v; }, setValueAtTime: (v: number) => { p.value = v; }, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }; return p; };
  const knoten = (mehr: object = {}) => { const k = { gain: param(), frequency: param(), Q: param(), type: '', buffer: null, loop: false, connect: (z: unknown) => z, start: () => {}, stop: () => {}, ...mehr }; return k; };
  const ctx = { sampleRate: 100, currentTime: 0, createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }), createBufferSource: () => knoten(), createBiquadFilter: () => knoten(), createGain: () => knoten(), createOscillator: () => { const o = knoten({ start: () => { toene.push(o.frequency.value); } }); return o; } };
  return { ctx: ctx as unknown as AudioContext, toene };
}
const lage = (m: Partial<OrtsLage> = {}): OrtsLage => ({ x: 0, z: 0, stunde: 10, regen: 0, dumpf: false, unten: false, gruen: 0, wald: 0, wasser: Infinity, leute: 0, schule: Infinity, ...m });

describe('Geräusche in Bonn', () => {
  it('Glocken: Stundenschlag von 7 bis 21 Uhr, um 12 und 18 Uhr Geläut, bei Zeitsprüngen still', () => {
    expect(schlag(14.98, 15.01)).toEqual({ art: 'stunde', n: 3 }); expect(schlag(11.99, 12)).toEqual({ art: 'gelaeut', n: 14 }); expect(schlag(15.1, 15.2)).toBeNull(); expect(schlag(2.99, 3.01)).toBeNull(); expect(schlag(23.99, 0.01)).toBeNull(); expect(schlag(9, 15)).toBeNull(); expect(glockeLaut(600)).toBe(0);
  });
  it('Vögel, Pausenhof, Gong und Wellen richten sich nach Uhrzeit und Abstand', () => {
    expect(vogelZeit(7)).toBeGreaterThan(vogelZeit(14)); expect(vogelZeit(2)).toBe(0); expect(pausenhof(9.7, 10)).toBeGreaterThan(0.5); expect(pausenhof(9.2, 10)).toBe(0); expect(pausenhof(9.7, 200)).toBe(0); expect(gong(7.99, 8.01)).toBe(true); expect(gong(8.1, 8.2)).toBe(false);
    expect(wellen(5)).toBeGreaterThan(wellen(40)); expect(wellen(Infinity)).toBe(0); expect(zumWasser(0, 0, (x) => x > 25)).toBe(30); expect(zumWasser(0, 0, () => false)).toBe(Infinity);
  });
  it('schlägt die Stunde nur in Hörweite und nicht unter der Erde', () => {
    const lauf = (m: Partial<OrtsLage>) => { const { ctx, toene } = attrappe(), k = new BonnKlang(ctx, {} as AudioNode, [{ x: 100, z: 0, ton: 200 }], () => 0.5); for (let i = 0; i < 200; i++) k.tick(0.05, lage({ stunde: 14.9 + i * 0.002, ...m })); return toene.filter((f) => f === 200).length; };
    expect(lauf({})).toBe(3); expect(lauf({ x: 5000 })).toBe(0); expect(lauf({ unten: true })).toBe(0);
  });
  it('Vögel singen im Grünen am Tag, der Kauz ruft nachts im Wald', () => {
    const lauf = (m: Partial<OrtsLage>) => { const { ctx, toene } = attrappe(), k = new BonnKlang(ctx, {} as AudioNode, [], () => 0.5); for (let i = 0; i < 1200; i++) k.tick(0.05, lage(m)); return toene; };
    expect(lauf({ gruen: 1 }).length).toBeGreaterThan(20); expect(lauf({}).length).toBe(0); expect(lauf({ gruen: 1, wald: 1, stunde: 1 }).every((f) => f < 800)).toBe(true); expect(lauf({ wald: 1, stunde: 1 }).length).toBeGreaterThan(2);
  });
});

describe('Kirchen', () => {
  it('alle Kirchen unter den Wahrzeichen läuten, das Münster am tiefsten', () => { expect(KIRCHEN.length).toBeGreaterThan(20); const m = KIRCHEN.find((k) => Math.hypot(k.x + 10105, k.z + 211) < 60)!; for (const k of KIRCHEN) if (k !== m) expect(k.ton).toBeGreaterThan(m.ton); });
});
