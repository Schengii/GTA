import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ChunkData } from './city';
import { CHUNK_SIZE } from './dims';
import { type Geo, extrudeZ, merge, paint, rod, vbox, vcyl } from '../render/vcGeo';
import { planeModel } from '../vehicles/aircraftModels';
import { AIRPORT, BASE, FIELD, airportY, baseY, fieldY } from './terrain';
import { AIRPORT_FIRE, AIRPORT_RADAR, AIRPORT_TANKS, BASE_BARRELS, BASE_CONTAINERS, BASE_CORE, BASE_FLAGPOLES, BASE_FLOODS, BASE_LAMPS, BASE_SANDBAGS, BASE_TANKS, BASE_TENTS, CAR_PARK, FIELD_CARS, FIELD_FLOODS, FIELD_GATE, FIELD_HELIPADS, FIELD_PARKED, FIELD_RADAR, FIELD_TANKS, FIELD_VEHICLES, FLOODLIGHTS, PARKED_HEADING, PARKED_PLANES, SITE_REACH } from './siteLayout';
import { patchGloss } from '../render/materials';
import { terminalGeometry, terminalGlass } from './terminalMesh';
import { HELIPADS, RUNWAY } from './airport';
import { Gear, putCar } from './gear';
import { modelKit } from './modelKit';
import { FIELD_RUNWAY, FIELD_RUNWAY2, addAirfield } from './airfield';

/**
 * Ausstattung von Flughafen und Militärbasis als eigene Meshes (nicht in den Chunk-Props, weil sie detailreicher sind):
 * geparkte Flugzeuge und Hubschrauber, Vorfeldfahrzeuge, Passagiertreppen, Gepäckzug, Leitkegel, PAPI-Feuer, Windsack,
 * Rundsuchradar; in der Basis Sandsackstellungen, Tarnnetz über den Stellplätzen, Feldzelte, Fässer, Satellitenschüssel
 * und drehendes Radar. Gebaut erst in der Nähe, sichtbar nur im Umkreis `SITE_REACH`. Kollision liefern airport.ts und
 * military.ts aus denselben Lagelisten.
 */
/** Verglasung von Terminal und Tower: spiegelt den Himmel, nachts scheint das Hallenlicht durch. */
const terminalGlassMat = patchGloss(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: 0x556066, emissive: 0xffd7a0, emissiveIntensity: 0 }), 0.1, 'terminal');
const decorMat = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Kleiner Wagen auf vier Rädern, Achse entlang x (Länge l, Breite w), Unterkante y. */
function wheels(parts: Geo[], x: number, y: number, z: number, l: number, w: number, r = 0.35) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(rod(x + sx * l * 0.33, y + r, z + sz * (w / 2), x + sx * l * 0.33, y + r, z + sz * (w / 2 + 0.22), r, 0x161616, 8));
}

/** Siebensegment-Zeichen flach auf den Boden gemalt (Pistennummern, H der Landeplätze). `up`: Leserichtung nach oben (x+, x-, z-). */
const SEGS: Record<string, string> = { '0': 'abcdef', '2': 'abged', '7': 'abc', '9': 'abcdfg', H: 'bcefg' };
function paintGlyph(p: Geo[], ch: string, cx: number, cz: number, y: number, size: number, up: 'x+' | 'x-' | 'z-', color = 0xf2f2ee) {
  const w = size * 0.5, t = size * 0.13, hl = w - t, vl = size / 2 - t;
  const seg: Record<string, [number, number, number, number]> = { // Mitte (u, v), Länge in u, Länge in v
    a: [0, size / 2 - t / 2, hl + t, t], d: [0, -size / 2 + t / 2, hl + t, t], g: [0, 0, hl + t, t],
    b: [w / 2 - t / 2, size / 4, t, vl], c: [w / 2 - t / 2, -size / 4, t, vl], e: [-w / 2 + t / 2, -size / 4, t, vl], f: [-w / 2 + t / 2, size / 4, t, vl],
  };
  for (const k of SEGS[ch] ?? '') {
    const [u, v, lu, lv] = seg[k];
    const [x, z, sx, sz] = up === 'x+' ? [cx + v, cz + u, lv, lu] : up === 'x-' ? [cx - v, cz - u, lv, lu] : [cx + u, cz - v, lu, lv];
    p.push(vbox(sx, 0.03, sz, x, y + 0.14, z, color));
  }
}

/** Löschfahrzeug (Flughafenfeuerwehr), Länge entlang z. */
function fireTruck(p: Geo[], x: number, y: number, z: number) {
  p.push(vbox(2.5, 1.9, 7.2, x, y + 1.3, z, 0xc9302c), vbox(2.4, 1.6, 2.2, x, y + 1.15, z + 3.2, 0xb0261f), vbox(2.3, 0.7, 0.05, x, y + 1.85, z + 4.32, 0x1c2a38));
  p.push(vbox(2.6, 0.2, 7.2, x, y + 1.0, z, 0xf2f2ee), vbox(0.9, 0.5, 0.5, x, y + 2.5, z + 3.2, 0xff3b2a), vcyl(0.35, 0.35, 1.2, x, y + 2.25, z - 1.2, 0x8a8e94, 8));
  p.push(rod(x, y + 2.4, z - 2.6, x, y + 3.1, z + 1.8, 0.12, 0xdcdcd6, 6));
  for (const sx of [-1, 1]) for (const dz of [-2.4, 2.6]) p.push(rod(x + sx * 1.15, y + 0.5, z + dz, x + sx * 1.4, y + 0.5, z + dz, 0.5, 0x161616, 8));
}

/** Tankwagen: Fahrerhaus, Tank (Zylinder entlang x), Schläuche, Warnstreifen. */
function tankTruck(p: Geo[], x: number, y: number, z: number) {
  p.push(vbox(1.9, 1.7, 2.3, x - 2.4, y + 1.35, z, 0xe8e8e2), vbox(0.05, 0.7, 2.0, x - 3.36, y + 1.7, z, 0x1c2a38));
  p.push(rod(x - 1.3, y + 1.75, z, x + 3.2, y + 1.75, z, 1.05, 0xdcdcd6, 14), rod(x + 3.2, y + 1.75, z, x + 3.25, y + 1.75, z, 0.9, 0xb0b0aa, 14));
  p.push(vbox(4.5, 0.18, 2.3, x + 1.0, y + 0.62, z, 0x3a3c40), vbox(4.5, 0.25, 0.04, x + 1.0, y + 1.2, z + 1.07, 0xc9302c), vbox(4.5, 0.25, 0.04, x + 1.0, y + 1.2, z - 1.07, 0xc9302c));
  p.push(vbox(0.6, 0.5, 0.6, x + 1.0, y + 2.9, z, 0x8a8a84), rod(x + 3.3, y + 1.2, z + 0.6, x + 4.6, y + 0.1, z + 1.5, 0.06, 0x202020, 6));
  wheels(p, x, y, z, 6.4, 2.1, 0.45);
}

