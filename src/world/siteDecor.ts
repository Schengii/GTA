import * as THREE from 'three';
import { type Geo, extrudeZ, merge, paint, rod, vbox, vcyl } from '../render/vcGeo';
import { aircraftMat, heliModel, planeModel } from '../vehicles/aircraftModels';
import { AIRPORT, BASE, airportY, baseY } from './terrain';

/**
 * Ausstattung von Flughafen und Militärbasis als eigene Meshes (nicht in den Chunk-Props, weil sie detailreicher sind):
 * geparkte Flugzeuge und Hubschrauber, Vorfeldfahrzeuge, Passagiertreppen, Gepäckzug, Leitkegel, PAPI-Feuer, Windsack,
 * Rundsuchradar; in der Basis Sandsackstellungen, Tarnnetz über den Stellplätzen, Feldzelte, Fässer, Satellitenschüssel
 * und drehendes Radar. Gebaut erst in der Nähe, sichtbar nur im Umkreis `SITE_REACH`. Kollision liefern airport.ts und
 * military.ts aus denselben Lagelisten.
 */
export const SITE_REACH = 750;

/** Geparkte Flugzeuge (Nase nach -x wie früher die Kasten-Modelle). */
export const PARKED_PLANES = [
  { x: 2070, z: -515, s: 1.5, color: 0x1f5fbf, jet: true },
  { x: 2130, z: -500, s: 1.5, color: 0xc9302c, jet: true },
  { x: 2195, z: -520, s: 1.3, color: 0x2f9e5a, jet: true },
  { x: 1992, z: -565, s: 0.75, color: 0xe0a21f, jet: false },
  { x: 2040, z: -560, s: 0.75, color: 0x1f5fbf, jet: false },
] as const;
export const PARKED_HEADING = -Math.PI / 2;
/** Vorfeldfahrzeuge (Mittelpunkt, Ausrichtung entlang x) für Kollision und Modell. */
export const APRON_VEHICLES = [{ x: 2100, z: -545, r: 3.2 }, { x: 2163, z: -540, r: 5.5 }];
/** Feldzelte und Sandsackstellungen in der Basis (Kollision). */
export const BASE_TENTS = [{ x: BASE.x0 + 46, z: 134 }, { x: BASE.x0 + 60, z: 134 }];
export const BASE_SANDBAGS = [{ x: BASE.x0 + 6, z: 101, open: 1 }, { x: BASE.x0 + 6, z: 129, open: 1 }, { x: BASE.x0 + 20, z: BASE.z1 - 6, open: -1 }, { x: BASE.x0 + 46, z: BASE.z1 - 6, open: -1 }] as const;
export const BASE_BARRELS = { x: BASE.x1 - 22, z: BASE.z1 - 8 };
/** Radar am Flughafen. */
export const AIRPORT_RADAR = { x: 2250, z: -640 };

const decorMat = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Kleiner Wagen auf vier Rädern, Achse entlang x (Länge l, Breite w), Unterkante y. */
function wheels(parts: Geo[], x: number, y: number, z: number, l: number, w: number, r = 0.35) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(rod(x + sx * l * 0.33, y + r, z + sz * (w / 2), x + sx * l * 0.33, y + r, z + sz * (w / 2 + 0.22), r, 0x161616, 8));
}

