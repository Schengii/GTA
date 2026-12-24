import type { ChunkData, PropShape } from './city';
import { special, type Special } from './specials';
import { filterProps } from './propFilter';
import { withModel } from './withModel';
import { SEA_LEVEL, TUNNEL_COVER, TUNNEL_HALF, TUNNEL_HEIGHT as HI, TUNNEL_INNER, TUNNEL_X, TUNNEL_Z, airportDist, biomeWeights, highwayDist, terrainHeight, tunnelFloorAt, tunnelGapBand, tunnelGapX } from './terrain';

/**
 * Bauten im Umland: Gehöft, Windrad, Landtankstelle, Ruine, Dorf, Rastplatz, Strommasten und Tunnel. Die Plätze wählt `wild.ts`; hier
 * stehen einfache Teile für die Ferne, nah die Modelle aus Blender (`scripts/blender/umland.py` → `country.bin`, gezeichnet als `Special`).
 */
export type Put = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => void;
type Tree = (x: number, y: number, z: number, s: number, kind: 0 | 1) => void;
type Place = Omit<Special, 'model' | 'color' | 'ry'> & { ry?: number; color?: number };

/** Räumt Streuobjekte (Büsche, Felsen, Kakteen, Bäume) von einem Bauplatz. */
function clear(data: ChunkData, x: number, z: number, hw: number, hd = hw) {
  const ok = (o: { x: number; z: number }) => Math.abs(o.x - x) > hw || Math.abs(o.z - z) > hd;
  data.trees = data.trees.filter(ok); data.colliders = data.colliders.filter(ok);
  filterProps(data, ok);
}
const put = (data: ChunkData, model: string, at: Place, parts: () => void) => special(data, { ry: 0, color: 0xffffff, ...at, model }, parts);

export function addFarm(data: ChunkData, P: Put, tree: Tree, x: number, z: number, y: number) {
  clear(data, x + 5, z + 4, 20, 12);
  put(data, 'Bauernhaus', { x, y, z, color: 0xe6dcc8 }, () => {
    data.buildings.push({ x, z, w: 9, d: 7, h: 4.2, color: 0xe6dcc8, y });
    data.gables.push({ x, z, w: 9.6, d: 7.6, y: y + 4.2, h: 2.4, rot: 0, color: 0x8a3b2b });
  });
  put(data, 'Scheune', { x: x + 14, y, z: z + 2, ry: -Math.PI / 2, color: 0x8f3b30 }, () => { // Tor zum Wohnhaus
    data.buildings.push({ x: x + 14, z: z + 2, w: 10, d: 12, h: 6, color: 0x8f3b30, y });
    data.gables.push({ x: x + 14, z: z + 2, w: 10.6, d: 12.6, y: y + 6, h: 3.4, rot: 1, color: 0x4a4f55 });
  });
  const solid = (px: number, pz: number, r: number, h: number) => { const g = terrainHeight(px, pz); data.colliders.push({ x: px, z: pz, r, h, y: g }); return g; };
  { const sx = x + 21.4, sz = z - 1.5, g = solid(sx, sz, 1.95, 9); put(data, 'Silo', { x: sx, y: g, z: sz, ry: Math.PI }, () => { P(sx, g - 1, sz, 3.6, 9.2, 3.6, 0xc3c9cc, 'cyl'); P(sx, g + 8.2, sz, 2.4, 0.9, 2.4, 0xa9b0b5, 'cyl'); }); }
  { const tx = x + 3.4, tz = z + 8.6, g = solid(tx, tz, 1.3, 1.6); put(data, 'Traktor', { x: tx, y: g, z: tz, ry: 1.25 }, () => { P(tx + 0.6, g + 0.4, tz, 1.9, 1.0, 0.7, 0xb5342b); P(tx - 0.8, g, tz, 1.4, 1.6, 1.7, 0x1d1d1f); }); }
  { const bx = x + 13, bz = z + 11, g = solid(bx, bz, 1.6, 2.4); put(data, 'Strohstapel', { x: bx, y: g, z: bz, ry: Math.PI / 2 }, () => { P(bx, g - 0.1, bz, 4.2, 1.4, 1.2, 0xc2a35a); P(bx, g + 1.3, bz, 2.7, 1.2, 1.2, 0xb8984f); }); }
  for (let t = -15; t < 25; t += 4) { // Weidezaun in Stücken von 4 m, folgt dem Gelände
    const fx = x + t + 2, fz = z + 14, a = terrainHeight(fx - 2, fz), b = terrainHeight(fx + 2, fz), m = (a + b) / 2;
    put(data, 'Weidezaun', { x: fx, y: m, z: fz, ry: Math.PI / 2, tilt: Math.atan2(a - b, 4) }, () => { for (const o of [-1, 1]) P(fx + o, m - 0.3, fz, 0.12, 1.4, 0.12, 0x7a5b3a); P(fx, m + 0.9, fz, 4, 0.1, 0.1, 0x7a5b3a); });
  }
  tree(x - 9, y, z + 3, 1.8, 1); tree(x - 11, y, z - 5, 1.6, 0);
}

