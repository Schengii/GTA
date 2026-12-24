import type { ChunkData, PropShape } from './city';
import type { StreetModel } from './propShapes';

/**
 * Spielgeräte und Parkmöbel: einfache Teile für die Ferne, dazu das feine Modell aus `scripts/blender/park.py` für den
 * Nahbereich (`ChunkData.furniture`). Reine Daten. `y` ist die Bodenhöhe.
 */
type Data = Pick<ChunkData, 'props' | 'colliders' | 'furniture'>;
export type PartBox = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => void;

/** Setzt die Teile, die `parts` anlegt (Lage relativ zu x, z), und hängt das Modell daran. */
export function withModel(data: Data, model: StreetModel, x: number, y: number, z: number, ry: number, parts: (box: PartBox) => void, s?: number, color?: number) {
  const from = data.props.length;
  parts((px, py, pz, w, h, d, color, shape) => data.props.push({ x: x + px, y: y + py, z: z + pz, w, h, d, color, shape }));
  (data.furniture ??= []).push({ model, x, y, z, ry, s, ...(color !== undefined && { tint: color }), br: [from, data.props.length] });
}

/** Turm mit Zeltdach, Rutsche nach +x, Leiter an -x. */
export function playTower(data: Data, x: number, y: number, z: number) {
  withModel(data, 'Spielturm', x, y, z, 0, (box) => {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(dx * 0.68, 0, dz * 0.68, 0.15, 2.3, 0.15, 0x7a5a38);
    box(0, 1.25, 0, 1.45, 0.12, 1.45, 0x8a5a2a); box(0, 2.3, 0, 1.8, 0.22, 1.8, 0x2f80c8); box(0, 2.52, 0, 1.0, 0.35, 1.0, 0x2f80c8);
    for (let k = 0; k < 4; k++) box(1.05 + k * 0.62, 1.05 - k * 0.28, 0, 0.7, 0.1, 0.6, 0xc4281c);
  });
  data.colliders.push({ x, z, r: 0.95, h: 2.3 }, { x: x + 1.3, z, r: 0.4, h: 1.2 }, { x: x + 2.1, z, r: 0.4, h: 0.9 }, { x: x + 2.9, z, r: 0.4, h: 0.45 });
}

/** Doppelschaukel, Balken längs x. */
export function swingSet(data: Data, x: number, y: number, z: number) {
  withModel(data, 'Schaukel', x, y, z, 0, (box) => {
    for (const sx of [-1.57, 1.57]) for (const sz of [-0.5, 0.5]) box(sx, 0, sz, 0.1, 2.3, 0.1, 0x2f8a50);
    box(0, 2.3, 0, 3.3, 0.12, 0.12, 0xd8ac18);
    for (const [sx, c] of [[-0.7, 0x2f80c8], [0.7, 0xc4281c]]) box(sx, 0.52, 0, 0.44, 0.05, 0.2, c);
  });
  for (const sx of [-1.6, 1.6]) for (const sz of [-0.95, 0.95]) data.colliders.push({ x: x + sx, z: z + sz, r: 0.12, h: 2 });
}

export function sandbox(data: Data, x: number, y: number, z: number, s = 1) {
  withModel(data, 'Sandkasten', x, y, z, 0, (box) => {
    for (const sz of [-1, 1]) box(0, 0, sz * 0.88 * s, 2.8 * s, 0.3 * s, 0.2 * s, 0x7a5a38);
    for (const sx of [-1, 1]) box(sx * 1.36 * s, 0, 0, 0.2 * s, 0.29 * s, 1.6 * s, 0x7a5a38);
    box(0, 0, 0, 2.6 * s, 0.16 * s, 1.7 * s, 0xb8a278);
  }, s);
}