function airportGeometry(): Geo {
  const y = airportY(), p: Geo[] = [];
  // Tankwagen: Fahrerhaus, Tank (Zylinder entlang x), Schläuche, Warnstreifen
  { const x = 2100, z = -545;
    p.push(vbox(1.9, 1.7, 2.3, x - 2.4, y + 1.35, z, 0xe8e8e2), vbox(0.05, 0.7, 2.0, x - 3.36, y + 1.7, z, 0x1c2a38));
    p.push(rod(x - 1.3, y + 1.75, z, x + 3.2, y + 1.75, z, 1.05, 0xdcdcd6, 14), rod(x + 3.2, y + 1.75, z, x + 3.25, y + 1.75, z, 0.9, 0xb0b0aa, 14));
    p.push(vbox(4.5, 0.18, 2.3, x + 1.0, y + 0.62, z, 0x3a3c40), vbox(4.5, 0.25, 0.04, x + 1.0, y + 1.2, z + 1.07, 0xc9302c), vbox(4.5, 0.25, 0.04, x + 1.0, y + 1.2, z - 1.07, 0xc9302c));
    p.push(vbox(0.6, 0.5, 0.6, x + 1.0, y + 2.9, z, 0x8a8a84), rod(x + 3.3, y + 1.2, z + 0.6, x + 4.6, y + 0.1, z + 1.5, 0.06, 0x202020, 6));
    wheels(p, x, y, z, 6.4, 2.1, 0.45); }
  // Gepäckschlepper mit drei Wagen und Koffern
  { const x = 2155, z = -540;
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
    } }
  // Passagiertreppen an den Jets (an der vorderen Tür, Treppe steigt zur Maschine an)
  for (const pl of PARKED_PLANES) {
    if (!pl.jet) continue;
    const dx = pl.x - 4.4 * pl.s, dz = pl.z + 0.95 * pl.s + 3.2, top = y + 1.25 * pl.s + 0.3;
    p.push(vbox(2.0, 0.6, 4.4, dx, y + 0.65, dz + 0.4, 0xf2f2ee), vbox(1.4, 0.9, 1.6, dx, y + 1.4, dz + 2.0, 0x1c2a38));
    wheels(p, dx, y, dz + 0.4, 0.1, 2.0, 0.3);
    const n = 8;
    for (let k = 0; k < n; k++) p.push(vbox(1.3, 0.08, 0.38, dx, y + 1.0 + (top - y - 1.0) * (k / n), dz + 1.2 - k * 0.38, 0xc0c4ca));
    for (const sx of [-1, 1]) p.push(rod(dx + sx * 0.68, y + 1.9, dz + 1.3, dx + sx * 0.68, top + 0.9, dz - 1.8, 0.04, 0xe0b400, 4));
    p.push(vbox(1.4, 0.1, 0.8, dx, top, dz - 1.9, 0xc0c4ca));
    for (let c = 0; c < 4; c++) { const a = (c / 4) * Math.PI * 2; p.push(vcyl(0.02, 0.18, 0.55, pl.x + Math.cos(a) * 9 * pl.s, y, pl.z + Math.sin(a) * 9 * pl.s, 0xff6a00, 8)); } // Leitkegel
  }
  // Schlepper vor dem roten Jet
  { const x = 2130 - 9.5 * 1.5, z = -500;
    p.push(vbox(3.4, 0.9, 2.2, x, y + 0.7, z, 0xe0b400), vbox(0.9, 0.7, 1.0, x + 0.9, y + 1.5, z, 0x1c2a38), rod(x + 1.7, y + 0.6, z, x + 3.6, y + 0.4, z, 0.07, 0x202020, 6));
    wheels(p, x, y, z, 3.4, 2.2, 0.38); }
  // PAPI-Feuer an der Schwelle (zwei weiß, zwei rot), Windsack mit Mast und Kegel
  for (let k = 0; k < 4; k++) { const z = -417 - k * 3; p.push(vbox(0.8, 0.5, 0.9, 1985, y + 0.35, z, 0x4a4d52), vbox(0.05, 0.25, 0.6, 1985.42, y + 0.45, z, k < 2 ? 0xffffff : 0xff2a1a)); }
  p.push(rod(2270, y, -430, 2270, y + 6.2, -430, 0.08, 0xcfd2d6, 6), rod(2270, y + 6.0, -430, 2270.6, y + 6.0, -430, 0.15, 0xcfd2d6, 6));
  for (let k = 0; k < 5; k++) { const a = 2270.6 + k * 0.6, r0 = 0.42 - k * 0.06; const g = new THREE.CylinderGeometry(r0 - 0.06, r0, 0.6, 10, 1, true); g.rotateZ(-Math.PI / 2 + 0.25); g.translate(a + 0.3, y + 5.95 - k * 0.08, -430); p.push(paint(g, k % 2 ? 0xffffff : 0xe8601a)); }
  // Flaggenmasten, Bänke und Pflanzkübel vor dem Terminal
  for (let k = 0; k < 3; k++) { const fx = 2118 + k * 4; p.push(rod(fx, y, -569.5, fx, y + 8, -569.5, 0.06, 0xd7d9dc, 6), vbox(0.04, 1.0, 1.6, fx, y + 7.3, -568.7, [0x2f6fb5, 0xf2c200, 0xc9302c][k])); }
  for (let k = 0; k < 6; k++) { const bx = 2100 + k * 12; p.push(vbox(1.8, 0.08, 0.5, bx, y + 0.45, -570.4, 0x8a6a3c), vbox(1.8, 0.4, 0.06, bx, y + 0.7, -570.65, 0x8a6a3c), vbox(1.0, 0.6, 1.0, bx + 6, y + 0.3, -570.4, 0x6a6d70), vcyl(0.05, 0.55, 1.4, bx + 6, y + 0.6, -570.4, 0x2f7a3a, 8)); }
  // Klimageräte auf dem Terminaldach
  for (let k = 0; k < 4; k++) p.push(vbox(3, 1.2, 2.2, 2105 + k * 17, y + 10.6, -588, 0x9aa0a6), vcyl(0.8, 0.8, 0.12, 2105 + k * 17, y + 11.2, -588, 0x3a3d42, 12));
  // Radarsockel
  p.push(vbox(4, 3, 4, AIRPORT_RADAR.x, y + 1.5, AIRPORT_RADAR.z, 0xc9ccd0), rod(AIRPORT_RADAR.x, y + 3, AIRPORT_RADAR.z, AIRPORT_RADAR.x, y + 7.5, AIRPORT_RADAR.z, 0.35, 0x8a8e94, 10));
  return merge(p);
}