/** Windrad mit drehendem Rotor (`Special.spin`); alle stehen gleich im Wind. */
export function addTurbine(data: ChunkData, P: Put, x: number, z: number, y: number) {
  const ry = 0.45;
  clear(data, x, z, 3.5);
  put(data, 'Windrad', { x, y, z, ry }, () => { P(x, y - 1, z, 1.3, 31.4, 1.3, 0xe8e8e4, 'cyl'); P(x, y + 30, z, 1.4, 1.5, 3.4, 0xd8d8d4); });
  data.colliders.push({ x, z, r: 1, h: 30, y });
  put(data, 'Windrad-Rotor', { x, y: y + 30.75, z, ry, spin: 1.1 }, () => { P(x, y + 30.75, z - 2.2, 0.5, 9, 0.12, 0xf2f2ee); for (const s of [-1, 1]) P(x + s * 3.4, y + 26.2, z - 2.2, 0.5, 6.4, 0.12, 0xf2f2ee); });
}

export function addDesertStation(data: ChunkData, P: Put, x: number, z: number, y: number) {
  clear(data, x, z - 0.5, 9, 12);
  put(data, 'Landtankstelle', { x, y, z, color: 0xe8dfc6 }, () => {
    data.buildings.push({ x, z: z - 8, w: 10, d: 6, h: 3.6, color: 0xe0d8c0, y });
    P(x, y + 4.3, z + 4, 14, 0.5, 9, 0xd9453a);
    for (const dx of [-5, 5]) for (const dz of [0.5, 7.5]) P(x + dx, y, z + dz, 0.4, 4.3, 0.4, 0xcfcfcf);
    for (const dx of [-2.5, 2.5]) P(x + dx, y, z + 4, 0.7, 1.9, 0.9, 0xd9d2bf);
    P(x, y - 0.9, z + 4.1, 15.8, 0.95, 11, 0x8d8c86);
  });
  for (const dx of [-5, 5]) for (const dz of [0.5, 7.5]) data.colliders.push({ x: x + dx, z: z + dz, r: 0.3, h: 4.3, y });
  for (const dx of [-2.5, 2.5]) data.colliders.push({ x: x + dx, z: z + 4, r: 0.5, h: 1.9, y });
}

export function addRuin(data: ChunkData, P: Put, x: number, z: number, y: number, rng: () => number) {
  clear(data, x, z, 9.5);
  put(data, 'Ruinenhof', { x, y, z }, () => { P(x, y - 0.5, z, 7, 0.54, 7, 0xb29d78); P(x + 1.6, y, z - 1.2, 0.6, 2.7, 0.6, 0xc4b08a, 'cyl'); });
  data.colliders.push({ x: x + 1.6, z: z - 1.2, r: 0.35, h: 2.7, y });
  for (let k = 0; k < 6; k++) {
    const wx = x + (rng() - 0.5) * 14, wz = z + (rng() - 0.5) * 14, h = 1.2 + rng() * 2.8, alongX = rng() < 0.5;
    const [model, tall] = h < 2.1 ? ['Ruinenwand-A', 1.7] as const : h < 3.1 ? ['Ruinenwand-B', 2.6] as const : ['Ruinenwand-C', 3.5] as const, g = Math.min(y, terrainHeight(wx, wz));
    put(data, model, { x: wx, y: g, z: wz, ry: (alongX ? 0 : Math.PI / 2) + (k % 2) * Math.PI, sy: h / tall }, () => P(wx, g - 0.5, wz, alongX ? 5 : 0.6, h + 0.5, alongX ? 0.6 : 5, 0xb59c72));
    for (const o of [-1.6, 0, 1.6]) data.colliders.push({ x: wx + (alongX ? o : 0), z: wz + (alongX ? 0 : o), r: 0.9, h, y: g });
  }
}

