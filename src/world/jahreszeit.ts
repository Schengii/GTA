/**
 * Jahreszeit (im Pausenmenü wählbar, Voreinstellung Sommer): Laub, Wiesen und Hecken ändern nur ihre Farbe im Shader, deshalb wirkt der Wechsel sofort und ohne Neubau.
 * Im Winter tauscht `treeData.ts` das Bild der Zweige gegen eines ohne Blätter (`scripts/blender/baeume.py`, `BAUM_WINTER=1`). Schnee gibt es nicht: Am Rhein liegt er selten.
 */
export type Jahreszeit = 0 | 1 | 2 | 3;
export const JAHRESZEITEN = ['Frühling', 'Sommer', 'Herbst', 'Winter'] as const;
export const FRUEHLING = 0, SOMMER = 1, HERBST = 2, WINTER = 3;
/** Wert für alle Shader. */
export const jahrUniform = { value: SOMMER as number };
export const jahreszeit = () => jahrUniform.value as Jahreszeit;
/** Grenze zwischen Laub und Nadeln in der Instanzfarbe (Blau je Grün, linear); Kirschen haben mehr Blau als Grün. Geprüft in `jahreszeit.test.ts`. */
export const NADEL_AB = 0.245;

/** Verschiebt grüne Flächen (Wiese, Hecke, Halme), alles andere bleibt. Im Sommer unverändert. */
export const JAHR_GLSL = /* glsl */ `
uniform float uJahr;
vec3 jahrGruen(vec3 c) {
  if (abs(uJahr - 1.0) < 0.5) return c;
  float g = smoothstep(0.04, 0.3, (c.g - max(c.r, c.b)) / max(c.g, 0.001)), l = dot(c, vec3(0.3, 0.6, 0.1));
  vec3 z = uJahr < 0.5 ? c * vec3(0.92, 1.14, 0.8) : uJahr < 2.5 ? c * vec3(1.35, 0.98, 0.8) : mix(c * 0.8, l * vec3(1.16, 1.0, 0.56), 0.62);
  return mix(c, z, g);
}`;
/** Farbe der Krone: `c` = Instanzfarbe, `h` = Zufall je Baum (0 bis 1), `nadel` = Nadelbaum. Bringt `JAHR_GLSL` mit. */
export const LAUB_GLSL = /* glsl */ `${JAHR_GLSL}
vec3 jahrLaub(vec3 c, float h, bool nadel) {
  bool kirsche = c.b > c.g;
  if (nadel) return uJahr > 2.5 ? c * vec3(0.92, 0.86, 0.9) : c;
  if (uJahr < 0.5) return kirsche ? c : c * mix(vec3(1.12, 1.16, 0.8), vec3(1.45, 1.22, 0.7), h);
  if (kirsche && uJahr < 1.5) return vec3(0.088, 0.175, 0.045) * (0.85 + 0.3 * h);
  if (uJahr < 1.5) return c;
  if (uJahr < 2.5) return (kirsche ? mix(vec3(0.36, 0.075, 0.025), vec3(0.44, 0.17, 0.03), h) : h < 0.3 ? mix(vec3(0.2, 0.21, 0.04), vec3(0.36, 0.27, 0.035), h / 0.3) : h < 0.72 ? mix(vec3(0.42, 0.26, 0.03), vec3(0.42, 0.155, 0.025), (h - 0.3) / 0.42) : mix(vec3(0.3, 0.095, 0.03), vec3(0.19, 0.095, 0.045), (h - 0.72) / 0.28));
  return mix(vec3(0.105, 0.095, 0.085), vec3(0.14, 0.122, 0.105), h);
}`;
