import type { ChunkData, Prop, PropShape } from './city';
import { playTower, sandbox, swingSet, withModel } from './playground';
import { hashCoords, makeRng } from './rng';
import { TOWER_FOOT, TV_TOWER } from './landmarkSpots';

/*
 * Grünanlagen (Blöcke mit `park`): je Block eine von fünf Anlagen mit gemeinsamer Grundausstattung (Wege, Beete, Büsche,
 * Papierkörbe, Laternen). Rundes sind echte Zylinder (`cyl`, Ellipsen über unterschiedliche w/d), nicht Quader.
 * Eigener Zufallsstrom (Hash der Lage), damit sich die übrige Stadt nicht verschiebt. Reine Daten, ohne Three.js.
 */

const H = 0.25; // SIDEWALK_H (nicht importiert: city.ts importiert dieses Modul)
const STONE = 0x8e8a80, PATH = 0xcfc8b6, SOIL = 0x4a3a2a, WOOD = 0x7a5a38, LAWN = 0x4f8a3a;

export interface ParkEnv {
  data: ChunkData; x: number; z: number; v: number;
  /** Parkbank an (px, pz); alongZ: Länge längs z */
  bench: (px: number, pz: number, alongZ: boolean) => void;
  /** Entfernt Zufallsbäume im Rechteck (Halbmaße) um die Mitte */
  clear: (hw: number, hd: number) => void;
}