/** Radarantenne (dreht sich um y): gebogener Reflektor auf Querträger. */
function radarGeometry(w: number, color: number): Geo {
  const p: Geo[] = [rod(0, 0, 0, 0, 0.5, 0, 0.18, 0x5a5e64, 8), vbox(0.3, 0.3, w * 0.25, 0, 0.6, -w * 0.08, 0x5a5e64)];
  for (let k = 0; k < 6; k++) { const a = (k - 2.5) / 2.5; p.push(vbox(w / 6 + 0.02, w * 0.28, 0.06, a * w * 0.42, 0.9, w * 0.05 * a * a, color, -a * 0.35)); }
  return merge(p);
}

/** Sandsackstellung: Dreiviertelkreis in drei versetzten Lagen, Öffnung nach +x (open > 0) bzw. -z (open < 0). */
function sandbagRing(p: Geo[], x: number, z: number, y: number, open: number) {
  const r = 2.2, gap = open > 0 ? 0 : -Math.PI / 2;
  for (let row = 0; row < 3; row++) for (let k = 0; k < 11; k++) {
    const a = gap + Math.PI / 4 + (k / 10) * Math.PI * 1.5 + (row % 2) * 0.07;
    p.push(vbox(0.85, 0.32, 0.45, x + Math.cos(a) * r, y + 0.16 + row * 0.3, z + Math.sin(a) * r, row % 2 ? 0x9a8f68 : 0x8a8058, -a + Math.PI / 2));
  }
}

