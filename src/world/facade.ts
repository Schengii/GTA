import { SHOP_ROW_Y, SIDEWALK_H, groundHeight, type Box } from './city';
import { facesYard } from './courtyards';
import { MANSARD_IN, houseSeed, houseStyle, lattice } from './houseLook';
import { NEON_H, NEON_W, nightSpots } from './nightSpots';

/*
 * Fassadenteile gewöhnlicher Häuser (rein): rechnet Bauart, Fensterraster und Ladeneinheiten des Wand-Shaders (`patchBuildingMaterial`)
 * exakt nach und verteilt die Modelle aus `scripts/blender/fassaden.py`. Zufall folgt nur aus der Lage (`lattice`, wie im Shader).
 * Gezeichnet wird in `facadeScene.ts`. Wer im Shader am Raster dreht, muss `raster` und `units` mitziehen (Test: `facade.test.ts`).
 */
const f = Math.fround;
/** Anteil der Wohnhäuser mit vorgebauten Balkonen (Shader: Brüstung der Loggia entfällt in der Nähe), Abstand, ab dem die gemalte Brüstung wieder steht. */
export const BALCONY_SHARE = 0.62, BALCONY_FADE = 62;
/** Ab diesem Wert ist eine Ladeneinheit bei Altbau und Klinker ein Hauseingang (Wohnhaus: ab 0,4). */
export const DOOR_UNIT = 0.72;

/** Quader wie in `buildingMesh`: y = Unterkante, `named`: mit Ladenzeile. */
export interface Block { x: number; z: number; w: number; d: number; h: number; y: number; named: boolean }
export interface Raster { style: 0 | 1 | 2 | 3; tk: number; top: number; ground: number; flH: number; rows: number; margin: number; span: number; nb: number; bw: number; ww: number; wh: number; y0: number; y1: number }
/** Fensterraster einer Wand der Breite fw; Höhen zählen ab Gehweg (y = 0,25). */
export function raster(b: Block, fw: number): Raster {
  const top = b.y + b.h, style = houseStyle(top, houseSeed(b.x, b.z)), tk = style === 0 ? Math.trunc(houseSeed(b.x, b.z, 31) * 3.999) : -1;
  const bay = style === 0 ? (tk === 3 ? 3.2 : 1.6) : style === 1 ? 3.1 : style === 2 ? 2.7 : 3.8, base = style === 0 ? 3.6 : style === 1 ? 3 : style === 2 ? 3.7 : 4;
  const ground = style === 1 && !b.named ? 3.3 : 4.2, edge = style === 0 ? 0.85 : 1.15, rows = Math.max(1, Math.floor((top - edge - ground) / base + 0.5));
  const flH = Math.min(Math.max((top - edge - ground) / rows, base * 0.75), base * 1.34);
  const ww = style === 0 ? (tk === 2 ? 0.66 : tk === 3 ? 0.76 : 0.94) : style === 1 ? 0.48 : style === 2 ? 0.42 : 0.62;
  const wh = style === 0 ? [0.7, 0.78, 0.76, 0.62][tk] : style === 1 ? 0.5 : style === 2 ? 0.6 : 0.52;
  const margin = style === 0 && tk !== 3 ? 0.3 : 0.7, span = Math.max(fw - 2 * margin, 0.5), nb = Math.max(1, Math.floor(span / bay));
  return { style, tk, top, ground, flH, rows, margin, span, nb, bw: span / nb, ww, wh, y0: 0.5 - wh / 2 + 0.06, y1: 0.5 + wh / 2 + 0.06 };
}
/** Zufallswert k der Ladeneinheit uid (Shader: `unitHash(shopSid(…), k)`). */
export function unitHash(uid: number, fc: number, b: { x: number; z: number }, side: number, k: number): number {
  return lattice(Math.floor(f(uid * 3 + Math.floor(f(f(fc) * f(3.1))) + 0.5)) + k * 131, Math.floor(f(Math.floor(f(f(b.x) + f(b.z))) + side * 5 + 0.5)) + k * 57);
}

export type FacadeModel = 'Altbaufenster' | 'Altbaufenster-Giebel' | 'Ladenfenster' | 'Klinkerfenster' | 'Wohnfenster' | 'Blumenkasten' | 'Balkon-Stab' | 'Balkon-Glas' | 'Erker' | 'Erkerfuss' | 'Erkerdach'
  | 'Gesims-Altbau' | 'Gesims-Klinker' | 'Eckquader' | 'Lisene' | 'Gurtgesims' | 'Hausportal' | 'Hauseingang' | 'Ladenpfeiler' | 'Ladengesims' | 'Schaufenster' | 'Schaufenster-Mode' | 'Schaufenster-Technik' | 'Ladenmarkise' | 'Feuerleiter' | 'Hoftuer' | 'Hoffenster' | 'Hoftor' | 'Plakatwand' | 'Standrohr' | 'Dachgaube' | 'Schornstein-Ziegel' | 'Traufe' | 'Firstziegel' | 'Giebelfenster';