/** Gepäckschlepper mit drei Wagen und Koffern. */
function baggageTrain(p: Geo[], x: number, y: number, z: number) {
  p.push(vbox(2.2, 0.9, 1.5, x, y + 0.75, z, 0xe0b400), vbox(0.8, 0.9, 1.3, x - 0.4, y + 1.6, z, 0x1c2a38), vbox(0.9, 0.06, 1.4, x - 0.4, y + 2.08, z, 0xe0b400));
  wheels(p, x, y, z, 2.2, 1.3, 0.3);
  for (let k = 1; k <= 3; k++) {
    const cx = x + k * 3.2;
    p.push(vbox(2.6, 0.12, 1.5, cx, y + 0.55, z, 0x3a6a9a), vbox(2.6, 0.06, 0.06, cx, y + 1.4, z + 0.72, 0x3a6a9a), vbox(2.6, 0.06, 0.06, cx, y + 1.4, z - 0.72, 0x3a6a9a));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(rod(cx + sx * 1.25, y + 0.6, z + sz * 0.72, cx + sx * 1.25, y + 1.95, z + sz * 0.72, 0.03, 0x3a3c40, 4));
    p.push(vbox(2.7, 0.05, 1.6, cx, y + 1.98, z, 0x2d4f73)); // Dach
    for (let b = 0; b < 4; b++) p.push(vbox(0.5, 0.35 + (b % 2) * 0.12, 0.7, cx - 0.9 + b * 0.6, y + 0.8 + (b % 2) * 0.06, z + (b % 3 - 1) * 0.3, [0x7a2a2a, 0x2a2a2a, 0x2f5f9a, 0x5a5a20][b]));
    wheels(p, cx, y, z, 2.4, 1.3, 0.22);
    p.push(rod(cx - 1.6, y + 0.4, z, cx - 1.3, y + 0.5, z, 0.04, 0x202020, 4));
  }
}

/** Passagiertreppe an der vorderen Tür eines abgestellten Jets (Treppe steigt zur Maschine an), Leitkegel ringsum. */
function boardingStairs(p: Geo[], pl: { x: number; z: number; s: number }, y: number) {
  const dx = pl.x - 4.4 * pl.s, dz = pl.z + 0.95 * pl.s + 3.2, top = y + 1.25 * pl.s + 0.3;
  p.push(vbox(2.0, 0.6, 4.4, dx, y + 0.65, dz + 0.4, 0xf2f2ee), vbox(1.4, 0.9, 1.6, dx, y + 1.4, dz + 2.0, 0x1c2a38));
  wheels(p, dx, y, dz + 0.4, 0.1, 2.0, 0.3);
  const n = 8;
  for (let k = 0; k < n; k++) p.push(vbox(1.3, 0.08, 0.38, dx, y + 1.0 + (top - y - 1.0) * (k / n), dz + 1.2 - k * 0.38, 0xc0c4ca));
  for (const sx of [-1, 1]) p.push(rod(dx + sx * 0.68, y + 1.9, dz + 1.3, dx + sx * 0.68, top + 0.9, dz - 1.8, 0.04, 0xe0b400, 4));
  p.push(vbox(1.4, 0.1, 0.8, dx, top, dz - 1.9, 0xc0c4ca));
  for (let c = 0; c < 4; c++) { const a = (c / 4) * Math.PI * 2; p.push(vcyl(0.02, 0.18, 0.55, pl.x + Math.cos(a) * 9 * pl.s, y, pl.z + Math.sin(a) * 9 * pl.s, 0xff6a00, 8)); }
}

/** Passagiertreppe mit Leitkegeln, nah als Modell. */
function stairsGear(g: Gear, pl: { x: number; z: number; s: number }, y: number) {
  const dx = pl.x - 4.4 * pl.s, dz = pl.z + 0.95 * pl.s + 3.2, top = 1.25 * pl.s + 0.3, low = top < 1.8;
  g.add(pl.x, pl.z, 9 * pl.s, (p) => boardingStairs(p, pl, y), (k) => {
    k.put(low ? 'Passagiertreppe-klein' : 'Passagiertreppe', dx, y, dz, 0, 0, [1, top / (low ? 1.62 : 2.2), 1]);
    for (let c = 0; c < 4; c++) { const a = (c / 4) * Math.PI * 2; k.put('Leitkegel', pl.x + Math.cos(a) * 9 * pl.s, y, pl.z + Math.sin(a) * 9 * pl.s, c); }
  });
}
const W = -Math.PI / 2; // Vorderseite nach -x
const tankTruckGear = (g: Gear, x: number, y: number, z: number) => g.add(x, z, 4, (p) => tankTruck(p, x, y, z), (k) => k.put('Flugfeld-Tankwagen', x, y, z, W));
const baggageGear = (g: Gear, x: number, y: number, z: number) => g.add(x + 5, z, 7, (p) => baggageTrain(p, x, y, z), (k) => { k.put('Gepaeckschlepper', x, y, z, W); for (let c = 1; c <= 3; c++) k.put('Gepaeckanhaenger', x + c * 3.2, y, z, W); });
/** Zwei Löschfahrzeuge (`turn` = Blickrichtung) vor den drei Toren der Wache, deren Wand bei z = `wall` liegt. */
const fireGear = (g: Gear, cx: number, dx: number, y: number, z: number, turn: number, wall: number, gap: number, k0: number) => g.add(cx, z, 14, (p) => {
  for (const s of [-1, 1]) {
    const from = p.length;
    fireTruck(p, 0, 0, 0);
    for (const q of p.slice(from)) q.rotateY(turn).translate(cx + s * dx, y, z);
  }
}, (k) => {
  for (const s of [-1, 1]) k.put('Flugfeld-Loescher', cx + s * dx, y, z, turn);
  for (const s of [-gap, 0, gap]) k.put('Sektionaltor', cx + s, y, wall, turn, 0, [k0, k0 + 0.02, 1]);
});
const mastGear = (g: Gear, f: { x: number; z: number }, y: number) => g.add(f.x, f.z, 2, (p) => floodMast(p, f.x, y, f.z), (k) => k.put('Flutlichtmast', f.x, y, f.z));
const tanksGear = (g: Gear, ts: readonly { x: number; z: number; r: number }[], y: number) => g.add(ts[1].x, ts[1].z, 14, (p) => ts.forEach((t) => fuelTank(p, t, y)), (k) => ts.forEach((t) => k.put('Kerosintank', t.x, y, t.z, 0, 0xe8e8e2, [t.r / 4, 1, t.r / 4])));
const FLAGS = [0x2f6fb5, 0xf2c200, 0xc9302c];

