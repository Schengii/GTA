import { Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { generateMission } from '../gameplay/missions';
import { StreetRace } from '../gameplay/race';
import type { Vehicle } from '../vehicles/vehicle';
import { makeRng } from '../world/rng';
import { einsatzfahrt } from './einsatzfahrt';
import { bonnTown, setBonnBase } from './region';
import { KURSE, kurspunkt, rennen, strassenmeter } from './rennen';
import { BonnTown, bonnDrive, bonnSpawn, bonnSpot } from './town';
import type { BonnTraffic } from './traffic';
import { TrafficNet } from './trafficNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let town: BonnTown; const wagen: Vehicle[] = [];
beforeAll(() => {
  setBonnBase(load('basis')); town = new BonnTown(load('karte')); const net = new TrafficNet(town.drive, town.crossings);
  Object.assign(bonnTown, { map: town, drive: bonnDrive, spawn: bonnSpawn, spot: bonnSpot, rennen: rennen(town), einsatz: einsatzfahrt({ roads: net, vehicles: wagen, raeume: () => false } as unknown as BonnTraffic) });
  return () => { bonnTown.einsatz = null; bonnTown.rennen = null; };
});

describe('Bonn: Straßenrennen', () => {
  it('jeder Rundkurs liegt auf den genannten Straßen und ist ohne große Umwege fahrbar', () => {
    for (const k of KURSE) {
      const p = k.punkte.map((q) => { const s = kurspunkt(town, q); expect(s, `${k.name}: ${q[0]}`).not.toBeNull(); return s!; }); let lang = 0;
      p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = strassenmeter(town, a, b), luft = Math.hypot(a.x - b.x, a.z - b.z); expect(l, `${k.name}: ${k.punkte[i][0]} → ${k.punkte[(i + 1) % p.length][0]} (${Math.round(luft)} m Luftlinie)`).toBeLessThan(luft * 2.6 + 500); lang += l; });
      expect(lang, k.name).toBeGreaterThan(2500); expect(lang, k.name).toBeLessThan(k.name === 'Zwei Rheinbrücken' ? 10000 : 7500);
    }
  });
  it('Aufträge bringen in der ganzen Stadt Rennen, die dort enden, wo die Runde begann', () => {
    const rnd = makeRng(3), namen = new Set<string>(); let rennenZahl = 0;
    for (const [x, z] of [[-9905, -404], [-9700, 1100], [-8650, -700], [-6750, 4900], [-13300, 1700], [-11300, -1500], [-11000, 2200], [-14700, -1300], [-3800, 6100]]) for (let i = 0; i < 12; i++) {
      const m = generateMission(rnd, x, z); if (!m.race) continue; rennenZahl++; namen.add(m.title); expect(m.steps.length).toBeGreaterThanOrEqual(3); expect(m.timeLimit, m.title).toBeLessThan(1100); expect(m.steps.at(-1)!.label).toBe('Ziel');
      if (m.title !== 'Straßenrennen') expect(m.steps.at(-1)).toMatchObject({ x: m.steps[0].x, z: m.steps[0].z });
    }
    expect(rennenZahl).toBeGreaterThan(12); expect(namen.size).toBeGreaterThan(5);
  });
  it('die Gegner stehen auf der Spur und fahren die ganze Runde auf der Straße', () => {
    for (const [k, start] of [[0, [-9450, 300]], [3, [-11095, 1420]], [6, [-10900, -1100]]] as const) {
      wagen.length = 0; const s0 = town.drive.snap(start[0], start[1], 200)!, start0 = { x: s0.x, z: s0.z }, p = KURSE[k].punkte.map((q) => kurspunkt(town, q)!), cps = [...p, p[0]], race = new StreetRace(new Scene(), wagen), name = KURSE[k].name;
      let lang = 0, a = start0; for (const c of cps) { lang += strassenmeter(town, a, c); a = c; }
      race.start(start0, cps, null); expect(race.rivals.length, name).toBe(2); for (const r of race.rivals) expect(town.drive.snap(r.v.x, r.v.z, 10)!.d, name).toBeLessThan(6);
      let t = 0, sprung = 0, neben = 0, n = 0; const da: number[] = []; for (; t < 900 && da.length < 2; t += 0.05) {
        const vor = race.rivals.map((r) => [r.v.x, r.v.z]); da.push(...race.update(0.05, null, { x: start[0], z: start[1] }).map(() => Math.round(t)));
        race.rivals.forEach((r, i) => { if (Math.hypot(r.v.x - vor[i][0], r.v.z - vor[i][1]) > 4) sprung++; if (r.place === null && n % 40 === 0 && town.drive.snap(r.v.x, r.v.z, 40)!.d > 12) neben++; }); n++;
      }
      console.log(name, `${Math.round(lang)} m, Zeiten ${da.join('/')} s, Sprünge ${sprung}, neben der Straße ${neben}`); expect(da.length, name).toBe(2); expect(da[0], name).toBeLessThan(lang / 11 + 40); expect(sprung, name).toBeLessThan(3); expect(neben, name).toBeLessThan(4); race.end();
    }
  }, 60_000);
});
