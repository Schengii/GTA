import { hashCoords, makeRng } from './rng';
import { filterProps } from './propFilter';
import { CHUNK_SIZE } from './dims';
import { BRIDGE_DECK, BRIDGE_HALF, BRIDGE_WIDTH, SEA_LEVEL, TUNNEL_COVER, TUNNEL_HALF, TUNNEL_HEIGHT, TUNNEL_INNER, TUNNEL_X, TUNNEL_Z, tunnelGapBand, tunnelGapX, PIER_DECK, PIER_HALF, PIER_LAND, PIER_LEN, PIER_X, PIER_Z, WILD_ROAD_SPACING, ROAD_OFFSET, biomeWeights, bridgeNear, fbm, roadDistance as rawRoadDistance, highwayDist, baseDist, airportDist, fieldDist, isShore, terrainHeight, tunnelFloorAt } from './terrain';
import { addHighway } from './highway';
import { addMilitaryBase } from './militaryBuild';
import { special } from './specials';
import { addBeach, towel, umbrella } from './beach';
import { withModel, withPerson } from './withModel';
import { addBeachPath } from './beachPath';
import { clearLandmarks } from './landmarkSpots';
import { addRestStop } from './restStopBuild';
import { clearRocks } from './umlandSpots';
import { clearRingSpur } from './ringSpur';
import { clearRingLine } from './ringLine';
import { addPowerPlant } from './powerPlant';
import { addAirport } from './airportBuild';
import { addAirfield } from './airfieldBuild';
/** Abstand zur nächsten Straße, die Autobahn zählt mit (ihr Rand liegt 11 m von der Mitte, daher −6 als Puffer). */
const roadDistance = (x: number, z: number) => Math.min(rawRoadDistance(x, z), highwayDist(x, z) - 6, baseDist(x, z) - 8, airportDist(x, z) - 8, fieldDist(x, z) - 8);
import { setWildFill, type ChunkData, type PropShape } from './city';
/** Schilder stehen neben ihrer Straße; dort darf keine Querstraße und nicht die Autobahn verlaufen. */
const signBlocked = (x: number, z: number) => rawRoadDistance(x, z) < 6 || highwayDist(x, z) < 12;
import { inRampZone, ramps } from './ramps';
import { PALM_TOP } from './propDims';
import { PARCEL_X, fieldAt } from './fields';

/** Palme: gebogener Stamm und Wedelkrone; `lean` 0 bis 1 = Neigung, `ry` = Richtung, in die sie sich neigt. */
export function palmProps(data: ChunkData, x: number, y: number, z: number, s: number, lean: number, ry: number) {
  const w = (1.1 + lean * 1.4) * s, h = 5.2 * s, o = w * PALM_TOP;
  data.props.push({ x, y: y - 0.05, z, w, h, d: 1.5 * s, color: 0x80654a, shape: 'palm', ry });
  data.props.push({ x: x + Math.cos(ry) * o, y: y + h - 1.75 * s, z: z - Math.sin(ry) * o, w: 5 * s, h: 1.8 * s, d: 5 * s, color: 0x4a7f35, shape: 'fronds', ry: ry * 1.7 });
}

/** Hecken an Parzellengrenzen, Strohballen auf Getreide, dichterer Wald und Leitpfosten. Eigene Hashes, kein Zufallsstrom des Chunks. */
function addCountryside(data: ChunkData, cx: number, cz: number, P: (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => void, tree: (x: number, y: number, z: number, s: number, kind: 0 | 1) => void) {
  const rng = makeRng(hashCoords(cx, cz, 4711)), x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE, X1 = x0 + CHUNK_SIZE, Z1 = z0 + CHUNK_SIZE;
  const built = (x: number, z: number, r: number) => data.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r);
  const hilly = (x: number, z: number) => biomeWeights(x, z).hills > 0.5 && terrainHeight(x, z) > SEA_LEVEL + 2;
  for (let i = 0; i < 200; i++) { // Wald verdichten
    const x = x0 + rng() * CHUNK_SIZE, z = z0 + rng() * CHUNK_SIZE, r2 = rng(), r3 = rng();
    if (fbm(x * 0.004, z * 0.004, 61, 2) < 0.52 || roadDistance(x, z) < 11 || fieldAt(x, z) || !hilly(x, z) || built(x, z, 3)) continue;
    tree(x, terrainHeight(x, z), z, 1.2 + r2 * 1.1, r3 < 0.6 ? 0 : 1);
  }
  for (let gx = Math.ceil((x0 - ROAD_OFFSET) / PARCEL_X); ; gx++) { // Hecken entlang der Nord-Süd-Grenzen (4 Parzellen je Straßenquadrat)
    const x = ROAD_OFFSET + gx * PARCEL_X;
    if (x >= X1) break;
    if (((gx % 4) + 4) % 4 === 0) continue; // dort verläuft die Landstraße
    for (let z = z0 + 2; z < Z1; z += 4.6) {
      const r = rng(), s = rng();
      if (r < 0.18 || hashCoords(gx, Math.floor((z - ROAD_OFFSET) / 124), 4712) % 100 > 60 || roadDistance(x, z) < 14) continue;
      if (!(fieldAt(x - 4, z) || fieldAt(x + 4, z)) || !hilly(x, z) || built(x, z, 4)) continue;
      if (r > 0.95) tree(x, terrainHeight(x, z), z, 1.1 + s * 0.5, 1);
      else P(x + (s - 0.5) * 0.6, terrainHeight(x, z) - 0.15, z, 2.4 + s, 1.5 + s * 0.9, 5.0, s < 0.5 ? 0x35602a : 0x44702e, 'bush');
    }
  }
  for (let i = 0; i < 26; i++) { // Strohballen
    const x = x0 + rng() * CHUNK_SIZE, z = z0 + rng() * CHUNK_SIZE, f = fieldAt(x, z);
    if (!f || f.crop !== 'meadow' || f.edge < 8 || !hilly(x, z) || built(x, z, 4)) continue;
    const h = terrainHeight(x, z);
    P(x, h - 0.1, z, 1.7, 1.4, 1.7, 0xc2a35a, 'cyl'); data.colliders.push({ x, z, r: 0.8, h: 1.3, y: h });
  }
  // Leitpfosten an den Landstraßen (weiß mit schwarzem Band), ohne Kollision
  const post = (x: number, z: number) => {
    const h = terrainHeight(x, z);
    if (h < SEA_LEVEL + 1 || signBlocked(x, z) && rawRoadDistance(x, z) < 5 || highwayDist(x, z) < 14 || bridgeNear(z, 8) || airportDist(x, z) < 6 || baseDist(x, z) < 6 || fieldDist(x, z) < 6) return;
    if (Math.abs(x - TUNNEL_X) < 12 && Math.abs(z - TUNNEL_Z) < TUNNEL_HALF + 30) return;
    P(x, h, z, 0.13, 1.0, 0.1, 0xe6e6e0); if (biomeWeights(x, z).desert < 0.5) P(x, h + 0.72, z, 0.14, 0.16, 0.11, 0x1c1c1e);
  };
  for (let k = Math.ceil((x0 - ROAD_OFFSET - 6) / WILD_ROAD_SPACING); k * WILD_ROAD_SPACING + ROAD_OFFSET - 6 < X1; k++) for (const sd of [-5.5, 5.5]) {
    const x = ROAD_OFFSET + k * WILD_ROAD_SPACING + sd;
    if (x >= x0 && x < X1) for (let z = z0 + 15.5; z < Z1; z += 49.6) post(x, z);
  }
  for (let m = Math.ceil((z0 - ROAD_OFFSET - 6) / WILD_ROAD_SPACING); m * WILD_ROAD_SPACING + ROAD_OFFSET - 6 < Z1; m++) for (const sd of [-5.5, 5.5]) {
    const z = ROAD_OFFSET + m * WILD_ROAD_SPACING + sd;
    if (z >= z0 && z < Z1) for (let x = x0 + 15.5; x < X1; x += 49.6) post(x, z);
  }
}

