import * as THREE from 'three';
import { KIND, Mesher, type Frame, type ProfilePoint } from '../render/mesher';
import { CELL } from './dims';
import { OP, OP_REACH, overpassAxis, overpassCenter, profileAt } from './overpass';
import { modelKit } from './modelKit';
import { railMaterial } from './railScene';

/** Sichtweite und Reichweite des Schattenwurfs (m). */
export const OVERPASS_REACH = 620, OVERPASS_SHADOW = 110;
/** Bis zu diesem Abstand von der Brückenmitte (m) ersetzt die Ausstattung aus Blender die einfachen Geländer, Lager und Wandteile. */
export const OVERPASS_FINE = 95;
const CORE = 0x8d8c86, EDGE = 0xb3afa6, PLINTH = 0x6f6d68, RAIL = 0x5d6b78, ROAD = 0x47494f, WALK = 0xa9a69c, PAINT = 0xd8d6cc;

/** Punkte der Fahrbahnachse von a bis b (längs z) mit den Knicken des Höhenprofils, um `lift` angehoben. */
export function deckFrames(a: number, b: number, lift = 0): Frame[] {
  const s = [a, ...[-OP.flat, OP.flat].filter((k) => k > a && k < b), b];
  return s.map((z) => ({ x: 0, y: (Math.abs(z) >= OP_REACH ? 0 : profileAt(z)) + lift, z, h: 0 }));
}

/**
 * Sichtbares Bauwerk einer Überführung mit der Achse längs z, Mitte im Ursprung: glatte Rampen statt Stufen.
 * Pfeiler, Laternen und Hindernisse bleiben in `addOverpass` (civic.ts); die Höhe kommt wie dort aus `profileAt`.
 * `fine`: ohne die Teile, die `Brueckenbau` (`scripts/blender/bruecke.py`) in der Nähe genauer zeigt.
 */
export function buildOverpass(fine = false): Mesher {
  const m = new Mesher(), H = OP.half, all = deckFrames(-OP_REACH, OP_REACH), C = KIND.concrete;
  // Ausläufe: die Fahrbahn taucht an beiden Enden unter die Straße, sonst bliebe eine offene Kante stehen
  const deck: Frame[] = [{ x: 0, y: -0.2, z: -OP_REACH - 2, h: 0 }, ...all, { x: 0, y: -0.2, z: OP_REACH + 2, h: 0 }];
  const side = (sg: number): ProfilePoint[] => [
    { s: sg * H, u: -0.25, color: EDGE, kind: C }, { s: sg * H, u: 0.5, color: EDGE, kind: C }, { s: sg * (H - 0.3), u: 0.5, color: EDGE, kind: C },
    { s: sg * (H - 0.3), u: 0.12, color: WALK, kind: KIND.paving }, { s: sg * (H - 2.58), u: 0.12, color: 0xc4c0b6, kind: C },
    { s: sg * (H - 2.6), u: 0.16, color: 0xc4c0b6, kind: C }, { s: sg * (H - 2.74), u: 0.16, color: 0xc4c0b6, kind: C }, { s: sg * (H - 2.76), u: 0.05, color: ROAD, kind: KIND.asphalt },
  ];
  // Auf der Gegenseite gilt die Farbe für die Fläche zum nächsten Punkt, also um einen Punkt versetzt
  const left = side(-1), r = side(1), right = r.map((p, k) => ({ s: p.s, u: p.u, color: r[Math.max(0, k - 1)].color, kind: r[Math.max(0, k - 1)].kind })).reverse();
  m.sweep(deck, [...left, ...right], ROAD, KIND.asphalt);
  // Unterseite des Mittelstücks mit Randbalken und drei Längsträgern
  const bottom: ProfilePoint[] = [{ s: H, u: -0.25 }, { s: H, u: -1.05 }, { s: H - 0.4, u: -1.05 }, { s: H - 0.4, u: -0.8 }];
  for (const g of [4, 0, -4]) bottom.push({ s: g + 0.4, u: -0.8 }, { s: g + 0.4, u: -1.36 }, { s: g - 0.4, u: -1.36 }, { s: g - 0.4, u: -0.8 });
  bottom.push({ s: -H + 0.4, u: -0.8 }, { s: -H + 0.4, u: -1.05 }, { s: -H, u: -1.05 }, { s: -H, u: -0.25 });
  m.sweep(deckFrames(-OP.flat, OP.flat), bottom, CORE, C);
  const W = H - 0.1;
  for (const e of [-1, 1]) { // je Rampe: Stützwände, Widerlager, Sockel, Fugen
    const z0 = e * OP.flat, z1 = e * OP_REACH;
    m.quad([-W * e, 0, z0], [-W * e, OP.h, z0], [W * e, OP.h, z0], [W * e, 0, z0], CORE, C); // Widerlager zur Querstraße
    for (const sg of [-1, 1]) {
      const a = [sg * W, 0, z0] as const, b = [sg * W, 0, z1] as const, t = [sg * W, OP.h, z0] as const;
      if (sg * e > 0) m.quad(a, t, b, b, CORE, C); else m.quad(a, b, b, t, CORE, C);
      m.box(sg * (H - 0.06), 0, e * (OP.flat + (OP.ramp - 5) / 2), 0.14, 0.5, OP.ramp - 5, PLINTH, C);
      if (!fine) for (let s = OP.flat + 4; profileAt(s) > 1; s += 4) m.box(sg * W, 0.5, e * s, 0.05, profileAt(s) - 0.75, 0.07, 0x74726c);
    }
    if (!fine) m.box(0, OP.h + 0.051, z0, (H - 2.8) * 2, 0.012, 0.22, 0x23252a); // Dehnfuge
  }
  if (!fine) for (const e of [-1, 1]) {
    for (const g of [-4, 0, 4]) { m.box(g, OP.h - 1.45, e * 8.2, 0.6, 0.1, 0.5, 0x24272b); m.box(g, OP.h - 1.4, e * (OP.flat - 0.35), 0.7, 0.12, 0.5, 0x24272b); } // Elastomerlager auf Pfeilern und Widerlagern
    m.box(0, 0, e * (OP.flat - 0.12), W * 2, 1.1, 0.24, PLINTH, C); // Anprallsockel vor dem Widerlager
    for (const sg of [-1, 1]) {
      const x = sg * (H - 0.45), zp = e * 8.2, zw = e * OP.flat;
      m.rod([x, OP.h - 1.05, zp - e * 0.75], [x, 0.3, zp - e * 0.75], 0.07, 0x7d858b, 6); // Fallrohr am Pfeiler
      for (const y of [1, 2.2]) m.box(x, y, zp - e * 0.66, 0.2, 0.06, 0.2, 0x5b6268);
      for (let k = 0; k < 6; k++) m.box(sg * (W - 0.2), 1.1 + k * 0.28, zw - e * 0.02, 0.42, 0.28, 0.06, k % 2 ? 0x1d1f22 : 0xe6b422); // Leitmarken an den Wandkanten
    }
    for (const x of [-4.6, 0, 4.6]) m.box(x, OP.h - 0.95, e * (OP.flat - 1.6), 1.5, 0.1, 0.34, 0xd6d9dc, 0, 0, true); // Leuchten unter der Platte
  }
  if (!fine) for (const sg of [-1, 1]) { // Geländer: Holme folgen der Steigung, Pfosten alle 2 m
    const x = sg * (H - 0.15), f = all.filter((p) => p.y > 0 || Math.abs(p.z) === OP_REACH);
    for (let k = 0; k + 1 < f.length; k++) for (const [u, rad] of [[1.05, 0.045], [0.78, 0.025]]) m.rod([x, f[k].y + u, f[k].z], [x, f[k + 1].y + u, f[k + 1].z], rad, RAIL, 4);
    for (let z = -OP_REACH + 1; z < OP_REACH; z += 2) m.rod([x, profileAt(z) + 0.5, z], [x, profileAt(z) + 1.05, z], 0.035, RAIL, 4);
  }
  // Markierung: durchgehende Randlinien, gestrichelte Mitte
  const line = (s: number, w: number, f: Frame[]) => m.sweep(f, [{ s: s - w / 2, u: 0 }, { s: s + w / 2, u: 0 }], PAINT, KIND.asphalt);
  for (const sg of [-1, 1]) line(sg * 4.35, 0.14, deckFrames(-OP_REACH + 1, OP_REACH - 1, 0.07));
  for (let z = -OP_REACH + 3; z < OP_REACH - 4; z += 7) line(0, 0.16, deckFrames(z, z + 3, 0.07));
  return m;
}