function baseGeometry(): Geo {
  const y = baseY(), p: Geo[] = [];
  for (const s of BASE_SANDBAGS) sandbagRing(p, s.x, s.z, y, s.open);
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
  for (const t of BASE_TENTS) {
    const g = extrudeZ([[-2.4, 0], [2.4, 0], [2.4, 1.6], [0, 3.0], [-2.4, 1.6]], -3, 3, 0x5f6a45);
    g.translate(t.x, y, t.z); p.push(g);
    p.push(vbox(1.4, 1.8, 0.05, t.x, y + 0.9, t.z - 3.02, 0x3a4228));
    for (const sx of [-1, 1]) for (const sz of [-2.5, 0, 2.5]) p.push(rod(t.x + sx * 2.4, y + 1.55, t.z + sz, t.x + sx * 3.6, y, t.z + sz, 0.015, 0x2a2a20, 3));
  }
  // Fässer (Gruppe) und Kistenstapel auf Paletten
  for (let k = 0; k < 9; k++) p.push(vcyl(0.3, 0.3, 0.9, BASE_BARRELS.x + (k % 3) * 0.7, y, BASE_BARRELS.z + Math.floor(k / 3) * 0.7, k % 4 === 0 ? 0x2f4f7a : 0x4a5a32, 10));
  for (let k = 0; k < 3; k++) { const cx = BASE.x1 - 30 + k * 2.4, cz = BASE.z1 - 8; p.push(vbox(2, 0.15, 1.2, cx, y + 0.08, cz, 0x8a6a3c), vbox(1.8, 1.0, 1.1, cx, y + 0.65, cz, 0x5a6444), vbox(1.2, 0.7, 1.0, cx, y + 1.5, cz, 0x4a5238)); }
  // Satellitenschüssel und Stromaggregat am Kommando
  const hx = BASE.x1 - 18, hz = 112;
  p.push(rod(hx + 3, y + 6.5, hz - 2, hx + 3, y + 7.6, hz - 2, 0.08, 0x8a8e94, 6));
  { const d = new THREE.SphereGeometry(1.1, 14, 6, 0, Math.PI * 2, 0, 0.7); d.rotateX(-Math.PI / 2 - 0.6); d.translate(hx + 3, y + 8.0, hz - 2.4); p.push(paint(d, 0xe0e2e4)); }
  p.push(vbox(2.6, 1.4, 1.3, hx - 3, y + 0.7, hz + 8.5, 0x4a5a32), vbox(0.3, 0.6, 0.3, hx - 2, y + 1.7, hz + 8.5, 0x2a2a2a));
  // Radarmast (Antenne dreht sich separat)
  p.push(rod(BASE.x1 - 40, y, BASE.z1 - 48, BASE.x1 - 40, y + 12.3, BASE.z1 - 48, 0.3, 0x55584f, 8));
  return merge(p);
}

interface Site { cx: number; cz: number; build: () => THREE.Group; group: THREE.Group | null; spin: THREE.Object3D[] }

export class SiteDecor {
  private sites: Site[];
  private t = 0;
  constructor(private scene: THREE.Scene) {
    this.sites = [
      { cx: (AIRPORT.x0 + AIRPORT.x1) / 2, cz: (AIRPORT.z0 + AIRPORT.z1) / 2, group: null, spin: [], build: () => this.buildAirport() },
      { cx: (BASE.x0 + BASE.x1) / 2, cz: (BASE.z0 + BASE.z1) / 2, group: null, spin: [], build: () => this.buildBase() },
    ];
  }

  private buildAirport() {
    const g = new THREE.Group(), y = airportY(), site = this.sites[0];
    const m = new THREE.Mesh(airportGeometry(), decorMat); m.castShadow = true; g.add(m);
    for (const pl of PARKED_PLANES) { const p = planeModel(pl.color, pl.jet, pl.s); p.position.set(pl.x, y, pl.z); p.rotation.y = PARKED_HEADING; g.add(p); }
    const h = heliModel(0xc9302c, 0xffffff); h.group.position.set(2252, y + 0.1, -495); h.rotor.rotation.y = 0.4; g.add(h.group);
    const radar = new THREE.Mesh(radarGeometry(6, 0xe8eaec), aircraftMat); radar.position.set(AIRPORT_RADAR.x, y + 7.5, AIRPORT_RADAR.z); g.add(radar);
    site.spin.push(radar);
    return g;
  }

  private buildBase() {
    const g = new THREE.Group(), y = baseY(), site = this.sites[1];
    const m = new THREE.Mesh(baseGeometry(), decorMat); m.castShadow = true; g.add(m);
    const radar = new THREE.Mesh(radarGeometry(4.5, 0x6b7561), decorMat); radar.position.set(BASE.x1 - 40, y + 12.3, BASE.z1 - 48); g.add(radar);
    site.spin.push(radar);
    return g;
  }

  /** Je Bild: in der Nähe bauen und zeigen, Radar drehen. */
  update(px: number, pz: number, dt: number) {
    this.t += dt;
    for (const s of this.sites) {
      const near = Math.hypot(px - s.cx, pz - s.cz) < SITE_REACH;
      if (near && !s.group) { s.group = s.build(); this.scene.add(s.group); }
      if (s.group) s.group.visible = near;
      if (near) for (const r of s.spin) r.rotation.y = this.t * 1.3;
    }
  }
}