/** Maße der Dorfhäuser im Blender-Skript: Grundfläche und Traufhöhe. */
const HOUSE = { w: 8.5, d: 7.5, h: 4 };
/** Dorfhaus auf der tiefsten Ecke `lo` seines Grundstücks; das Modell steht auf der höchsten und reicht 2,4 m unter die Erde. Die Tür zeigt zur Dorfmitte. */
export function addVillageHouse(data: ChunkData, i: number, x: number, z: number, w: number, d: number, h: number, lo: number, hi: number, desert: boolean, color: number, roof: number) {
  const rot = (i % 2) as 0 | 1, ry = rot === 0 ? (i < 3 ? 0 : Math.PI) : i % 3 === 2 ? -Math.PI / 2 : Math.PI / 2;
  const [a, b] = rot === 0 ? [w, d] : [d, w];
  clear(data, x, z, w / 2 + 2.2, d / 2 + 2.2);
  put(data, desert ? `Lehmhaus-${'AB'[(i >> 1) % 2]}` : `Dorfhaus-${'ABC'[i % 3]}`, { x, y: hi, z, ry, color, sx: a / HOUSE.w, sy: h / HOUSE.h, sz: b / HOUSE.d }, () => {
    data.buildings.push({ x, z, w, d, h: h + hi - lo + (desert ? 0.25 : 0), color, y: lo });
    if (!desert) data.gables.push({ x, z, w: w + 0.6, d: d + 0.6, y: hi + h, h: 2.2, rot, color: roof });
  });
}

export function addWell(data: ChunkData, P: Put, x: number, z: number) {
  const y = terrainHeight(x, z);
  clear(data, x, z, 3.5);
  put(data, 'Dorfbrunnen', { x, y, z }, () => { P(x, y - 0.4, z, 2.1, 1.34, 2.1, 0x9a958a, 'cyl'); P(x, y + 2.2, z, 2.7, 0.5, 1.9, 0x6b4a36); for (const s of [-0.92, 0.92]) P(x + s, y + 0.5, z, 0.13, 1.8, 0.13, 0x6f5a42); });
  data.colliders.push({ x, z, r: 1.2, h: 0.9, y });
}

/** Rastplatz neben der Landstraße (`side`: auf welcher Seite); die Schotterfläche folgt dem Hang, jedes Möbel steht auf seiner Höhe. */
export function addRestArea(data: ChunkData, P: Put, x: number, z: number, y: number, side: number) {
  clear(data, x, z, 8, 7);
  P(x - side * 11.5, y, z, 12, 0.05, 3.5, 0x3a3d42); // Zufahrt zur Straße
  const g = terrainHeight, dx = (g(x + 6, z) - g(x - 6, z)) / 12, dz = (g(x, z + 5) - g(x, z - 5)) / 10, mid = (g(x + 6, z) + g(x - 6, z) + g(x, z + 5) + g(x, z - 5) + 2 * y) / 6;
  put(data, 'Schotterplatz', { x, y: mid + 0.04, z, tilt: -Math.atan(dz), roll: Math.atan(dx) }, () => P(x, mid - 0.6, z, 13, 0.66, 11, 0x8b8579));
  const item = (model: string, ox: number, oz: number, r: number, h: number, parts: (px: number, py: number, pz: number) => void, ry = 0) => {
    const px = x + side * ox, pz = z + oz, py = mid + side * ox * dx + oz * dz + 0.06;
    put(data, model, { x: px, y: py, z: pz, ry }, () => parts(px, py, pz));
    if (r) data.colliders.push({ x: px, z: pz, r, h, y: py });
  };
  item('Wandertisch', 0.6, -2.4, 1.2, 0.8, (a, b, c) => { P(a, b, c, 1.9, 0.78, 0.9, 0x8a6a3c); for (const s of [-1, 1]) P(a, b + 0.4, c + s, 1.9, 0.12, 0.45, 0x7a5b3a); });
  item('Schutzhuette', 0, 2.4, 1.2, 0.8, (a, b, c) => { for (const s of [-2.2, 2.2]) for (const t of [-2.4, 2.4]) P(a + s, b - 0.3, c + t, 0.17, 2.8, 0.17, 0x5a4330); P(a, b + 2.5, c, 5.8, 0.6, 5.6, 0x7a4638); P(a, b, c + 0.2, 1.9, 0.78, 0.9, 0x8a6a3c); });
  item('Abfallkorb', 5, -4, 0.4, 1.1, (a, b, c) => P(a, b, c, 0.55, 1.1, 0.55, 0x2f5540));
  item('Grillstelle', -4.2, -3.4, 0.7, 1.3, (a, b, c) => P(a, b, c, 1.2, 0.95, 0.8, 0x9a9284));
  item('Wandertafel', -4.9, 1.6, 0.6, 2, (a, b, c) => P(a, b + 0.8, c, 0.1, 1.2, 1.7, 0x8a6a45), side < 0 ? Math.PI : 0);
  for (const [ox, oz, ry] of [[5.8, 0.4, 1.5], [2.8, -5, 0.05], [-1.4, -5.1, -0.06]]) item('Baumstamm', ox, oz, 0, 0, (a, b, c) => P(a, b, c, ry > 1 ? 0.4 : 2.2, 0.38, ry > 1 ? 2.2 : 0.4, 0x5d4a36), ry);
}