/** Nennmaße (Breite, Höhe, Tiefe) der Modelle, die auf Achse und Geschoss gestreckt werden. */
export const NOMINAL = {
  'Altbaufenster': [1.2, 2.2, 0.25], 'Altbaufenster-Giebel': [1.2, 2.2, 0.25], 'Ladenfenster': [1.2, 2.2, 0.17], 'Klinkerfenster': [2.4, 2.1, 0.17], 'Wohnfenster': [1.5, 1.5, 0.18],
  'Balkon-Stab': [2.7, 1.02, 1.42], 'Balkon-Glas': [2.7, 2.05, 1.3], 'Erker': [2.5, 3.7, 0.87], 'Feuerleiter': [2.9, 4, 1.05], 'Ladengesims': [5, 1, 0.7], 'Schaufenster': [3, 3.8, 0.3], 'Schaufenster-Mode': [3, 3.8, 0.3], 'Schaufenster-Technik': [3, 3.8, 0.3], 'Ladenmarkise': [3.6, 0.6, 1.25], 'Eckquader': [0.62, 3.7, 0.07],
} as const;
/** Sichtweite je Modell: kleine Fensterteile, Vorbauten, lange Gliederung (kostet je Haus nur wenige Dreiecke). */
export const REACH = { fine: 40, mid: 75, wide: 150 } as const;
export const REACH_OF: Record<FacadeModel, keyof typeof REACH> = {
  'Altbaufenster': 'fine', 'Altbaufenster-Giebel': 'fine', 'Ladenfenster': 'fine', 'Klinkerfenster': 'fine', 'Wohnfenster': 'fine', 'Blumenkasten': 'fine', 'Hausportal': 'fine', 'Hauseingang': 'fine', 'Ladenpfeiler': 'fine', 'Ladengesims': 'fine', 'Schaufenster': 'fine', 'Schaufenster-Mode': 'fine', 'Schaufenster-Technik': 'fine',
  'Balkon-Stab': 'mid', 'Balkon-Glas': 'mid', 'Erker': 'mid', 'Erkerfuss': 'mid', 'Erkerdach': 'mid', 'Gesims-Altbau': 'mid', 'Gesims-Klinker': 'mid', 'Eckquader': 'fine', 'Ladenmarkise': 'mid', 'Feuerleiter': 'mid',
  'Hoftuer': 'fine', 'Hoffenster': 'fine', 'Hoftor': 'fine', 'Plakatwand': 'fine', 'Standrohr': 'fine',
  'Dachgaube': 'mid', 'Schornstein-Ziegel': 'mid', 'Traufe': 'fine', 'Firstziegel': 'fine', 'Giebelfenster': 'fine', 'Lisene': 'wide', 'Gurtgesims': 'wide',
};

/** Ein aufgestelltes Teil: Ursprung an der Wand, `ry` dreht +z nach außen, Streckung, Farbe (linear). */
export interface Part { m: FacadeModel; x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number; c: readonly [number, number, number] }
/** Teile einer Hauswand; (nx, nz) zeigt nach außen, `r` Radius um (x, y, z). Dächer: Normale (0, 0). */
export interface FacadeWall { x: number; y: number; z: number; r: number; nx: number; nz: number; parts: Part[] }
interface Shed { x: number; z: number; w: number; d: number; y: number; color: number }
export interface FacadeSource {
  boxes: readonly Box[]; towers: readonly (Box & { y: number })[]; shops: readonly { x: number; z: number; sp?: object }[];
  gables: readonly { x: number; z: number; w: number; d: number; y: number; h: number; rot: 0 | 1; color: number; mansard?: boolean }[];
  awnings: readonly Shed[]; posters: readonly { x: number; y: number; z: number; ry: number; w: number; h: number }[];
}

