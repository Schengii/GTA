/**
 * Alter Zoll: Bastion am Rhein mit Kanonen und Arndt-Denkmal (`scripts/blender/bonn_zoll.py` → `zoll.bin`). Genordet um (−9530, −338), y = 0 ist
 * die Terrasse; ihr Boden und der Hang dahinter kommen aus dem Gelände (`EINSCHNITTE` in `scripts/bonn/korrektur.mjs`).
 */
import type { Landmark } from './landmarks.ts';
import { type Solid, at, box, frei, rund, zug } from './aue.ts';

const X = -9530, Z = -338, m = (...p: readonly (readonly [number, number])[]) => p.map(([x, z]) => [x - X, z - Z] as const);
const ring = (top: number, base: number, ...p: readonly (readonly [number, number])[]): Solid => ({ top, base, ring: m(...p).flat() });
/** Punkt auf dem Rundturm der Stadtmauer, `a` von Osten über Norden nach Westen (0 … π). */
const turm = (r: number, a: number) => [-9525.8 + r * Math.cos(a), -351.5 - r * Math.sin(a)] as const;
const bogen = (n: number, f: (a: number, b: number) => Solid) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI, ((i + 1) / n) * Math.PI));
const KRONE = 0.92;
/** Geböschte Mauern: innen die Brüstung, außen der Fuß auf Höhe des Gehwegs. */
const mauern: Solid[] = [
  ring(KRONE, -14.5, [-9541.1, -323.7], [-9500.4, -322.9], [-9495.8, -318.8], [-9513, -319.2], [-9519, -319.4], [-9528, -320.2], [-9534, -320.9], [-9541.8, -321.1]),
  ring(KRONE, -14.5, [-9500.4, -322.9], [-9506.1, -353.3], [-9502.5, -357], [-9495.8, -318.8]), ring(KRONE, -14.5, [-9506.1, -353.3], [-9518.6, -349.5], [-9519.2, -352.6], [-9504.2, -356.6], [-9502.5, -357]),
  ...bogen(9, (a, b) => ring(KRONE, -10, turm(6.7, a), turm(a < 1.9 ? 8.6 : 7.5, a), turm(a < 1.9 ? 8.6 : 7.5, b), turm(6.7, b))),
  ...zug(0.62, 0.3, ...m([-9533.4, -347.35], [-9541.5, -346.7], [-9541.5, -332.6], [-9539.4, -332.6])), ...zug(0.62, 0.3, ...m([-9539.4, -328.1], [-9541.5, -328.1], [-9541.5, -323.4])),
];
/** Stützmauern des Hangs mit eigener Kronenhöhe je Stück. */
const hang: Solid[] = [
  ...([[[-9573.2, -321.6], [-9567.8, -322.7], -3.2], [[-9567.8, -322.7], [-9561.8, -323], -2.9], [[-9561.8, -323], [-9552, -323], -2.4], [[-9552, -323], [-9541.8, -323], -1.4]] as const),
  ...([[[-9533.2, -358.6], [-9533.4, -364.7], -3.9], [[-9533.4, -364.7], [-9545, -364.4], -3.9], [[-9545, -364.4], [-9557, -364], -3.95], [[-9557, -364], [-9565.4, -362.4], -4.1]] as const),
].flatMap(([a, b, top]) => zug(top, 0.3, ...m(a, b)).map((s) => ({ ...s, base: -8.3 })));
const kanone = (x: number, z: number, dx: number, dz: number): Solid[] => { const l = Math.hypot(dx, dz), p = (a: number, d: number) => [x + (a * dz + d * dx) / l, z + (-a * dx + d * dz) / l] as const; return [ring(1.45, -0.5, p(-0.85, -0.6), p(0.85, -0.6), p(0.85, 0.8), p(-0.85, 0.8)), ring(0.6, -0.5, p(-0.35, -2.9), p(0.35, -2.9), p(0.35, -0.6), p(-0.35, -0.6)), ring(1.4, -0.5, p(-0.2, 0.8), p(0.2, 0.8), p(0.2, 1.7), p(-0.2, 1.7))]; };

export const ZOLL: readonly Landmark[] = [
  at(X, Z, 17.5, 'Alter-Zoll', 700, {
    file: 'zoll', solids: [...mauern, ...hang, ...kanone(-9510.3, -347.7, 0.72, -0.69), ...kanone(-9506.9, -329.7, 0.96, 0.28), { ...box(13.4, 17.4, 16.6, 19.1, -7.4), base: -13 },
      ...rund(0.12, ...m([-9535.1, -326.2], [-9523.1, -325.9], [-9511.2, -325.7], [-9504.9, -332.4], [-9507.4, -344.1], [-9516.4, -347.6], [-9527.3, -346.1], [-9538.6, -345]).map(([x, z]) => [x, z, 5] as const))],
    decks: [{ w: 3.7, pts: [-12.35, -0.95, 7.65, -9.5, 0, 7.65] }],
    clear: [...frei(1.5, ...m([-9573.5, -322.4], [-9567.8, -322.8], [-9561.8, -323.1], [-9541.8, -322.9], [-9499.4, -322.3], [-9505.2, -354.5], [-9518.4, -350.6], [-9519.1, -354.2], [-9522.8, -359.1], [-9525.1, -359.5], [-9533.4, -359.9], [-9533.4, -364.7], [-9557, -364], [-9565.4, -362.5])), ...frei(1.5, ...m([-9525.1, -359.5], [-9529.4, -357.6], [-9532.9, -352.1]))],
  }),
  at(-9532.9, -336.6, 17.5, 'Arndt-Denkmal', 260, { file: 'zoll', solids: [box(-1.35, 1.35, -1.35, 1.35, 0.35), box(-1.05, 1.05, -1.05, 1.05, 5.5)] }),
];