const POLE_GAP = 62, ARM = 8.35;
const poleAt = (x: number, z: number) => { const h = terrainHeight(x, z); return biomeWeights(x, z).sea > 0.5 || h < SEA_LEVEL + 1 || airportDist(x, z) < 6 ? null : h; }; // nicht auf der Landebahn-Verlängerung
/** Strommast an der Landstraße; steht 62 m weiter der nächste und liegt keine Autobahn dazwischen, hängen Drähte dorthin. */
export function addPole(data: ChunkData, P: Put, x: number, z: number, blocked: (x: number, z: number) => boolean) {
  const y = poleAt(x, z);
  if (y === null) return;
  put(data, Math.round(z / POLE_GAP) % 4 === 0 ? 'Holzmast-Trafo' : 'Holzmast', { x, y, z }, () => P(x, y, z, 0.28, 9, 0.28, 0x6a4f35));
  data.colliders.push({ x, z, r: 0.25, h: 9, y });
  const next = poleAt(x, z + POLE_GAP), arm = () => P(x, y + 8.2, z, 2.6, 0.18, 0.18, 0x5a4330);
  let free = next !== null && Math.abs(next - y) < 16;
  for (let t = 0; free && t <= POLE_GAP; t += 6) { const px = x, pz = z + t, line = y + (next! - y) * t / POLE_GAP + ARM; free = highwayDist(px, pz) > 14 && !blocked(px, pz) && terrainHeight(px, pz) < line - 4; }
  if (free) put(data, 'Stromleitung', { x, y: y + ARM, z, tilt: Math.atan2(y - next!, POLE_GAP), sz: Math.hypot(next! - y, POLE_GAP) / POLE_GAP }, arm); else arm();
}

export function addBale(data: ChunkData, P: Put, x: number, z: number) {
  const y = terrainHeight(x, z), ry = Math.abs(x * 7.3 + z * 3.1) % 3;
  put(data, 'Strohballen', { x, y, z, ry }, () => P(x, y - 0.1, z, 1.5, 1.4, 1.5, 0xc2a35a, 'cyl'));
  data.colliders.push({ x, z, r: 0.8, h: 1.3, y });
}

/** Leitpfosten der Landstraße; `ry` 0 an Nord-Süd-Straßen. */
export function addRoadPost(data: ChunkData, P: Put, x: number, z: number, y: number, ry: number) {
  withModel(data, () => { P(x, y, z, 0.13, 1.0, 0.1, 0xe6e6e0); if (biomeWeights(x, z).desert < 0.5) P(x, y + 0.72, z, 0.14, 0.16, 0.11, 0x1c1c1e); }, { model: 'Leitpfosten', x, y, z, ry });
}

