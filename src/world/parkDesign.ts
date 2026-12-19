import type { ChunkData, Prop, PropShape } from './city';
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
  const bin = (px: number, pz: number) => { cyl(px, H, pz, 0.45, 0.9, 0.45, 0x2f4a3a); cyl(px, H + 0.9, pz, 0.5, 0.06, 0.5, 0x1d2a22); data.colliders.push({ x: px, z: pz, r: 0.25, h: 0.9 }); };
  const bed = (px: number, pz: number, dia: number) => { // Beet: Erde, Blumen im Ring
    cyl(px, H, pz, dia, 0.18, dia, SOIL);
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
    cyl(x, H, z, 16.6, 0.12, 12.6, STONE);
    cyl(x, H, z, 15.2, 0.15, 11.2, 0x2a5a7a);
    for (const [px, pz] of [[-3.5, 1.5], [-1.5, 2.8], [2.8, -1.4], [4.2, 1.2], [0.6, -2.6]]) cyl(x + px, H + 0.15, z + pz, 0.85, 0.02, 0.85, 0x4a8a3a);
    cyl(x - 3.5, H + 0.17, z + 1.5, 0.3, 0.02, 0.3, 0xe58ab0); cyl(x + 2.8, H + 0.17, z - 1.4, 0.3, 0.02, 0.3, 0xffffff);
    for (let k = 0; k < 6; k++) { // Schilfbüschel am Ufer
      const a = 0.4 + k * 1.0, rx = Math.cos(a) * 7.6, rz = Math.sin(a) * 5.6;
      for (let q = 0; q < 3; q++) box(x + rx + q * 0.12, H, z + rz + (q % 2) * 0.1, 0.05, 1.0 + q * 0.18, 0.05, 0x6f8a3a);
    }
    box(x + 9.5, H + 0.1, z, 3.6, 0.1, 1.5, WOOD); // Steg
    for (const dz of [-0.6, 0.6]) for (const dx of [8, 11]) box(x + dx, H, z + dz, 0.12, 0.5, 0.12, 0x5a3f28);
    for (const [px, pz] of [[-2.2, -0.8], [-1.6, -0.2], [3.2, 2.1]]) { box(x + px, H + 0.15, z + pz, 0.34, 0.16, 0.22, 0xf4f0e4); box(x + px + 0.18, H + 0.26, z + pz, 0.12, 0.12, 0.12, 0xe5671c); }
    env.bench(x - 10.5, z + 3, true); env.bench(x + 10.5, z - 4.5, true);
  } else if (v === 1) { // Spielplatz: Sandfläche mit Holzrand, Turm mit Rutsche, Schaukel, Wippe, Sandkasten
    env.clear(8, 7);
    cyl(x, H, z, 14.2, 0.07, 11.2, WOOD);
    cyl(x, H, z, 13.4, 0.09, 10.4, 0xcdb98a);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x - 4.2 + dx * 0.6, H, z + dz * 0.6, 0.18, 2.0, 0.18, 0xc4281c); // Turm: vier Stützen
    box(x - 4.2, H + 1.3, z, 1.5, 0.12, 1.5, 0x8a5a2a); box(x - 4.2, H + 2.0, z, 1.9, 0.14, 1.9, 0x2f80c8); // Plattform, Dach
    for (let k = 0; k < 5; k++) box(x - 2.8 + k * 0.5, H + 1.15 - k * 0.27, z, 0.55, 0.08, 0.9, 0xf2c200); // Rutsche als Stufen
    for (const sx of [2.2, 5.2]) for (const sz of [-1.1, 1.1]) box(x + sx, H, z + sz, 0.12, 2.4, 0.12, 0x8a8f96); // Schaukel: Doppelstützen
    box(x + 3.7, H + 2.3, z - 1.1, 3.2, 0.12, 0.12, 0x8a8f96); box(x + 3.7, H + 2.3, z + 1.1, 3.2, 0.12, 0.12, 0x8a8f96);
    for (const [sx, c] of [[3.0, 0x2fa56a], [4.4, 0xf2c200]] as const) { box(x + sx, H + 0.5, z, 0.5, 0.08, 0.4, c); for (const dz of [-0.2, 0.2]) box(x + sx, H + 0.5, z + dz, 0.03, 1.8, 0.03, 0x6a6e74); }
    cyl(x + 1, H, z + 3.8, 0.2, 0.5, 0.2, 0x8a8f96); box(x + 1, H + 0.5, z + 3.8, 3.0, 0.1, 0.35, 0x2f80c8); // Wippe
    for (const [dx, dz, w, d] of [[-5, 3.4, 2.6, 0.15], [-5, 5.0, 2.6, 0.15], [-6.2, 4.2, 0.15, 1.6], [-3.8, 4.2, 0.15, 1.6]]) box(x + dx, H, z + dz, w, 0.3, d, WOOD); // Sandkasten
    data.colliders.push({ x: x - 4.2, z, r: 1.1, h: 2 }, { x: x - 3.2, z, r: 0.7, h: 1.2 }, { x: x + 1, z: z + 3.8, r: 0.5, h: 0.5 });
    env.bench(x, z + 8.5, false); env.bench(x - 9, z - 5, false);
  } else if (v === 2) { // Bolzplatz: gemähter Rasen, Linien, Mittelkreis, Strafräume, Tore mit Netz, Eckfahnen
    env.clear(10.5, 8);
    box(x, H, z, 20, 0.03, 13, 0x3c7d34);
    for (let k = 0; k < 5; k++) box(x - 8 + k * 4, H + 0.03, z, 2, 0.005, 13, 0x438a3a);
    const L = (px: number, pz: number, w: number, d: number) => box(x + px, H + 0.035, z + pz, w, 0.01, d, 0xe8e8e0);
    L(0, -6.5, 20, 0.12); L(0, 6.5, 20, 0.12); L(-10, 0, 0.12, 13); L(10, 0, 0.12, 13); L(0, 0, 0.12, 13);
    cyl(x, H + 0.035, z, 4.2, 0.01, 4.2, 0xe8e8e0); cyl(x, H + 0.04, z, 4.0, 0.01, 4.0, 0x3c7d34);
    for (const s of [-1, 1]) { L(s * 7.8, -3.2, 4.4, 0.12); L(s * 7.8, 3.2, 4.4, 0.12); L(s * 5.6, 0, 0.12, 6.4); }
    for (const s of [-1, 1]) { // Tor: zwei Pfosten, Latte, durchscheinendes Netz
      const gx = x + s * 10.2;
      for (const dz of [-1.5, 1.5]) cyl(gx, H, z + dz, 0.12, 2.0, 0.12, 0xf0f0f0);
      box(gx, H + 2.0, z, 0.12, 0.12, 3.12, 0xf0f0f0);
      box(gx + s * 0.9, H, z, 0.04, 2.0, 3.0, 0xe6e6e6, 'glass');
      for (const dz of [-1.2, 0, 1.2]) data.colliders.push({ x: gx + s * 0.4, z: z + dz, r: 0.6, h: 2 });
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cyl(x + sx * 10, H, z + sz * 6.5, 0.04, 1.2, 0.04, 0xf2c200); box(x + sx * 10 - sx * 0.12, H + 1.0, z + sz * 6.5, 0.24, 0.16, 0.02, 0xc4281c); }
    env.bench(x - 6, z + 9.2, false); env.bench(x + 6, z - 9.2, false);
  } else if (v === 3) { // Brunnenplatz: runder Plattenbelag in Ringen, Brunnen mit Schale und Fontäne, Bänke und Beete
    env.clear(9, 9);
    cyl(x, H, z, 18.6, 0.04, 18.6, 0xb8b1a1);
    cyl(x, H, z, 13.0, 0.05, 13.0, 0x9c9588); cyl(x, H, z, 12.4, 0.06, 12.4, 0xb8b1a1);
    cyl(x, H, z, 7.6, 0.05, 7.6, 0x9c9588);
    cyl(x, H, z, 5.4, 0.7, 5.4, 0x8e9096); cyl(x, H, z, 4.7, 0.74, 4.7, 0x3f86b5);
    cyl(x, H, z, 1.0, 2.0, 1.0, 0x9a9ca2); cyl(x, H + 1.3, z, 2.4, 0.14, 2.4, 0x8e9096); cyl(x, H + 1.44, z, 2.0, 0.06, 2.0, 0x3f86b5);
    cyl(x, H + 2.0, z, 0.7, 0.12, 0.7, 0x8e9096); box(x, H + 2.1, z, 0.22, 0.7, 0.22, 0xbfe3f5, 'glass');
    for (const [dx, dz] of [[0, 0], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) data.colliders.push({ x: x + dx, z: z + dz, r: 0.85, h: 0.75 });
    for (const [dx, dz, r] of [[-7.4, 0, true], [7.4, 0, true], [0, -7.4, false], [0, 7.4, false]] as const) env.bench(x + dx, z + dz, r);
    for (const [dx, dz] of [[-6, -6], [6, 6]]) bed(x + dx, z + dz, 2.2);
  } else { // Wiese mit Wegekreuz, rundem Beet in der Mitte, Pergola und Bänken
    path(x, z, 40, 2.2); path(x, z, 2.2, 40);
    data.trees = data.trees.filter((t) => (Math.abs(t.z - z) > 1.5 || Math.abs(t.x - x) > 21) && (Math.abs(t.x - x) > 1.5 || Math.abs(t.z - z) > 21));
    cyl(x, H, z, 6.0, 0.03, 6.0, PATH);
    cyl(x, H, z, 4.4, 0.2, 4.4, SOIL); cyl(x, H + 0.1, z, 3.4, 0.13, 3.4, LAWN);
    const cols = [0xe0507a, 0xf2c200, 0xffffff, 0xb455e0, 0xff8a2a, 0xe0507a, 0xf2c200, 0xffffff];
    cols.forEach((c, k) => bush(x + Math.cos(k * 0.7854) * 1.85, z + Math.sin(k * 0.7854) * 1.85, 0.5, c));
    data.trees.push({ x, z, s: 1.1, kind: 1 });
    for (const dx of [-1.6, 1.6]) for (const dz of [-1.2, 1.2]) box(x + 8 + dx, H, z + 7 + dz, 0.2, 2.6, 0.2, 0xf0ece0); // Pergola
    for (let k = 0; k < 6; k++) box(x + 8, H + 2.6, z + 7 - 1.25 + k * 0.5, 3.8, 0.12, 0.12, 0xf0ece0);
    bush(x + 6.4, z + 5.8, 0.9, 0x4a7a32); bush(x + 9.6, z + 8.2, 0.9, 0x3f6b2c);
    env.bench(x + 8, z + 7, false);
    env.bench(x - 4.5, z - 5, false);
  }
}