type RGB = readonly [number, number, number];
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lin = (hex: number, k = 1): RGB => [16, 8, 0].map((s) => toLinear(((hex >> s) & 255) / 255) * k) as unknown as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const scale = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const STONE = [0xe4ddcc, 0xd6c7a6, 0xc9c4b8, 0xe9e6de].map((c) => lin(c)), SHUTTERS = [0x3f6b52, 0x2f4e6a, 0x7a3128, 0x6d5a44, 0x55707c].map((c) => lin(c));
const SHOPFRONT = [0x27352f, 0x5b2420, 0x23324a, 0x33302c, 0xc9bda2, 0x6b4a2c].map((c) => lin(c)), CLOTH = [0xb5342c, 0x2f6b46, 0x2a4f80, 0xb98a2c, 0x7a3a5a].map((c) => lin(c));
const BRICK: RGB = [0.55, 0.28, 0.2], METAL = lin(0x8d959c), RUST = lin(0x3a3634);

/** Türen und Rolltore am Hof (linear, wie `steel` im Wand-Shader). */
const YARD_DOOR: readonly RGB[] = [[0.16, 0.23, 0.2], [0.26, 0.27, 0.28], [0.22, 0.1, 0.07]], YARD_GATE: readonly RGB[] = [[0.3, 0.32, 0.33], [0.16, 0.24, 0.3]];
/** Auslagen der Schaufenster an Häusern mit eigenem Laden. */
const WARES = ['Schaufenster', 'Schaufenster-Mode', 'Schaufenster-Technik'] as const satisfies readonly FacadeModel[];

/** Häuser mit eigener Ladentür behalten ihre Front (dieselbe Regel wie `ownShopOf` in chunkManager.ts). */
const ownShop = (src: FacadeSource, b: Box) => src.shops.some((s) => Math.abs(s.x - b.x) < b.w / 2 + 1.5 && Math.abs(s.z - b.z) < b.d / 2 + 1.5);