const PIECE = 10;
/** Tunnel durch den Bergrücken (Nord-Süd-Landstraße) samt Portalen und Schildern davor. */
export function addTunnel(data: ChunkData, P: Put) {
  const X = TUNNEL_X, seg = 2.5, floor = (z: number) => tunnelFloorAt(X, Math.min(TUNNEL_Z + TUNNEL_HALF - 0.01, Math.max(TUNNEL_Z - TUNNEL_HALF + 0.01, z))) ?? 0;
  for (let zc = TUNNEL_Z - TUNNEL_HALF + PIECE / 2; zc < TUNNEL_Z + TUNNEL_HALF; zc += PIECE) {
    const f0 = floor(zc - PIECE / 2), f1 = floor(zc + PIECE / 2), y = (f0 + f1) / 2;
    put(data, 'Tunnelstueck', { x: X, y, z: zc, tilt: Math.atan2(f0 - f1, PIECE) }, () => {
      for (let zs = zc - PIECE / 2 + seg / 2; zs < zc + PIECE / 2; zs += seg) { // kurze Abschnitte, damit die Stufen im Gefälle (2 %) unmerklich bleiben
        const fl = floor(zs);
        P(X, fl - 0.3, zs, 2 * TUNNEL_INNER + 3, 0.3, seg + 0.3, 0x4a4d52);
        for (const s of [-1, 1]) P(X + s * (TUNNEL_INNER + 0.6), fl - 0.5, zs, 1.2, HI + 0.9, seg + 0.3, 0xcfcfc8);
        P(X, fl + HI, zs, 2 * TUNNEL_INNER + 3.4, 0.9, seg + 0.3, 0xb4b4ae);
      }
      P(X, y, zc, 0.22, 0.04, 3.4, 0xe0d8a0);
      for (const s of [-1, 1]) P(X + s * (TUNNEL_INNER + 0.25), y + 0.6, zc + 4, 0.5, HI - 0.6, 0.7, 0x9a9a94); // Wandrippen gegen die glatte Fläche
    });
    for (let zs = zc - PIECE / 2 + seg / 2; zs < zc + PIECE / 2; zs += seg) for (const s of [-1, 1]) data.colliders.push({ x: X + s * (TUNNEL_INNER + 0.9), z: zs, r: 0.95, h: HI, y: floor(zs) - 0.5 });
    data.glows.push({ x: X, y: y + HI - 0.17, z: zc, w: 0.9, h: 0.05, d: 2.2, color: 0xfff4c8 }); // Decken- und Wandleuchten
    for (const s of [-1, 1]) data.glows.push({ x: X + s * (TUNNEL_INNER - 0.2), y: y + 3.22, z: zc, w: 0.06, h: 0.46, d: 1.6, color: 0xffe9a8 });
  }
  const [gx0, gx1] = tunnelGapX();
  for (const sgn of [-1, 1]) {
    const [za, zb] = tunnelGapBand(sgn), zc = (za + zb) / 2, d = zb - za + 0.6, ze = TUNNEL_Z + sgn * TUNNEL_HALF, fl = floor(ze - sgn * 0.5), top = fl + HI + TUNNEL_COVER + 0.3;
    put(data, 'Tunnelportal', { x: X, y: floor(ze), z: ze, ry: sgn > 0 ? 0 : Math.PI }, () => {
      // Portalkopf: deckt die im Geländenetz ausgesparten Zellen zwischen Berg und Straße ab
      P((gx0 + gx1) / 2, fl + HI + 0.9, zc, gx1 - gx0 + 0.6, top - fl - HI - 0.9, d, 0xb4b4ae);
      for (const s of [-1, 1]) { const xi = X + s * (TUNNEL_INNER + 1.2), xo = s > 0 ? gx1 + 0.3 : gx0 - 0.3; P((xi + xo) / 2, fl - 0.5, zc, Math.abs(xo - xi), HI + 1.4, d, 0xcfcfc8); }
      P(X, fl + HI - 1.0, ze, 2 * TUNNEL_INNER + 4.6, 1.9, 1.4, 0xb4b4ae);
      for (const s of [-1, 1]) P(X + s * (TUNNEL_INNER + 1.7), fl - 0.4, ze, 1.6, HI, 1.4, 0xb4b4ae);
    });
    for (const s of [-1, 1]) {
      const xi = X + s * (TUNNEL_INNER + 1.2), xo = s > 0 ? gx1 + 0.3 : gx0 - 0.3;
      for (let x = Math.min(xi, xo) + 0.8; x < Math.max(xi, xo); x += 1.6) data.colliders.push({ x, z: zc, r: Math.max(1, d / 2), h: HI + 1.4, y: fl - 0.5 });
    }
    const zs = ze + sgn * 38, gh = terrainHeight(X + 7.5, zs), n0 = data.props.length, sign = data.colliders.length; // Tempo 60 und Warnschild vor den Portalen
    P(X + 7.5, gh, zs, 0.1, 2.5, 0.1, 0x6a7077); data.colliders.push({ x: X + 7.5, z: zs, r: 0.12, h: 2.5, y: gh, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, 0.85, 0.85], sign });
    data.labels.push({ x: X + 7.5, y: gh + 2.3, z: zs + 0.08, ry: 0, w: 0.85, h: 0.85, text: '60', style: 'speed', sign });
    data.labels.push({ x: X + 7.5, y: gh + 1.4, z: zs + 0.08, ry: 0, w: 0.85, h: 0.85, text: 'Tunnel', style: 'warn', sign });
  }
}