/**
 * Inhalte der Wildnis-Chunks: Bäume, Felsen, Kakteen, Strandzubehör, Gehöfte, Tankstellen, Strommasten.
 * Alles absolut in Weltkoordinaten (y = Geländehöhe), eigener Zufallsstrom je Chunk.
 */
export function fillWild(data: ChunkData, cx: number, cz: number) {
  const rng = makeRng(hashCoords(cx, cz, 999));
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, shape?: PropShape) => data.props.push({ x, y, z, w, h, d, color, shape });
  const tree = (x: number, y: number, z: number, s: number, kind: 0 | 1) => {
    data.trees.push({ x, z, s, kind, y });
    data.colliders.push({ x, z, r: 0.3 * s, h: 2.2 * s, y });
  };
  /** Flache Stelle für Bauwerke: Höhenunterschied über die Grundfläche klein, nicht im Wasser, nicht auf der Straße. */
  const flat = (x: number, z: number, r: number) => {
    const h0 = terrainHeight(x, z);
    if (h0 < SEA_LEVEL + 1.2 || roadDistance(x, z) < r + 12) return null;
    for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(terrainHeight(x + dx, z + dz) - h0) > 1.0) return null;
    return h0;
  };

  // Streuobjekte
  for (let i = 0; i < 110; i++) {
    const x = x0 + rng() * CHUNK_SIZE, z = z0 + rng() * CHUNK_SIZE;
    const r1 = rng(), r2 = rng(), r3 = rng();
    if (roadDistance(x, z) < 9) continue;
    const h = terrainHeight(x, z);
    if (h < SEA_LEVEL + 0.4) continue;
    const w = biomeWeights(x, z);
    if (w.hills > 0.5) {
      if (fieldAt(x, z)) continue; // Äcker bleiben frei
      const forest = fbm(x * 0.004, z * 0.004, 61, 2);
      if (forest > 0.48 && r1 < 0.85) tree(x, h, z, 1.3 + r2 * 1.0, r3 < 0.55 ? 0 : 1);
      else if (r1 < 0.3) { const s = 1.0 + r2 * 1.3; P(x, h - 0.1, z, s * 1.3, s * 0.85, s * 1.2, r3 < 0.5 ? 0x3f6b2c : 0x55762f, 'bush'); } // Büsche
      else if (r1 < 0.93 && (r1 > 0.88 || fbm(x * 0.012, z * 0.012, 71, 2) > 0.6)) { const s = 0.8 + r2 * 2.2; P(x, h - 0.3, z, s * 1.4, s, s * 1.1, r3 < 0.5 ? 0xd2ccbe : 0xc0baab, 'rock'); data.colliders.push({ x, z, r: s * 0.6, h: s * 0.7, y: h }); }
    } else if (w.desert > 0.5 && !isShore(x, z, h)) {
      if (r1 < 0.35) { // Kaktus: Stamm und Arme
        const s = 0.9 + r2 * 0.9;
        data.props.push({ x, y: h - 0.05, z, w: 1.5 * s, h: (2.3 + r3) * s, d: 1.5 * s, color: r3 < 0.6 ? 0x4c7440 : 0x5d7d4a, shape: 'cactus', ry: r1 * 18 });
        data.colliders.push({ x, z, r: 0.35 * s, h: 2.6 * s, y: h });
      } else if (r1 < 0.5) { const s = 0.7 + r2 * 2.0; P(x, h - 0.2, z, s * 1.5, s, s * 1.2, r3 < 0.5 ? 0xb89a6a : 0xa98757, 'rock'); data.colliders.push({ x, z, r: s * 0.65, h: s * 0.8, y: h }); }
      else if (r1 < 0.62) P(x, h - 0.05, z, 1.1, 0.6, 1.0, 0x8a7a4a, 'bush'); // Trockenbusch
    } else if (isShore(x, z, h) || (w.sea > 0.5 && h < 3.2)) {
      if (r1 < 0.12) { // Palme
        const s = 1 + r2 * 0.5;
        palmProps(data, x, h, z, s, r3 * 0.6, r1 * 52);
        data.colliders.push({ x, z, r: 0.3, h: 5 * s, y: h });
      } else if (r1 < 0.2) { // Sonnenschirm mit Liegen
        const col = [0xd9453a, 0x2f80c8, 0xf2c200, 0xffffff, 0x2fa56a][Math.floor(r2 * 5)];
        umbrella(data, P, x, h, z, col);
        for (const [lx, lz] of [[x + 1.5, z + 0.4], [x - 1.5, z - 0.2]]) withModel(data, () => P(lx, h, lz, 0.7, 0.3, 1.8, 0xf2f2ee), { model: 'Strandliege', x: lx, y: terrainHeight(lx, lz), z: lz, ry: 0, reach: 1.5 });
      } else if (r1 < 0.25) towel(data, P, x, h, z, 0xffffff - Math.floor(r2 * 0x00ffff));
    }
  }

  // Bauwerke (je höchstens eines pro Chunk)
  const sx = x0 + 40 + rng() * (CHUNK_SIZE - 80), sz = z0 + 40 + rng() * (CHUNK_SIZE - 80);
  const kind = rng();
  const w0 = biomeWeights(sx, sz);
  const base = flat(sx, sz, 12);
  if (base !== null) {
    if (w0.hills > 0.5 && kind < 0.35) { // Gehöft: Wohnhaus, Scheune, Zaun, Windrad
      data.buildings.push({ x: sx, z: sz, w: 9, d: 7, h: 4.2, color: 0xe6dcc8, y: base });
      data.gables.push({ x: sx, z: sz, w: 9.6, d: 7.6, y: base + 4.2, h: 2.4, rot: 0, color: 0x8a3b2b });
      data.buildings.push({ x: sx + 14, z: sz + 2, w: 10, d: 12, h: 6, color: 0x8f3b30, y: base });
      data.gables.push({ x: sx + 14, z: sz + 2, w: 10.6, d: 12.6, y: base + 6, h: 3.4, rot: 1, color: 0x4a4f55 });
      for (let t = -14; t <= 24; t += 2) { P(sx + t, base, sz + 14, 0.12, 1.1, 0.12, 0x7a5b3a); }
      P(sx + 5, base + 0.9, sz + 14, 40, 0.1, 0.1, 0x7a5b3a);
      tree(sx - 9, base, sz + 3, 1.8, 1); tree(sx - 11, base, sz - 5, 1.6, 0);
    } else if (w0.hills > 0.5 && kind < 0.55) { // Windrad
      P(sx, base, sz, 0.8, 30, 0.8, 0xe8e8e4); data.colliders.push({ x: sx, z: sz, r: 0.6, h: 30, y: base });
      P(sx, base + 30, sz - 0.9, 0.7, 1.0, 1.6, 0xd8d8d4);
      P(sx, base + 30, sz - 1.8, 0.25, 12, 0.12, 0xf2f2ee); P(sx, base + 30, sz - 1.8, 12, 0.25, 0.12, 0xf2f2ee);
    } else if (w0.desert > 0.5 && kind < 0.3) { // Tankstelle
      data.buildings.push({ x: sx, z: sz - 8, w: 10, d: 6, h: 3.6, color: 0xe0d8c0, y: base });
      P(sx, base + 4.3, sz + 4, 14, 0.3, 9, 0xd9453a);
      for (const dx of [-5, 5]) { P(sx + dx, base, sz + 4 - 3.5, 0.4, 4.3, 0.4, 0xcfcfcf); P(sx + dx, base, sz + 4 + 3.5, 0.4, 4.3, 0.4, 0xcfcfcf); data.colliders.push({ x: sx + dx, z: sz + 0.5, r: 0.3, h: 4.3, y: base }, { x: sx + dx, z: sz + 7.5, r: 0.3, h: 4.3, y: base }); }
      for (const dx of [-2.5, 2.5]) { P(sx + dx, base, sz + 4, 0.7, 1.4, 0.5, 0x3a4a5a); data.colliders.push({ x: sx + dx, z: sz + 4, r: 0.5, h: 1.4, y: base }); }
      P(sx, base, sz + 4, 15, 0.02, 10, 0x55585c);
    } else if (w0.desert > 0.5 && kind < 0.55) { // Ruine
      for (let k = 0; k < 6; k++) {
        const wx = sx + (rng() - 0.5) * 14, wz = sz + (rng() - 0.5) * 14, hh = 1.2 + rng() * 2.8;
        const alongX = rng() < 0.5;
        P(wx, base, wz, alongX ? 5 : 0.6, hh, alongX ? 0.6 : 5, 0xb59c72);
        for (const o of [-1.6, 0, 1.6]) data.colliders.push({ x: wx + (alongX ? o : 0), z: wz + (alongX ? 0 : o), r: 0.9, h: hh, y: base });
      }
    } else if (w0.sea > 0.5 && terrainHeight(sx, sz) < 2.5 && kind < 0.5) { // Rettungsturm
      withModel(data, () => {
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P(sx + dx * 1.3, base, sz + dz * 1.3, 0.2, 2.6, 0.2, 0xe6e6e0);
      P(sx, base + 2.6, sz, 3.6, 0.2, 3.6, 0xe6e6e0); P(sx, base + 2.8, sz, 2.8, 1.5, 2.8, 0xd9453a); P(sx, base + 4.3, sz, 3.4, 0.2, 3.4, 0xe6e6e0);
      }, { model: 'Rettungsturm', x: sx, y: base, z: sz, ry: 0 });
      data.colliders.push({ x: sx, z: sz, r: 1.8, h: 4.5, y: base });
    }
  }

  addBeach(data, cx, cz, P);

  // Strand-Kioske (eigener Zufallsstrom, damit die übrige Wildnis unverändert bleibt)
  const krng = makeRng(hashCoords(cx, cz, 998));
  if (krng() < 0.4) {
    for (let t = 0; t < 8; t++) {
      const kx = x0 + 30 + krng() * (CHUNK_SIZE - 60), kz = z0 + 30 + krng() * (CHUNK_SIZE - 60), th = terrainHeight(kx, kz);
      if (biomeWeights(kx, kz).sea <= 0.5 || th < SEA_LEVEL + 0.7 || th > 2.8) continue;
      const kb = flat(kx, kz, 5);
      if (kb === null) continue;
      const wall = [0xf2e6c8, 0x7fc4d8, 0xf0b84a][Math.floor(krng() * 3)], awn = [0xd9453a, 0x2f80c8, 0x2fa56a][Math.floor(krng() * 3)];
      data.buildings.push({ x: kx, z: kz, w: 4.4, d: 3.4, h: 2.7, color: wall, y: kb });
      const at = { x: kx, y: kb, z: kz, ry: 0, reach: 1.3 };
      withModel(data, () => {
      P(kx, kb + 2.7, kz, 5.2, 0.2, 4.2, 0x6a4f35); // Dach
      P(kx, kb + 2.3, kz + 2.6, 5.0, 0.15, 1.8, awn); // Vordach
      for (const dx of [-2.3, 2.3]) P(kx + dx, kb, kz + 3.3, 0.12, 2.3, 0.12, 0xdddddd);
      P(kx, kb + 1.0, kz + 2.2, 3.6, 0.12, 0.7, 0x8a6a3c); // Theke
      }, { model: 'Strandkiosk', ...at }, { model: 'Kioskwand-Farbe', ...at, tint: wall }, { model: 'Kioskmarkise', ...at }, { model: 'Kioskmarkise-Farbe', ...at, tint: awn });
      data.glows.push({ x: kx, y: kb + 2.25, z: kz + 1.84, w: 3.4, h: 0.12, d: 0.08, color: 0xfff0b0 }); // Lichtleiste über dem Fenster
      data.labels.push({ x: kx, y: kb + 3.02, z: kz + 2.36, ry: 0, w: 2.8, h: 0.5, text: 'STRANDBAR', style: 'poster' });
      { // Verkäufer hinter der Theke (Blockfigur, blickt zur Straße), Lage und Farben aus der Position
        const hh = hashCoords(Math.round(kx), Math.round(kz), 997), sx = kx + ((hh % 5) - 2) * 0.35, sz = kz + 1.95;
        const skin = [0xe0b48c, 0xc68d62, 0x8d5a3b, 0xf1c9a5][hh % 4], shirt = [0xffffff, awn, 0xf2c200][hh % 3];
        withPerson(data, { pose: 'sell', x: sx, y: kb, z: sz, ry: 0, skin, cloth: shirt }, () => {
        P(sx - 0.14, kb, sz, 0.22, 0.85, 0.24, 0x2a3040); P(sx + 0.14, kb, sz, 0.22, 0.85, 0.24, 0x2a3040); // Beine
        P(sx, kb + 0.85, sz, 0.55, 0.7, 0.3, shirt); // Oberkörper
        for (const s of [-1, 1]) P(sx + s * 0.36, kb + 0.9, sz + 0.1, 0.16, 0.6, 0.16, shirt); // Arme auf der Theke
        P(sx, kb + 1.55, sz, 0.3, 0.3, 0.3, skin); P(sx, kb + 1.83, sz, 0.34, 0.1, 0.34, awn); // Kopf und Mütze
        });
      }
      data.shops.push({ x: kx, z: kz + 2.7, nx: 0, nz: 1, kind: 'food', open: true }); // betretbar (Imbiss-Innenraum)
      for (const [dx, dz] of [[-4, 5], [4.5, 6], [0.5, 8]]) { // Tische mit Schirm
        const spot = { x: kx + dx, y: kb, z: kz + dz, ry: dx, reach: 2 };
        withModel(data, () => { P(kx + dx, kb, kz + dz, 0.8, 0.8, 0.8, 0xf2f2ee); P(kx + dx, kb + 0.8, kz + dz, 0.08, 1.7, 0.08, 0xdddddd); P(kx + dx, kb + 2.5, kz + dz, 2.4, 0.12, 2.4, awn); },
          { model: 'Kiosktisch', ...spot }, { model: 'Strandschirm-Farbe', ...spot, y: kb + 0.2, tint: awn });
        data.colliders.push({ x: kx + dx, z: kz + dz, r: 0.5, h: 0.8, y: kb });
      }
      break;
    }
  }

  // Zusatzleben (eigener Zufallsstrom 996, damit alles Übrige unverändert bleibt): Rastplätze, Dünen, Dörfer, Warnschilder
  {
    const lrng = makeRng(hashCoords(cx, cz, 996));
    const rk0 = Math.ceil((x0 - ROAD_OFFSET) / WILD_ROAD_SPACING), rk1 = Math.floor((x0 + CHUNK_SIZE - ROAD_OFFSET) / WILD_ROAD_SPACING);
    // Rastplatz an einer Nord-Süd-Landstraße: Schotterfläche, Picknicktisch mit Bänken, Unterstand, Mülleimer
    if (lrng() < 0.22 && rk1 >= rk0) {
      const rx = ROAD_OFFSET + (rk0 + Math.floor(lrng() * (rk1 - rk0 + 1))) * WILD_ROAD_SPACING, side = lrng() < 0.5 ? -1 : 1;
      const px = rx + side * 22, pz = z0 + 60 + lrng() * (CHUNK_SIZE - 120), wb = biomeWeights(px, pz), hb = flat(px, pz, 7);
      if (hb !== null && wb.sea < 0.5) {
        P(px, hb, pz, 13, 0.06, 11, 0x8b8579); // Schotter
        P(px - side * 11.5, hb, pz, 12, 0.05, 3.5, 0x3a3d42); // Zufahrt zur Straße
        P(px, hb, pz, 1.9, 0.78, 0.9, 0x8a6a3c); // Tisch
        P(px, hb + 0.4, pz - 1.0, 1.9, 0.12, 0.45, 0x7a5b3a); P(px, hb + 0.4, pz + 1.0, 1.9, 0.12, 0.45, 0x7a5b3a); // Bänke
        for (const [dx, dz] of [[-2.2, -2.4], [2.2, -2.4], [-2.2, 2.4], [2.2, 2.4]]) P(px + dx, hb, pz + dz + 3.6, 0.15, 2.5, 0.15, 0x5a4330); // Unterstand: Pfosten
        P(px, hb + 2.5, pz + 3.6, 5.2, 0.18, 5.4, 0x8a3b2b); // Dach
        P(px + 5, hb, pz - 4, 0.55, 0.9, 0.55, 0x2f6f4a); // Mülleimer
        data.colliders.push({ x: px, z: pz, r: 1.2, h: 0.8, y: hb }, { x: px + 5, z: pz - 4, r: 0.4, h: 0.9, y: hb });
        P(px - side * 3.5, hb, pz - 5.5, 0.1, 2.3, 0.1, 0x6a7077); data.colliders.push({ x: px - side * 3.5, z: pz - 5.5, r: 0.12, h: 2.3, y: hb });
        data.labels.push({ x: px - side * 3.5, y: hb + 2.15, z: pz - 5.5, ry: 0, w: 0.85, h: 0.85, text: 'Rast', style: 'warn' });
      }
    }
    // Dünen (Wüste): flache, weich gerundete Sandhügel mit Kamm, ohne Collider (Autos fahren drüber)
    if (biomeWeights(x0 + CHUNK_SIZE / 2, z0 + CHUNK_SIZE / 2).desert > 0.5) {
      for (let i = 0; i < 4; i++) {
        const dx = x0 + lrng() * CHUNK_SIZE, dz = z0 + lrng() * CHUNK_SIZE, r1 = lrng();
        if (roadDistance(dx, dz) < 24 || biomeWeights(dx, dz).desert < 0.7 || isShore(dx, dz)) continue;
        const dh = terrainHeight(dx, dz), L = 18 + r1 * 16;
        data.props.push({ x: dx, y: dh - 0.25, z: dz, w: L, h: 1.5 + r1 * 0.5, d: L * 0.6, color: 0xc8b48c, shape: 'dune', ry: r1 * 0.9 });
      }
    }
    // Dorf als Ziel (Hügel und Wüste): sechs Häuser, Brunnen, Bäume; Häuser stehen auf der tiefsten Ecke des Grundstücks
    if (lrng() < 0.09) {
      const vx = x0 + 70 + lrng() * (CHUNK_SIZE - 140), vz = z0 + 70 + lrng() * (CHUNK_SIZE - 140), wv = biomeWeights(vx, vz);
      if (wv.sea < 0.5 && roadDistance(vx, vz) > 40 && terrainHeight(vx, vz) > SEA_LEVEL + 3) {
        const walls = wv.desert > 0.5 ? [0xe0d2b0, 0xd8c39a, 0xefe3c4] : [0xe6dcc8, 0xd9cdb5, 0xc9b48f], roofs = [0x8a3b2b, 0x7a3a2a, 0x5a4a40];
        for (let i = 0; i < 6; i++) {
          const hx = vx + ((i % 3) - 1) * 22 + (lrng() - 0.5) * 6, hz = vz + (i < 3 ? -14 : 14) + (lrng() - 0.5) * 6;
          const w = 7 + lrng() * 3, d = 6 + lrng() * 3, hh = 3.2 + lrng() * 1.6;
          const hs = [[0, 0], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([ox, oz]) => terrainHeight(hx + ox, hz + oz));
          const lo = Math.min(...hs), hi = Math.max(...hs);
          if (lo < SEA_LEVEL + 1 || hi - lo > 2.2 || roadDistance(hx, hz) < 14) continue;
          data.buildings.push({ x: hx, z: hz, w, d, h: hh + (hi - lo), color: walls[i % walls.length], y: lo });
          data.gables.push({ x: hx, z: hz, w: w + 0.6, d: d + 0.6, y: lo + hh + (hi - lo), h: 2.2, rot: (i % 2) as 0 | 1, color: roofs[i % roofs.length] });
        }
        const bh = terrainHeight(vx, vz); // Brunnen
        P(vx, bh, vz, 2, 0.9, 2, 0x8c8f93); P(vx, bh + 0.9, vz, 1.4, 0.1, 1.4, 0x2a4a6a); data.colliders.push({ x: vx, z: vz, r: 1.2, h: 0.9, y: bh });
        tree(vx + 12, terrainHeight(vx + 12, vz + 2), vz + 2, 1.5, 1);
      }
    }
    // Wildwechsel-Schild an Landstraßen im Hügelland, Hitze-Warnung in der Wüste (je Chunk höchstens eines)
    if (rk1 >= rk0 && lrng() < 0.5) {
      const rx = ROAD_OFFSET + (rk0 + Math.floor(lrng() * (rk1 - rk0 + 1))) * WILD_ROAD_SPACING, sz2 = z0 + 20 + lrng() * (CHUNK_SIZE - 40), wb2 = biomeWeights(rx + 7.5, sz2);
      const txt = wb2.hills > 0.5 ? 'Wild' : wb2.desert > 0.5 ? 'Hitze' : '';
      if (txt && !signBlocked(rx + 7.5, sz2)) {
        const sh = terrainHeight(rx + 7.5, sz2);
        P(rx + 7.5, sh, sz2, 0.1, 2.5, 0.1, 0x6a7077); data.colliders.push({ x: rx + 7.5, z: sz2, r: 0.12, h: 2.5, y: sh });
        data.labels.push({ x: rx + 7.5, y: sh + 2.3, z: sz2, ry: 0, w: 0.85, h: 0.85, text: txt, style: 'warn' });
      }
    }
  }

  // Strommasten entlang der Landstraßen (Wüste und Hügel), alle 62 m
  const firstK = Math.ceil((x0 - ROAD_OFFSET) / WILD_ROAD_SPACING), lastK = Math.floor((x0 + CHUNK_SIZE - ROAD_OFFSET) / WILD_ROAD_SPACING);
  for (let k = firstK; k <= lastK; k++) {
    const rx = ROAD_OFFSET + k * WILD_ROAD_SPACING;
    for (let z = z0 + 31; z < z0 + CHUNK_SIZE; z += 62) {
      const px = rx + 8.5, w = biomeWeights(px, z), h = terrainHeight(px, z);
      if (w.sea > 0.5 || h < SEA_LEVEL + 1 || airportDist(px, z) < 6) continue; // nicht auf der Landebahn-Verlängerung
      P(px, h, z, 0.28, 9, 0.28, 0x6a4f35); P(px, h + 8.2, z, 2.6, 0.18, 0.18, 0x5a4330);
      data.colliders.push({ x: px, z, r: 0.25, h: 9, y: h });
    }
  }

  // Tempo-100-Schilder an den Landstraßen (je Chunk und Straße eines, an der rechten Seite)
  const roadSign = (px: number, pz: number, ry: number, value: string, style: 'speed' | 'warn' = 'speed') => {
    const w = biomeWeights(px, pz), h = terrainHeight(px, pz);
    if ((w.sea > 0.5 && h < SEA_LEVEL + 1) || signBlocked(px, pz)) return;
    const n0 = data.props.length, sign = data.colliders.length;
    P(px, h, pz, 0.1, 2.5, 0.1, 0x6a7077); data.colliders.push({ x: px, z: pz, r: 0.12, h: 2.5, y: h, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, 0.85, 0.85], sign });
    // Tafel vor dem Mast (zur Vorderseite versetzt), sonst steckt der Mast mitten in der Zahl
    data.labels.push({ x: px + Math.sin(ry) * 0.08, y: h + 2.3, z: pz + Math.cos(ry) * 0.08, ry, w: 0.85, h: 0.85, text: value, style, sign });
  };
  for (let k = firstK; k <= lastK; k++) roadSign(ROAD_OFFSET + k * WILD_ROAD_SPACING + 7.5, z0 + 47, 0, '100');
  for (let m = Math.ceil((z0 - ROAD_OFFSET) / WILD_ROAD_SPACING); m <= Math.floor((z0 + CHUNK_SIZE - 1e-6 - ROAD_OFFSET) / WILD_ROAD_SPACING); m++) {
    const zr = ROAD_OFFSET + m * WILD_ROAD_SPACING;
    if (!bridgeNear(zr, 0.1)) roadSign(x0 + 83, zr + 7.5, Math.PI / 2, '100');
  }

  // Brücken: Ost-West-Landstraßen über den Fluss (Deck, Fahrbahn, Geländer, Pfeiler)
  const mLo = Math.ceil((z0 - ROAD_OFFSET) / WILD_ROAD_SPACING), mHi = Math.floor((z0 + CHUNK_SIZE - 1e-6 - ROAD_OFFSET) / WILD_ROAD_SPACING);
  for (let m = mLo; m <= mHi; m++) {
    const br = bridgeNear(ROAD_OFFSET + m * WILD_ROAD_SPACING, 0.1);
    if (!br || br.xc < x0 || br.xc >= x0 + CHUNK_SIZE) continue;
    const { xc, zr } = br, D = BRIDGE_DECK;
    special(data, { model: 'Bogenbruecke', x: xc, y: D, z: zr, ry: 0, color: 0xb53a2c }, () => { // Fernfassung; nahe steht das Modell samt Bögen (scripts/blender/bruecken.py)
    P(xc, D - 0.6, zr, BRIDGE_HALF * 2, 0.55, BRIDGE_WIDTH, 0x8c8f93);
    P(xc, D - 0.05, zr, BRIDGE_HALF * 2, 0.05, 9, 0x575a5f);
    for (let t = -36; t <= 36; t += 9) P(xc + t, D, zr, 3, 0.02, 0.22, 0xe0d8a0);
    for (const sgn of [-1, 1]) P(xc, D, zr + sgn * 5.3, BRIDGE_HALF * 2, 0.9, 0.18, 0xb0b4b8);
    for (let t = -32; t <= 32; t += 16) for (const sgn of [-1, 1]) { // Laternenmasten mit Ausleger, versetzt
      const lx = xc + t + (sgn > 0 ? 8 : 0), lz = zr + sgn * 5.3;
      if (lx > xc + BRIDGE_HALF - 2) continue;
      P(lx, D, lz, 0.14, 4.6, 0.14, 0x3a3a3e);
      P(lx, D + 4.5, lz - sgn * 1.0, 0.1, 0.1, 2.0, 0x3a3a3e);
    }
    });
    for (const ex of [-1, 1]) for (const sgn of [-1, 1]) data.colliders.push({ x: xc + ex * 39.5, z: zr + sgn * 6.35, r: 0.8, h: 2.6, y: D - 0.6 }); // Pylone am Widerlager
    for (const sgn of [-1, 1]) {
      for (let k = -BRIDGE_HALF; k <= BRIDGE_HALF; k += 1) data.colliders.push({ x: xc + k, z: zr + sgn * 5.3, r: 0.5, h: 1.0, y: D });
    }
    // Beleuchtung über der Fahrbahn auf beiden Seiten, versetzt (Masten oben)
    for (let t = -32; t <= 32; t += 16) for (const sgn of [-1, 1]) {
      const lx = xc + t + (sgn > 0 ? 8 : 0), lz = zr + sgn * 5.3;
      if (lx < xc - BRIDGE_HALF + 2 || lx > xc + BRIDGE_HALF - 2) continue;
      data.glows.push({ x: lx, y: D + 4.4, z: lz - sgn * 1.9, w: 0.7, h: 0.14, d: 0.4, color: 0xfff0b8 });
      data.colliders.push({ x: lx, z: lz, r: 0.2, h: 4.6, y: D });
    }
    // Schilder an den Deckenden (Tempo 60 und Warnung), zur Anfahrt gerichtet; Namensschild an beiden Seiten des Decks
    for (const ex of [-1, 1]) for (const sgn of [-1, 1]) {
      const sx = xc + ex * (BRIDGE_HALF - 1.5), sz = zr + sgn * 4.9;
      const n0 = data.props.length, sign = data.colliders.length;
      P(sx, D, sz, 0.1, 2.5, 0.1, 0x6a7077); data.colliders.push({ x: sx, z: sz, r: 0.12, h: 2.5, y: D, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, 0.85, 0.85], sign });
      data.labels.push({ x: sx + ex * 0.08, y: D + 2.3, z: sz, ry: ex * Math.PI / 2, w: 0.85, h: 0.85, text: '60', style: 'speed', sign });
      data.labels.push({ x: sx + ex * 0.08, y: D + 1.4, z: sz, ry: ex * Math.PI / 2, w: 0.85, h: 0.85, text: 'Brücke', style: 'warn', sign });
    }
    for (const sgn of [-1, 1]) data.labels.push({ x: xc, y: D - 0.33, z: zr + sgn * 6.2, ry: sgn > 0 ? 0 : Math.PI, w: 9, h: 0.42, text: 'FLUSSBRÜCKE', style: 'poster' });
    for (const t of [-36, 36]) { // nur an den Ufern: das Deck hängt an den Stahlbögen (world/bridgeArch.ts)
      const bed = terrainHeight(xc + t, zr);
      if (bed > D - 1) continue;
      P(xc + t, bed - 0.6, zr, 1.8, D - bed, 7, 0x8c8f93);
      for (const dz of [-2.4, 0, 2.4]) data.colliders.push({ x: xc + t, z: zr + dz, r: 0.95, h: D - bed - 1.8, y: bed - 0.6 }); // Oberkante weit genug unter dem Deck: Fahrzeuge dürfen auf der Brücke nicht an den Pfeilern hängen (Fahrzeugprüfung gibt 1 m zu)
    }
  }

  // Pier: Holzsteg ins Meer (Planken, Pfähle, Geländer, Laternen, Bänke, Plattform am Ende)
  if (PIER_X + PIER_HALF + 1 >= x0 && PIER_X - PIER_HALF - 1 < x0 + CHUNK_SIZE) {
    const D = PIER_DECK, zA = PIER_Z - PIER_LAND, zE = PIER_Z + PIER_LEN, inZ = (z: number) => z >= z0 && z < z0 + CHUNK_SIZE;
    const N = 14, L = (zE - zA) / N; // Stücke zu 6,14 m wie `PIER` in scripts/blender/strand.py
    for (let k = 0; k < N; k++) {
      const zc = zA + (k + 0.5) * L;
      if (!inZ(zc)) continue;
      withModel(data, () => {
        for (let j = 0; j < 3; j++) P(PIER_X, D - 0.25, zc + (j - 1) * L / 3, PIER_HALF * 2, 0.25, L / 3, (k * 3 + j) % 2 ? 0x8a6a3c : 0x7e5f36);
        P(PIER_X, D - 0.55, zc, PIER_HALF * 2 + 0.5, 0.3, 0.4, 0x5a4330); // Querbalken, Pfähle, Geländer
        for (const sg of [-1, 1]) {
          const x = PIER_X + sg * PIER_HALF, bed = terrainHeight(x - sg * 0.2, zc);
          if (bed < D - 0.5) P(x - sg * 0.2, bed - 0.3, zc, 0.35, D - bed - 0.3, 0.35, 0x4a3828);
          for (let j = 0; j < 3; j++) P(x, D, zc + (j - 1) * L / 3, 0.12, 1.0, 0.12, 0xd8d0c0);
          P(x, D + 0.95, zc, 0.1, 0.08, L, 0xd8d0c0);
        }
      }, { model: 'Pierstueck', x: PIER_X, y: D, z: zc, ry: 0 });
    }
    for (let z = zA + 0.5; z < zE; z += 1) { // Geländer (blockiert seitlich, Ende bleibt offen)
      if (inZ(z)) for (const sg of [-1, 1]) data.colliders.push({ x: PIER_X + sg * PIER_HALF, z, r: 0.5, h: 1.0, y: D });
    }
    for (let z = zA + 14; z < zE - 2; z += 16) { // Laternen
      if (!inZ(z)) continue;
      for (const sg of [-1, 1]) {
        withModel(data, () => P(PIER_X + sg * PIER_HALF, D, z, 0.14, 3.2, 0.14, 0x3a3a3e), { model: 'Pierlaterne', x: PIER_X + sg * PIER_HALF, y: D, z, ry: sg > 0 ? Math.PI : 0 }, { model: 'Laternenring', x: PIER_X + sg * PIER_HALF, y: D, z, ry: sg > 0 ? Math.PI : 0, reach: 2 });
        data.glows.push({ x: PIER_X + sg * (PIER_HALF - 0.25), y: D + 3.1, z, w: 0.4, h: 0.3, d: 0.4, color: 0xfff0b8 });
      }
    }
    const bz = PIER_Z + 30; // Bank
    if (inZ(bz)) withModel(data, () => { P(PIER_X - 1.4, D, bz, 0.5, 0.5, 2.0, 0x8a6a3c); P(PIER_X - 1.65, D + 0.5, bz, 0.12, 0.6, 2.0, 0x8a6a3c); }, { model: 'Bank', x: PIER_X - 1.5, y: D, z: bz, ry: Math.PI / 2 });
    const az = PIER_Z + 52; // Angler am Geländer mit Eimer
    if (inZ(az)) { // schaut über das Geländer nach Osten
      withPerson(data, { pose: 'fish', x: PIER_X + 1.75, y: D, z: az, ry: Math.PI / 2, skin: 0xf0c8a0, cloth: 0x2f6fb5 }, () => {
      P(PIER_X + 1.6, D, az, 0.5, 0.9, 0.35, 0x2f6fb5); P(PIER_X + 1.6, D + 0.9, az, 0.45, 0.4, 0.4, 0xf0c8a0); P(PIER_X + 1.6, D + 1.3, az, 0.55, 0.15, 0.55, 0xd9c06a);
});
      withModel(data, () => { P(PIER_X + 3.4, D + 1.4, az, 3.4, 0.05, 0.05, 0x3a2a1a); P(PIER_X + 1.2, D, az - 0.4, 0.3, 0.3, 0.3, 0xcfcfcf); }, { model: 'Angelplatz', x: PIER_X + 2, y: D, z: az, ry: Math.PI / 2 });
    }
    if (inZ(zE - 14)) { // Ruderboot am Steg (Rumpf auf dem Wasser)
      const bx = PIER_X + PIER_HALF + 3.2, bz = zE - 14, wl = SEA_LEVEL + 0.05;
      withModel(data, () => {
      P(bx, wl, bz, 1.5, 0.4, 3.9, 0x7c4630); P(bx, wl + 0.4, bz, 1.55, 0.06, 4, 0x8a6a3c);
      }, { model: 'Steg-Ruderboot', x: bx, y: SEA_LEVEL, z: bz, ry: 0, reach: 1.4 });
      P(PIER_X + PIER_HALF + 0.9, D - 0.3, bz, 2.4, 0.04, 0.05, 0xddd8c8); // Leine
    }
    if (inZ(zE)) { // Endplattform mit Pollern
      const bollards = [[-4.5, 5.5], [4.5, 5.5], [0, 5.8]];
      withModel(data, () => {
        P(PIER_X, D - 0.25, zE + 3, 10, 0.25, 6, 0x7e5f36);
        for (const [dx, dz] of bollards) P(PIER_X + dx, D, zE + dz, 0.3, 0.5, 0.3, 0x3a3a3e);
      }, { model: 'Pierende', x: PIER_X, y: D, z: zE + 3, ry: 0 });
      for (const [dx, dz] of bollards) { data.colliders.push({ x: PIER_X + dx, z: zE + dz, r: 0.4, h: 0.5, y: D }); }
    }
  }

  // Tunnel durch den Bergrücken (Nord-Süd-Landstraße)
  if (TUNNEL_X >= x0 && TUNNEL_X < x0 + CHUNK_SIZE && TUNNEL_Z >= z0 && TUNNEL_Z < z0 + CHUNK_SIZE) {
    const X = TUNNEL_X, seg = 2.5, HI = TUNNEL_HEIGHT; // kurze Abschnitte, damit die Stufen im Gefälle (2 %) unmerklich bleiben
    for (let zs = TUNNEL_Z - TUNNEL_HALF + seg / 2; zs < TUNNEL_Z + TUNNEL_HALF; zs += seg) {
      const fl = tunnelFloorAt(X, zs) ?? 0, n = Math.round((zs - TUNNEL_Z) / seg);
      P(X, fl - 0.3, zs, 2 * TUNNEL_INNER + 3, 0.3, seg + 0.3, 0x4a4d52);
      if (n % 4 === 0) P(X, fl, zs, 0.22, 0.02, 3.4, 0xe0d8a0);
      for (const sgn of [-1, 1]) {
        P(X + sgn * (TUNNEL_INNER + 0.6), fl - 0.5, zs, 1.2, HI + 0.9, seg + 0.3, 0xcfcfc8);
        data.colliders.push({ x: X + sgn * (TUNNEL_INNER + 0.9), z: zs, r: 0.95, h: HI, y: fl - 0.5 });
        if (n % 4 === 0) P(X + sgn * (TUNNEL_INNER + 0.25), fl + 0.6, zs, 0.5, HI - 0.6, 0.7, 0x9a9a94); // Wandrippen gegen die glatte Fläche
        if (n % 6 === 0) data.glows.push({ x: X + sgn * (TUNNEL_INNER - 0.1), y: fl + 3.2, z: zs, w: 0.12, h: 0.5, d: 1.6, color: 0xffe9a8 }); // Wandleuchten
      }
      P(X, fl + HI, zs, 2 * TUNNEL_INNER + 3.4, 0.9, seg + 0.3, 0xb4b4ae);
      if (n % 5 === 0) data.glows.push({ x: X, y: fl + HI - 0.12, z: zs, w: 0.9, h: 0.12, d: 2.2, color: 0xfff4c8 }); // Deckenleuchten
    }
    const [gx0, gx1] = tunnelGapX();
    for (const sgn of [-1, 1]) { // Portalkopf: deckt die im Geländenetz ausgesparten Zellen zwischen Berg und Straße ab
      const [za, zb] = tunnelGapBand(sgn), zc = (za + zb) / 2, d = zb - za + 0.6;
      const fl = tunnelFloorAt(X, TUNNEL_Z + sgn * (TUNNEL_HALF - 0.5)) ?? 0, top = fl + HI + TUNNEL_COVER + 0.3;
      P((gx0 + gx1) / 2, fl + HI + 0.9, zc, gx1 - gx0 + 0.6, top - fl - HI - 0.9, d, 0xb4b4ae);
      for (const side of [-1, 1]) {
        const xi = X + side * (TUNNEL_INNER + 1.2), xo = side > 0 ? gx1 + 0.3 : gx0 - 0.3;
        P((xi + xo) / 2, fl - 0.5, zc, Math.abs(xo - xi), HI + 1.4, d, 0xcfcfc8);
        for (let x = Math.min(xi, xo) + 0.8; x < Math.max(xi, xo); x += 1.6) data.colliders.push({ x, z: zc, r: Math.max(1, d / 2), h: HI + 1.4, y: fl - 0.5 });
      }
    }
    for (const sgn of [-1, 1]) { // Tempo 60 und Warnschild vor den Portalen
      const zs = TUNNEL_Z + sgn * (TUNNEL_HALF + 38), gh = terrainHeight(X + 7.5, zs);
      const n0 = data.props.length, sign = data.colliders.length;
      P(X + 7.5, gh, zs, 0.1, 2.5, 0.1, 0x6a7077); data.colliders.push({ x: X + 7.5, z: zs, r: 0.12, h: 2.5, y: gh, br: [n0, n0 + 1], soft: 'sign', plate: [0xe9ecef, 0.85, 0.85], sign });
      data.labels.push({ x: X + 7.5, y: gh + 2.3, z: zs + 0.08, ry: 0, w: 0.85, h: 0.85, text: '60', style: 'speed', sign });
      data.labels.push({ x: X + 7.5, y: gh + 1.4, z: zs + 0.08, ry: 0, w: 0.85, h: 0.85, text: 'Tunnel', style: 'warn', sign });
    }
    for (const sgn of [-1, 1]) { // Portale an beiden Enden
      const ze = TUNNEL_Z + sgn * TUNNEL_HALF, fl = tunnelFloorAt(X, ze - sgn * 1) ?? 0;
      P(X, fl + HI - 1.0, ze, 2 * TUNNEL_INNER + 4.6, 1.9, 1.4, 0xb4b4ae);
      for (const sd of [-1, 1]) P(X + sd * (TUNNEL_INNER + 1.7), fl - 0.4, ze, 1.6, HI, 1.4, 0xb4b4ae);
    }
  }
  addCountryside(data, cx, cz, P, tree);
  clearRampZones(data, x0, z0);
  addHighway(data, cx, cz);
  addMilitaryBase(data, cx, cz);
  addAirport(data, cx, cz);
  addAirfield(data, cx, cz);
  addBeachPath(data, cx, cz, P);
  clearLandmarks(data);
  clearRocks(data, x0, z0, CHUNK_SIZE);
  addRestStop(data, cx, cz);
  addPowerPlant(data, cx, cz);
  clearRingLine(data, cx, cz); // zuletzt: unter der Hochbahn bleibt alles frei
  clearRingSpur(data, cx, cz); // und unter den Rampen zum Hauptbahnhof
}

/** Anlauf, Rampe und Landezone der Stunt-Rampen frei räumen (Bäume, Felsen, Kleinkram); nur Chunks in der Nähe einer Rampe. */
function clearRampZones(data: ChunkData, x0: number, z0: number) {
  const mx = x0 + CHUNK_SIZE / 2, mz = z0 + CHUNK_SIZE / 2;
  if (!ramps().some((r) => Math.hypot(r.x - mx, r.z - mz) < CHUNK_SIZE + 130)) return;
  data.trees = data.trees.filter((t) => !inRampZone(t.x, t.z));
  data.colliders = data.colliders.filter((c) => !inRampZone(c.x, c.z));
  filterProps(data, (p) => !inRampZone(p.x, p.z));
}

setWildFill(fillWild); // Anmeldung beim Nachladen (siehe `generateChunk`)
