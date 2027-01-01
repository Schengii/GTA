/**
 * Jahreszeit (im Pausenmenü wählbar, Voreinstellung Sommer): Laub, Wiesen und Hecken ändern nur ihre Farbe im Shader, deshalb wirkt der Wechsel sofort und ohne Neubau.
 * Im Winter tauscht `treeData.ts` das Bild der Zweige gegen eines ohne Blätter (`scripts/blender/baeume.py`, `BAUM_WINTER=1`), Niederschlag fällt als Schnee, und die Schneedecke wächst und taut.
 * Die Decke steckt im selben Wert wie die Jahreszeit (3 bis 3,9), damit jeder Shader mit `uJahr` sie ohne weitere Uniform kennt: in JS über `jahreszeit()`, nie den Wert direkt vergleichen.
 */
export type Jahreszeit = 0 | 1 | 2 | 3;
export const JAHRESZEITEN = ['Frühling', 'Sommer', 'Herbst', 'Winter'] as const;
export const FRUEHLING = 0, SOMMER = 1, HERBST = 2, WINTER = 3;
/** Wert für alle Shader: Jahreszeit, im Winter dazu 0,9 mal die Schneedecke. */
export const jahrUniform = { value: SOMMER as number };
export const jahreszeit = () => Math.floor(jahrUniform.value) as Jahreszeit;
/** Schneedecke 0..1: zu Beginn des Winters, mindestens, Sekunden bis voll bei starkem Schneefall und bis zum Tauen. */
const ANFANG = 0.55, REST = 0.3, FALLEN = 80, TAUEN = 420;
let jahr: Jahreszeit = SOMMER, decke = ANFANG;
export const schneedecke = () => (jahr === WINTER ? decke : 0);
/** Wählt die Jahreszeit; mit dem Winter liegt schon etwas Schnee. */
export function stelleJahr(j: Jahreszeit) { if (j !== jahr) { jahr = j; decke = ANFANG; } jahrUniform.value = jahr === WINTER ? 3 + 0.9 * decke : jahr; }
/** Ein Zeitschritt: Schnee fällt (`niederschlag` 0..1) oder taut. In Räumen (`drinnen`) liegt keiner. */
export function schneeTakt(dt: number, niederschlag: number, drinnen = false) { if (jahr !== WINTER) return; decke = niederschlag > 0.05 ? Math.min(1, decke + (dt * niederschlag) / FALLEN) : Math.max(Math.min(decke, REST), decke - dt / TAUEN); jahrUniform.value = drinnen ? 3 : 3 + 0.9 * decke; }
/** Grenze zwischen Laub und Nadeln in der Instanzfarbe (Blau je Grün, linear); Kirschen haben mehr Blau als Grün. Geprüft in `jahreszeit.test.ts`. */
export const NADEL_AB = 0.245;

/** Verschiebt grüne Flächen (Wiese, Hecke, Halme), alles andere bleibt. Im Sommer unverändert. */
export const JAHR_GLSL = /* glsl */ `
uniform float uJahr;
float schneeDecke() { return max(0.0, uJahr - 3.0) / 0.9; }
const vec3 SCHNEE = vec3(0.6, 0.67, 0.78);
vec3 jahrGruen(vec3 c) {
  if (abs(uJahr - 1.0) < 0.5) return c;
  float g = smoothstep(0.04, 0.3, (c.g - max(c.r, c.b)) / max(c.g, 0.001)), l = dot(c, vec3(0.3, 0.6, 0.1));
  vec3 z = uJahr < 0.5 ? c * vec3(0.92, 1.14, 0.8) : uJahr < 2.5 ? c * vec3(1.35, 0.98, 0.8) : mix(c * 0.8, l * vec3(1.16, 1.0, 0.56), 0.62);
  float s = schneeDecke(); return mix(mix(c, z, g), SCHNEE, g * s * s * 0.9);
}`;
/** Farbe der Krone: `c` = Instanzfarbe, `h` = Zufall je Baum (0 bis 1), `nadel` = Nadelbaum. Bringt `JAHR_GLSL` mit. */
export const LAUB_GLSL = /* glsl */ `${JAHR_GLSL}
vec3 jahrLaub(vec3 c, float h, bool nadel) {
  bool kirsche = c.b > c.g;
  if (nadel) return uJahr > 2.5 ? mix(c * vec3(0.92, 0.86, 0.9), SCHNEE, schneeDecke() * 0.5) : c;
  if (uJahr < 0.5) return kirsche ? c : c * mix(vec3(1.12, 1.16, 0.8), vec3(1.45, 1.22, 0.7), h);
  if (kirsche && uJahr < 1.5) return vec3(0.088, 0.175, 0.045) * (0.85 + 0.3 * h);
  if (uJahr < 1.5) return c;
  if (uJahr < 2.5) return (kirsche ? mix(vec3(0.36, 0.075, 0.025), vec3(0.44, 0.17, 0.03), h) : h < 0.3 ? mix(vec3(0.2, 0.21, 0.04), vec3(0.36, 0.27, 0.035), h / 0.3) : h < 0.72 ? mix(vec3(0.42, 0.26, 0.03), vec3(0.42, 0.155, 0.025), (h - 0.3) / 0.42) : mix(vec3(0.3, 0.095, 0.03), vec3(0.19, 0.095, 0.045), (h - 0.72) / 0.28));
  return mix(mix(vec3(0.105, 0.095, 0.085), vec3(0.14, 0.122, 0.105), h), SCHNEE, schneeDecke() * 0.4);
}`;
