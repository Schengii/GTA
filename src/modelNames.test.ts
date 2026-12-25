import { describe, expect, it } from 'vitest';

const fs = (globalThis as unknown as { process: { getBuiltinModule(n: string): { readFileSync(p: string): Uint8Array; readdirSync(p: string): string[] } } }).process.getBuiltinModule('node:fs');

describe('Modelldateien', () => {
  it('vergeben jeden Modellnamen nur einmal (gleiche Namen würden sich beim Laden überschreiben)', () => {
    const owner = new Map<string, string>(), twice: string[] = [];
    for (const dir of ['vehicles', 'world', 'trains', 'traffic', 'gameplay', 'bonn']) for (const file of fs.readdirSync(`src/${dir}`)) {
      if (!file.endsWith('.bin') || file === 'trees.bin') continue; // Bäume haben eigene Fassungen und ein eigenes Register
      const bytes = Uint8Array.from(fs.readFileSync(`src/${dir}/${file}`)), size = new DataView(bytes.buffer).getUint32(0, true);
      for (const name of Object.keys(JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))))) { if (owner.has(name)) twice.push(`${name}: ${owner.get(name)} und ${dir}/${file}`); owner.set(name, `${dir}/${file}`); }
    }
    expect(owner.size).toBeGreaterThan(300);
    expect(twice).toEqual([]);
  });
});