export function furnishPark(env: ParkEnv) {
  const { data, x, z, v } = env;
  const rnd = makeRng(hashCoords(Math.round(x), Math.round(z), 9101));
  const add = (p: Prop) => data.props.push(p);
  const box = (px: number, py: number, pz: number, w: number, h: number, d: number, color: number, shape?: PropShape) => add({ x: px, y: py, z: pz, w, h, d, color, shape });
  const cyl = (px: number, py: number, pz: number, w: number, h: number, d: number, color: number) => box(px, py, pz, w, h, d, color, 'cyl');
  const bush = (px: number, pz: number, s: number, color: number) => box(px, H - 0.1, pz, s * 1.3, s * 0.85, s * 1.2, color, 'bush');
  const bin = (px: number, pz: number) => { withModel(data, 'Muelleimer', px, H, pz, 0, (b) => { b(0, 0, 0, 0.45, 0.9, 0.45, 0x2f4a3a, 'cyl'); b(0, 0.9, 0, 0.5, 0.06, 0.5, 0x1d2a22, 'cyl'); }); data.colliders.push({ x: px, z: pz, r: 0.25, h: 0.9 }); };
  const bed = (px: number, pz: number, dia: number) => { // Beet: Erde, Blumen im Ring
    withModel(data, 'Beet', px, H, pz, rnd() * 6, (b) => b(0, 0, 0, dia, 0.18, dia, SOIL, 'cyl'), dia / 2.4);
    const cols = [0xe0507a, 0xf2c200, 0xffffff, 0xb455e0, 0xff8a2a];
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + rnd(); bush(px + Math.cos(a) * dia * 0.28, pz + Math.sin(a) * dia * 0.28, 0.5, cols[k]); }
  };
  const path = (px: number, pz: number, w: number, d: number) => box(px, H, pz, w, 0.02, d, PATH);

  // Wege: Kreuz durch die Mitte (die Wiese hat ihr eigenes)
  if (v !== 4) { path(x, z, 44, 2.0); path(x, z, 2.0, 44); }
  // Gehölz an den Ecken, Beete und Papierkörbe
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = x + sx * 17.5, cz = z + sz * 17.5;
    bush(cx, cz, 1.7 + rnd() * 0.5, rnd() < 0.5 ? 0x3f6b2c : 0x35602a);
    bush(cx + sx * 1.6, cz - sz * 0.8, 1.2 + rnd() * 0.4, 0x4a7a32);
  }
  bed(x + 13, z + 6.5, 2.4); bed(x - 13, z - 6.5, 2.4);
  bin(x + 2.4, z + 11); bin(x - 2.4, z - 11);
  // Laternen am Weg (Mast und Licht liefern die Lampen des Chunks)
  data.lamps.push({ x: x + 12.5, z: z + 1.9 }, { x: x - 12.5, z: z - 1.9 });

  if (x === TV_TOWER.x && z === TV_TOWER.z) { // Platz um den Fernsehturm (Bauwerk: landmarks.ts)
    env.clear(11, 11);
    cyl(x, H, z, 21, 0.05, 21, STONE); cyl(x, H, z, 20, 0.07, 20, PATH); cyl(x, H, z, 14, 0.09, 14, 0xb4aa96);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; data.colliders.push({ x: x + Math.cos(a) * (TOWER_FOOT - 0.7), z: z + Math.sin(a) * (TOWER_FOOT - 0.7), r: 0.9, h: 150 }); }
    env.bench(x - 9, z + 4.5, true); env.bench(x - 9, z - 4.5, true); env.bench(x + 4.5, z - 9, false); env.bench(x - 4.5, z - 9, false);
    return;
  }
  if (v === 0) { // Teich mit Steinrand, Seerosen, Schilf, Steg und Enten
    env.clear(9, 7);
    withModel(data, 'Teich', x, H, z, 0, (b) => { b(0, 0, 0, 16.6, 0.12, 12.6, STONE, 'cyl'); b(0, 0, 0, 15.2, 0.15, 11.2, 0x2a5a7a, 'cyl'); });
    [[-3.5, 1.5], [-1.5, 2.8], [2.8, -1.4], [4.2, 1.2], [0.6, -2.6]].forEach(([px, pz], k) => withModel(data, 'Seerose', x + px, H + 0.15, z + pz, k * 1.7, (b) => { b(0, 0, 0, 0.85, 0.02, 0.85, 0x4a8a3a, 'cyl'); b(0, 0.02, 0, 0.26, 0.08, 0.26, 0xe58ab0, 'cyl'); }));
    for (let k = 0; k < 6; k++) { // Schilfbüschel am Ufer
      const a = 0.4 + k * 1.0, rx = Math.cos(a) * 7.6, rz = Math.sin(a) * 5.6;
      withModel(data, 'Schilf', x + rx, H + 0.05, z + rz, k * 2.3, (b) => { for (let q = 0; q < 3; q++) b(q * 0.12 - 0.1, 0, (q % 2) * 0.1, 0.05, 0.95 + q * 0.17, 0.05, 0x6f8a3a); });
    }
    withModel(data, 'Steg', x + 7.4, H, z, 0, (b) => { // Steg über das Ufer
      b(0, 0.12, 0, 3.6, 0.1, 1.5, WOOD);
      for (const dz of [-0.7, 0.7]) for (const dx of [-1.6, 1.6]) b(dx, 0, dz, 0.12, dz > 0 ? 0.5 : 1.05, 0.12, 0x5a3f28);
    });
    [[-2.2, -0.8], [-1.6, -0.2], [3.2, 2.1]].forEach(([px, pz], k) => withModel(data, 'Ente', x + px, H + 0.15, z + pz, 1.2 + k * 0.9, (b) => { b(0, 0, 0, 0.3, 0.15, 0.24, 0x6f675c); b(0, 0.15, 0.1, 0.1, 0.14, 0.1, 0x1f5a3a); }));
    env.bench(x - 10.5, z + 3, true); env.bench(x + 10.5, z - 4.5, true);
  } else if (v === 1) { // Spielplatz: Sandfläche mit Holzrand, Turm mit Rutsche, Schaukel, Wippe, Sandkasten
    env.clear(8, 7);
    withModel(data, 'Spielsand', x, H, z, 0, (b) => { b(0, 0, 0, 14.2, 0.07, 11.2, WOOD, 'cyl'); b(0, 0, 0, 13.4, 0.09, 10.4, 0xcdb98a, 'cyl'); });
    const y = H + 0.08;
    playTower(data, x - 4.2, y, z);
    swingSet(data, x + 3.7, y, z);
    withModel(data, 'Wippe', x + 1, y, z + 3.8, 0.12, (b) => { b(0, 0, 0, 0.2, 0.45, 0.2, 0x6a6e74); b(0, 0.45, 0, 3.0, 0.1, 0.35, 0x2f80c8); for (const d of [-1.05, 1.05]) b(d, 0.55, 0, 0.05, 0.25, 0.34, 0x6a6e74); });
    sandbox(data, x - 2.9, y, z + 2.65);
    data.colliders.push({ x: x + 1, z: z + 3.8, r: 0.5, h: 0.5 });
    env.bench(x, z + 8.5, false); env.bench(x - 9, z - 5, false);
  } else if (v === 2) { // Bolzplatz: gemähter Rasen, Linien, Mittelkreis, Strafräume, Tore mit Netz, Eckfahnen
    env.clear(10.5, 8);
    box(x, H, z, 20, 0.03, 13, 0x3c7d34);
    for (let k = 0; k < 5; k++) box(x - 8 + k * 4, H + 0.03, z, 2, 0.005, 13, 0x438a3a);
    const L = (px: number, pz: number, w: number, d: number) => box(x + px, H + 0.035, z + pz, w, 0.01, d, 0xe8e8e0);
    L(0, -6.5, 20, 0.12); L(0, 6.5, 20, 0.12); L(-10, 0, 0.12, 13); L(10, 0, 0.12, 13); L(0, 0, 0.12, 13);
    withModel(data, 'Mittelkreis', x, H + 0.035, z, 0, (b) => { b(0, 0, 0, 4.2, 0.01, 4.2, 0xe8e8e0, 'cyl'); b(0, 0.005, 0, 4.0, 0.01, 4.0, 0x3c7d34, 'cyl'); });
    for (const s of [-1, 1]) { L(s * 7.8, -3.2, 4.4, 0.12); L(s * 7.8, 3.2, 4.4, 0.12); L(s * 5.6, 0, 0.12, 6.4); }
    for (const s of [-1, 1]) { // Tor: zwei Pfosten, Latte, durchscheinendes Netz
      const gx = x + s * 10.2;
      withModel(data, 'Tor', gx, H, z, -s * Math.PI / 2, (b) => {
        for (const dz of [-1.5, 1.5]) b(0, 0, dz, 0.12, 2.0, 0.12, 0xbababa, 'cyl');
        b(0, 1.95, 0, 0.12, 0.12, 3.12, 0xbababa);
        b(s * 0.7, 0, 0, 0.04, 1.95, 3.0, 0xe6e6e6, 'glass');
      });
      for (const dz of [-1.2, 0, 1.2]) data.colliders.push({ x: gx + s * 0.4, z: z + dz, r: 0.6, h: 2 });
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cyl(x + sx * 10, H, z + sz * 6.5, 0.04, 1.2, 0.04, 0xf2c200); box(x + sx * 10 - sx * 0.12, H + 1.0, z + sz * 6.5, 0.24, 0.16, 0.02, 0xc4281c); }
    env.bench(x - 6, z + 9.2, false); env.bench(x + 6, z - 9.2, false);
  } else if (v === 3) { // Brunnenplatz: runder Plattenbelag in Ringen, Brunnen mit Schale und Fontäne, Bänke und Beete
    env.clear(9, 9);
    withModel(data, 'Brunnenplatz', x, H, z, 0, (b) => { b(0, 0, 0, 18.6, 0.04, 18.6, 0x8a8478, 'cyl'); b(0, 0, 0, 13.0, 0.05, 13.0, 0x756f65, 'cyl'); b(0, 0, 0, 12.4, 0.06, 12.4, 0x8a8478, 'cyl'); });
    withModel(data, 'Brunnen', x, H, z, 0, (b) => {
      b(0, 0, 0, 5.4, 0.7, 5.4, 0x7a776f, 'cyl'); b(0, 0, 0, 4.7, 0.74, 4.7, 0x2f6a8c, 'cyl');
      b(0, 0, 0, 0.6, 2.3, 0.6, 0x7a776f, 'cyl'); b(0, 1.3, 0, 2.4, 0.16, 2.4, 0x7a776f, 'cyl'); b(0, 2.1, 0, 1.0, 0.12, 1.0, 0x7a776f, 'cyl');
      b(0, 2.2, 0, 0.12, 0.35, 0.12, 0xbfe3f5, 'glass');
    });
    for (const [dx, dz] of [[0, 0], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) data.colliders.push({ x: x + dx, z: z + dz, r: 0.85, h: 0.75 });
    for (const [dx, dz, r] of [[-7.4, 0, true], [7.4, 0, true], [0, -7.4, false], [0, 7.4, false]] as const) env.bench(x + dx, z + dz, r);
    for (const [dx, dz] of [[-6, -6], [6, 6]]) bed(x + dx, z + dz, 2.2);
  } else { // Wiese mit Wegekreuz, rundem Beet in der Mitte, Pergola und Bänken
    path(x, z, 40, 2.2); path(x, z, 2.2, 40);
    data.trees = data.trees.filter((t) => (Math.abs(t.z - z) > 1.5 || Math.abs(t.x - x) > 21) && (Math.abs(t.x - x) > 1.5 || Math.abs(t.z - z) > 21));
    withModel(data, 'Rundbeet', x, H, z, 0, (b) => { b(0, 0, 0, 6.0, 0.03, 6.0, PATH, 'cyl'); b(0, 0, 0, 4.4, 0.2, 4.4, SOIL, 'cyl'); b(0, 0.1, 0, 3.4, 0.13, 3.4, LAWN, 'cyl'); });
    const cols = [0xe0507a, 0xf2c200, 0xffffff, 0xb455e0, 0xff8a2a, 0xe0507a, 0xf2c200, 0xffffff];
    cols.forEach((c, k) => bush(x + Math.cos(k * 0.7854) * 1.85, z + Math.sin(k * 0.7854) * 1.85, 0.5, c));
    data.trees.push({ x, z, s: 1.1, kind: 1 });
    withModel(data, 'Pergola', x + 8, H, z + 7, 0, (b) => {
      for (const dx of [-1.6, 1.6]) for (const dz of [-1.2, 1.2]) b(dx, 0, dz, 0.18, 2.6, 0.18, 0xb2aea6);
      for (let k = 0; k < 6; k++) b(-1.7 + k * 0.68, 2.6, 0, 0.12, 0.14, 2.9, 0xb2aea6);
      b(0, 2.72, -0.35, 3.5, 0.2, 2.1, 0x3a6028, 'bush');
    });
    bush(x + 6.4, z + 5.8, 0.9, 0x4a7a32); bush(x + 9.6, z + 8.2, 0.9, 0x3f6b2c);
    env.bench(x + 8, z + 7, false);
    env.bench(x - 4.5, z - 5, false);
  }
}