/** Zeichnet die Überführungen rund um den Spieler (nachgeladen). Alle teilen sich eine Geometrie, die Ost-West-Brücken sind gedreht. */
export class OverpassScene {
  readonly group = new THREE.Group();
  private geo = buildOverpass().build();
  /** Bauwerk ohne einfache Kleinteile und die Ausstattung dazu, gebaut beim ersten Näherkommen. */
  private near: { core: THREE.BufferGeometry; trim: THREE.BufferGeometry } | null = null;
  private trimMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private items = new Map<string, THREE.Mesh>();
  private cell = '';

  constructor(scene: THREE.Scene) { this.group.name = 'overpassScene'; scene.add(this.group); }

  update(px: number, pz: number) {
    const ci = Math.floor(px / CELL), cj = Math.floor(pz / CELL), key = `${ci},${cj}`;
    if (key !== this.cell) { this.cell = key; this.scan(ci, cj); }
    for (const m of this.items.values()) {
      const d = Math.hypot(m.position.x - px, m.position.z - pz);
      m.visible = d < OVERPASS_REACH; m.castShadow = d < OVERPASS_SHADOW;
      this.detail(m, d < OVERPASS_FINE);
    }
  }

  /** Feine Fassung zeigen oder verstecken; die Ausstattung hängt als eigenes Mesh am Bauwerk. */
  private detail(m: THREE.Mesh, on: boolean) {
    let trim = m.children[0] as THREE.Mesh | undefined;
    if (on === !!trim?.visible) return;
    if (on) {
      this.near ??= { core: buildOverpass(true).build(), trim: modelKit().put('Brueckenbau', 0, 0, 0).solid()! };
      if (!trim) { trim = new THREE.Mesh(this.near.trim, this.trimMat); trim.castShadow = trim.receiveShadow = true; m.add(trim); trim.updateMatrixWorld(true); }
    }
    trim!.visible = on;
    m.geometry = on ? this.near!.core : this.geo;
  }

  private scan(ci: number, cj: number) {
    const n = Math.ceil(OVERPASS_REACH / CELL) + 1, keep = new Set<string>();
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const axis = overpassAxis(i, j);
      if (!axis) continue;
      const id = `${i},${j}`;
      keep.add(id);
      if (this.items.has(id)) continue;
      const c = overpassCenter(i, j), m = new THREE.Mesh(this.geo, railMaterial());
      m.name = `ueberfuehrung-${id}`; m.receiveShadow = true; m.matrixAutoUpdate = false;
      m.position.set(c.x, 0, c.z); m.rotation.y = axis === 'x' ? Math.PI / 2 : 0; m.updateMatrix();
      this.group.add(m); this.items.set(id, m);
    }
    for (const [id, m] of this.items) if (!keep.has(id)) { this.group.remove(m); this.items.delete(id); }
  }
}