/** Flutlichtmast: Mast, Lampenfeld mit sechs Strahlern. */
function floodMast(p: Geo[], x: number, y: number, z: number) {
  p.push(rod(x, y, z, x, y + 14, z, 0.22, 0x8a8e94, 8), vbox(3.6, 1.6, 0.3, x, y + 14.4, z, 0x4a4d52));
  for (let k = 0; k < 6; k++) p.push(vbox(0.9, 0.6, 0.12, x - 1.3 + (k % 3) * 1.3, y + 14.1 + Math.floor(k / 3) * 0.6, z + 0.2, 0xfff2c0));
}

/** Kerosintank mit Leiter und Warnband. */
function fuelTank(p: Geo[], t: { x: number; z: number; r: number }, y: number) {
  p.push(vcyl(t.r, t.r, 5, t.x, y, t.z, 0xe8e8e2, 14), vcyl(t.r + 0.05, t.r + 0.05, 0.5, t.x, y + 2.2, t.z, 0xc9302c, 14), vcyl(t.r * 0.9, t.r * 0.6, 0.5, t.x, y + 5, t.z, 0xcfd2d6, 14));
  p.push(rod(t.x + t.r * 0.9, y, t.z, t.x + t.r * 0.9, y + 5, t.z, 0.04, 0x3a3c40, 4));
}

/** Geparktes Auto (Länge entlang z). */
function parkedCar(p: Geo[], x: number, y: number, z: number, color: number) {
  p.push(vbox(1.8, 0.6, 4.2, x, y + 0.65, z, color), vbox(1.6, 0.5, 2.2, x, y + 1.2, z - 0.1, 0x1c2a38));
  for (const sx of [-1, 1]) for (const dz of [-1.35, 1.35]) p.push(rod(x + sx * 0.8, y + 0.32, z + dz, x + sx * 0.95, y + 0.32, z + dz, 0.32, 0x161616, 8));
}

/** Details des Stadtflughafens: Masten, Tanks, Fahrzeuge, Autos, Bahnnummern, PAPI, Radarsockel, Schranke, Fahnen. */
function fieldGear(): Gear {
  const y = fieldY(), g = new Gear(), p = g.p;
  for (const f of FIELD_FLOODS) mastGear(g, f, y);
  tanksGear(g, FIELD_TANKS, y);
  p.push(rod(FIELD_TANKS[0].x, y + 0.5, FIELD_TANKS[0].z + 3.6, FIELD_TANKS[2].x, y + 0.5, FIELD_TANKS[2].z + 3.6, 0.12, 0x6a6d70, 6));
  tankTruckGear(g, FIELD_VEHICLES[0].x, y, FIELD_VEHICLES[0].z);
  baggageGear(g, FIELD_VEHICLES[1].x - 4.8, y, FIELD_VEHICLES[1].z);
  for (const pl of FIELD_PARKED) if (pl.jet) stairsGear(g, pl, y);
  const cols = [0x2f6fb5, 0xc9302c, 0x39424a, 0xe0e0e0, 0x3c8d4f, 0x1a1a1e, 0xe2b93b, 0x8a4fb0];
  const color = (i: number) => cols[(i * 3) % cols.length];
  g.add(-1320, 17, 24, (q) => FIELD_CARS.forEach((c, i) => parkedCar(q, c.x, y, c.z, color(i))), (k) => FIELD_CARS.forEach((c, i) => putCar(k, c.x, y, c.z, color(i), i)));
  fireGear(g, -1108, 4, y, -23, Math.PI, -16.16, 6, 0.88);
  for (const R of [FIELD_RUNWAY, FIELD_RUNWAY2]) {
    paintGlyph(p, '0', R.x0 + 30, R.z - 2.2, y, 6, 'x+'); paintGlyph(p, '9', R.x0 + 30, R.z + 2.2, y, 6, 'x+');
    paintGlyph(p, '2', R.x1 - 30, R.z + 2.2, y, 6, 'x-'); paintGlyph(p, '7', R.x1 - 30, R.z - 2.2, y, 6, 'x-');
    for (let k = 0; k < 4; k++) { const z = R.z - R.w / 2 - 3 - k * 2.2; p.push(vbox(0.8, 0.5, 0.9, R.x0 + 40, y + 0.35, z, 0x4a4d52), vbox(0.05, 0.25, 0.6, R.x0 + 39.58, y + 0.45, z, k < 2 ? 0xffffff : 0xff2a1a)); }
  }
  for (const hp of FIELD_HELIPADS) paintGlyph(p, 'H', hp.x, hp.z, y, 6, 'z-', 0xe6e0c8);
  p.push(vbox(4, 3, 4, FIELD_RADAR.x, y + 1.5, FIELD_RADAR.z, 0xc9ccd0), rod(FIELD_RADAR.x, y + 3, FIELD_RADAR.z, FIELD_RADAR.x, y + 7.5, FIELD_RADAR.z, 0.35, 0x8a8e94, 10));
  g.add(-1224, 13.5, 5, (q) => { for (let k = 0; k < 3; k++) { const fx = -1228 + k * 4; q.push(rod(fx, y, 13.5, fx, y + 8, 13.5, 0.06, 0xd7d9dc, 6), vbox(1.6, 1.0, 0.04, fx + 0.8, y + 7.3, 13.5, FLAGS[k])); } },
    (m) => { for (let k = 0; k < 3; k++) m.put('Fahne', -1228 + k * 4, y, 13.5, 0, FLAGS[k]); });
  // offene Schranke am Tor
  p.push(vbox(0.4, 1.2, 0.4, -1083, y + 0.6, FIELD_GATE.z + 5.5, 0x5c6066), rod(-1083, y + 1.1, FIELD_GATE.z + 5.5, -1083, y + 6, FIELD_GATE.z + 6.3, 0.07, 0xc9302c, 6));
  return g;
}

