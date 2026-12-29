import { beforeAll, describe, expect, it } from 'vitest';
import { KLINIKEN, naechsterOrt, WACHEN } from './aufwachen';
import { inBonn, setBonnBase } from './region';
import { BonnTown } from './town';
import { WalkNet } from './walkNet';

const node = (globalThis as unknown as { process: { getBuiltinModule(n: string): never } }).process, fs = node.getBuiltinModule('node:fs') as { readFileSync(p: string): Uint8Array }, zlib = node.getBuiltinModule('node:zlib') as { gunzipSync(b: Uint8Array): Uint8Array };
const load = (n: string) => new Uint8Array(zlib.gunzipSync(fs.readFileSync(`public/bonn/${n}.bin`)));
let town: BonnTown; beforeAll(() => { setBonnBase(load('basis')); town = new BonnTown(load('karte')); });

describe('Bonn: Aufwachen', () => {
  it('nimmt den nächsten Ort', () => {
    expect(naechsterOrt(KLINIKEN, -9905, -404)).toEqual({ x: -10222, z: 344 });
    expect(naechsterOrt(WACHEN, -8500, -900)).toEqual({ x: -8661, z: -861 });
  });
  it('vor jedem Krankenhaus und jeder Wache liegt ein Gehweg', () => {
    const netz = new WalkNet(town.foot);
    for (const [x, z] of [...KLINIKEN, ...WACHEN]) { expect(inBonn(x, z)).toBe(true); expect(netz.snap(x, z)?.d ?? 999, `${x} ${z}`).toBeLessThan(80); }
  });
});
