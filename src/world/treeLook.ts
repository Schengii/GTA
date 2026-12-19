/** Wuchs und Farbe eines Baums (rein, nur aus der Lage): Linde, Ahorn, Birke, Säulenhainbuche, in der Stadt selten Zierkirsche; Nadelbäume leicht verschieden. */
export type Species = 'linde' | 'ahorn' | 'birke' | 'hainbuche' | 'kirsche' | 'nadel';
export interface TreeLook { species: Species; /** Faktoren auf Breite und Höhe. */ w: number; h: number; /** Faktoren auf die Grundfarben von Krone und Rinde (linear). */ crown: [number, number, number]; bark: [number, number, number] }

const BROWN: [number, number, number] = [1, 1, 1];
const LEAVES: { upTo: number; species: Species; w: number; h: number; crown: [number, number, number]; bark: [number, number, number] }[] = [
  { upTo: 0.36, species: 'linde', w: 1, h: 1, crown: [1, 0.98, 0.9], bark: BROWN },
  { upTo: 0.62, species: 'ahorn', w: 1.1, h: 0.94, crown: [0.78, 0.74, 0.8], bark: [0.8, 0.95, 1.3] },
  { upTo: 0.8, species: 'birke', w: 0.76, h: 1.12, crown: [1.75, 1.12, 1.1], bark: [3.6, 7, 15] },
  { upTo: 0.93, species: 'hainbuche', w: 0.64, h: 1.18, crown: [0.95, 0.84, 0.7], bark: [1.1, 1.8, 3] },
  { upTo: 1.01, species: 'kirsche', w: 0.86, h: 0.84, crown: [7.6, 1.15, 7.4], bark: [0.7, 0.75, 1.2] },
];

/** `h` in 0..1 (Hash der Lage), `city`: nur dort Zierkirschen. */
export function treeLook(kind: 0 | 1, h: number, city: boolean): TreeLook {
  const v = (h * 37.7) % 1; // Streuung innerhalb der Art
  if (kind === 0) return { species: 'nadel', w: 0.88 + 0.24 * v, h: 0.94 + 0.18 * h, crown: [0.8 + 0.3 * h, 0.88 + 0.22 * h, 0.8 + 0.2 * (1 - h)], bark: BROWN };
  let s = LEAVES.find((l) => h < l.upTo) ?? LEAVES[0];
  if (s.species === 'kirsche' && !city) s = LEAVES[1];
  const tone = 0.86 + 0.28 * v;
  return { species: s.species, w: s.w, h: s.h, crown: [s.crown[0] * tone, s.crown[1] * tone, s.crown[2] * tone], bark: s.bark };
}