/** Lichtflecken am Boden (additiv, Mitte hell, Rand schwarz): je Befeuerungspunkt ein kleiner, unter den Flutlichtmasten ein großer. */
function fieldLightGeometry(): THREE.BufferGeometry {
  const y = fieldY(), data = { props: [], glows: [] as { x: number; y: number; z: number; color: number }[], colliders: [], buildings: [], trims: [], labels: [], shops: [], gables: [] };
  for (let cx = Math.floor(FIELD.x0 / CHUNK_SIZE); cx <= Math.floor(FIELD.x1 / CHUNK_SIZE); cx++)
    for (let cz = Math.floor(FIELD.z0 / CHUNK_SIZE); cz <= Math.floor(FIELD.z1 / CHUNK_SIZE); cz++) addAirfield(data as unknown as ChunkData, cx, cz);
  const spot = (x: number, z: number, r: number, color: number, k: number, lift: number) => {
    const g = new THREE.CircleGeometry(r, 10);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g.rotateX(-Math.PI / 2); g.translate(x, y + lift, z);
    const c = new THREE.Color(color).multiplyScalar(k), col = new Float32Array(g.attributes.position.count * 3);
    col.set([c.r, c.g, c.b]); // nur die Mitte (Punkt 0) leuchtet, der Rand bleibt schwarz
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const spots = data.glows.filter((g) => g.y < y + 1).map((g) => spot(g.x, g.z, 3, g.color, 1, 0.14));
  for (const f of FIELD_FLOODS) spots.push(spot(f.x, f.z, 24, 0xfff2c0, 0.6, 0.13));
  return mergeGeometries(spots);
}
/** Lichtpfützen der Basis: unter den Mastleuchten und Flutlichtern, nur nachts (Mitte hell, Rand schwarz, additiv). */
function baseLightGeometry(): THREE.BufferGeometry {
  const y = baseY();
  const spot = (x: number, z: number, r: number, k: number) => {
    const g = new THREE.CircleGeometry(r, 12);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g.rotateX(-Math.PI / 2); g.translate(x, y + 0.14, z);
    const c = new THREE.Color(0xffe8a8).multiplyScalar(k), col = new Float32Array(g.attributes.position.count * 3);
    col.set([c.r, c.g, c.b]);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const spots = BASE_LAMPS.map((l) => spot(l.x + l.dx * 4.5, l.z + l.dz * 4.5, 7, 0.4));
  for (const f of BASE_FLOODS) spots.push(spot(f.x, f.z, 20, 0.4));
  return mergeGeometries(spots);
}
const fieldLightMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

function airportGear(): Gear {
  const y = airportY(), g = new Gear(), p = g.p;
  tankTruckGear(g, 2100, y, -545);
  baggageGear(g, 2155, y, -540);
  for (const pl of PARKED_PLANES) if (pl.jet) stairsGear(g, pl, y);
  // Schlepper vor dem roten Jet
  { const x = 2130 - 9.5 * 1.5, z = -500;
    g.add(x, z, 3, (q) => {
      q.push(vbox(3.4, 0.9, 2.2, x, y + 0.7, z, 0xe0b400), vbox(0.9, 0.7, 1.0, x + 0.9, y + 1.5, z, 0x1c2a38), rod(x + 1.7, y + 0.6, z, x + 3.6, y + 0.4, z, 0.07, 0x202020, 6));
      wheels(q, x, y, z, 3.4, 2.2, 0.38);
    }, (k) => k.put('Flugzeugschlepper', x, y, z, -W)); }
  // PAPI-Feuer an der Schwelle (zwei weiß, zwei rot), Windsack mit Mast und Kegel
  for (let k = 0; k < 4; k++) { const z = -417 - k * 3; p.push(vbox(0.8, 0.5, 0.9, 1985, y + 0.35, z, 0x4a4d52), vbox(0.05, 0.25, 0.6, 1985.42, y + 0.45, z, k < 2 ? 0xffffff : 0xff2a1a)); }
  g.add(2272, -430, 3, (p) => {
    p.push(rod(2270, y, -430, 2270, y + 6.2, -430, 0.08, 0xcfd2d6, 6), rod(2270, y + 6.0, -430, 2270.6, y + 6.0, -430, 0.15, 0xcfd2d6, 6));
    for (let k = 0; k < 5; k++) { const a = 2270.6 + k * 0.6, r0 = 0.42 - k * 0.06; const g = new THREE.CylinderGeometry(r0 - 0.06, r0, 0.6, 10, 1, true); g.rotateZ(-Math.PI / 2 + 0.25); g.translate(a + 0.3, y + 5.95 - k * 0.08, -430); p.push(paint(g, k % 2 ? 0xffffff : 0xe8601a)); }
  }, (k) => k.put('Windsack', 2270, y, -430));
  // Flaggenmasten, Bänke und Pflanzkübel vor dem Terminal
  g.add(2122, -569.5, 5, (q) => { for (let k = 0; k < 3; k++) { const fx = 2118 + k * 4; q.push(rod(fx, y, -569.5, fx, y + 8, -569.5, 0.06, 0xd7d9dc, 6), vbox(0.04, 1.0, 1.6, fx, y + 7.3, -568.7, FLAGS[k])); } },
    (m) => { for (let k = 0; k < 3; k++) m.put('Fahne', 2118 + k * 4, y, -569.5, W, FLAGS[k]); });
  for (let k = 0; k < 6; k++) { const bx = 2100 + k * 12; p.push(vbox(1.8, 0.08, 0.5, bx, y + 0.45, -570.4, 0x8a6a3c), vbox(1.8, 0.4, 0.06, bx, y + 0.7, -570.65, 0x8a6a3c), vbox(1.0, 0.6, 1.0, bx + 6, y + 0.3, -570.4, 0x6a6d70), vcyl(0.05, 0.55, 1.4, bx + 6, y + 0.6, -570.4, 0x2f7a3a, 8)); }
  // Radarsockel
  p.push(vbox(4, 3, 4, AIRPORT_RADAR.x, y + 1.5, AIRPORT_RADAR.z, 0xc9ccd0), rod(AIRPORT_RADAR.x, y + 3, AIRPORT_RADAR.z, AIRPORT_RADAR.x, y + 7.5, AIRPORT_RADAR.z, 0.35, 0x8a8e94, 10));
  // Pistennummern (09 im Westen, 27 im Osten, gelesen im Anflug) und H auf den Landeplätzen
  { const ny = RUNWAY.z; paintGlyph(p, '0', RUNWAY.x0 + 38, ny - 2.2, y, 7, 'x+'); paintGlyph(p, '9', RUNWAY.x0 + 38, ny + 2.2, y, 7, 'x+');
    paintGlyph(p, '2', RUNWAY.x1 - 38, ny + 2.2, y, 7, 'x-'); paintGlyph(p, '7', RUNWAY.x1 - 38, ny - 2.2, y, 7, 'x-'); }
  for (const hp of HELIPADS) paintGlyph(p, 'H', hp.x, hp.z, y, 6, 'z-', 0xe6e0c8);
  // Flutlichtmasten am Vorfeld: Mast, Lampenfeld mit sechs Strahlern
  for (const f of FLOODLIGHTS) mastGear(g, f, y);
  // Kerosintanks mit Leiter, Rohrleitung und Warnband
  tanksGear(g, AIRPORT_TANKS, y);
  p.push(rod(AIRPORT_TANKS[0].x, y + 0.5, AIRPORT_TANKS[0].z + 3.6, AIRPORT_TANKS[2].x, y + 0.5, AIRPORT_TANKS[2].z + 3.6, 0.12, 0x6a6d70, 6));
  // Parkplatz: Autos in zwei Reihen, Laternen, Schranke an der Einfahrt
  { const cols = [0x2f6fb5, 0xc9302c, 0x39424a, 0xe0e0e0, 0x3c8d4f, 0x1a1a1e, 0xe2b93b, 0x8a4fb0];
    for (const rz of [CAR_PARK.z0 + 10.5, CAR_PARK.z1 - 10.5]) for (const half of [0, 1]) { // je Reihe zwei Gruppen
      const cars: [number, number, number][] = [];
      let n = rz === CAR_PARK.z0 + 10.5 ? 0 : Math.ceil((CAR_PARK.x1 - 6 - CAR_PARK.x0 - 9) / 6);
      for (let cx = CAR_PARK.x0 + 9; cx < CAR_PARK.x1 - 6; cx += 6, n++) if ((n * 7 + 3) % 5 !== 0 && (cx > (CAR_PARK.x0 + CAR_PARK.x1) / 2 ? 1 : 0) === half) cars.push([cx, cols[(n * 3) % cols.length], n]); // einzelne Plätze bleiben frei
      g.add(CAR_PARK.x0 + 30 + half * 60, rz, 28, (q) => cars.forEach(([cx, c]) => parkedCar(q, cx, y, rz, c)), (k) => cars.forEach(([cx, c, i]) => putCar(k, cx, y, rz, c, i)));
    }
    for (let lx = CAR_PARK.x0 + 12; lx < CAR_PARK.x1; lx += 30) p.push(rod(lx, y, (CAR_PARK.z0 + CAR_PARK.z1) / 2, lx, y + 7, (CAR_PARK.z0 + CAR_PARK.z1) / 2, 0.1, 0x5c6066, 6), vbox(1.2, 0.2, 0.5, lx, y + 7.1, (CAR_PARK.z0 + CAR_PARK.z1) / 2, 0xfff2c0));
    p.push(vbox(0.4, 1.3, 0.4, 2124, y + 0.65, CAR_PARK.z0 - 2, 0x5c6066), vbox(5.4, 0.12, 0.12, 2126.9, y + 1.1, CAR_PARK.z0 - 2, 0xc9302c), vbox(1.4, 0.7, 0.4, 2136.5, y + 0.4, CAR_PARK.z0 - 2, 0x5c6066)); }
  // Feuerwache: Einsatzfahrzeuge auf dem Vorplatz
  fireGear(g, AIRPORT_FIRE.x, 3.5, y, AIRPORT_FIRE.z + 15, 0, AIRPORT_FIRE.z + AIRPORT_FIRE.d / 2 + 0.12, 7, 1);
  // Caterer mit Hubkabine, Bodenstromgeräte und Gepäckband am Vorfeld
  { const x = 2200, z = -552;
    g.add(x, z, 4, (p) => {
      p.push(vbox(2.2, 1.6, 6, x, y + 1.3, z, 0xf2f2ee), vbox(2.0, 1.4, 1.6, x, y + 1.2, z + 3.6, 0xe0e0e0), vbox(2.2, 0.1, 6, x, y + 0.5, z, 0x3a3c40), vbox(2.2, 1.7, 2.6, x, y + 3.7, z - 1.6, 0xf2f2ee));
      for (const sx of [-1, 1]) p.push(rod(x + sx * 0.6, y + 2.0, z - 0.5, x + sx * 0.6, y + 2.8, z - 0.5, 0.05, 0x6a6d70, 4), rod(x + sx * 1.15, y + 0.5, z + 2.4, x + sx * 1.4, y + 0.5, z + 2.4, 0.45, 0x161616, 8), rod(x + sx * 1.15, y + 0.5, z - 2, x + sx * 1.4, y + 0.5, z - 2, 0.45, 0x161616, 8));
    }, (k) => k.put('Caterer', x, y, z)); }
  for (const [gx, gz] of [[2056, -498], [2112, -486], [2178, -506]]) g.add(gx, gz, 2, (q) => q.push(vbox(1.2, 0.9, 0.8, gx, y + 0.65, gz, 0xe0b400), vbox(0.4, 0.4, 0.4, gx, y + 1.3, gz, 0x2a2a2a), rod(gx + 0.6, y + 0.7, gz, gx + 2.3, y + 0.1, gz + 0.8, 0.05, 0x202020, 4)), (k) => k.put('Bodenstrom', gx, y, gz, -W));
  { const bx = 2230, bz = -535;
    g.add(bx, bz, 3, (p) => {
      p.push(vbox(5, 0.5, 1.0, bx, y + 0.9, bz, 0x2a2e33, 0.3), vbox(5.2, 0.12, 1.2, bx, y + 1.2, bz, 0x3a3d42, 0.3), vbox(0.2, 1.0, 0.2, bx - 2, y + 0.5, bz + 0.3, 0x5c6066), vbox(0.2, 1.0, 0.2, bx + 2, y + 0.5, bz - 0.3, 0x5c6066));
      for (let k = 0; k < 4; k++) p.push(vbox(0.7, 0.4, 0.5, bx - 1.6 + k * 1.1, y + 1.45, bz + 0.2 - k * 0.1, [0x7a2a2a, 0x2a2a2a, 0x2f5f9a, 0x5a5a20][k], 0.3));
    }, (k) => k.put('Gepaeckband', bx, y, bz, 0.3 - W)); }
  return g;
}

/** Radarantenne (dreht sich um y): gebogener Reflektor auf Querträger. */
function radarGeometry(w: number, color: number): Geo {
  const p: Geo[] = [rod(0, 0, 0, 0, 0.5, 0, 0.18, 0x5a5e64, 8), vbox(0.3, 0.3, w * 0.25, 0, 0.6, -w * 0.08, 0x5a5e64)];
  for (let k = 0; k < 6; k++) { const a = (k - 2.5) / 2.5; p.push(vbox(w / 6 + 0.02, w * 0.28, 0.06, a * w * 0.42, 0.9, w * 0.05 * a * a, color, -a * 0.35)); }
  return merge(p);
}

/** Drehbare Antenne: nah das Modell, fern die einfache Fassung. */
function radarLod(w: number, color: number, tint: number) {
  const lod = new THREE.LOD(), near = new THREE.Mesh(modelKit().put('Radar', 0, 0, 0, 0, tint, w / 6).all()!, decorMat);
  near.castShadow = true;
  lod.addLevel(near, 0).addLevel(new THREE.Mesh(radarGeometry(w, color), decorMat), 90, 0.05);
  return lod;
}

/** Sandsackstellung: Dreiviertelkreis in drei versetzten Lagen, Öffnung nach +x (open > 0) bzw. -z (open < 0). */
function sandbagRing(p: Geo[], x: number, z: number, y: number, open: number) {
  const r = 2.2, gap = open > 0 ? 0 : -Math.PI / 2;
  for (let row = 0; row < 3; row++) for (let k = 0; k < 11; k++) {
    const a = gap + Math.PI / 4 + (k / 10) * Math.PI * 1.5 + (row % 2) * 0.07;
    p.push(vbox(0.85, 0.32, 0.45, x + Math.cos(a) * r, y + 0.16 + row * 0.3, z + Math.sin(a) * r, row % 2 ? 0x9a8f68 : 0x8a8058, -a + Math.PI / 2));
  }
}

function baseGear(): Gear {
  const y = baseY(), gear = new Gear(), p = gear.p;
  for (const s of BASE_SANDBAGS) gear.add(s.x, s.z, 3, (q) => sandbagRing(q, s.x, s.z, y, s.open), (k) => k.put('Sandsaecke', s.x, y, s.z, s.open > 0 ? 0 : -W));
  // Tarnnetz über den Stellplätzen: Stangen, durchhängende Flecken in Oliv, Braun und Dunkelgrün
  const nx0 = BASE.x0 + 14, nx1 = BASE.x0 + 48, nz0 = 93, nz1 = 113, nh = 4.4;
  for (const [px, pz] of [[nx0, nz0], [nx1, nz0], [nx0, nz1], [nx1, nz1], [(nx0 + nx1) / 2, nz0], [(nx0 + nx1) / 2, nz1]]) p.push(rod(px, y, pz, px, y + nh, pz, 0.08, 0x5a4a32, 5));
  const cols = [0x5a6a3a, 0x6e5e3e, 0x3e4a2a, 0x7a7448];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) {
    const x = nx0 + (i + 0.5) * ((nx1 - nx0) / 9), z = nz0 + (j + 0.5) * ((nz1 - nz0) / 6);
    const sag = 0.55 * Math.sin(((i + 0.5) / 9) * Math.PI) * Math.sin(((j + 0.5) / 6) * Math.PI);
    p.push(vbox((nx1 - nx0) / 9 + 0.5, 0.05, (nz1 - nz0) / 6 + 0.5, x, y + nh - sag + ((i * 7 + j * 3) % 4) * 0.02, z, cols[(i * 5 + j * 3) % 4], ((i + j) % 3) * 0.12));
  }
  // Feldzelte: Giebelprofil entlang z, Eingangsklappe, Spannleinen
  for (const t of BASE_TENTS) gear.add(t.x, t.z, 4, (p) => {
    const g = extrudeZ([[-2.4, 0], [2.4, 0], [2.4, 1.6], [0, 3.0], [-2.4, 1.6]], -3, 3, 0x5f6a45);
    g.translate(t.x, y, t.z); p.push(g);
    p.push(vbox(1.4, 1.8, 0.05, t.x, y + 0.9, t.z - 3.02, 0x3a4228));
    for (const sx of [-1, 1]) for (const sz of [-2.5, 0, 2.5]) p.push(rod(t.x + sx * 2.4, y + 1.55, t.z + sz, t.x + sx * 3.6, y, t.z + sz, 0.015, 0x2a2a20, 3));
  }, (k) => k.put('Feldzelt', t.x, y, t.z));
  // Fässer (Gruppe) und Kistenstapel auf Paletten
  const drum = (k: number) => ({ x: BASE_BARRELS.x + (k % 3) * 0.7, z: BASE_BARRELS.z + Math.floor(k / 3) * 0.7, c: k % 4 === 0 ? 0x2f4f7a : 0x4a5a32 }), stack = (k: number) => BASE_CORE.x1 - 30 + k * 2.4, sz = BASE_CORE.z1 - 8;
  gear.add(BASE_CORE.x1 - 25, sz, 6, (q) => {
    for (let k = 0; k < 9; k++) { const d = drum(k); q.push(vcyl(0.3, 0.3, 0.9, d.x, y, d.z, d.c, 10)); }
    for (let k = 0; k < 3; k++) q.push(vbox(2, 0.15, 1.2, stack(k), y + 0.08, sz, 0x8a6a3c), vbox(1.8, 1.0, 1.1, stack(k), y + 0.65, sz, 0x5a6444), vbox(1.2, 0.7, 1.0, stack(k), y + 1.5, sz, 0x4a5238));
  }, (m) => {
    for (let k = 0; k < 9; k++) { const d = drum(k); m.put('Fass', d.x, y, d.z, k * 1.7, d.c); }
    for (let k = 0; k < 3; k++) m.put('Palette', stack(k), y, sz, (k % 2) * Math.PI + (k - 1) * 0.05, 0x5a6444);
  });
  // Satellitenschüssel und Stromaggregat am Kommando
  const hx = BASE_CORE.x1 - 18, hz = 112;
  p.push(rod(hx + 3, y + 6.5, hz - 2, hx + 3, y + 7.6, hz - 2, 0.08, 0x8a8e94, 6));
  gear.add(hx, hz + 3, 8, (p) => {
    const d = new THREE.SphereGeometry(1.1, 14, 6, 0, Math.PI * 2, 0, 0.7); d.rotateX(-Math.PI / 2 - 0.6); d.translate(hx + 3, y + 8.0, hz - 2.4); p.push(paint(d, 0xe0e2e4));
    p.push(vbox(2.6, 1.4, 1.3, hx - 3, y + 0.7, hz + 8.5, 0x4a5a32), vbox(0.3, 0.6, 0.3, hx - 2, y + 1.7, hz + 8.5, 0x2a2a2a));
  }, (k) => k.put('Satschuessel', hx + 3, y + 6.5, hz - 2, Math.PI).put('Aggregat', hx - 3, y, hz + 8.5, 0, 0x4a5a32));
  // Radarmast (Antenne dreht sich separat)
  p.push(rod(BASE_CORE.x1 - 40, y, BASE_CORE.z1 - 48, BASE_CORE.x1 - 40, y + 12.3, BASE_CORE.z1 - 48, 0.3, 0x55584f, 8));
  for (const f of BASE_FLOODS) mastGear(gear, f, y);
  // Tanklager: stehende Tanks mit Kuppel, Leiter, Rohrleitung und Auffangwanne
  gear.add(BASE_TANKS[1].x, BASE_TANKS[1].z, 7, (p) => {
    for (const t of BASE_TANKS) {
      p.push(vcyl(t.r, t.r, 3.2, t.x, y, t.z, 0xb9b6a2, 14), vcyl(t.r * 0.6, t.r, 0.5, t.x, y + 3.2, t.z, 0xa9a692, 14), vcyl(t.r + 0.05, t.r + 0.05, 0.12, t.x, y + 1.6, t.z, 0x8a8774, 14));
      p.push(rod(t.x + t.r + 0.1, y, t.z + 0.4, t.x + t.r + 0.1, y + 3.4, t.z + 0.4, 0.04, 0x55584f, 4), rod(t.x + t.r + 0.1, y + 0.5, t.z + 0.4, t.x + t.r + 0.1, y + 0.5, t.z - 0.6, 0.04, 0x55584f, 4));
    }
  }, (k) => { for (const t of BASE_TANKS) k.put('Kerosintank', t.x, y, t.z, W, 0xb9b6a2, [t.r / 4, 0.68, t.r / 4]); });
  const t0 = BASE_TANKS[0], t2 = BASE_TANKS[2];
  p.push(rod(t0.x - t0.r - 0.6, y + 0.6, t0.z, t2.x - t2.r - 0.6, y + 0.6, t2.z, 0.12, 0x6a4a2e, 6));
  for (const t of BASE_TANKS) p.push(rod(t.x - t.r, y + 0.6, t.z, t.x - t.r - 0.6, y + 0.6, t.z, 0.1, 0x6a4a2e, 6));
  { const cx = t0.x, cz = (t0.z + t2.z) / 2, w = 11, d = t0.z - t2.z + 6;
    p.push(vbox(w, 0.6, 0.25, cx, y + 0.3, cz + d / 2, 0x8d8a78), vbox(w, 0.6, 0.25, cx, y + 0.3, cz - d / 2, 0x8d8a78), vbox(0.25, 0.6, d, cx + w / 2, y + 0.3, cz, 0x8d8a78), vbox(0.25, 0.6, d, cx - w / 2, y + 0.3, cz, 0x8d8a78));
    p.push(rod(cx - w / 2 - 0.5, y, cz, cx - w / 2 - 0.5, y + 2.4, cz, 0.06, 0x55584f, 4), vbox(0.1, 0.9, 2.6, cx - w / 2 - 0.55, y + 2.2, cz, 0xe0b400)); } // Warnschild
  // Frachtcontainer an der Westmauer (Wellblechrippen, Türseite zum Hof)
  gear.add(BASE.x0 + 7, BASE.z0 + 19, 17, (p) => {
    for (const c of BASE_CONTAINERS) {
      const cy = y + (c.up ? 2.6 : 0);
      p.push(vbox(2.4, 2.5, 6.1, c.x, cy + 1.25, c.z, c.color));
      for (let k = 0; k < 7; k++) for (const sd of [-1, 1]) p.push(vbox(0.08, 2.4, 0.14, c.x + sd * 1.22, cy + 1.25, c.z - 2.7 + k * 0.9, c.color));
      p.push(vbox(2.2, 2.3, 0.08, c.x, cy + 1.25, c.z + 3.07, 0x3a3d36), rod(c.x - 0.5, cy + 0.2, c.z + 3.14, c.x - 0.5, cy + 2.3, c.z + 3.14, 0.03, 0x8a8e94, 4), rod(c.x + 0.5, cy + 0.2, c.z + 3.14, c.x + 0.5, cy + 2.3, c.z + 3.14, 0.03, 0x8a8e94, 4));
    }
  }, (k) => { for (const c of BASE_CONTAINERS) k.put('Container', c.x, y + (c.up ? 2.6 : 0), c.z, 0, c.color); });
  // Fahnen auf dem Appellplatz (Mast, Flagge)
  gear.add(3073, 129.4, 9, (p) => BASE_FLAGPOLES.forEach((f, k) => p.push(rod(f.x, y, f.z, f.x, y + 8, f.z, 0.06, 0xcfd2d6, 5), vbox(1.7, 1.0, 0.04, f.x + 0.9, y + 7.2, f.z, [0x3a5a2a, 0x2f4f7a, 0x8a1a1a][k]), vcyl(0.12, 0.12, 0.12, f.x, y + 8, f.z, 0xe0b400, 6))), (m) => BASE_FLAGPOLES.forEach((f, k) => m.put('Fahne', f.x, y, f.z, 0, [0x3a5a2a, 0x2f4f7a, 0x8a1a1a][k])));
  // Mastleuchten an der Mauer
  for (const l of BASE_LAMPS) p.push(rod(l.x, y, l.z, l.x, y + 6.4, l.z, 0.1, 0x55584f, 5), rod(l.x, y + 6.4, l.z, l.x + l.dx * 1.5, y + 6.4, l.z + l.dz * 1.5, 0.06, 0x55584f, 4), vbox(l.dx ? 0.7 : 0.4, 0.12, l.dz ? 0.7 : 0.4, l.x + l.dx * 1.5, y + 6.3, l.z + l.dz * 1.5, 0xdadad2));
  // Windsack am Rollfeld und Funkmast am Stab
  { const wx = 3225, wz = 171;
    gear.add(wx, wz, 3, (p) => {
      p.push(rod(wx, y, wz, wx, y + 6, wz, 0.07, 0xcfd2d6, 5));
    for (let k = 0; k < 4; k++) p.push(vbox(0.5, 0.9 - k * 0.15, 0.9 - k * 0.15, wx + 0.5 + k * 0.5, y + 5.7 - k * 0.12, wz, k % 2 ? 0xf2f2ee : 0xf06a1a));
    }, (k) => k.put('Windsack', wx, y, wz)); }
  { const mx = hx + 3, mz = hz + 3; p.push(rod(mx, y + 6.5, mz, mx, y + 15, mz, 0.07, 0x8a8e94, 5)); for (const yy of [9, 12]) p.push(rod(mx - 1.2, y + yy, mz, mx + 1.2, y + yy, mz, 0.03, 0x8a8e94, 4)); }
  return gear;
}

interface Site { cx: number; cz: number; build: () => THREE.Group; group: THREE.Group | null; spin: THREE.Object3D[]; gear?: Gear }

export { loadApron } from './gear';

export class SiteDecor {
  private sites: Site[];
  private t = 0;
  /** Bodenlicht des Stadtflughafens, nur bei Dunkelheit sichtbar. */
  private lights: THREE.Mesh | null = null;
  private baseLights: THREE.Mesh | null = null;
  constructor(private scene: THREE.Scene) {
    this.sites = [
      { cx: (AIRPORT.x0 + AIRPORT.x1) / 2, cz: (AIRPORT.z0 + AIRPORT.z1) / 2, group: null, spin: [], build: () => this.buildAirport() },
      { cx: (BASE.x0 + BASE.x1) / 2, cz: (BASE.z0 + BASE.z1) / 2, group: null, spin: [], build: () => this.buildBase() },
      { cx: (FIELD.x0 + FIELD.x1) / 2, cz: (FIELD.z0 + FIELD.z1) / 2, group: null, spin: [], build: () => this.buildField() },
    ];
  }

  private buildAirport() {
    const g = new THREE.Group(), y = airportY(), site = this.sites[0];
    const tower = { x: 2238, z: -565 };
    site.gear = airportGear(); g.add(site.gear.build(decorMat));
    const shell = new THREE.Mesh(terminalGeometry(y, [1992, 2040], tower), decorMat); shell.receiveShadow = true; g.add(shell); // den Schatten werfen schon die Häuser dahinter
    const glass = new THREE.Mesh(terminalGlass(y, tower), terminalGlassMat); glass.receiveShadow = true; g.add(glass);
    for (const pl of PARKED_PLANES) { const p = planeModel(pl.color, pl.jet, pl.s); p.position.set(pl.x, y, pl.z); p.rotation.y = PARKED_HEADING; g.add(p); }
    const radar = radarLod(6, 0xe8eaec, 0xd8dadc); radar.position.set(AIRPORT_RADAR.x, y + 7.5, AIRPORT_RADAR.z); g.add(radar);
    site.spin.push(radar);
    return g;
  }

  private buildField() {
    const g = new THREE.Group(), y = fieldY(), site = this.sites[2];
    site.gear = fieldGear(); g.add(site.gear.build(decorMat));
    for (const pl of FIELD_PARKED) { const p = planeModel(pl.color, pl.jet, pl.s); p.position.set(pl.x, y, pl.z); p.rotation.y = PARKED_HEADING; g.add(p); }
    const radar = radarLod(5, 0xe8eaec, 0xd8dadc); radar.position.set(FIELD_RADAR.x, y + 7.5, FIELD_RADAR.z); g.add(radar);
    site.spin.push(radar);
    this.lights = new THREE.Mesh(fieldLightGeometry(), fieldLightMat); this.lights.renderOrder = 1; g.add(this.lights);
    return g;
  }

  private buildBase() {
    const g = new THREE.Group(), y = baseY(), site = this.sites[1];
    site.gear = baseGear(); g.add(site.gear.build(decorMat));
    const radar = radarLod(4.5, 0x6b7561, 0x6b7561); radar.position.set(BASE_CORE.x1 - 40, y + 12.3, BASE_CORE.z1 - 48); g.add(radar);
    site.spin.push(radar);
    this.baseLights = new THREE.Mesh(baseLightGeometry(), fieldLightMat); this.baseLights.renderOrder = 1; g.add(this.baseLights);
    return g;
  }

  /** Je Bild: in der Nähe bauen und zeigen, Radar drehen. */
  update(px: number, pz: number, dt: number, night = 0) {
    this.t += dt;
    terminalGlassMat.emissiveIntensity = night * 0.3;
    if (this.lights || this.baseLights) { if (this.lights) this.lights.visible = night > 0.05; if (this.baseLights) this.baseLights.visible = night > 0.05; fieldLightMat.opacity = night; }
    for (const s of this.sites) {
      const near = Math.hypot(px - s.cx, pz - s.cz) < SITE_REACH;
      if (near && !s.group) { s.group = s.build(); this.scene.add(s.group); }
      if (s.group) s.group.visible = near;
      if (near) s.gear?.update(px, pz);
      if (near) for (const r of s.spin) r.rotation.y = this.t * 1.3;
    }
  }
}
