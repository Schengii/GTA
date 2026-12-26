/**
 * Friesdorf (`scripts/blender/bonn_friesdorf.py` → `friesdorf.bin`): Turmhaus, Klufterhof, Fachwerkhäuser, Jugendstilhaus, St. Servatius, Haus
 * Annaberg, der Klufterplatz mit Brunnen und Ziegendenkmal, Wegekreuze und Plastiken, nach freien Fotos und den amtlichen Grundrissen.
 * Die Bausteine der Wohnhäuser (Gauben, Balkone, Vorgärten …) stehen in `hausteile.ts`.
 */
import type { Landmark } from './landmarks.ts';
import { at, box, frei, rund, zug } from './aue.ts';

const F = { file: 'friesdorf' } as const;
/** Freistehendes Modell, Schauseite um `grad` gegen den Uhrzeigersinn gedreht. */
const steht = (x: number, z: number, y: number, model: string, reach: number, grad: number, more: Partial<Landmark> = {}): Landmark => { const c = Math.cos((grad * Math.PI) / 180), s = Math.sin((grad * Math.PI) / 180); return { ...at(x, z, y, model, reach, { ...F, ...more }), a: [x - c, z + s], b: [x + c, z - s] }; };

/** Hofmauer des Turmhauses vom Torbogen um die Straßenecke, dieselben Punkte wie im Skript. */
const MAUER = [[-9.05, -0.3], [-10.9, -0.33], [-13.3, -0.4], [-17.4, -0.6], [-20.5, -1.4], [-23.5, -3.5], [-25.5, -6.5], [-26.1, -9.8], [-26.3, -23.5]] as const;

