import { describe, expect, it } from 'vitest';
import { shrinkGlsl } from '../vite.config';

describe('Shader-Texte im Build', () => {
  it('lässt Präprozessorzeilen, Plus/Minus und Text außerhalb der Vorlagen stehen', () => {
    const src = "const t = 'a = b'; const s = /* glsl */ `\n  // Kommentar\n  #define X (a)\n  float q = a - -b * 2.0; // Ende\n  if (q > 0.5) { r = vec2(1.0, 0.5); }\n`;";
    const out = shrinkGlsl(src);
    expect(out).toContain("const t = 'a = b';");
    expect(out).toContain('#define X (a)\n');
    expect(out).toContain('float q=a - -b*2.0;\n');
    expect(out).toContain('if(q>0.5){r=vec2(1.0,0.5);}');
    expect(out).not.toContain('Kommentar');
  });
});
