import { describe, expect, it } from 'vitest';

type Fs = { readFileSync(p: string): Uint8Array; readdirSync(p: string): string[] };
const fs = (globalThis as unknown as { process: { getBuiltinModule(n: string): Fs } }).process.getBuiltinModule('node:fs');

describe('Modelle aus Blender', () => {
  it('tragen je einen eigenen Namen: gleiche Namen in zwei Dateien überschreiben einander', () => {
    const home = new Map<string, string>(), twice: string[] = [];
    for (const dir of ['vehicles', 'world', 'trains', 'traffic']) for (const file of fs.readdirSync(`src/${dir}`)) {
      if (!file.endsWith('.bin') || file === 'trees.bin') continue; // Bäume haben ein eigenes Format und eigene Namen
      const b = Uint8Array.from(fs.readFileSync(`src/${dir}/${file}`)), len = new DataView(b.buffer).getUint32(0, true);
      for (const name of Object.keys(JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + len))) as object)) {
        if (home.has(name)) twice.push(`${name}: ${home.get(name)}, ${file}`);
        home.set(name, file);
      }
    }
    expect(home.size).toBeGreaterThan(300);
    expect(twice).toEqual([]);
  });
});
