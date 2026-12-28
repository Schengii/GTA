/** Wo es in Bonn weitergeht: nach dem Tod vor dem nächsten Krankenhaus, nach der Haft vor der nächsten Polizeiwache. Lagen aus OpenStreetMap (© OpenStreetMap-Mitwirkende), sonst nichts, denn das Modul gehört zum Start. */
type Ort = readonly [number, number];
/** Krankenhäuser mit Aufnahme: Südstadt, Hofgarten, Beuel, Gronau, Poppelsdorf, Duisdorf, Venusberg. */
export const KLINIKEN: readonly Ort[] = [[-10222, 344], [-9913, 450], [-8758, -452], [-7845, 2165], [-10553, 1626], [-14896, 2543], [-9997, 3350]];
/** Wachen und Anlaufstellen: Innenstadt, Beuel, Brüser Berg, Endenich, Tannenbusch, Poppelsdorf. */
export const WACHEN: readonly Ort[] = [[-10298, -230], [-8661, -861], [-13223, 3683], [-11984, 589], [-13763, -2157], [-11002, 1029]];
export function naechsterOrt(liste: readonly Ort[], x: number, z: number): { x: number; z: number } {
  const [a, b] = liste.reduce((p, q) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(p[0] - x, p[1] - z) ? q : p)); return { x: a, z: b };
}