export const FRIESDORF: readonly Landmark[] = [
  // Bauten: a und b sind die Enden der Straßenseite
  { model: 'Turmhaus', ...F, a: [-8537.2, 4074.6], b: [-8528.1, 4069.1], y: 20.1, over: [[-8535, 4068]], reach: 300, clear: frei(0.9, [-5.3, 0], [-13.3, -0.4], [-17.4, -0.6], [-20.5, -1.4], [-23.5, -3.5], [-25.5, -6.5], [-26.1, -9.8], [-26.3, -24.2]), solids: [...zug(2.4, 0.25, ...MAUER), box(-9.05, -8.4, -0.62, 0.05, 4), box(-6.65, -5.3, -0.6, 0.05, 3.4)] },
  { model: 'Klufterhof', ...F, a: [-7912.28, 4329.96], b: [-7901.52, 4317.14], y: 14.1, over: [[-7910, 4320], [-7917, 4321], [-7924, 4310]], reach: 280, solids: [box(-8.75, -6.75, 0, 1.75, 3), ...zug(1, 0.2, [-9, 4], [-5.9, 3.75]), ...zug(1.2, 0.06, [-5.9, 3.75], [1.6, 2.9], [8.9, 1.8]), ...rund(0.12, [10.6, -3.3, 3.4], [12.6, -3.3, 3.4], [10.6, -1.5, 3.4], [12.6, -1.5, 3.4]), ...rund(0.6, [11.6, -2.4, 1.6])] },
  { model: 'Klufterstr-4', ...F, a: [-8255.2, 3878.5], b: [-8257.1, 3875.5], y: 14, over: [[-8258.3, 3878.7], [-8262.5, 3882.5], [-8267.5, 3889.5], [-8266.8, 3884.1], [-8264.9, 3883]], reach: 200, solids: [box(-7.35, -1.95, -1.05, -0.55, 2)] },
  { model: 'Klufterstr-47', ...F, a: [-8102.1, 4028.1], b: [-8099.5, 4031.5], y: 13.2, over: [[-8097.2, 4026.9]], reach: 200, solids: [box(2.14, 5.14, -0.55, -0.25, 2)] },
  { model: 'In-der-Kumme-24', ...F, a: [-8411.4, 4125.6], b: [-8414.7, 4122.5], y: 16.6, over: [[-8415, 4126]], reach: 200 },
  { model: 'Annaberger-161', ...F, a: [-8271.8, 3872.3], b: [-8283.7, 3868.6], y: 14.35, over: [[-8278, 3872.8]], reach: 200, paved: [[-1, 3.5, 4.2], [0.5, 8.5, 4.2], [1, 13.5, 4.2]] },
  { model: 'Frankengraben-19', ...F, a: [-8319.4, 3721.9], b: [-8324.2, 3715.8], y: 14.7, over: [[-8325.5, 3721.5]], reach: 240 },
  { model: 'St-Servatius', ...F, a: [-8379.69, 3962.32], b: [-8395.14, 3973.47], y: 16.85, over: [[-8389, 3965], [-8378, 3980], [-8376.2, 3964], [-8366, 3995], [-8364, 4000.5], [-8356.8, 3989]], reach: 420, solids: [box(-2.3, 2.3, 5.8, 7.3, 0.3)] },
  { model: 'Haus-Annaberg', ...F, a: [-9253.84, 4514.8], b: [-9198.5, 4570], y: 96.5, over: [[-9250, 4513], [-9237, 4522], [-9231, 4521], [-9232, 4534], [-9236.5, 4533], [-9239, 4530], [-9237.4, 4528], [-9245, 4521], [-9242.6, 4527.5], [-9228, 4544], [-9222, 4540], [-9210, 4558], [-9239.8, 4530.4], [-9241, 4531.6], [-9226.1, 4551.6]], reach: 380 },
  // Klufterplatz
  { model: 'Klufterplatz', ...F, a: [-8287.7, 3834.3], b: [-8313, 3793], y: 15.25, over: [], reach: 260, clear: [[15.2, 6.2, 6.5], [-14.1, 4.1, 1.5], [-8.4, 6.4, 1.5], [7.25, 17.17, 1]],
    solids: [box(4.2, 8.4, 0.4, 1.1, 0.65), box(-3.1, -0.9, 0.7, 1.3, 1), box(6.8, 7.7, 16.8, 17.55, 2.15), ...rund(0.4, [9.4, 5, 1], [9.4, 7.4, 1], [21.4, 5, 1], [21.4, 7.4, 1], ...[11.2, 15.2, 19.2].flatMap((x, i) => [[x - 1.05, i === 1 ? 6.6 : 6.2, 0.75], [x + 1.05, i === 1 ? 6.85 : 6.45, 0.75]] as const)), ...rund(1.15, [17.5, 17.47, 0.46], [8.98, 21.04, 0.46])] },
  steht(-8286.8, 3806.5, 15.43, 'Klufterbrunnen', 260, 0, { clear: [[0, 0, 5]], solids: [...rund(4, [0, 0, 0.45]), ...rund(1, [0.15, -0.2, 2.4])] }),
  steht(-8279.6, 3812, 15.31, 'Ziegendenkmal', 200, 28, { clear: [[-1, 0, 3]], solids: [box(-1.4, 1.3, -0.75, 0.75, 2), box(-3.1, -2.4, 0.55, 0.95, 1.3), box(-3.6, -3, -1.7, -1.3, 1.25)] }),
  // Wegekreuze
  steht(-8299.3, 3784.3, 15.41, 'Wegekreuz-Klufterplatz', 180, -148, { solids: [box(-0.45, 0.45, -0.36, 0.36, 4)] }),
  steht(-7952.3, 3667.1, 14.42, 'Wegekreuz-1731', 150, 21, { solids: [box(-0.25, 0.25, -0.2, 0.2, 2)] }),
  steht(-8669.8, 4220.9, 25.02, 'Missionskreuz-Bommerich', 180, 182, { solids: [box(-1.55, 1.55, -0.42, 0, 3.4), box(-1.3, 1.3, 0, 1.5, 0.4)] }),
  steht(-8436.8, 3576.2, 14.34, 'Missionskreuz-Schwalbengarten', 160, -49, { solids: [box(-0.4, 0.4, -0.3, 0.3, 2.6)] }),
  steht(-8051.5, 3811.5, 14.33, 'Wegekreuz-Friedhof', 160, 0, { clear: [[0, 1.5, 2.5]], solids: [box(-0.4, 0.4, -0.3, 0.3, 3.4), box(-0.85, 0.85, 0.45, 3.3, 0.5)] }),
  steht(-7953.6, 4562.3, 18, 'Loeltgenkreuz', 180, 237, { solids: [box(-0.5, 0.5, -0.3, 0.3, 3.5), box(-1.7, -1.3, -0.1, 0.1, 0.7)] }),
  steht(-8632, 4030, 19.13, 'Wegekreuz-Bachele', 160, 35.5, { clear: [[-2, 0, 2], [0.5, 0, 2.2], [2.5, 0, 2]], solids: [box(-3.2, 3.2, -0.7, -0.2, 1.9), box(-0.3, 0.3, -0.2, 0.2, 2.5)] }),
  // Plastiken und Kunst am Bau
  steht(-7821.5, 3760, 14.74, 'Katze-Friesdorf', 160, -61, { solids: [box(-0.75, 0.75, -0.5, 0.5, 1.6)] }),
  steht(-7748.2, 4441.5, 13.7, 'Dreihuhn', 160, 58, { solids: [box(-1, 1, -0.62, 0.62, 1.5)] }),
  steht(-7922, 3872, 14.7, 'Schafherde', 160, 0, { clear: [[0, 0, 3]], solids: rund(0.4, [-1.7, 1.1, 0.85], [-0.2, 1.35, 0.85], [1.35, 1, 0.85], [-1.4, -0.1, 0.85], [0.15, 0.15, 0.85], [1.6, -0.2, 0.85], [-1.9, -1.3, 0.85], [-0.3, -1.2, 0.85], [1.2, -1.45, 0.85]) }),
  { model: 'Mondlandschaft', ...F, a: [-7679.3, 4050.9], b: [-7681.6, 4052.1], y: 15.18, over: [], reach: 220 },
  { model: 'Drei-Voegel', ...F, a: [-7773.7, 4065.1], b: [-7774.8, 4062.3], y: 15.39, over: [], reach: 220 },
  steht(-8579.5, 4105.5, 20.9, 'Schoenes-Haeuschen', 220, 56, { clear: [[0, 0, 3], [-4, 1.6, 2.5], [1, 3, 1.6, 1], [2.6, 2.6, 1.6, 1], [3.9, 2.2, 1.6], [-2.6, -3.4, 1.5]], solids: [...rund(2.05, [0, 0, 4.2]), box(-7.2, -1.8, 1.4, 1.9, 2.1), box(1.8, 4.4, 1.4, 1.9, 1.5)] }),
];
