import { describe, expect, it } from 'vitest';
import { shrinkGlsl } from '../vite.config';

// Keine Node-Typen im Projekt, daher wie in `ui/escaping.test.ts`
type Fs = { readFileSync(p: string, enc: 'utf8'): string; readdirSync(p: string, o: { recursive: true }): string[] };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule('node:fs') as Fs;

describe('Shader-Texte im Build', () => {
  it('lässt Präprozessorzeilen, Plus/Minus und Text außerhalb der Vorlagen stehen', () => {
    const src = "const t = 'a = b'; const s = /* glsl */ `\n  // Kommentar\n  #define X (a)\n  float q = a - -b * 2.0; // Ende\n  if (q > 0.5) { r = vec2(1.0, 0.5); }\n`;";
    const out = shrinkGlsl(src);
    expect(out).toContain("const t = 'a = b';");
    expect(out).toContain('#define X (a)\n');
    expect(out).toContain('float q=a - -b*2.;');
    expect(out).toContain('if(q>.5){r=vec2(1.,.5);}');
    expect(out).not.toContain('Kommentar');
  });

  it('kürzt Zahlen und Umbrüche, ohne die Bedeutung zu ändern', () => {
    const g = (body: string) => shrinkGlsl(`/* glsl */ \`${body}\``).slice('/* glsl */ `'.length, -1);
    expect(g('a = 10.0 + 0.50 - x1.0;')).toBe('a=10.+.50-x1.0;');
    expect(g('a = 1.0e3 + 20.05 + 100.0;')).toBe('a=1.0e3+20.05+100.;');
    expect(g('a = b - ${K} + c - - d;')).toBe('a=b - ${K}+c - - d;'); // ${K} kann negativ sein, `--` wäre ein anderer Operator
    expect(g('a;\nb;\nb2;\n#ifdef X\nc;\n#endif\nd;')).toBe('a;\nb;b2;\n#ifdef X\nc;\n#endif\nd;');
    expect(g("a; // it's\nb;")).toBe("a;//it's\nb;"); // stehen gebliebener Kommentar darf die nächste Zeile nicht schlucken
  });

  it('ändert in keiner Shader-Vorlage des Spiels einen Baustein', () => {
    // Zerlegung in Wörter, Zahlen (nach Wert, Kommazahl oder ganz) und Zeichen; Präprozessorzeilen als Ganzes
    const tokens = (body: string) => body.split(/\r?\n/).flatMap((l) => /^\s*#/.test(l) ? [l.trim()] : (l.replace(/\/\/.*$/, '').match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|\w+|\+\+|--|&&|\|\||[<>=!+\-*/]=|\S/g) ?? [])
      .map((t) => /^\.?\d/.test(t) ? `${Number(t)}${/[.e]/.test(t) ? 'f' : ''}` : t));
    const mark = /(\/\* glsl \*\/\s*`|\.replace\('#include <\w+>', `)([^`]*)`/g;
    let count = 0;
    for (const f of fs.readdirSync('src', { recursive: true })) {
      if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
      const code = fs.readFileSync(`src/${f}`, 'utf8'), a = [...code.matchAll(mark)], b = [...shrinkGlsl(code).matchAll(mark)];
      expect(b.length, f).toBe(a.length);
      a.forEach((m, i) => { count++; expect(tokens(b[i][2]), `${f}, Vorlage ${i + 1}`).toEqual(tokens(m[2])); });
    }
    expect(count).toBeGreaterThan(40);
  });
});
