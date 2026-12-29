import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { BonnBahn } from './bahnen';
import { type BahnDaten, readBahn } from './bahnNetz';
import { BonnPax, kanten, type PaxLage, tuerLage } from './bahnPax';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
let daten: BahnDaten, bahn: BonnBahn; beforeAll(() => { daten = readBahn(new Uint8Array(zlib.gunzipSync(fs.readFileSync('public/bonn/bahn.bin')))); bahn = new BonnBahn(new THREE.Scene(), daten, () => 0.5); });

describe('Bonn: Fahrgäste', () => {
  it('Linien auf demselben Gleis teilen sich eine Bahnsteigkante', () => {
    const l = kanten(bahn.plaetze); expect(l.length).toBeLessThan(bahn.plaetze.length * 0.8); expect(l.reduce((n, k) => n + k.halte.length, 0)).toBe(bahn.plaetze.length); expect(Math.max(...l.map((k) => k.halte.length))).toBeGreaterThan(2);
  });
  it('Türen liegen innerhalb des Zugs um die Mitte des Halts', () => {
    for (const k of daten.kurse) { const b = k.bauart, t = tuerLage({ kurs: k, s: 500 + b.lang / 2 }, 500); expect(t.length).toBeGreaterThan(0); for (const a of t) expect(Math.abs(a)).toBeLessThan(b.lang / 2); }
  });
  it('Wartende steigen bei offenen Türen ein, Aussteiger verschwinden, danach kommen neue; weit weg ist niemand', () => {
    const k = kanten(bahn.plaetze).find((q) => !q.tief && !q.ende && q.halte[0].h > 0 && !q.kurs.bauart.zug)!, p = new BonnPax(new THREE.Scene(), bahn.plaetze, () => 0.5), { kurs, h } = k.halte[0], zug = { kurs, halt: h, s: kurs.halte[h].s + kurs.bauart.lang / 2, v: 0, warte: 0, tueren: 0 };
    const u = { zuege: [zug], px: k.x, py: 0, pz: k.z, night: 0, station: null, unten: false, blockiert: () => false, bild: () => [] } as unknown as PaxLage, st = p as unknown as { stellen: () => [number, number][] }; st.stellen = () => [[-6, 2.4], [-4, 2.4], [-2, 2.4], [0, 2.4], [2, 2.4], [4, 2.4], [6, 2.4]]; // Boden und Hindernisse gibt es ohne Kacheln nicht
    for (let i = 0; i < 60; i++) p.update(0.05, u); const s = p.steige.find((q) => q.k.x === k.x)!, n = s.flow.people.length; expect(n).toBeGreaterThan(1); expect(s.flow.people.every((q) => q.state === 'wait')).toBe(true);
    zug.warte = 20; zug.tueren = 1; for (let i = 0; i < 380; i++) { zug.warte -= 0.05; p.update(0.05, u); } expect(s.flow.people.filter((q) => q.state === 'wait').length).toBe(0); zug.warte = 0; zug.halt++; p.update(0.05, u);
    for (let i = 0; i < 1600; i++) p.update(0.05, u); expect(s.flow.people.some((q) => q.state === 'wait')).toBe(true);
    u.px += 400; for (let i = 0; i < 20; i++) p.update(0.05, u); expect(p.people.length).toBe(0);
  });
});