/** Fassadenteile eines Chunks, je Wand gesammelt; `part` von `parts` = nur jedes `parts`-te Haus (Rechnung auf mehrere Bilder verteilt). */
export function facadeWalls(src: FacadeSource, part = 0, parts = 1): FacadeWall[] {
  const mine = (_: unknown, i: number) => i % parts === part;
  const out: FacadeWall[] = [], neons = nightSpots(src.boxes).neons;
  const rows = src.boxes.filter((b) => b.row);
  for (const b of rows.filter(mine)) house(b, { x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, y: ownShop(src, b) ? SIDEWALK_H : SHOP_ROW_Y, named: !ownShop(src, b) }, lin(b.color));
  for (const t of src.towers.filter(mine)) if (t.h > 5 && rows.some((b) => Math.abs(b.x - t.x) < b.w / 2 && Math.abs(b.z - t.z) < b.d / 2)) house(t, { x: t.x, z: t.z, w: t.w, d: t.d, h: t.h, y: t.y, named: false }, lin(t.color, 0.92));
  for (const g of src.gables.filter(mine)) if (rows.some((b) => Math.abs(b.x - g.x) < 0.1 && Math.abs(b.z - g.z) < 0.1 && Math.abs(SIDEWALK_H + b.h - g.y) < 0.1)) roof(g);
  return out;

  function house(self: Box, b: Block, wallC: RGB) {
    const h = (k: number) => houseSeed(b.x, b.z, 100 + k * 6), upper = b.y > 1, roofed = src.gables.some((g) => Math.abs(g.x - b.x) < 0.1 && Math.abs(g.z - b.z) < 0.1 && Math.abs(g.y - b.y - b.h) < 0.1);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const xf = nx !== 0, side = nx + nz, fw = xf ? b.d : b.w, fc = xf ? b.z : b.x, half = (xf ? b.w : b.d) / 2, wx = b.x + nx * half, wz = b.z + nz * half;
      if (fw < 3) continue;
      const R = raster(b, fw), { style, tk, ground, flH, bw, margin, nb } = R, top = R.top - SIDEWALK_H, base = b.y - SIDEWALK_H; // Höhen ab Gehweg wie im Shader
      const attic = top - (style === 0 ? 0.6 : 0.9), yard = !upper && facesYard(xf ? wx : wz, side), ry = Math.atan2(nx, nz);
      const parts: Part[] = [], wh = (k: number) => lattice(Math.floor(wx * 2) + k * 131, Math.floor(wz * 2) + k * 57);
      /** Lage entlang der Wand: `loc` wie im Shader ab dem Rand, t nach rechts von außen gesehen. */
      const tOf = (loc: number) => (loc + margin - fw / 2) * (xf ? -nx : nz);
      const wallBase: RGB = style === 3 ? mix(wallC, BRICK, 0.75) : wallC;
      /** Hindernisse vor der Wand: Nachbarhäuser, Flügel, Leuchtreklamen und Plakate, als (t0, t1, y0, y1, Tiefe ab). */
      const stops: [number, number, number, number, number][] = [];
      const tAt = (x: number, z: number) => (x - wx) * nz - (z - wz) * nx;
      for (const o of [...src.boxes, ...src.towers]) {
        if (o === self) continue;
        const out0 = (o.x - wx) * nx + (o.z - wz) * nz - (xf ? o.w : o.d) / 2, t = tAt(o.x, o.z), w = (xf ? o.d : o.w) / 2, oy = (o.y ?? SIDEWALK_H) - SIDEWALK_H;
        if (out0 < 1.9 && out0 + (xf ? o.w : o.d) > 0.02 && Math.abs(t) < fw / 2 + w) stops.push([t - w, t + w, oy, oy + o.h, Math.max(0, out0 - 0.15)]);
      }
      for (const n of neons) if (n.nx === nx && n.nz === nz && Math.abs((n.x - wx) * nx + (n.z - wz) * nz) < 1.5) { const t = tAt(n.x, n.z); if (Math.abs(t) < fw / 2 + 1) stops.push([t - 0.5, t + 0.5, n.y - NEON_H / 2 - 0.3, n.y + NEON_H / 2 + 0.3, 0.3 * NEON_W]); }
      for (const p of src.posters) if (Math.abs((p.x - wx) * nx + (p.z - wz) * nz) < 0.2) { const t = tAt(p.x, p.z); if (Math.abs(t) < fw / 2) stops.push([t - p.w / 2 - 0.1, t + p.w / 2 + 0.1, p.y - 0.65, p.y + p.h / 2 + 0.2, 0]); }
      const sheds = src.awnings.filter((a) => Math.abs((a.x - wx) * nx + (a.z - wz) * nz - 0.6) < 0.1 && Math.abs(tAt(a.x, a.z)) < fw / 2);
      const clear = (t: number, w: number, y0: number, y1: number, deep: number) => !stops.some(([a, c, d, e, from]) => t + w / 2 > a && t - w / 2 < c && y1 > d && y0 < e && deep > from);
      /** Freie Luft vor der Wand (keine Hochstraße, Fußgängerbrücke oder Rampe). */
      const open = (t: number) => Math.abs(groundHeight(wx + nx * 1.2 + t * nz, wz + nz * 1.2 - t * nx, 0.6) - SIDEWALK_H) < 0.06;
      const put = (m: FacadeModel, t: number, y: number, c: RGB, sx = 1, sy = 1, sz = 1) => { parts.push({ m, x: wx + t * nz, y: y + SIDEWALK_H, z: wz - t * nx, ry, sx, sy, sz, c }); };
      /** Umlaufendes Gesims in Kacheln der Länge len, an den Ecken um die Tiefe verlängert. */
      const run = (m: FacadeModel, y: number, len: number, deep: number, c: RGB, sy = 1) => {
        const L = fw + 2 * deep, n = Math.max(1, Math.round(L / len)), w = L / n;
        for (let k = 0; k < n; k++) { const t = -L / 2 + (k + 0.5) * w; if (clear(t, w - 0.2, y, y + 0.3, deep)) put(m, t, y, c, w / len, sy); }
      };
      const line = (y: number, high: number, deep: number, c: RGB) => { if (clear(0, 1, y, y + high, 0.02)) put('Gurtgesims', 0, y, c, fw + 2 * deep, high, deep); };
      const post = (t: number, y0: number, y1: number, w: number, deep: number, c: RGB) => { if (y1 - y0 > 1 && clear(t, w, y0, y1, deep)) put('Lisene', t, y0, c, w, y1 - y0, deep); };

      const stone = style === 2 ? (h(1) < 0.45 ? mix(wallC, [0.92, 0.9, 0.86], 0.5) : STONE[Math.floor(h(2) * 3.99)]) : style === 3 ? STONE[Math.floor(h(2) * 2.99)] : mix(wallC, [0.9, 0.9, 0.88], 0.35);
      const lowest = Math.max(ground, base + 0.35), used = new Set<string>();

      // Büros: Gliederung je Bauart
      if (style === 0) {
        const c = scale(wallC, 0.8), from = Math.max(ground - 0.1, base);
        if (tk === 0) { for (let r = 0; r <= R.rows; r++) { const y = ground + r * flH; if (y > from - 0.2 && y < attic + 0.1) line(y - 0.06, 0.3, 0.2, mix(METAL, wallC, 0.4)); } }
        else if (tk === 1) for (let k = 0; k <= nb; k++) post(tOf(k * bw), from, attic, 0.09, 0.2, mix(METAL, wallC, 0.3));
        else if (tk === 2) for (let k = 0; k <= nb; k++) post(tOf(k * bw), from, attic, bw * 0.28, 0.34, wallC);
        else {
          for (let k = 0; k <= nb; k++) post(tOf(k * bw), from, attic, bw * 0.2, 0.2, wallC);
          for (let r = 0; r <= R.rows; r++) { const y = ground + r * flH; if (y > from - 0.2 && y < attic + 0.1) line(y - 0.05, 0.34, 0.15, scale(wallC, 0.96)); }
        }
        line(top - 0.62, 0.66, 0.42, c);
        if (!upper && !yard) line(ground - 0.3, 0.3, 0.3, c);
      } else if (!roofed || style !== 1) {
        // Dachkante
        if (b.h < 6) line(top - 0.4, 0.42, 0.3, stone);
        else if (style === 2) run('Gesims-Altbau', top - 0.82, 2, 0.56, stone, roofed ? 0.9 : 1.1);
        else if (style === 3) run('Gesims-Klinker', top - 0.84, 1.9, 0.3, scale(wallBase, 1.05), 1.05);
        else line(top - 0.42, 0.45, 0.26, stone);
      }

      if (style === 2) {
        if (!upper && b.h > 6) line(ground - 0.16, 0.24, 0.17, stone);
        if (h(3) < 0.55) for (const s of [-1, 1]) for (let y = lowest, r = 0; y < attic - 1 && r < 30; y += flH, r++) if (clear(s * (fw / 2 - 0.3), 0.6, y, y + flH, 0.06)) put('Eckquader', s * (fw / 2), s < 0 ? y : y + flH, stone, s < 0 ? 1 : -1, (s < 0 ? 1 : -1) * (Math.min(flH, attic - y + 0.1) / 3.7));
        else for (const s of [-1, 1]) post(s * (fw / 2 - 0.3), lowest, attic + 0.1, 0.5, 0.1, stone);
      } else if (style === 3) {
        if (!upper && b.h > 6) line(ground - 0.16, 0.26, 0.14, stone);
        for (let k = 0; k <= nb; k++) post(tOf(k * bw) * (k === 0 || k === nb ? (fw / 2 - 0.26) / Math.max(Math.abs(tOf(k * bw)), 0.1) : 1), Math.max(ground, base), attic + 0.1, 0.5, 0.13, scale(wallBase, 1.04));
      }

      // Erker: eine Fensterachse des Altbaus; Feuerleiter am Klinkerbau
      if (style === 2 && !yard && !upper && R.rows >= 2 && nb >= 3 && wh(1) < 0.55) {
        const col = 1 + Math.floor(wh(2) * (nb - 2) * 0.999), first = R.rows >= 3 ? 2 : 1, last = R.rows >= 4 ? R.rows - 1 : R.rows, t = tOf((col + 0.5) * bw), y0 = ground + (first - 1) * flH, y1 = ground + last * flH;
        if (clear(t, 2.7, y0 - 1, y1 + 1.2, 0.9) && open(t)) {
          const sx = Math.min(1.12, (bw * 0.94) / 2.5);
          put('Erkerfuss', t, y0, stone, sx, first === 1 ? 0.4 : 0.9);
          for (let r = first; r <= last; r++) { put('Erker', t, ground + (r - 1) * flH, stone, sx, flH / 3.7); used.add(`${col},${r}`); }
          put('Erkerdach', t, y1, stone, sx, last === R.rows ? 0.55 : 0.95);
          for (let r = 1; r <= R.rows; r++) if (y1 + 1.5 > ground + (r - 1 + R.y0) * flH && r > last) used.add(`${col},${r}`);
        }
      }
      if (style === 3 && !yard && !upper && R.rows >= 2 && nb >= 2 && wh(3) < 0.5) {
        const col = Math.floor(wh(4) * nb * 0.999), t = tOf((col + 0.5) * bw), rowsUp = Math.min(R.rows, 9);
        if (clear(t, 3, ground - 1, ground + rowsUp * flH, 1.1) && open(t)) { for (let r = 1; r <= rowsUp; r++) put('Feuerleiter', t, ground + (r - 1) * flH + 0.12, RUST, Math.min(1, (bw - 0.5) / 2.9), flH / 4); }
      }

      // Fenster und Balkone
      const adH = lattice(Math.floor(f(f(b.x) * 0.5 + 0.01)) + (xf ? 3 : 7) + side, Math.floor(f(f(b.z) * 0.5 + 0.01)) + 911), advert = b.named && style >= 2 && adH < 0.2 && nb >= 4 && R.top > 13, adH2 = Math.min(2 * flH, R.top - ground - 2);
      const glassRail = h(5) < 0.45, shutter = style === 2 && h(6) < 0.4 && bw > 2.6, balconies = style === 1 && !yard && b.named && houseSeed(b.x, b.z, 63) < BALCONY_SHARE, clothC = SHUTTERS[Math.floor(h(7) * SHUTTERS.length * 0.999)];
      if (style !== 0) for (let r = 1; r <= Math.max(R.rows, 1); r++) for (let col = 0; col < nb; col++) {
        const y = ground + (r - 1 + R.y0) * flH, wy = R.wh * flH, w = R.ww * bw, t = tOf((col + 0.5) * bw), floorY = ground + (r - 1) * flH;
        if (y + wy > attic || y < base + 0.3 || used.has(`${col},${r}`)) continue;
        if (advert && col >= 1 && col < nb - 1 && y < ground + 0.5 + adH2 && y + wy + 0.5 > ground + 0.5) continue;
        if (!clear(t, w, y - 0.3, y + wy + 0.4, 0.1)) continue;
        const loggia = style === 1 && lattice(col, Math.floor(f(fc))) < 0.35;
        if (loggia) {
          if (balconies) { const deep = clear(t, bw, floorY - 0.7, floorY + 1.2, 1.4) && open(t) ? 1 : 0.2; put(glassRail ? 'Balkon-Glas' : 'Balkon-Stab', t, floorY + 0.05 * flH, stone, (bw * 0.97) / 2.7, 1, deep); }
          continue;
        }
        if (style === 1) put('Wohnfenster', t, y, stone, w / 1.5, wy / 1.5);
        else if (style === 3) put('Klinkerfenster', t, y, stone, w / 2.4, wy / 2.1);
        else put(shutter && r > 1 ? 'Ladenfenster' : (r + (h(8) < 0.5 ? 1 : 0)) % 2 === 0 || r === 1 && h(9) < 0.4 ? 'Altbaufenster-Giebel' : 'Altbaufenster', t, y, shutter && r > 1 ? clothC : stone, w / 1.2, Math.min(wy, flH * 0.78) / 2.2);
        if (style !== 3 && !yard && r <= 6 && lattice(Math.floor(wx) + col * 17, Math.floor(wz) + r * 31) < (style === 2 ? 0.2 : 0.12)) put('Blumenkasten', t, y, stone, Math.min(1.1, w / 1.25));
      }

      // Erdgeschoss mit Ladenzeile
      if (b.named && !yard && fw > 4) {
        const nu = Math.max(1, Math.floor(R.span / 5)), uw = R.span / nu, fb = Math.min(3.12, b.h - 1.2), shed = sheds[0];
        const front = style === 2 ? scale(stone, 0.95) : SHOPFRONT[Math.floor(h(11) * SHOPFRONT.length * 0.999)], ok = fb > 2.4 && base < 0.1, high = (fb + 0.64) / 3.76;
        const isDoor = (uid: number) => uid < 0 || uid >= nu || unitHash(uid, fc, b, side, 1) > (style === 1 ? 0.4 : style >= 2 ? DOOR_UNIT : 2);
        for (let k = 0; ok && k <= nu; k++) { const t = tOf(k * uw); if (!(isDoor(k - 1) && isDoor(k)) && clear(t, 0.4, 0, 3.8, 0.3)) put('Ladenpfeiler', t, 0, front, 1, high); }
        for (let uid = 0; uid < nu; uid++) {
          const t = tOf((uid + 0.5) * uw);
          if (isDoor(uid)) {
            for (const s of [-1, 1]) if (fb > 3 && clear(t + s * uw * 0.32, 1.3, 0.9, 2.7, 0.1)) { if (style === 2) put('Altbaufenster', t + s * uw * 0.32, 1.02, stone, 0.97, 0.64); else put('Wohnfenster', t + s * uw * 0.32, 1.02, stone, 0.78, 1); }
            if (clear(t, 2.6, 0, 3.6, 1.1)) put(style === 1 || h(12) < 0.25 ? 'Hauseingang' : 'Hausportal', t, 0, style === 1 ? stone : style === 3 ? stone : mix(stone, wallC, 0.15), 1, style === 1 ? 1 : 0.95);
            continue;
          }
          if (!ok || !clear(t, uw - 0.4, fb, fb + 1, 0.7)) continue;
          put('Ladengesims', t, fb, front, (uw - 0.36) / 5);
          if (!shed && wh(20 + uid) < 0.4 && fb > 2.7 && clear(t, uw - 0.6, 2.4, 3.1, 1.25) && open(t)) put('Ladenmarkise', t, fb - 0.46, CLOTH[Math.floor(wh(40 + uid) * CLOTH.length * 0.999)], (uw - 0.75) / 3.6);
        }
        if (shed) { const L = xf ? shed.d : shed.w, n = Math.max(1, Math.round(L / 3.6)); for (let k = 0; k < n; k++) put('Ladenmarkise', (k + 0.5 - n / 2) * (L / n), shed.y - SIDEWALK_H + 0.03, lin(shed.color), L / n / 3.6); }
      }
      if (b.named && yard && base < 0.1 && b.h > 4.4) { // Rückwand am Hof: Bauteile an den Stellen, die der Shader bemalt (gleiche Einheiten, gleiche Schwellen)
        const nu = Math.max(1, Math.floor(R.span / 5)), uw = R.span / nu;
        for (let uid = 0; uid < nu; uid++) {
          const t = tOf((uid + 0.5) * uw), u = (k: number) => unitHash(uid, fc, b, side, k), h1 = u(1), pipe = t - uw / 2 + 0.105;
          if (clear(pipe, 0.2, 0, 3, 0.16)) put('Standrohr', pipe, 0, stone);
          if (!open(t)) continue;
          if (h1 < 0.36) { if (clear(t, 3.8, 0, 3, 0.7)) put('Hoftuer', t, 0, YARD_DOOR[u(2) < 0.4 ? 0 : u(2) < 0.7 ? 1 : 2]); }
          else if (h1 < 0.74) { if (clear(t, 3.2, 0, 2.8, 0.45)) put('Hoffenster', t, 0, mix(stone, wallC, 0.5)); }
          else if (h1 < 0.86) { if (clear(t, 3.2, 0, 3.1, 0.3)) put('Hoftor', t, 0, YARD_GATE[u(2) < 0.5 ? 0 : 1]); }
          else if (u(4) >= 0.5 && clear(t, 3.2, 0.7, 3, 0.1)) put('Plakatwand', t, 0, stone);
        }
      }
      if (!b.named && !upper && b.h > 5) { // eigener Laden: Schaufenster zwischen Pfeilern, vor der Tür (und der Ladenfront aus Blender) bleibt die Wand frei
        const doors = src.shops.filter((s) => Math.abs((s.x - wx) * nx + (s.z - wz) * nz - 1) < 0.6 && Math.abs(tAt(s.x, s.z)) < fw / 2).map((s) => [tAt(s.x, s.z), s.sp ? 3.5 : 1.9]).sort((p, q) => p[0] - q[0]);
        const front = SHOPFRONT[Math.floor(h(11) * SHOPFRONT.length * 0.999)], high = ground - 0.2;
        let from = -fw / 2;
        for (const [t, r] of [...doors, [fw / 2, 0]]) {
          const L = t - r - from, n = Math.round((L - 0.35) / 3.1);
          for (let k = 0; k <= n && L > 1; k++) post(from + 0.2 + (k / Math.max(n, 1)) * (L - 0.4), 0, high, 0.36, 0.15, stone);
          if (!yard && L > 2.2) for (let k = 0; k < n; k++) { const w = (L - 0.4) / n, m = from + 0.2 + (k + 0.5) * w; if (w > 1.8 && clear(m, w - 0.3, 0, high, 0.35) && open(m)) {
            put(WARES[Math.floor(wh(60 + k + Math.round(from)) * WARES.length * 0.999)], m, 0, front, (w - 0.3) / 2.8, high / 3.8);
            const shed = sheds.find((a) => Math.abs(tAt(a.x, a.z) - m) < (xf ? a.d : a.w) / 2 + 0.3);
            if (shed) put('Ladenmarkise', m, shed.y - SIDEWALK_H + 0.03, lin(shed.color), (w - 0.12) / 3.6);
          } }
          from = t + r;
        }
        if (style === 1) line(ground - 0.2, 0.2, 0.15, stone);
      }
      if (parts.length) out.push({ x: wx, y: b.y + b.h / 2, z: wz, r: Math.hypot(fw / 2, b.h / 2) + 1.5, nx, nz, parts });
    }
  }

  /** Satteldach: Gauben zur Straße, Schornsteine auf dem First, Rinnen und Firstziegel. */
  function roof(g: FacadeSource['gables'][number]) {
    if (g.mansard) return mansard(g);
    const parts: Part[] = [], c = lin(g.color), alongX = g.rot === 1, half = (alongX ? g.d : g.w) / 2, L = alongX ? g.w : g.d, slope = g.h / half, h = (k: number) => houseSeed(g.x, g.z, 200 + k * 6);
    const at = (t: number, o: number): [number, number] => (alongX ? [g.x + t, g.z + o] : [g.x + o, g.z + t]);
    for (const s of [-1, 1]) {
      const nx = alongX ? 0 : s, nz = alongX ? s : 0, ry = Math.atan2(nx, nz), [ex, ez] = at(0, s * half);
      parts.push({ m: 'Traufe', x: ex, y: g.y + 0.02, z: ez, ry, sx: L, sy: 1, sz: 1, c });
      const k = g.h > 2.6 ? 1 : 0.8, inset = 1, n = Math.floor((L - 2) / (3.4 * k));
      if (g.h < 1.9 || h(1) > 0.7 || facesYard(alongX ? ez : ex, s) && h(2) < 0.5) continue;
      for (let i = 0; i < n; i++) {
        if (n > 2 && lattice(Math.floor(g.x) + i, Math.floor(g.z) + s) < 0.2) continue;
        const [x, z] = at((i + 0.5 - n / 2) * Math.min(4.2, (L - 1.6) / n), s * (half - inset)), high = 1.95 * k;
        parts.push({ m: 'Dachgaube', x, y: g.y + inset * slope, z, ry, sx: k, sy: k, sz: Math.min(high / slope + 0.1, half - inset + 0.6) / 3.4, c });
      }
    }
    if (g.h > 2.3) for (const s of [-1, 1]) { const [x, z] = at(s * (L / 2 - 0.3), 0), nx = alongX ? s : 0, nz = alongX ? 0 : s; parts.push({ m: 'Giebelfenster', x, y: g.y + 0.35, z, ry: Math.atan2(nx, nz), sx: 1, sy: 1, sz: 1, c: STONE[Math.floor(h(5) * 3.99)] }); }
    const [rx, rz] = at(0, 0);
    parts.push({ m: 'Firstziegel', x: rx, y: g.y + g.h - 0.03, z: rz, ry: alongX ? 0 : Math.PI / 2, sx: L, sy: 1, sz: 1, c: scale(c, 0.9) });
    for (let i = 0; i < (h(3) < 0.4 ? 2 : 1); i++) { const [x, z] = at((i ? -1 : 1) * L * (0.22 + 0.12 * h(4)), 0.45); parts.push({ m: 'Schornstein-Ziegel', x, y: g.y + g.h - 0.6, z, ry: alongX ? 0 : Math.PI / 2, sx: 1, sy: 1, sz: 1, c }); }
    out.push({ x: g.x, y: g.y + g.h / 2, z: g.z, r: Math.hypot(g.w, g.d) / 2 + 2, nx: 0, nz: 0, parts });
  }

  /** Mansarddach: Gauben in jeder Fensterachse der steilen Seiten, Rinne unten, Schornsteine oben. */
  function mansard(g: FacadeSource['gables'][number]) {
    const parts: Part[] = [], c = lin(g.color), h = (k: number) => houseSeed(g.x, g.z, 200 + k * 6);
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const L = nx ? g.d : g.w, half = (nx ? g.w : g.d) / 2, inset = half * 2 * MANSARD_IN, ry = Math.atan2(nx, nz), slope = g.h / inset, n = Math.floor((L - 2 * inset) / 2.9);
      const at = (t: number, o: number) => ({ x: g.x + nx * o + t * nz, z: g.z + nz * o - t * nx });
      parts.push({ m: 'Traufe', ...at(0, half), y: g.y + 0.02, ry, sx: L, sy: 1, sz: 1, c });
      for (let i = 0; i < n; i++) parts.push({ m: 'Dachgaube', ...at((i + 0.5 - n / 2) * ((L - 2 * inset) / n), half - 0.35), y: g.y + 0.35 * slope * 0.55, ry, sx: 0.95, sy: 0.95, sz: (inset + 0.3) / 3.4, c });
    }
    for (const s of h(3) < 0.5 ? [-1, 1] : [1]) parts.push({ m: 'Schornstein-Ziegel', x: g.x + s * g.w * 0.27, y: g.y + g.h - 0.1, z: g.z + g.d * (0.2 * h(4) - 0.1), ry: 0, sx: 1, sy: 1, sz: 1, c });
    out.push({ x: g.x, y: g.y + g.h / 2, z: g.z, r: Math.hypot(g.w, g.d) / 2 + 2, nx: 0, nz: 0, parts });
  }
}
