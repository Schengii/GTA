import { describe, expect, it } from 'vitest';
import { isPacked, looked, repeated, scaled, unpackBin } from './binFile';

const fs = (globalThis as unknown as { process: { getBuiltinModule(n: string): { readFileSync(p: string): Uint8Array; readdirSync(p: string, o: object): string[] } } }).process.getBuiltinModule('node:fs');
const files = fs.readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.bin'));
const buffer = (b: Uint8Array) => Uint8Array.from(b).buffer as ArrayBuffer;
const pack = (b: ArrayBuffer) => new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();

describe('Zahlenfelder auspacken', () => {
  it('teilt, faltet über den Index auf, schlägt nach und wiederholt', () => {
    expect([...scaled(new Int16Array([2, -4, 6]), 2)]).toEqual([1, -2, 3]);
    expect([...scaled(new Int16Array([1, 2, 3, 4, 5, 6]), 1, [1, 0, 1])]).toEqual([4, 5, 6, 1, 2, 3, 4, 5, 6]);
    expect([...looked(new Uint8Array([0, 2, 1]), [10, 20, 30])]).toEqual([10, 30, 20]);
    expect([...looked(new Uint8Array([0, 1, 2, 2, 1, 0]), [10, 20, 30], [1])]).toEqual([30, 20, 10]);
    expect([...repeated(2, [1, 2, 3])]).toEqual([1, 2, 3, 1, 2, 3]);
  });
});

describe('gepackte Modelldateien', () => {
  it('jede Datei beginnt roh so, dass sie nie für gepackt gehalten wird', () => {
    expect(files.length).toBeGreaterThan(30);
    for (const f of files) {
      const b = fs.readFileSync(`src/${f}`);
      expect([0x7b, 0x5b], f).toContain(b[4]); // Anfang des JSON-Kopfs
      expect(isPacked(b), f).toBe(false);
    }
  });
  it('packt aus, was gepackt wurde, und lässt rohe Dateien in Ruhe', async () => {
    const raw = buffer(fs.readFileSync('src/world/trees.bin')), zip = await pack(raw);
    expect(isPacked(new Uint8Array(zip))).toBe(true);
    expect(zip.byteLength).toBeLessThan(raw.byteLength);
    const out = new Uint8Array(await unpackBin(zip)), want = new Uint8Array(raw);
    expect(out.length).toBe(want.length);
    expect(out.every((v, i) => v === want[i])).toBe(true);
    expect(await unpackBin(raw)).toBe(raw);
  });
});
